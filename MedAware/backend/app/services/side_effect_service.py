"""User-specific SIDER 4.1 medication side-effect matching engine."""

from typing import Any, Dict, List

from app.repositories.drug_repository import (
    get_associations_for_drugs_and_concepts,
    get_drug_by_id,
)
from app.repositories.medicine_repository import get_medicines
from app.schemas.medicine_schema import MedicineFilter
from app.services.drug_normalization_service import resolve_medicine_name
from app.services.symptom_normalization_service import normalize_symptoms

MEDICAL_DISCLAIMER = (
    "Documented associations in SIDER 4.1 do not establish the cause of a symptom "
    "or measure individual risk. Never stop or change prescribed medications without "
    "consulting a qualified healthcare professional."
)


def match_user_symptoms_with_medicines(
    user_context: Dict[str, Any],
    symptoms: List[str],
) -> Dict[str, Any]:
    """Match normalized symptoms against the authenticated user's active medicines via SIDER."""
    active_meds, _ = get_medicines(
        user_context,
        MedicineFilter(status="active", page=1, limit=100),
    )

    resolved_meds: List[Dict[str, Any]] = []
    unresolved_medicines: List[Dict[str, Any]] = []

    for med in active_meds:
        catalog_id = med.get("catalog_drug_id")
        if catalog_id:
            cat_drug = get_drug_by_id(user_context, str(catalog_id))
            if cat_drug:
                resolved_meds.append({"medicine": med, "catalog_drug": cat_drug})
                continue

        # Fallback only on exact/verified unambiguous match (never auto-guess)
        resolution = resolve_medicine_name(
            user_context,
            med["medicine_name"],
            generic_name=med.get("generic_name"),
        )
        if resolution["status"] == "matched" and resolution.get("matched_drug"):
            resolved_meds.append(
                {"medicine": med, "catalog_drug": resolution["matched_drug"]}
            )
        else:
            unresolved_medicines.append(
                {
                    "medicine_id": med["id"],
                    "medicine_name": med["medicine_name"],
                    "resolution_status": resolution["status"],
                }
            )

    norm_res = normalize_symptoms(user_context, symptoms)
    matched_symptom_entries = norm_res["matched"] + norm_res["ambiguous"]

    drug_ids = list({str(item["catalog_drug"]["id"]) for item in resolved_meds})
    concept_ids = list(
        {
            str(concept["id"])
            for sym in matched_symptom_entries
            for concept in sym.get("matched_concepts", [])
            if concept.get("id")
        }
    )

    assocs = get_associations_for_drugs_and_concepts(
        user_context, drug_ids, concept_ids
    )
    assoc_lookup: Dict[tuple[str, str], List[Dict[str, Any]]] = {}
    for row in assocs:
        key = (str(row["drug_id"]), str(row["side_effect_id"]))
        assoc_lookup.setdefault(key, []).append(row)

    symptom_results: List[Dict[str, Any]] = []
    for sym in matched_symptom_entries:
        concepts = sym.get("matched_concepts", [])
        primary_name = concepts[0]["side_effect_name"] if concepts else sym["input"]
        associated_medicines: List[Dict[str, Any]] = []

        for rm in resolved_meds:
            med = rm["medicine"]
            cat = rm["catalog_drug"]
            d_id = str(cat["id"])

            matching_rows: List[Dict[str, Any]] = []
            for concept in concepts:
                c_id = str(concept["id"])
                matching_rows.extend(assoc_lookup.get((d_id, c_id), []))

            if matching_rows:
                combined_evidence: List[Dict[str, Any]] = []
                for mr in matching_rows:
                    combined_evidence.extend(mr.get("frequency_evidence") or [])
                associated_medicines.append(
                    {
                        "medicine_id": med["id"],
                        "medicine_name": med["medicine_name"],
                        "strength": med.get("strength"),
                        "catalog_drug_id": d_id,
                        "catalog_drug_name": cat.get("drug_name") or cat.get("generic_name"),
                        "association_found": True,
                        "frequency_available": len(combined_evidence) > 0,
                        "frequency_evidence": combined_evidence,
                    }
                )

        symptom_results.append(
            {
                "input": sym["input"],
                "name": primary_name,
                "meddra_umls_ids": [c["meddra_umls_id"] for c in concepts if c.get("meddra_umls_id")],
                "associated_medicines": associated_medicines,
            }
        )

    return {
        "symptoms": symptom_results,
        "unresolved_medicines": unresolved_medicines,
        "unmatched_symptoms": norm_res["unmatched"],
        "active_medicines_checked": len(active_meds),
        "resolved_medicines_count": len(resolved_meds),
        "source": "SIDER",
        "dataset_version": "4.1",
        "disclaimer": MEDICAL_DISCLAIMER,
    }


def build_medication_association_cards(sider_result: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Build deterministic medication association cards directly from validated SIDER results."""
    cards: List[Dict[str, Any]] = []
    source = sider_result.get("source") or "SIDER"
    version = sider_result.get("dataset_version") or "4.1"

    for sym_entry in sider_result.get("symptoms") or []:
        side_effect_name = sym_entry.get("name") or sym_entry.get("input") or ""
        for assoc in sym_entry.get("associated_medicines") or []:
            freq_list = assoc.get("frequency_evidence") or []
            primary_freq = freq_list[0] if freq_list else None
            freq_label = (
                primary_freq.get("frequency_category")
                or primary_freq.get("frequency_display")
                or "Frequency unknown"
                if primary_freq
                else "Frequency unknown"
            )
            cards.append(
                {
                    "medicine_id": assoc.get("medicine_id"),
                    "medicine_name": assoc.get("medicine_name"),
                    "strength": assoc.get("strength"),
                    "catalog_drug_id": assoc.get("catalog_drug_id"),
                    "catalog_drug_name": assoc.get("catalog_drug_name"),
                    "side_effect": side_effect_name,
                    "frequency": freq_label,
                    "frequency_available": bool(assoc.get("frequency_available")),
                    "frequency_evidence": freq_list,
                    "source": source,
                    "dataset_version": version,
                    "association_status": "Possible documented association",
                }
            )
    return cards
