"""Business logic service for daily medication dose tracking and corrections."""

from datetime import datetime, time, timezone
import math
from typing import Any, Dict, List, Optional
import uuid

from app.middleware.error_handler import (
    BadRequestException,
    ConflictException,
    NotFoundException,
)
from app.repositories.dose_repository import (
    get_dose_by_id,
    get_dose_history as repo_get_dose_history,
    get_doses_in_utc_range,
    get_upcoming_doses as repo_get_upcoming_doses,
    reconcile_due_doses_for_user,
    update_dose_record,
)
from app.schemas.dose_schema import DoseHistoryFilter, DoseStatusUpdate
from app.services.dose_generation_service import DEFAULT_TIMEZONE, resolve_timezone

DEFAULT_GRACE_PERIOD_MINUTES = 120


def validate_dose_uuid(dose_id: str) -> str:
    """Validate and normalize a dose UUID path parameter."""
    try:
        return str(uuid.UUID(str(dose_id).strip()))
    except (ValueError, AttributeError) as exc:
        raise BadRequestException(
            message="Invalid dose ID format; expected a valid UUID.",
            code="INVALID_DOSE_ID",
        ) from exc


def _parse_utc_dt(raw: Any) -> Optional[datetime]:
    if not raw:
        return None
    if isinstance(raw, datetime):
        dt = raw
    else:
        dt = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def serialize_dose_for_user(
    row: Dict[str, Any], tz_name: str = DEFAULT_TIMEZONE
) -> Dict[str, Any]:
    """Format a UTC dose record with user-timezone display date and time fields."""
    tz = resolve_timezone(tz_name)
    scheduled_utc = _parse_utc_dt(row.get("scheduled_at"))
    taken_utc = _parse_utc_dt(row.get("actual_taken_at"))

    sched_local = scheduled_utc.astimezone(tz) if scheduled_utc else None
    taken_local = taken_utc.astimezone(tz) if taken_utc else None

    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "medicine_id": row["medicine_id"],
        "schedule_id": row.get("schedule_id"),
        "schedule_time_id": row.get("schedule_time_id"),
        "medicine_name": row.get("medicine_name_snapshot") or row.get("medicine_name") or "Medicine",
        "strength": row.get("strength_snapshot") or row.get("strength"),
        "medicine_form": row.get("medicine_form_snapshot") or row.get("medicine_form"),
        "prescribed_dosage": row.get("prescribed_dosage_snapshot") or row.get("prescribed_dosage"),
        "food_instruction": row.get("food_instruction_snapshot") or row.get("food_instruction"),
        "scheduled_at": scheduled_utc.isoformat() if scheduled_utc else row.get("scheduled_at"),
        "scheduled_date_local": sched_local.date().isoformat() if sched_local else None,
        "scheduled_time_local": sched_local.strftime("%H:%M") if sched_local else None,
        "timezone": tz.key,
        "actual_taken_at": taken_utc.isoformat() if taken_utc else None,
        "actual_taken_date_local": taken_local.date().isoformat() if taken_local else None,
        "actual_taken_time_local": taken_local.strftime("%H:%M") if taken_local else None,
        "status": row.get("status", "upcoming"),
        "skip_reason": row.get("skip_reason"),
        "notes": row.get("notes"),
        "corrected_at": row.get("corrected_at"),
        "status_history": row.get("status_history") or [],
        "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"),
    }


def _append_audit_entry(
    existing_row: Dict[str, Any],
    *,
    to_status: str,
    changed_at_iso: str,
    reason: Optional[str] = None,
    notes: Optional[str] = None,
) -> List[Dict[str, Any]]:
    history = list(existing_row.get("status_history") or [])
    history.append(
        {
            "from_status": existing_row.get("status"),
            "to_status": to_status,
            "changed_at": changed_at_iso,
            "reason": reason,
            "notes": notes,
        }
    )
    return history


