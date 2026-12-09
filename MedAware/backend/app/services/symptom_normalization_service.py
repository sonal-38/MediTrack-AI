"""Medical symptom normalization and verified SIDER MedDRA concept mapping service."""

from typing import Any, Dict, List, Optional

from app.repositories.drug_repository import (
    find_exact_side_effects,
    find_verified_side_effect_aliases,
)

# Verified layperson-to-MedDRA PT synonyms (always verified against side_effect_catalog)
VERIFIED_SYMPTOM_SYNONYMS: Dict[str, str] = {
    "head pain": "headache",
    "head ache": "headache",
    "throbbing head": "headache",
    "feeling dizzy": "dizziness",
    "dizzy": "dizziness",
    "lightheaded": "dizziness",
    "lightheadedness": "dizziness",
    "feeling sick to my stomach": "nausea",
    "queasy": "nausea",
    "queasiness": "nausea",
    "loose motions": "diarrhoea",
    "diarrhea": "diarrhoea",
    "watery stools": "diarrhoea",
    "stomach ache": "abdominal pain",
    "stomach pain": "abdominal pain",
    "belly pain": "abdominal pain",
    "tummy ache": "abdominal pain",
    "tiredness": "fatigue",
    "extreme tiredness": "fatigue",
    "fever": "pyrexia",
    "high temperature": "pyrexia",
    "throwing up": "vomiting",
    "skin rash": "rash",
}


def normalize_symptom_text(raw: Optional[str]) -> str:
    return " ".join(str(raw or "").split()).strip().lower()


def normalize_symptom(
    user_context: Dict[str, Any], raw_symptom: str
) -> Dict[str, Any]:
    """Resolve a single symptom string to verified SIDER MedDRA PT concept(s)."""
    cleaned = " ".join(str(raw_symptom or "").split()).strip()
    norm = cleaned.lower()
    if not norm:
        return {
            "input": raw_symptom,
            "status": "unmatched",
            "matched_concepts": [],
        }

    # 1. Exact Preferred Term match
    exact = find_exact_side_effects(user_context, norm)
    if exact:
        return {
            "input": cleaned,
            "status": "matched" if len(exact) == 1 else "ambiguous",
            "matched_concepts": exact,
            "match_type": "exact_pt",
        }

    # 2. Database verified side_effect_aliases (including LLT-to-PT curated aliases)
    alias_rows = find_verified_side_effect_aliases(user_context, norm)
    from_aliases: List[Dict[str, Any]] = []
    seen_ids: set[str] = set()
    for row in alias_rows:
        cat = row.get("side_effect_catalog")
        if isinstance(cat, dict) and cat.get("id") and cat["id"] not in seen_ids:
            seen_ids.add(cat["id"])
            from_aliases.append(cat)

    if from_aliases:
        return {
            "input": cleaned,
            "status": "matched" if len(from_aliases) == 1 else "ambiguous",
            "matched_concepts": from_aliases,
            "match_type": "verified_alias",
        }

    # 3. Curated synonym lookup verified against side_effect_catalog
    synonym_target = VERIFIED_SYMPTOM_SYNONYMS.get(norm)
    if synonym_target:
        syn_rows = find_exact_side_effects(user_context, synonym_target)
        if syn_rows:
            return {
                "input": cleaned,
                "status": "matched" if len(syn_rows) == 1 else "ambiguous",
                "matched_concepts": syn_rows,
                "match_type": "verified_synonym",
            }

    return {
        "input": cleaned,
        "status": "unmatched",
        "matched_concepts": [],
    }


def normalize_symptoms(
    user_context: Dict[str, Any], symptoms: List[str]
) -> Dict[str, Any]:
    """Normalize a list of symptom strings without silently discarding unmatched terms."""
    matched: List[Dict[str, Any]] = []
    ambiguous: List[Dict[str, Any]] = []
    unmatched: List[str] = []
    seen_inputs: set[str] = set()

    for raw in symptoms:
        norm = normalize_symptom_text(raw)
        if not norm or norm in seen_inputs:
            continue
        seen_inputs.add(norm)
        res = normalize_symptom(user_context, raw)
        if res["status"] == "matched":
            matched.append(res)
        elif res["status"] == "ambiguous":
            ambiguous.append(res)
        else:
            unmatched.append(res["input"] or raw)

    return {
        "matched": matched,
        "ambiguous": ambiguous,
        "unmatched": unmatched,
    }
