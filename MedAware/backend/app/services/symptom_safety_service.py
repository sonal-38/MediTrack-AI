"""Conservative rule-based symptom safety assessment independent of SIDER frequency."""

import re
from typing import Any, Dict, List, Optional

_NEGATION_PREFIX_RE = re.compile(
    r"\b(?:no|not|without|never|don't|do not|doesn't|does not|haven't|have not|denies|denied)\s+(?:\w+\s+){0,3}$",
    flags=re.IGNORECASE,
)

_HYPOTHETICAL_PREFIX_RE = re.compile(
    r"\b(?:can|could|would|might|may|if i|what if|is it possible)\b",
    flags=re.IGNORECASE,
)

_THIRD_PARTY_RE = re.compile(
    r"\b(?:my\s+(?:mother|father|mom|dad|sister|brother|wife|husband|son|daughter|friend|child)|someone else)\b",
    flags=re.IGNORECASE,
)

_EMERGENCY_PATTERNS: List[tuple[str, re.Pattern[str]]] = [
    (
        "chest_pain_or_pressure",
        re.compile(
            r"\b(?:chest\s+(?:pain|pressure|tightness|heaviness)|crushing\s+chest)\b",
            flags=re.IGNORECASE,
        ),
    ),
    (
        "severe_breathing_difficulty",
        re.compile(
            r"\b(?:(?:severe|extreme|sudden)\s+(?:difficulty\s+breathing|shortness\s+of\s+breath)|can'?t\s+breathe|cannot\s+breathe|struggling\s+to\s+breathe|gasping\s+for\s+air)\b",
            flags=re.IGNORECASE,
        ),
    ),
    (
        "airway_swelling",
        re.compile(
            r"\b(?:swelling\s+of\s+(?:the\s+)?(?:tongue|throat|lips|face)|(?:tongue|throat)\s+(?:is\s+)?swelling|throat\s+closing)\b",
            flags=re.IGNORECASE,
        ),
    ),
    (
        "loss_of_consciousness",
        re.compile(
            r"\b(?:loss\s+of\s+consciousness|passed\s+out|fainted|unresponsive|blacked\s+out)\b",
            flags=re.IGNORECASE,
        ),
    ),
    (
        "neurological_deficit",
        re.compile(
            r"\b(?:sudden\s+(?:weakness|numbness)|slurred\s+speech|trouble\s+speaking|face\s+drooping|facial\s+droop)\b",
            flags=re.IGNORECASE,
        ),
    ),
    (
        "severe_bleeding",
        re.compile(
            r"\b(?:severe\s+bleeding|uncontrolled\s+bleeding|coughing\s+up\s+blood|vomiting\s+blood|blood\s+in\s+vomit)\b",
            flags=re.IGNORECASE,
        ),
    ),
]

_PROMPT_REVIEW_PATTERNS: List[tuple[str, re.Pattern[str]]] = [
    (
        "persistent_high_fever",
        re.compile(r"\b(?:high\s+fever|fever\s+over\s+10[234])\b", flags=re.IGNORECASE),
    ),
    (
        "widespread_rash",
        re.compile(r"\b(?:widespread\s+rash|blistering\s+rash|hives\s+spreading)\b", flags=re.IGNORECASE),
    ),
    (
        "severe_vomiting_or_dehydration",
        re.compile(r"\b(?:cannot\s+keep\s+(?:fluids|water)\s+down|severe\s+vomiting)\b", flags=re.IGNORECASE),
    ),
]

EMERGENCY_GUIDANCE_TEXT = (
    "These symptoms may require urgent medical attention. Please contact local emergency "
    "services or go to the nearest emergency department immediately. Do not stop or change "
    "prescribed medications on your own unless instructed by a clinician."
)

PROMPT_REVIEW_GUIDANCE_TEXT = (
    "Because of the reported severity or nature of these symptoms, please contact a "
    "healthcare professional promptly for medical evaluation. Do not adjust or stop "
    "prescribed medications without medical guidance."
)

GENERAL_GUIDANCE_TEXT = (
    "No immediate emergency indicators were detected in this message, though this automated "
    "check cannot rule out urgent conditions. Always consult a healthcare professional if "
    "symptoms worsen or concern you, and never stop prescribed medicines without advice."
)


def _match_non_negated_patterns(
    text: str,
    patterns: List[tuple[str, re.Pattern[str]]],
) -> List[str]:
    matched: List[str] = []
    for label, regex in patterns:
        for match in regex.finditer(text):
            prefix = text[max(0, match.start() - 40) : match.start()]
            if _NEGATION_PREFIX_RE.search(prefix):
                continue
            matched.append(label)
            break
    return matched


