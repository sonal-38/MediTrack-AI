"""Business logic service for medication scheduling and lifecycle management."""

from datetime import date, datetime, timezone
import math
from typing import Any, Dict, Optional
import uuid

from app.middleware.error_handler import (
    BadRequestException,
    ConflictException,
    NotFoundException,
    ValidationFailedException,
)
from app.repositories.medicine_repository import get_medicine_by_id
from app.services.dose_generation_service import generate_doses_for_schedule
from app.repositories.schedule_repository import (
    cancel_future_unrecorded_doses,
    create_schedule_with_times,
    find_overlapping_schedules,
    get_schedule_by_id as repo_get_schedule_by_id,
    get_schedule_summary as repo_get_schedule_summary,
    get_schedules as repo_get_schedules,
    update_schedule_status,
    update_schedule_with_times,
)
from app.schemas.schedule_schema import (
    ScheduleCreate,
    ScheduleFilter,
    ScheduleUpdate,
    weekdays_to_db_codes,
)


def validate_schedule_uuid(schedule_id: str) -> str:
    """Validate and normalize a schedule UUID path parameter."""
    try:
        return str(uuid.UUID(str(schedule_id).strip()))
    except (ValueError, AttributeError) as exc:
        raise BadRequestException(
            message="Invalid schedule ID format; expected a valid UUID.",
            code="INVALID_SCHEDULE_ID",
        ) from exc


