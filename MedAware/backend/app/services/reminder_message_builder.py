"""Grouped WhatsApp medication reminder message & template builder."""

import secrets
from typing import Any, Dict, List

_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def generate_reminder_code(length: int = 4) -> str:
    """Generate a short, unambiguous reminder reference code (e.g., R7K2)."""
    return "".join(secrets.choice(_CODE_ALPHABET) for _ in range(length))


def build_grouped_whatsapp_reminder_text(
    *,
    scheduled_time_label: str,
    reminder_code: str,
    items: List[Dict[str, Any]],
    include_medicine_names: bool = False,
) -> str:
    """Build a grouped WhatsApp reminder body respecting user privacy preferences.

    Never includes full clinical history, images, or unconsented medicine names.
    """
    if not include_medicine_names:
        count = len(items)
        noun = "medicine" if count == 1 else "medicines"
        return (
            "MedAware - Medication Reminder\n\n"
            f"You have {count} {noun} scheduled for {scheduled_time_label}.\n"
            "Open MedAware to view details, or reply:\n\n"
            "Reply ALL YES if all scheduled medicines have been taken.\n"
            "Or reply by item number (e.g., 1. Yes, 2. Skip).\n\n"
            f"Reminder reference: {reminder_code}"
        )

    med_lines = [
        f"{item['item_number']}. {item['medicine_name_snapshot']}"
        for item in items
    ]
    sample_replies = []
    for item in items:
        sample_replies.append(f"{item['item_number']}. Yes")

    return (
        "MedAware - Medication Reminder\n\n"
        f"Your medicines scheduled for {scheduled_time_label}:\n\n"
        + "\n".join(med_lines)
        + "\n\nReply with:\n"
        + "\n".join(sample_replies)
        + "\n\nYes = Taken\n"
        "No = Not taken yet\n"
        "Skip = Skipped\n\n"
        "Reply ALL YES if all listed medicines have been taken.\n\n"
        f"Reminder reference: {reminder_code}"
    )


def build_whatsapp_template_variables(
    *,
    scheduled_time_label: str,
    reminder_code: str,
    items: List[Dict[str, Any]],
    include_medicine_names: bool = False,
) -> Dict[str, str]:
    """Build Twilio Content Template variables for out-of-window template delivery."""
    if include_medicine_names:
        summary = ", ".join(
            f"{item['item_number']}. {item['medicine_name_snapshot']}" for item in items
        )
    else:
        count = len(items)
        summary = f"{count} scheduled medicine(s)"
    return {
        "1": scheduled_time_label,
        "2": summary[:400],
        "3": reminder_code,
    }
