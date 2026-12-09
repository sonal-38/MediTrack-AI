"""Reliable grouped medication reminder dispatcher for APScheduler worker."""

from datetime import datetime, timedelta, timezone
import logging
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from flask import Flask

from app.middleware.error_handler import (
    BadRequestException,
    ServiceUnavailableException,
    TooManyRequestsException,
)
from app.repositories.notification_repository import create_system_notification
from app.services.reminder_message_builder import (
    build_grouped_whatsapp_reminder_text,
    build_whatsapp_template_variables,
    generate_reminder_code,
)
from app.services.supabase_service import create_service_role_supabase_client
from app.services.twilio_service import get_twilio_settings, send_whatsapp_message

logger = logging.getLogger(__name__)

DEFAULT_LEAD_MINUTES = 15
DEFAULT_GRACE_MINUTES = 60
BATCH_EXPIRY_HOURS = 12
LEASE_DURATION_SECONDS = 90


def _ensure_utc(now_utc: Optional[datetime]) -> datetime:
    current = now_utc or datetime.now(timezone.utc)
    if current.tzinfo is None:
        return current.replace(tzinfo=timezone.utc)
    return current.astimezone(timezone.utc)


def _parse_utc(raw: str) -> datetime:
    dt = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _format_local_time_label(utc_dt: datetime, tz_name: str) -> str:
    try:
        tz = ZoneInfo(tz_name or "Asia/Kolkata")
    except Exception:
        tz = ZoneInfo("Asia/Kolkata")
    local_dt = utc_dt.astimezone(tz)
    return local_dt.strftime("%I:%M %p").lstrip("0")


def _build_medicine_label(dose: Dict[str, Any]) -> str:
    med = dose.get("medicines") or {}
    name = (
        dose.get("medicine_name_snapshot")
        or med.get("medicine_name")
        or "Scheduled Medicine"
    )
    strength = dose.get("strength_snapshot") or med.get("strength") or ""
    return f"{name} {strength}".strip()