def create_schedule(
    user_context: Dict[str, Any],
    payload: ScheduleCreate,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Validate medicine ownership, check overlaps, create schedule, and generate initial doses."""
    _ = now_utc  # Hook used starting Step 10.5 dose generation
    medicine = get_medicine_by_id(user_context, payload.medicine_id)
    if medicine is None:
        raise NotFoundException(
            message="Medicine was not found.",
            code="MEDICINE_NOT_FOUND",
        )

    if str(medicine.get("status") or "").lower() == "archived":
        raise ConflictException(
            message="Cannot create a schedule for an archived medicine. Restore the medicine first.",
            code="ARCHIVED_MEDICINE_CANNOT_BE_SCHEDULED",
        )

    timing_strings = [t.medication_time for t in payload.timings]
    overlaps = find_overlapping_schedules(
        user_context=user_context,
        medicine_id=payload.medicine_id,
        start_date_iso=payload.start_date.isoformat(),
        end_date_iso=payload.end_date.isoformat() if payload.end_date else None,
        selected_days=payload.selected_days,
        timing_strings=timing_strings,
    )

    if overlaps and not payload.confirm_overlap:
        raise ConflictException(
            message=(
                "An active schedule already has overlapping timings for this medicine. "
                "Review the overlap or confirm with confirm_overlap=true."
            ),
            code="OVERLAPPING_SCHEDULE_CONFLICT",
            details=[{"overlapping_schedules": overlaps}],
        )

    schedule_data = {
        "medicine_id": payload.medicine_id,
        "start_date": payload.start_date.isoformat(),
        "end_date": payload.end_date.isoformat() if payload.end_date else None,
        "selected_days": weekdays_to_db_codes(payload.selected_days),
        "timezone": payload.timezone,
        "status": "active",
        "reminder_enabled": payload.reminder_enabled,
    }
    timings_data = [
        {
            "medication_time": t.medication_time,
            "prescribed_dosage": t.prescribed_dosage,
            "food_instruction": t.food_instruction,
            "notes": t.notes,
        }
        for t in payload.timings
    ]

    created = create_schedule_with_times(user_context, schedule_data, timings_data)
    generated = generate_doses_for_schedule(
        user_context=user_context,
        schedule=created,
        medicine_snapshot=medicine,
        now_utc=now_utc,
    )

    overlap_warning = None
    if overlaps:
        overlap_warning = {
            "has_overlap": True,
            "message": "Created alongside another active schedule with overlapping timings.",
            "overlapping_schedules": overlaps,
        }

    return {
        "schedule": created,
        "overlap_warning": overlap_warning,
        "generated_doses_count": len(generated),
    }


def get_schedules(user_context: Dict[str, Any], filters: ScheduleFilter) -> Dict[str, Any]:
    """Return paginated owned schedules with total count metadata."""
    items, total = repo_get_schedules(user_context, filters)
    total_pages = math.ceil(total / filters.limit) if total > 0 else 0
    return {
        "items": items,
        "page": filters.page,
        "limit": filters.limit,
        "total": total,
        "total_pages": total_pages,
    }


def get_schedule_by_id(user_context: Dict[str, Any], schedule_id: str) -> Dict[str, Any]:
    """Return an owned schedule by UUID or raise 404."""
    valid_id = validate_schedule_uuid(schedule_id)
    schedule = repo_get_schedule_by_id(user_context, valid_id)
    if schedule is None:
        raise NotFoundException(
            message="Medication schedule was not found.",
            code="SCHEDULE_NOT_FOUND",
        )
    return schedule


def update_schedule(
    user_context: Dict[str, Any],
    schedule_id: str,
    payload: ScheduleUpdate,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Update schedule settings/timings safely while validating merged date bounds."""
    _ = now_utc
    existing = get_schedule_by_id(user_context, schedule_id)
    if existing.get("status") == "cancelled":
        raise ConflictException(
            message="Cancelled schedules cannot be modified. Create a new schedule instead.",
            code="SCHEDULE_CANCELLED",
        )

    patch: Dict[str, Any] = {}
    if "start_date" in payload.model_fields_set and payload.start_date:
        patch["start_date"] = payload.start_date.isoformat()
    if "end_date" in payload.model_fields_set:
        patch["end_date"] = payload.end_date.isoformat() if payload.end_date else None
    if "selected_days" in payload.model_fields_set and payload.selected_days is not None:
        patch["selected_days"] = weekdays_to_db_codes(payload.selected_days)
    if "timezone" in payload.model_fields_set and payload.timezone is not None:
        patch["timezone"] = payload.timezone
    if "reminder_enabled" in payload.model_fields_set:
        patch["reminder_enabled"] = payload.reminder_enabled

    merged_start = date.fromisoformat(patch.get("start_date", existing["start_date"]))
    merged_end_raw = patch["end_date"] if "end_date" in patch else existing["end_date"]
    if merged_end_raw:
        merged_end = date.fromisoformat(merged_end_raw)
        if merged_end < merged_start:
            raise ValidationFailedException(
                message="Merged end_date cannot be earlier than start_date.",
                code="INVALID_DATE_RANGE",
                details=[{"field": "end_date", "message": "Merged end_date cannot be earlier than start_date."}],
            )

    new_timings = None
    if "timings" in payload.model_fields_set and payload.timings is not None:
        new_timings = [
            {
                "medication_time": t.medication_time,
                "prescribed_dosage": t.prescribed_dosage,
                "food_instruction": t.food_instruction,
                "notes": t.notes,
            }
            for t in payload.timings
        ]

    merged_days = (
        payload.selected_days
        if "selected_days" in payload.model_fields_set and payload.selected_days is not None
        else existing["selected_days"]
    )
    merged_timing_strings = (
        [t["medication_time"] for t in new_timings]
        if new_timings is not None
        else [t["medication_time"] for t in existing["timings"]]
    )

    overlaps = find_overlapping_schedules(
        user_context=user_context,
        medicine_id=existing["medicine_id"],
        start_date_iso=merged_start.isoformat(),
        end_date_iso=merged_end_raw,
        selected_days=merged_days,
        timing_strings=merged_timing_strings,
        exclude_schedule_id=existing["id"],
    )
    if overlaps and not payload.confirm_overlap:
        raise ConflictException(
            message="Updated timings overlap with another active schedule for this medicine.",
            code="OVERLAPPING_SCHEDULE_CONFLICT",
            details=[{"overlapping_schedules": overlaps}],
        )

    updated = update_schedule_with_times(
        user_context, existing["id"], patch, new_timings_data=new_timings
    )
    if updated is None:
        raise NotFoundException(
            message="Medication schedule was not found.",
            code="SCHEDULE_NOT_FOUND",
        )

    effective_now = now_utc or datetime.now(timezone.utc)
    cancelled_count = cancel_future_unrecorded_doses(
        user_context, existing["id"], now_utc=effective_now
    )
    generated_count = 0
    if updated.get("status") == "active":
        generated = generate_doses_for_schedule(
            user_context=user_context,
            schedule=updated,
            now_utc=effective_now,
        )
        generated_count = len(generated)

    return {
        "schedule": updated,
        "generated_doses_count": generated_count,
        "cancelled_future_doses_count": cancelled_count,
    }


def pause_schedule(
    user_context: Dict[str, Any],
    schedule_id: str,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Pause an active schedule, cancel future unrecorded doses, and preserve history."""
    existing = get_schedule_by_id(user_context, schedule_id)
    if existing["status"] == "cancelled":
        raise ConflictException(
            message="Cancelled schedules cannot be paused.",
            code="SCHEDULE_CANCELLED",
        )
    if existing["status"] == "paused":
        return {"schedule": existing, "cancelled_future_doses_count": 0}

    effective_now = now_utc or datetime.now(timezone.utc)
    updated = update_schedule_status(user_context, existing["id"], "paused")
    cancelled_count = cancel_future_unrecorded_doses(
        user_context, existing["id"], now_utc=effective_now
    )
    return {"schedule": updated, "cancelled_future_doses_count": cancelled_count}


def resume_schedule(
    user_context: Dict[str, Any],
    schedule_id: str,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Resume a paused schedule and generate future doses strictly from now onward."""
    existing = get_schedule_by_id(user_context, schedule_id)
    if existing["status"] == "cancelled":
        raise ConflictException(
            message="Cancelled schedules cannot be resumed.",
            code="SCHEDULE_CANCELLED",
        )
    if existing["status"] == "active":
        return {"schedule": existing, "generated_doses_count": 0}

    effective_now = now_utc or datetime.now(timezone.utc)
    updated = update_schedule_status(user_context, existing["id"], "active")
    generated = (
        generate_doses_for_schedule(
            user_context=user_context,
            schedule=updated,
            now_utc=effective_now,
        )
        if updated
        else []
    )
    return {"schedule": updated, "generated_doses_count": len(generated)}


def cancel_schedule(
    user_context: Dict[str, Any],
    schedule_id: str,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Idempotently cancel a schedule, cancel future unrecorded doses, and preserve history."""
    existing = get_schedule_by_id(user_context, schedule_id)
    if existing["status"] == "cancelled":
        return {"schedule": existing, "cancelled_future_doses_count": 0}

    effective_now = now_utc or datetime.now(timezone.utc)
    updated = update_schedule_status(user_context, existing["id"], "cancelled")
    cancelled_count = cancel_future_unrecorded_doses(
        user_context, existing["id"], now_utc=effective_now
    )
    return {"schedule": updated, "cancelled_future_doses_count": cancelled_count}


def get_schedule_summary(user_context: Dict[str, Any]) -> Dict[str, Any]:
    """Retrieve aggregate schedule statistics."""
    return repo_get_schedule_summary(user_context)
