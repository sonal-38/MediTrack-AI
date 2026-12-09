"""Medicine name normalization and verified SIDER catalog mapping service."""

import re
from typing import Any, Dict, List, Optional

from app.middleware.error_handler import NotFoundException
from app.repositories.drug_repository import (
    find_exact_drugs_by_name,
    find_verified_drug_aliases,
    get_drug_by_id,
    search_drugs,
)
from app.repositories.medicine_repository import get_medicine_by_id, update_medicine
from app.services.medicine_service import validate_medicine_uuid

_STRENGTH_FORM_SUFFIX_RE = re.compile(
    r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|%|tablet|tablets|capsule|capsules|syrup)\b.*$",
    flags=re.IGNORECASE,
)


def normalize_medicine_text(raw: Optional[str]) -> str:
    return " ".join(str(raw or "").split()).strip().lower()


def extract_candidate_ingredients(raw_name: Optional[str]) -> List[str]:
    """Split combination medicines (+ or /) and strip trailing dosage/form suffixes."""
    cleaned = " ".join(str(raw_name or "").split()).strip()
    if not cleaned:
        return []
    parts = [p.strip() for p in re.split(r"\s*[+/]\s*", cleaned) if p.strip()]
    candidates: List[str] = []
    for part in parts:
        base = _STRENGTH_FORM_SUFFIX_RE.sub("", part).strip(" -_,")
        norm = normalize_medicine_text(base or part)
        if norm and norm not in candidates:
            candidates.append(norm)
    return candidates


def resolve_medicine_name(
    user_context: Dict[str, Any],
    medicine_name: str,
    generic_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Resolve a user medicine name/generic name against SIDER drug_catalog and verified aliases."""
    candidates_to_check: List[str] = []
    if generic_name and normalize_medicine_text(generic_name):
        candidates_to_check.append(normalize_medicine_text(generic_name))
    norm_full = normalize_medicine_text(medicine_name)
    if norm_full and norm_full not in candidates_to_check:
        candidates_to_check.append(norm_full)

    for term in candidates_to_check:
        exact_rows = find_exact_drugs_by_name(user_context, term)
        if len(exact_rows) == 1:
            return {
                "status": "matched",
                "matched_drug": exact_rows[0],
                "candidates": exact_rows,
                "ingredients": [term],
            }
        if len(exact_rows) > 1:
            return {
                "status": "ambiguous",
                "matched_drug": None,
                "candidates": exact_rows,
                "ingredients": [term],
            }

        alias_rows = find_verified_drug_aliases(user_context, term)
        catalog_from_aliases: List[Dict[str, Any]] = []
        seen_ids: set[str] = set()
        for row in alias_rows:
            cat = row.get("drug_catalog")
            if isinstance(cat, dict) and cat.get("id") and cat["id"] not in seen_ids:
                seen_ids.add(cat["id"])
                catalog_from_aliases.append(cat)

        if len(catalog_from_aliases) == 1:
            return {
                "status": "matched",
                "matched_drug": catalog_from_aliases[0],
                "candidates": catalog_from_aliases,
                "ingredients": [term],
            }
        if len(catalog_from_aliases) > 1:
            return {
                "status": "ambiguous",
                "matched_drug": None,
                "candidates": catalog_from_aliases,
                "ingredients": [term],
            }

    ingredients = extract_candidate_ingredients(medicine_name)
    combo_candidates: List[Dict[str, Any]] = []
    seen_combo: set[str] = set()
    for ing in ingredients:
        for row in find_exact_drugs_by_name(user_context, ing):
            if row["id"] not in seen_combo:
                seen_combo.add(row["id"])
                combo_candidates.append(row)
        for a_row in find_verified_drug_aliases(user_context, ing):
            cat = a_row.get("drug_catalog")
            if isinstance(cat, dict) and cat.get("id") and cat["id"] not in seen_combo:
                seen_combo.add(cat["id"])
                combo_candidates.append(cat)

    if len(ingredients) > 1 and combo_candidates:
        return {
            "status": "confirmation_required",
            "matched_drug": None,
            "candidates": combo_candidates,
            "ingredients": ingredients,
            "is_combination": True,
        }
    if len(ingredients) == 1 and len(combo_candidates) == 1:
        return {
            "status": "confirmation_required",
            "matched_drug": None,
            "candidates": combo_candidates,
            "ingredients": ingredients,
        }

    suggestions: List[Dict[str, Any]] = []
    if ingredients:
        rows, _ = search_drugs(user_context, ingredients[0], page=1, limit=5)
        suggestions = rows

    if suggestions:
        return {
            "status": "confirmation_required",
            "matched_drug": None,
            "candidates": suggestions,
            "ingredients": ingredients,
        }

    return {
        "status": "unmatched",
        "matched_drug": None,
        "candidates": [],
        "ingredients": ingredients,
    }


def resolve_user_medicine(
    user_context: Dict[str, Any], medicine_id: str
) -> Dict[str, Any]:
    """Resolve an owned medicine against SIDER without overwriting user-entered names."""
    valid_id = validate_medicine_uuid(medicine_id)
    med = get_medicine_by_id(user_context, valid_id)
    if med is None:
        raise NotFoundException(
            message="Medicine was not found.",
            code="MEDICINE_NOT_FOUND",
        )
    resolution = resolve_medicine_name(
        user_context,
        med["medicine_name"],
        generic_name=med.get("generic_name"),
    )
    return {
        "medicine_id": med["id"],
        "medicine_name": med["medicine_name"],
        **resolution,
    }


def update_medicine_catalog_mapping(
    user_context: Dict[str, Any],
    medicine_id: str,
    *,
    catalog_drug_id: Optional[str],
    mapping_status: str = "confirmed",
) -> Dict[str, Any]:
    """Persist or clear a user-confirmed SIDER catalog mapping on an owned medicine."""
    valid_med_id = validate_medicine_uuid(medicine_id)
    med = get_medicine_by_id(user_context, valid_med_id)
    if med is None:
        raise NotFoundException(
            message="Medicine was not found.",
            code="MEDICINE_NOT_FOUND",
        )

    if catalog_drug_id is not None:
        drug = get_drug_by_id(user_context, catalog_drug_id)
        if drug is None:
            raise NotFoundException(
                message="Referenced SIDER catalog drug was not found.",
                code="CATALOG_DRUG_NOT_FOUND",
            )
        final_status = mapping_status or "confirmed"
    else:
        final_status = "unmatched" if mapping_status == "unmatched" else "unmapped"

    updated = update_medicine(
        user_context,
        valid_med_id,
        {
            "catalog_drug_id": catalog_drug_id,
            "catalog_mapping_status": final_status,
        },
    )
    return updated or med
