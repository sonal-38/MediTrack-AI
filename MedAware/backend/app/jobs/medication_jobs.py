"""APScheduler background jobs for medication dose statuses and rolling generation.

Run ONLY from the dedicated worker entry point (backend/worker.py), never inside
Flask create_app() or Gunicorn web worker processes.
"""

from datetime import datetime, timedelta, timezone
import logging
from typing import Any, Dict, Optional

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.schedulers.blocking import BlockingScheduler
from flask import Flask

from app.repositories.notification_repository import create_system_notification
from app.repositories.schedule_repository import serialize_schedule_row
from app.services.dose_generation_service import (
    DEFAULT_ROLLING_WINDOW_DAYS,
    generate_doses_for_schedule,
    resolve_timezone,
)
from app.services.reminder_dispatch_service import dispatch_due_medication_reminders
from app.services.supabase_service import create_service_role_supabase_client

logger = logging.getLogger(__name__)

DEFAULT_GRACE_PERIOD_MINUTES = 120


def _ensure_utc(now_utc: Optional[datetime]) -> datetime:
    current = now_utc or datetime.now(timezone.utc)
    if current.tzinfo is None:
        return current.replace(tzinfo=timezone.utc)
    return current.astimezone(timezone.utc)


def reconcile_all_overdue_statuses(
    app: Optional[Flask] = None,
    *,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
    client: Optional[Any] = None,
) -> Dict[str, int]:
    """Idempotently transition due upcoming->pending and expired pending->missed doses."""
    current_utc = _ensure_utc(now_utc)
    now_iso = current_utc.isoformat()
    missed_cutoff_iso = (
        current_utc - timedelta(minutes=max(1, int(grace_period_minutes)))
    ).isoformat()

    def _execute() -> Dict[str, int]:
        worker_client = client or create_service_role_supabase_client()
        pending_resp = (
            worker_client.table("dose_records")
            .update({"status": "pending"})
            .eq("status", "upcoming")
            .lte("scheduled_at", now_iso)
            .execute()
        )
        missed_resp = (
            worker_client.table("dose_records")
            .update({"status": "missed"})
            .eq("status", "pending")
            .lte("scheduled_at", missed_cutoff_iso)
            .execute()
        )
        pending_rows = getattr(pending_resp, "data", None) or []
        missed_rows = getattr(missed_resp, "data", None) or []
        for row in missed_rows:
            uid = row.get("user_id")
            dose_id = row.get("id")
            if uid and dose_id:
                med_label = row.get("medicine_name_snapshot") or "Medication"
                create_system_notification(
                    worker_client,
                    user_id=str(uid),
                    title="Unconfirmed Dose",
                    message=(
                        f"{med_label} was not confirmed within the grace window. "
                        "If you took it or skipped it, you can update the status in Today's Timeline."
                    ),
                    notification_type="missed_dose",
                    related_entity_type="dose_record",
                    related_entity_id=str(dose_id),
                    action_url="/dashboard",
                    idempotency_key=f"missed:{dose_id}",
                )
        return {
            "pending_updated": len(pending_rows),
            "missed_updated": len(missed_rows),
        }

    if app is not None:
        with app.app_context():
            return _execute()
    return _execute()