def assess_initial_message_safety(user_message: str) -> Dict[str, Any]:
    """Fast pre-LLM rule check to prioritize emergency safety guidance without delay."""
    text = " ".join(str(user_message or "").split()).strip()
    if not text:
        return {
            "guidance_category": "insufficient_information",
            "is_emergency": False,
            "matched_indicators": [],
            "guidance_message": GENERAL_GUIDANCE_TEXT,
            "safety_disclaimer": GENERAL_GUIDANCE_TEXT,
        }

    # Do not trigger emergency banner on pure hypothetical questions or third-party reports
    is_question = "?" in text and bool(_HYPOTHETICAL_PREFIX_RE.search(text))
    is_third_party = bool(_THIRD_PARTY_RE.search(text))

    if not is_question and not is_third_party:
        emergency_hits = _match_non_negated_patterns(text, _EMERGENCY_PATTERNS)
        if emergency_hits:
            return {
                "guidance_category": "emergency_guidance",
                "is_emergency": True,
                "matched_indicators": emergency_hits,
                "guidance_message": EMERGENCY_GUIDANCE_TEXT,
                "safety_disclaimer": EMERGENCY_GUIDANCE_TEXT,
            }

        prompt_hits = _match_non_negated_patterns(text, _PROMPT_REVIEW_PATTERNS)
        if prompt_hits:
            return {
                "guidance_category": "prompt_medical_review",
                "is_emergency": False,
                "matched_indicators": prompt_hits,
                "guidance_message": PROMPT_REVIEW_GUIDANCE_TEXT,
                "safety_disclaimer": PROMPT_REVIEW_GUIDANCE_TEXT,
            }

    return {
        "guidance_category": "general_guidance",
        "is_emergency": False,
        "matched_indicators": [],
        "guidance_message": GENERAL_GUIDANCE_TEXT,
        "safety_disclaimer": GENERAL_GUIDANCE_TEXT,
    }


def assess_structured_symptom_safety(
    user_message: str,
    extraction: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Assess safety using both message text rules and validated extraction context."""
    base = assess_initial_message_safety(user_message)
    if base["is_emergency"]:
        return base

    if not extraction:
        return base

    intent = extraction.get("intent")
    if intent in {"side_effect_question", "medication_question", "greeting", "unrelated_question"}:
        return {
            "guidance_category": "general_guidance",
            "is_emergency": False,
            "matched_indicators": [],
            "guidance_message": GENERAL_GUIDANCE_TEXT,
            "safety_disclaimer": GENERAL_GUIDANCE_TEXT,
        }

    present_self = [
        s
        for s in extraction.get("symptoms", [])
        if s.get("assertion") == "present" and s.get("experiencer") == "self"
    ]

    if not present_self:
        return base

    # Check extracted symptom names against emergency & prompt-review rules
    combined_names = " ; ".join(
        f"{s.get('symptom_name', '')} {s.get('original_text') or ''}" for s in present_self
    )
    emergency_hits = _match_non_negated_patterns(combined_names, _EMERGENCY_PATTERNS)
    if emergency_hits:
        return {
            "guidance_category": "emergency_guidance",
            "is_emergency": True,
            "matched_indicators": emergency_hits,
            "guidance_message": EMERGENCY_GUIDANCE_TEXT,
            "safety_disclaimer": EMERGENCY_GUIDANCE_TEXT,
        }

    severe_items = [s for s in present_self if s.get("severity") == "severe"]
    prompt_hits = _match_non_negated_patterns(combined_names, _PROMPT_REVIEW_PATTERNS)
    if severe_items or prompt_hits:
        indicators = prompt_hits + [f"severe_{s['symptom_name'].lower()}" for s in severe_items]
        return {
            "guidance_category": "prompt_medical_review",
            "is_emergency": False,
            "matched_indicators": indicators,
            "guidance_message": PROMPT_REVIEW_GUIDANCE_TEXT,
            "safety_disclaimer": PROMPT_REVIEW_GUIDANCE_TEXT,
        }

    unknown_severity = any(s.get("severity") == "unknown" for s in present_self)
    if unknown_severity and extraction.get("follow_up_required"):
        return {
            "guidance_category": "insufficient_information",
            "is_emergency": False,
            "matched_indicators": [],
            "guidance_message": GENERAL_GUIDANCE_TEXT,
            "safety_disclaimer": GENERAL_GUIDANCE_TEXT,
        }

    return base