def dispatch_due_medication_reminders(
    app: Optional[Flask] = None,
    *,
    now_utc: Optional[datetime] = None,
    client: Optional[Any] = None,
) -> Dict[str, int]:
    """Group due eligible doses by (user, scheduled_at) and dispatch website & WhatsApp reminders."""
    current_utc = _ensure_utc(now_utc)

    def _execute() -> Dict[str, int]:
        worker_client = client or create_service_role_supabase_client()
        twilio_cfg = get_twilio_settings()

        # Look ahead up to 180 minutes (max lead time) and back up to 180 minutes
        window_start = (current_utc - timedelta(minutes=180)).isoformat()
        window_end = (current_utc + timedelta(minutes=180)).isoformat()

        doses_resp = (
            worker_client.table("dose_records")
            .select(
                "id, user_id, medicine_id, schedule_id, scheduled_at, status, "
                "medicine_name_snapshot, strength_snapshot, "
                "medicines(id, medicine_name, strength), "
                "medication_schedules(id, status, reminder_enabled, timezone)"
            )
            .in_("status", ["upcoming", "pending"])
            .gte("scheduled_at", window_start)
            .lte("scheduled_at", window_end)
            .order("scheduled_at", desc=False)
            .execute()
        )
        candidate_doses = list(getattr(doses_resp, "data", None) or [])
        if not candidate_doses:
            return {"batches_created": 0, "whatsapp_sent": 0, "website_notified": 0, "failed": 0}

        # Fetch preferences for involved users
        user_ids = sorted({str(d["user_id"]) for d in candidate_doses})
        prefs_resp = (
            worker_client.table("reminder_preferences")
            .select(
                "user_id, website_enabled, website_notifications_enabled, "
                "whatsapp_enabled, whatsapp_verified, whatsapp_consent, "
                "whatsapp_phone_number, include_medicine_names, "
                "reminder_lead_minutes, missed_dose_grace_minutes, timezone"
            )
            .in_("user_id", user_ids)
            .execute()
        )
        prefs_by_user: Dict[str, Dict[str, Any]] = {
            str(p["user_id"]): p for p in (getattr(prefs_resp, "data", None) or [])
        }

        # Filter eligible doses and group by (user_id, scheduled_at_iso)
        grouped: Dict[tuple[str, str], List[Dict[str, Any]]] = {}
        for dose in candidate_doses:
            sched = dose.get("medication_schedules") or {}
            if sched and (sched.get("status") != "active" or not sched.get("reminder_enabled", True)):
                continue

            uid = str(dose["user_id"])
            pref = prefs_by_user.get(uid, {})
            lead_min = int(pref.get("reminder_lead_minutes") or DEFAULT_LEAD_MINUTES)
            grace_min = int(pref.get("missed_dose_grace_minutes") or DEFAULT_GRACE_MINUTES)
            sched_dt = _parse_utc(dose["scheduled_at"])

            earliest_due = sched_dt - timedelta(minutes=lead_min)
            latest_due = sched_dt + timedelta(minutes=grace_min)
            if not (earliest_due <= current_utc <= latest_due):
                continue

            slot_key = sched_dt.isoformat()
            grouped.setdefault((uid, slot_key), []).append(dose)

        stats = {"batches_created": 0, "whatsapp_sent": 0, "website_notified": 0, "failed": 0}

        for (uid, slot_iso), doses in grouped.items():
            pref = prefs_by_user.get(uid, {})
            sched_dt = _parse_utc(slot_iso)
            tz_name = (
                pref.get("timezone")
                or (doses[0].get("medication_schedules") or {}).get("timezone")
                or "Asia/Kolkata"
            )
            time_label = _format_local_time_label(sched_dt, tz_name)

            # 1. Website notification (always independent of WhatsApp)
            website_enabled = pref.get("website_notifications_enabled", pref.get("website_enabled", True))
            if website_enabled:
                notif_title = f"Medication Reminder ({time_label})"
                notif_body = (
                    f"You have {len(doses)} scheduled medication(s) for {time_label}. "
                    "Open Today's Medication Timeline to confirm your doses."
                )
                created_notif = create_system_notification(
                    worker_client,
                    user_id=uid,
                    title=notif_title,
                    message=notif_body,
                    notification_type="reminder",
                    action_url="/dashboard",
                    idempotency_key=f"due:{uid}:{slot_iso}",
                )
                if created_notif:
                    stats["website_notified"] += 1

            # 2. WhatsApp grouped reminder (only for verified, consenting users)
            wa_ready = (
                twilio_cfg["enabled"]
                and bool(pref.get("whatsapp_enabled"))
                and bool(pref.get("whatsapp_verified"))
                and bool(pref.get("whatsapp_consent"))
                and bool(pref.get("whatsapp_phone_number"))
            )
            if not wa_ready:
                continue

            recipient_phone = str(pref["whatsapp_phone_number"])
            include_names = bool(pref.get("include_medicine_names", False))

            # Check existing batch for (user_id, scheduled_at) to prevent duplicate sends
            existing_batch_resp = (
                worker_client.table("whatsapp_reminders")
                .select("id, reminder_code, delivery_status, twilio_message_sid")
                .eq("user_id", uid)
                .eq("scheduled_at", slot_iso)
                .limit(1)
                .execute()
            )
            existing_batches = getattr(existing_batch_resp, "data", None) or []
            if existing_batches:
                continue

            reminder_code = generate_reminder_code(4)
            expires_at_iso = (sched_dt + timedelta(hours=BATCH_EXPIRY_HOURS)).isoformat()

            batch_resp = (
                worker_client.table("whatsapp_reminders")
                .insert(
                    {
                        "user_id": uid,
                        "scheduled_at": slot_iso,
                        "reminder_code": reminder_code,
                        "recipient_phone": recipient_phone,
                        "delivery_status": "pending",
                        "expires_at": expires_at_iso,
                    }
                )
                .execute()
            )
            batch_rows = getattr(batch_resp, "data", None) or []
            if not batch_rows:
                continue
            batch = batch_rows[0]
            batch_id = str(batch["id"])
            stats["batches_created"] += 1

            # Create permanent numbered items BEFORE sending
            item_rows: List[Dict[str, Any]] = []
            for idx, dose in enumerate(sorted(doses, key=lambda d: str(d["id"])), start=1):
                item_rows.append(
                    {
                        "reminder_id": batch_id,
                        "user_id": uid,
                        "dose_id": str(dose["id"]),
                        "item_number": idx,
                        "medicine_name_snapshot": _build_medicine_label(dose),
                        "response_status": "pending",
                    }
                )
            worker_client.table("whatsapp_reminder_items").insert(item_rows).execute()

            # Create persistent reminder_jobs rows with idempotency keys & lease
            lease_iso = (current_utc + timedelta(seconds=LEASE_DURATION_SECONDS)).isoformat()
            for dose in doses:
                idem_key = f"wa:{dose['id']}:{slot_iso}"
                worker_client.table("reminder_jobs").insert(
                    {
                        "user_id": uid,
                        "dose_record_id": str(dose["id"]),
                        "reminder_batch_id": batch_id,
                        "delivery_channel": "whatsapp",
                        "scheduled_at": slot_iso,
                        "delivery_status": "processing",
                        "attempt_count": 1,
                        "idempotency_key": idem_key,
                        "lease_expires_at": lease_iso,
                    }
                ).execute()

            body_text = build_grouped_whatsapp_reminder_text(
                scheduled_time_label=time_label,
                reminder_code=reminder_code,
                items=item_rows,
                include_medicine_names=include_names,
            )

            template_sid = twilio_cfg.get("reminder_template_sid") or None
            template_vars = (
                build_whatsapp_template_variables(
                    scheduled_time_label=time_label,
                    reminder_code=reminder_code,
                    items=item_rows,
                    include_medicine_names=include_names,
                )
                if template_sid
                else None
            )

            try:
                # Prefer free-form in sandbox mode; use template if configured and not sandbox
                use_template = bool(template_sid) and not twilio_cfg.get("sandbox_mode", True)
                send_res = send_whatsapp_message(
                    recipient_phone,
                    body=None if use_template else body_text,
                    content_sid=template_sid if use_template else None,
                    content_variables=template_vars if use_template else None,
                )
                sid = send_res.get("message_sid")
                prov_status = send_res.get("status") or "queued"
                # Never mark delivered merely because Twilio accepted submission
                batch_status = prov_status if prov_status in {"queued", "sent"} else "queued"
                (
                    worker_client.table("whatsapp_reminders")
                    .update(
                        {
                            "twilio_message_sid": sid,
                            "delivery_status": batch_status,
                            "sent_at": current_utc.isoformat(),
                        }
                    )
                    .eq("id", batch_id)
                    .execute()
                )
                (
                    worker_client.table("reminder_jobs")
                    .update(
                        {
                            "delivery_status": "submitted",
                            "provider_message_id": sid,
                            "lease_expires_at": None,
                        }
                    )
                    .eq("reminder_batch_id", batch_id)
                    .execute()
                )
                stats["whatsapp_sent"] += 1
            except (ServiceUnavailableException, TooManyRequestsException, BadRequestException) as exc:
                stats["failed"] += 1
                is_permanent = isinstance(exc, BadRequestException)
                err_code = getattr(exc, "code", "TWILIO_ERROR")
                next_retry_iso = (
                    None
                    if is_permanent
                    else (current_utc + timedelta(seconds=60)).isoformat()
                )
                (
                    worker_client.table("whatsapp_reminders")
                    .update({"delivery_status": "failed"})
                    .eq("id", batch_id)
                    .execute()
                )
                (
                    worker_client.table("reminder_jobs")
                    .update(
                        {
                            "delivery_status": "failed",
                            "last_error_code": err_code,
                            "next_retry_at": next_retry_iso,
                            "lease_expires_at": None,
                        }
                    )
                    .eq("reminder_batch_id", batch_id)
                    .execute()
                )
                # Retain website notification + alert user about WhatsApp delivery failure
                create_system_notification(
                    worker_client,
                    user_id=uid,
                    title="WhatsApp Reminder Failed",
                    message=(
                        f"We could not send your {time_label} WhatsApp reminder ({err_code}). "
                        "Your website notification remains active."
                    ),
                    notification_type="whatsapp_failure",
                    related_entity_type="whatsapp_reminder",
                    related_entity_id=batch_id,
                    action_url="/settings",
                    idempotency_key=f"wa_fail:{batch_id}",
                )

        return stats

    if app is not None:
        with app.app_context():
            return _execute()
    return _execute()


def cancel_future_reminder_jobs_for_schedule(
    worker_or_user_client: Any,
    *,
    user_id: str,
    schedule_id: str,
) -> int:
    """Cancel queued/pending reminder_jobs when a schedule is paused or cancelled."""
    try:
        doses_resp = (
            worker_or_user_client.table("dose_records")
            .select("id")
            .eq("user_id", user_id)
            .eq("schedule_id", schedule_id)
            .in_("status", ["upcoming", "pending", "cancelled"])
            .execute()
        )
        dose_ids = [str(r["id"]) for r in (getattr(doses_resp, "data", None) or [])]
        if not dose_ids:
            return 0
        upd = (
            worker_or_user_client.table("reminder_jobs")
            .update({"delivery_status": "cancelled"})
            .eq("user_id", user_id)
            .in_("dose_record_id", dose_ids)
            .in_("delivery_status", ["pending", "queued"])
            .execute()
        )
        return len(getattr(upd, "data", None) or [])
    except Exception:
        return 0