def extend_rolling_dose_windows(
    app: Optional[Flask] = None,
    *,
    now_utc: Optional[datetime] = None,
    rolling_days: int = DEFAULT_ROLLING_WINDOW_DAYS,
    client: Optional[Any] = None,
) -> Dict[str, int]:
    """Extend rolling dose generation windows and mark expired fixed schedules completed."""
    current_utc = _ensure_utc(now_utc)

    def _execute() -> Dict[str, int]:
        worker_client = client or create_service_role_supabase_client()
        resp = (
            worker_client.table("medication_schedules")
            .select(
                "id, user_id, medicine_id, start_date, end_date, selected_days, "
                "timezone, status, reminder_enabled, created_at, updated_at, "
                "schedule_times(id, user_id, schedule_id, medication_time, "
                "prescribed_dosage, food_instruction, notes), "
                "medicines(id, medicine_name, strength, medicine_form)"
            )
            .eq("status", "active")
            .execute()
        )
        schedules = getattr(resp, "data", None) or []
        processed = 0
        generated_total = 0
        completed_total = 0

        for row in schedules:
            processed += 1
            serialized = serialize_schedule_row(row)
            end_date_str = serialized.get("end_date")
            tz_info = resolve_timezone(serialized.get("timezone"))
            local_today = current_utc.astimezone(tz_info).date()

            if end_date_str:
                try:
                    end_date_val = datetime.strptime(
                        str(end_date_str)[:10], "%Y-%m-%d"
                    ).date()
                except ValueError:
                    end_date_val = None
                if end_date_val is not None and local_today > end_date_val:
                    worker_client.table("medication_schedules").update(
                        {"status": "completed"}
                    ).eq("id", row["id"]).eq("status", "active").execute()
                    completed_total += 1
                    continue

            med_raw = row.get("medicines")
            med_snapshot = med_raw[0] if isinstance(med_raw, list) and med_raw else (
                med_raw if isinstance(med_raw, dict) else {}
            )
            created_doses = generate_doses_for_schedule(
                user_context={"user_id": row["user_id"], "access_token": "worker"},
                schedule=serialized,
                medicine_snapshot=med_snapshot,
                now_utc=current_utc,
                rolling_days=rolling_days,
                supabase_client=worker_client,
            )
            generated_total += len(created_doses)

        return {
            "schedules_processed": processed,
            "doses_generated": generated_total,
            "schedules_completed": completed_total,
        }

    if app is not None:
        with app.app_context():
            return _execute()
    return _execute()


def run_status_reconciliation_job(app: Flask) -> None:
    """APScheduler job wrapper for periodic dose status reconciliation."""
    try:
        counts = reconcile_all_overdue_statuses(app)
        logger.info(
            "Dose reconciliation complete: pending=%s missed=%s",
            counts["pending_updated"],
            counts["missed_updated"],
        )
    except Exception:
        logger.exception("Dose reconciliation job failed")


def run_rolling_generation_job(app: Flask) -> None:
    """APScheduler job wrapper for rolling dose window extension."""
    try:
        counts = extend_rolling_dose_windows(app)
        logger.info(
            "Rolling dose generation complete: schedules=%s doses=%s completed=%s",
            counts["schedules_processed"],
            counts["doses_generated"],
            counts["schedules_completed"],
        )
    except Exception:
        logger.exception("Rolling dose generation job failed")


def run_reminder_dispatch_job(app: Flask) -> None:
    """APScheduler job wrapper for grouped website and WhatsApp medication reminders."""
    try:
        counts = dispatch_due_medication_reminders(app)
        logger.info(
            "Reminder dispatch complete: batches=%s whatsapp=%s website=%s failed=%s",
            counts["batches_created"],
            counts["whatsapp_sent"],
            counts["website_notified"],
            counts["failed"],
        )
    except Exception:
        logger.exception("Reminder dispatch job failed")


def create_medication_scheduler(
    app: Flask,
    *,
    blocking: bool = True,
    status_interval_seconds: int = 60,
    generation_interval_minutes: int = 60,
    reminder_interval_seconds: Optional[int] = None,
):
    """Build a restart-safe APScheduler instance without starting it inside web workers."""
    scheduler_cls = BlockingScheduler if blocking else BackgroundScheduler
    scheduler = scheduler_cls(timezone="UTC")
    effective_reminder_interval = int(
        reminder_interval_seconds
        or app.config.get("REMINDER_CHECK_INTERVAL_SECONDS")
        or 60
    )
    scheduler.add_job(
        run_status_reconciliation_job,
        trigger="interval",
        seconds=max(15, int(status_interval_seconds)),
        args=[app],
        id="reconcile_medication_dose_statuses",
        replace_existing=True,
        coalesce=True,
        max_instances=1,
    )
    scheduler.add_job(
        run_reminder_dispatch_job,
        trigger="interval",
        seconds=max(15, effective_reminder_interval),
        args=[app],
        id="dispatch_medication_reminders",
        replace_existing=True,
        coalesce=True,
        max_instances=1,
    )
    scheduler.add_job(
        run_rolling_generation_job,
        trigger="interval",
        minutes=max(5, int(generation_interval_minutes)),
        args=[app],
        id="extend_rolling_medication_doses",
        replace_existing=True,
        coalesce=True,
        max_instances=1,
    )
    return scheduler