def get_today_doses(
    user_context: Dict[str, Any],
    *,
    tz_name: str = DEFAULT_TIMEZONE,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
) -> Dict[str, Any]:
    """Return today's non-cancelled doses in the user's timezone after status reconciliation."""
    current_utc = now_utc or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)

    reconcile_due_doses_for_user(
        user_context, now_utc=current_utc, grace_period_minutes=grace_period_minutes
    )

    tz = resolve_timezone(tz_name)
    today_local = current_utc.astimezone(tz).date()
    start_utc = datetime.combine(today_local, time.min, tzinfo=tz).astimezone(timezone.utc)
    end_utc = datetime.combine(today_local, time.max, tzinfo=tz).astimezone(timezone.utc)

    rows = get_doses_in_utc_range(
        user_context, start_utc.isoformat(), end_utc.isoformat(), include_cancelled=False
    )
    serialized = [serialize_dose_for_user(r, tz.key) for r in rows]

    return {
        "date": today_local.isoformat(),
        "timezone": tz.key,
        "grace_period_minutes": grace_period_minutes,
        "items": serialized,
        "summary": {
            "total": len(serialized),
            "taken": sum(1 for d in serialized if d["status"] == "taken"),
            "missed": sum(1 for d in serialized if d["status"] == "missed"),
            "skipped": sum(1 for d in serialized if d["status"] == "skipped"),
            "pending": sum(1 for d in serialized if d["status"] == "pending"),
            "upcoming": sum(1 for d in serialized if d["status"] == "upcoming"),
        },
    }


def get_upcoming_doses_list(
    user_context: Dict[str, Any],
    *,
    tz_name: str = DEFAULT_TIMEZONE,
    limit: int = 20,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
) -> Dict[str, Any]:
    """Return upcoming and currently pending doses sorted chronologically."""
    current_utc = now_utc or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)

    reconcile_due_doses_for_user(
        user_context, now_utc=current_utc, grace_period_minutes=grace_period_minutes
    )

    rows = repo_get_upcoming_doses(
        user_context, current_utc.astimezone(timezone.utc).isoformat(), limit=limit
    )
    items = [serialize_dose_for_user(r, tz_name) for r in rows]
    return {"items": items, "timezone": resolve_timezone(tz_name).key}


def get_dose_detail(
    user_context: Dict[str, Any], dose_id: str, tz_name: str = DEFAULT_TIMEZONE
) -> Dict[str, Any]:
    """Retrieve a single owned dose or raise 404."""
    valid_id = validate_dose_uuid(dose_id)
    row = get_dose_by_id(user_context, valid_id)
    if row is None:
        raise NotFoundException(
            message="Dose record was not found.",
            code="DOSE_NOT_FOUND",
        )
    return serialize_dose_for_user(row, tz_name)


def mark_dose_taken(
    user_context: Dict[str, Any],
    dose_id: str,
    payload: DoseStatusUpdate,
    *,
    tz_name: str = DEFAULT_TIMEZONE,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Record a dose as taken, preserving scheduled_at and preventing duplicate taken updates."""
    valid_id = validate_dose_uuid(dose_id)
    existing = get_dose_by_id(user_context, valid_id)
    if existing is None:
        raise NotFoundException(message="Dose record was not found.", code="DOSE_NOT_FOUND")

    current_status = existing.get("status")
    if current_status == "cancelled":
        raise ConflictException(
            message="Cancelled doses cannot be marked as taken.",
            code="DOSE_CANCELLED",
        )
    if current_status == "taken":
        raise ConflictException(
            message="This dose has already been marked as taken.",
            code="DOSE_ALREADY_TAKEN",
        )

    current_utc = now_utc or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)
    now_iso = current_utc.astimezone(timezone.utc).isoformat()

    taken_dt = payload.actual_taken_at or current_utc
    if taken_dt.tzinfo is None:
        taken_dt = taken_dt.replace(tzinfo=timezone.utc)
    taken_iso = taken_dt.astimezone(timezone.utc).isoformat()

    audit = _append_audit_entry(
        existing,
        to_status="taken",
        changed_at_iso=now_iso,
        reason="taken_confirmed" if current_status in {"upcoming", "pending"} else "corrected_to_taken",
        notes=payload.notes,
    )

    updates: Dict[str, Any] = {
        "status": "taken",
        "actual_taken_at": taken_iso,
        "skip_reason": None,
        "status_history": audit,
    }
    if payload.notes is not None:
        updates["notes"] = payload.notes
    if current_status in {"missed", "skipped"}:
        updates["corrected_at"] = now_iso

    updated = update_dose_record(
        user_context, valid_id, updates, expected_status=current_status
    )
    return serialize_dose_for_user(updated or existing, tz_name)


def mark_dose_skipped(
    user_context: Dict[str, Any],
    dose_id: str,
    payload: DoseStatusUpdate,
    *,
    tz_name: str = DEFAULT_TIMEZONE,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Record a dose as skipped with optional skip reason (never offers dosage-change advice)."""
    valid_id = validate_dose_uuid(dose_id)
    existing = get_dose_by_id(user_context, valid_id)
    if existing is None:
        raise NotFoundException(message="Dose record was not found.", code="DOSE_NOT_FOUND")

    current_status = existing.get("status")
    if current_status == "cancelled":
        raise ConflictException(
            message="Cancelled doses cannot be marked as skipped.",
            code="DOSE_CANCELLED",
        )
    if current_status == "skipped":
        raise ConflictException(
            message="This dose has already been marked as skipped.",
            code="DOSE_ALREADY_SKIPPED",
        )

    current_utc = now_utc or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)
    now_iso = current_utc.astimezone(timezone.utc).isoformat()

    audit = _append_audit_entry(
        existing,
        to_status="skipped",
        changed_at_iso=now_iso,
        reason=payload.skip_reason,
        notes=payload.notes,
    )

    updates: Dict[str, Any] = {
        "status": "skipped",
        "actual_taken_at": None,
        "skip_reason": payload.skip_reason,
        "status_history": audit,
    }
    if payload.notes is not None:
        updates["notes"] = payload.notes
    if current_status in {"taken", "missed"}:
        updates["corrected_at"] = now_iso

    updated = update_dose_record(
        user_context, valid_id, updates, expected_status=current_status
    )
    return serialize_dose_for_user(updated or existing, tz_name)


