"""Atomic two-way WhatsApp reply synchronization with existing dose tracking."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from app.repositories.notification_repository import create_system_notification
from app.services.supabase_service import create_service_role_supabase_client
from app.services.twilio_service import normalize_e164_phone
from app.services.whatsapp_reply_parser import parse_whatsapp_reply

SUPPORTED_REPLY_INSTRUCTIONS = (
    "Reply with item numbers and Yes, No, or Skip (for example:\n"
    "1. Yes\n2. No\n3. Skip)\n"
    "Or reply ALL YES if all scheduled medicines were taken.\n"
    "Reply STOP to unsubscribe from WhatsApp reminders."
)


def _format_confirm_time(utc_dt: datetime, tz_name: str) -> str:
    try:
        tz = ZoneInfo(tz_name or "Asia/Kolkata")
    except Exception:
        tz = ZoneInfo("Asia/Kolkata")
    return utc_dt.astimezone(tz).strftime("%I:%M %p").lstrip("0")


def _record_incoming_message(
    client: Any,
    *,
    twilio_message_sid: str,
    user_id: Optional[str],
    reminder_id: Optional[str],
    status: str,
    error_code: Optional[str] = None,
) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    client.table("incoming_whatsapp_messages").upsert(
        {
            "user_id": user_id,
            "twilio_message_sid": twilio_message_sid,
            "reminder_id": reminder_id,
            "processing_status": status,
            "processed_at": now_iso if status in {"processed", "ignored", "failed"} else None,
            "error_code": error_code,
        },
        on_conflict="twilio_message_sid",
    ).execute()


def process_incoming_whatsapp_message(
    *,
    from_raw: str,
    body_raw: str,
    message_sid: str,
    now_utc: Optional[datetime] = None,
    client: Optional[Any] = None,
) -> Dict[str, Any]:
    """Process an authenticated Twilio WhatsApp webhook payload deterministically."""
    current_utc = now_utc or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)
    now_iso = current_utc.isoformat()

    worker_client = client or create_service_role_supabase_client()

    # 1. Idempotency check by Twilio MessageSid
    existing_msg = (
        worker_client.table("incoming_whatsapp_messages")
        .select("id, processing_status")
        .eq("twilio_message_sid", message_sid)
        .limit(1)
        .execute()
    )
    if getattr(existing_msg, "data", None):
        return {
            "status": "duplicate_ignored",
            "reply_text": "",
        }

    # 2. Identify verified user by normalized E.164 phone number
    try:
        e164_phone = normalize_e164_phone(from_raw)
    except Exception:
        _record_incoming_message(
            worker_client,
            twilio_message_sid=message_sid,
            user_id=None,
            reminder_id=None,
            status="ignored",
            error_code="INVALID_SENDER_PHONE",
        )
        return {"status": "ignored", "reply_text": ""}

    pref_resp = (
        worker_client.table("reminder_preferences")
        .select(
            "user_id, whatsapp_verified, whatsapp_consent, whatsapp_enabled, "
            "include_medicine_names, timezone"
        )
        .eq("whatsapp_phone_number", e164_phone)
        .eq("whatsapp_verified", True)
        .limit(1)
        .execute()
    )
    prefs_rows = getattr(pref_resp, "data", None) or []
    if not prefs_rows:
        _record_incoming_message(
            worker_client,
            twilio_message_sid=message_sid,
            user_id=None,
            reminder_id=None,
            status="ignored",
            error_code="UNVERIFIED_OR_UNKNOWN_PHONE",
        )
        return {
            "status": "unauthorized_phone",
            "reply_text": "This WhatsApp number is not verified with an active MedAware account.",
        }

    pref = prefs_rows[0]
    uid = str(pref["user_id"])
    tz_name = pref.get("timezone") or "Asia/Kolkata"

    parsed = parse_whatsapp_reply(body_raw)

    # 3. STOP opt-out handling
    if parsed["command"] == "stop":
        (
            worker_client.table("reminder_preferences")
            .update(
                {
                    "whatsapp_consent": False,
                    "whatsapp_enabled": False,
                    "consent_revoked_at": now_iso,
                }
            )
            .eq("user_id", uid)
            .execute()
        )
        _record_incoming_message(
            worker_client,
            twilio_message_sid=message_sid,
            user_id=uid,
            reminder_id=None,
            status="processed",
        )
        return {
            "status": "opted_out",
            "reply_text": (
                "You have been unsubscribed from MedAware WhatsApp medication reminders. "
                "Your medication schedules remain active on the website, and you can re-enable WhatsApp anytime in Settings."
            ),
        }

    # Require active consent for dose confirmations
    if not pref.get("whatsapp_consent") or not pref.get("whatsapp_enabled"):
        _record_incoming_message(
            worker_client,
            twilio_message_sid=message_sid,
            user_id=uid,
            reminder_id=None,
            status="ignored",
            error_code="CONSENT_INACTIVE",
        )
        return {
            "status": "consent_inactive",
            "reply_text": "WhatsApp reminders are currently paused or unsubscribed in your MedAware Settings.",
        }

    if parsed["command"] == "contradictory":
        _record_incoming_message(
            worker_client,
            twilio_message_sid=message_sid,
            user_id=uid,
            reminder_id=None,
            status="failed",
            error_code="CONTRADICTORY_REPLY",
        )
        return {
            "status": "clarification_required",
            "reply_text": f"Your reply looks contradictory, so no doses were updated.\n\n{SUPPORTED_REPLY_INSTRUCTIONS}",
        }

    if parsed["command"] == "unknown":
        _record_incoming_message(
            worker_client,
            twilio_message_sid=message_sid,
            user_id=uid,
            reminder_id=None,
            status="failed",
            error_code="UNKNOWN_REPLY_FORMAT",
        )
        return {
            "status": "unknown_format",
            "reply_text": f"Sorry, I could not understand that reply.\n\n{SUPPORTED_REPLY_INSTRUCTIONS}",
        }

    # 4. Resolve target reminder batch (explicit code OR single non-expired outstanding batch)
    batch_query = (
        worker_client.table("whatsapp_reminders")
        .select("id, user_id, reminder_code, scheduled_at, expires_at, delivery_status")
        .eq("user_id", uid)
        .gte("expires_at", now_iso)
    )
    if parsed["reminder_code"]:
        batch_query = batch_query.eq("reminder_code", parsed["reminder_code"])
    batches_resp = batch_query.order("scheduled_at", desc=True).limit(5).execute()
    candidate_batches = list(getattr(batches_resp, "data", None) or [])

    if not candidate_batches:
        _record_incoming_message(
            worker_client,
            twilio_message_sid=message_sid,
            user_id=uid,
            reminder_id=None,
            status="failed",
            error_code="REMINDER_NOT_FOUND_OR_EXPIRED",
        )
        return {
            "status": "reminder_not_found",
            "reply_text": "No active or unexpired medication reminder matched your reply. Please check or update your doses on MedAware.",
        }

    if not parsed["reminder_code"] and len(candidate_batches) > 1:
        # Filter to batches that still have pending items
        batches_with_pending = []
        for b in candidate_batches:
            items_check = (
                worker_client.table("whatsapp_reminder_items")
                .select("id")
                .eq("reminder_id", b["id"])
                .eq("response_status", "pending")
                .limit(1)
                .execute()
            )
            if getattr(items_check, "data", None):
                batches_with_pending.append(b)
        if len(batches_with_pending) == 1:
            candidate_batches = batches_with_pending
        else:
            codes = ", ".join(b["reminder_code"] for b in candidate_batches[:3])
            _record_incoming_message(
                worker_client,
                twilio_message_sid=message_sid,
                user_id=uid,
                reminder_id=None,
                status="failed",
                error_code="AMBIGUOUS_REMINDER_BATCH",
            )
            return {
                "status": "ambiguous_reminder",
                "reply_text": (
                    f"You have multiple recent reminders ({codes}). "
                    "Please reply with the reminder reference first (for example: R7K2 1. Yes)."
                ),
            }

    batch = candidate_batches[0]
    batch_id = str(batch["id"])
    reminder_code = batch["reminder_code"]

    items_resp = (
        worker_client.table("whatsapp_reminder_items")
        .select("id, reminder_id, dose_id, item_number, medicine_name_snapshot, response_status")
        .eq("reminder_id", batch_id)
        .eq("user_id", uid)
        .order("item_number", desc=False)
        .execute()
    )
    items = list(getattr(items_resp, "data", None) or [])
    items_by_num: Dict[int, Dict[str, Any]] = {int(i["item_number"]): i for i in items}

    # Build requested actions list
    if parsed["command"] == "all_yes":
        requested_actions = [
            {"item_number": num, "action": "yes"}
            for num in sorted(items_by_num.keys())
            if items_by_num[num]["response_status"] in {"pending", "not_taken_yet"}
        ]
        if not requested_actions:
            requested_actions = [
                {"item_number": num, "action": "yes"}
                for num in sorted(items_by_num.keys())
            ]
    else:
        requested_actions = parsed["actions"]

    # Validate ALL item numbers exist before applying any updates
    invalid_nums = [
        act["item_number"]
        for act in requested_actions
        if act["item_number"] not in items_by_num
    ]
    if invalid_nums:
        valid_range = f"1-{max(items_by_num.keys())}" if items_by_num else "none"
        _record_incoming_message(
            worker_client,
            twilio_message_sid=message_sid,
            user_id=uid,
            reminder_id=batch_id,
            status="failed",
            error_code="INVALID_ITEM_NUMBER",
        )
        return {
            "status": "invalid_item_number",
            "reply_text": f"Invalid medicine number(s): {', '.join(map(str, invalid_nums))}. Valid numbers for reminder {reminder_code} are {valid_range}.",
        }

    # Fetch corresponding dose_records owned by this user
    dose_ids = [str(items_by_num[a["item_number"]]["dose_id"]) for a in requested_actions]
    doses_resp = (
        worker_client.table("dose_records")
        .select("id, user_id, status, confirmed_at, confirmation_source")
        .eq("user_id", uid)
        .in_("id", dose_ids)
        .execute()
    )
    doses_by_id: Dict[str, Dict[str, Any]] = {
        str(d["id"]): d for d in (getattr(doses_resp, "data", None) or [])
    }

    summary_lines: List[str] = []
    remaining_nums: List[int] = []

    for act in requested_actions:
        num = act["item_number"]
        action = act["action"]
        item = items_by_num[num]
        dose_id = str(item["dose_id"])
        dose = doses_by_id.get(dose_id)
        med_label = (
            item["medicine_name_snapshot"]
            if pref.get("include_medicine_names", True)
            else f"Medicine {num}"
        )

        if not dose or dose.get("status") == "cancelled":
            summary_lines.append(f"{med_label} - Cancelled / unavailable")
            continue

        cur_status = dose.get("status")
        # Never overwrite an already finalized taken/skipped record with duplicate/conflicting reply
        if cur_status in {"taken", "skipped"}:
            label = "Taken (already recorded)" if cur_status == "taken" else "Skipped (already recorded)"
            summary_lines.append(f"{med_label} - {label}")
            continue

        if action == "yes":
            # Eligible transitions: upcoming, pending, missed -> taken
            (
                worker_client.table("dose_records")
                .update(
                    {
                        "status": "taken",
                        "confirmed_at": now_iso,
                        "confirmation_source": "whatsapp",
                    }
                )
                .eq("id", dose_id)
                .eq("user_id", uid)
                .in_("status", ["upcoming", "pending", "missed"])
                .execute()
            )
            (
                worker_client.table("whatsapp_reminder_items")
                .update({"response_status": "taken", "responded_at": now_iso})
                .eq("id", item["id"])
                .execute()
            )
            summary_lines.append(f"{med_label} - Taken")
        elif action == "skip":
            (
                worker_client.table("dose_records")
                .update(
                    {
                        "status": "skipped",
                        "skip_reason": "Confirmed skipped via WhatsApp",
                        "confirmed_at": now_iso,
                        "confirmation_source": "whatsapp",
                    }
                )
                .eq("id", dose_id)
                .eq("user_id", uid)
                .in_("status", ["upcoming", "pending", "missed"])
                .execute()
            )
            (
                worker_client.table("whatsapp_reminder_items")
                .update({"response_status": "skipped", "responded_at": now_iso})
                .eq("id", item["id"])
                .execute()
            )
            summary_lines.append(f"{med_label} - Skipped")
        elif action == "no":
            # "No" records not_taken_yet without marking missed/skipped prematurely
            (
                worker_client.table("whatsapp_reminder_items")
                .update({"response_status": "not_taken_yet", "responded_at": now_iso})
                .eq("id", item["id"])
                .execute()
            )
            summary_lines.append(f"{med_label} - Not taken yet")
            remaining_nums.append(num)

    _record_incoming_message(
        worker_client,
        twilio_message_sid=message_sid,
        user_id=uid,
        reminder_id=batch_id,
        status="processed",
    )

    create_system_notification(
        worker_client,
        user_id=uid,
        title="Dose Confirmation via WhatsApp",
        message="Your medication history was updated from your WhatsApp reply.",
        notification_type="medication_confirmation",
        related_entity_type="whatsapp_reminder",
        related_entity_id=batch_id,
        action_url="/dashboard",
        idempotency_key=f"wa_confirm:{batch_id}:{message_sid}",
    )

    confirm_time_str = _format_confirm_time(current_utc, tz_name)
    reply_parts = [
        "Your medication history has been updated.",
        "",
        "\n".join(summary_lines),
        "",
        f"Confirmation time: {confirm_time_str}",
    ]
    if remaining_nums:
        follow_hint = " ".join(f"{n}. Yes" for n in remaining_nums)
        reply_parts.append(f"\nReply {reminder_code} {follow_hint} when the remaining medicine(s) are taken.")

    return {
        "status": "processed",
        "reminder_id": batch_id,
        "reply_text": "\n".join(reply_parts),
    }


def process_whatsapp_delivery_status(
    *,
    message_sid: str,
    message_status: str,
    error_code: Optional[str] = None,
    client: Optional[Any] = None,
) -> Dict[str, Any]:
    """Update reminder batch & job delivery status from Twilio delivery callbacks.

    Delivery/read status is kept strictly separate from medication adherence status.
    """
    norm_status = str(message_status or "").strip().lower()
    allowed = {"queued", "sent", "delivered", "read", "failed", "undelivered"}
    if norm_status not in allowed or not message_sid:
        return {"updated": False}

    worker_client = client or create_service_role_supabase_client()
    batch_resp = (
        worker_client.table("whatsapp_reminders")
        .select("id, user_id")
        .eq("twilio_message_sid", message_sid)
        .limit(1)
        .execute()
    )
    batches = getattr(batch_resp, "data", None) or []
    if not batches:
        return {"updated": False}

    batch = batches[0]
    batch_id = str(batch["id"])
    uid = str(batch["user_id"])

    (
        worker_client.table("whatsapp_reminders")
        .update({"delivery_status": norm_status})
        .eq("id", batch_id)
        .execute()
    )
    job_updates: Dict[str, Any] = {"delivery_status": norm_status}
    if error_code:
        job_updates["last_error_code"] = str(error_code)[:64]
    (
        worker_client.table("reminder_jobs")
        .update(job_updates)
        .eq("reminder_batch_id", batch_id)
        .execute()
    )

    if norm_status in {"failed", "undelivered"}:
        create_system_notification(
            worker_client,
            user_id=uid,
            title="WhatsApp Delivery Issue",
            message=(
                f"Twilio reported status '{norm_status}' for a medication reminder. "
                "Website notifications remain available."
            ),
            notification_type="whatsapp_failure",
            related_entity_type="whatsapp_reminder",
            related_entity_id=batch_id,
            action_url="/settings",
            idempotency_key=f"wa_status_fail:{batch_id}:{norm_status}",
        )

    return {"updated": True, "delivery_status": norm_status}
