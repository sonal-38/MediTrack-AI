"""Deterministic Python/regex parser for numbered WhatsApp medication replies (no LLM)."""

import re
from typing import Any, Dict, List, Optional

_REMINDER_CODE_PREFIX_RE = re.compile(r"^\s*([A-Z0-9]{4})\b[\s:,-]*", flags=re.IGNORECASE)
_STOP_RE = re.compile(r"^\s*(?:stop|unsubscribe|cancel\s+reminders?|opt\s*out)\s*$", flags=re.IGNORECASE)
_ALL_YES_RE = re.compile(r"^\s*all\s+yes\s*$", flags=re.IGNORECASE)

# Matches "1. Yes", "1) No", "1: Skip", "2 yes", etc.
_ITEM_ACTION_RE = re.compile(
    r"(?:^|[\s,;])(\d{1,2})\s*[.):-]?\s*(yes|y|taken|no|n|skip|skipped)\b",
    flags=re.IGNORECASE,
)

_ACTION_NORMALIZE = {
    "yes": "yes",
    "y": "yes",
    "taken": "yes",
    "no": "no",
    "n": "no",
    "skip": "skip",
    "skipped": "skip",
}


def parse_whatsapp_reply(raw_body: str) -> Dict[str, Any]:
    """Deterministically parse and validate an incoming WhatsApp medication reply.

    Rejects partial matches inside free-form sentences and contradictory actions.
    Returns one of commands: 'stop', 'all_yes', 'items', 'contradictory', 'unknown'.
    """
    text = " ".join(str(raw_body or "").split()).strip()
    if not text:
        return {
            "command": "unknown",
            "reminder_code": None,
            "actions": [],
            "reason": "empty_message",
        }

    if _STOP_RE.match(text):
        return {
            "command": "stop",
            "reminder_code": None,
            "actions": [],
            "reason": None,
        }

    reminder_code: Optional[str] = None
    remaining = text

    # Check if message begins with an alphanumeric reminder reference code (must contain >= 1 letter or length=4)
    code_match = _REMINDER_CODE_PREFIX_RE.match(remaining)
    if code_match:
        candidate = code_match.group(1).upper()
        # Avoid confusing pure words like "SKIP" or numbers
        if candidate not in {"SKIP"} and not candidate.isdigit() and any(c.isdigit() for c in candidate):
            reminder_code = candidate
            remaining = remaining[code_match.end() :].strip()
        elif candidate.isalpha() and len(candidate) == 4 and candidate not in {"SKIP", "STOP", "HELP"}:
            # Allow 4-letter codes only if followed by ALL YES or a numbered item
            rest = remaining[code_match.end() :].strip()
            if _ALL_YES_RE.match(rest) or _ITEM_ACTION_RE.match(rest):
                reminder_code = candidate
                remaining = rest

    if _ALL_YES_RE.match(remaining):
        return {
            "command": "all_yes",
            "reminder_code": reminder_code,
            "actions": [],
            "reason": None,
        }

    # Validate that the ENTIRE remaining text consists solely of valid numbered item pairs
    matches = list(_ITEM_ACTION_RE.finditer(remaining))
    if not matches:
        return {
            "command": "unknown",
            "reminder_code": reminder_code,
            "actions": [],
            "reason": "no_valid_items",
        }

    # Strip matched spans and ensure no unexpected words remain (e.g. "1 yes actually no")
    leftover = remaining
    for m in reversed(matches):
        leftover = leftover[: m.start()] + " " + leftover[m.end() :]
    leftover_clean = re.sub(r"[\s,;.-]+", "", leftover)
    if leftover_clean:
        # Check if leftover contains contradictory words like "no", "actually", etc.
        return {
            "command": "contradictory"
            if re.search(r"\b(?:no|yes|skip|actually|wait|cancel)\b", leftover, flags=re.IGNORECASE)
            else "unknown",
            "reminder_code": reminder_code,
            "actions": [],
            "reason": "unparsed_tokens",
        }

    actions_by_num: Dict[int, str] = {}
    for m in matches:
        item_num = int(m.group(1))
        raw_act = m.group(2).lower()
        norm_act = _ACTION_NORMALIZE[raw_act]
        if item_num in actions_by_num and actions_by_num[item_num] != norm_act:
            return {
                "command": "contradictory",
                "reminder_code": reminder_code,
                "actions": [],
                "reason": f"contradictory_action_for_item_{item_num}",
            }
        actions_by_num[item_num] = norm_act

    actions = [
        {"item_number": num, "action": act}
        for num, act in sorted(actions_by_num.items())
    ]
    return {
        "command": "items",
        "reminder_code": reminder_code,
        "actions": actions,
        "reason": None,
    }