def correct_dose_status(
    user_context: Dict[str, Any],
    dose_id: str,
    payload: DoseStatusUpdate,
    *,
    tz_name: str = DEFAULT_TIMEZONE,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Correct a recorded dose status while preserving a full status audit trail."""
    if not payload.status:
        raise BadRequestException(
            message="Target status is required for dose correction.",
            code="STATUS_REQUIRED",
        )

    valid_id = validate_dose_uuid(dose_id)
    existing = get_dose_by_id(user_context, valid_id)
    if existing is None:
        raise NotFoundException(message="Dose record was not found.", code="DOSE_NOT_FOUND")

    current_status = existing.get("status")
    if current_status == "cancelled":
        raise ConflictException(
            message="Cancelled doses cannot be modified.",
            code="DOSE_CANCELLED",
        )

    current_utc = now_utc or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)
    now_iso = current_utc.astimezone(timezone.utc).isoformat()

    audit = _append_audit_entry(
        existing,
        to_status=payload.status,
        changed_at_iso=now_iso,
        reason=payload.correction_reason or payload.skip_reason or "manual_correction",
        notes=payload.notes,
    )

    updates: Dict[str, Any] = {
        "status": payload.status,
        "corrected_at": now_iso,
        "status_history": audit,
    }
    if payload.status == "taken":
        taken_dt = payload.actual_taken_at or current_utc
        if taken_dt.tzinfo is None:
            taken_dt = taken_dt.replace(tzinfo=timezone.utc)
        updates["actual_taken_at"] = taken_dt.astimezone(timezone.utc).isoformat()
        updates["skip_reason"] = None
    else:
        updates["actual_taken_at"] = None
        updates["skip_reason"] = payload.skip_reason if payload.status == "skipped" else None

    if payload.notes is not None:
        updates["notes"] = payload.notes

    updated = update_dose_record(
        user_context, valid_id, updates, expected_status=current_status
    )
    return serialize_dose_for_user(updated or existing, tz_name)


def list_dose_history(
    user_context: Dict[str, Any],
    filters: DoseHistoryFilter,
    *,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
) -> Dict[str, Any]:
    """Retrieve paginated historical dose records with user-timezone calendar bounds."""
    current_utc = now_utc or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)

    reconcile_due_doses_for_user(
        user_context, now_utc=current_utc, grace_period_minutes=grace_period_minutes
    )

    tz = resolve_timezone(filters.timezone)
    start_utc_iso = (
        datetime.combine(filters.start_date, time.min, tzinfo=tz)
        .astimezone(timezone.utc)
        .isoformat()
        if filters.start_date
        else None
    )
    end_utc_iso = (
        datetime.combine(filters.end_date, time.max, tzinfo=tz)
        .astimezone(timezone.utc)
        .isoformat()
        if filters.end_date
        else None
    )

    rows, total = repo_get_dose_history(
        user_context,
        filters,
        start_utc_iso=start_utc_iso,
        end_utc_iso=end_utc_iso,
    )
    total_pages = math.ceil(total / filters.limit) if total > 0 else 0
    return {
        "items": [serialize_dose_for_user(r, tz.key) for r in rows],
        "page": filters.page,
        "limit": filters.limit,
        "total": total,
        "total_pages": total_pages,
        "timezone": tz.key,
    }
