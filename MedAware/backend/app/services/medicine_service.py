"""Business logic service for authenticated Medicine Management workflows."""

import math
from typing import Any, Dict
import uuid

from app.middleware.error_handler import (
    BadRequestException,
    ConflictException,
    NotFoundException,
    ValidationFailedException,
)
from app.repositories.schedule_repository import list_active_medicine_schedule_ids
from app.services.schedule_service import cancel_schedule
from app.repositories.medicine_repository import (
    archive_medicine,
    create_medicine,
    delete_medicine,
    find_similar_active_medicines,
    get_medicine_by_id,
    get_medicine_summary,
    get_medicines,
    get_protected_dependencies,
    has_active_schedules,
    restore_medicine,
    update_medicine,
)
from app.schemas.medicine_schema import (
    MedicineCreate,
    MedicineFilter,
    MedicineUpdate,
)


def validate_medicine_uuid(medicine_id: str) -> str:
    """Validate and normalize a medicine UUID path parameter."""
    try:
        return str(uuid.UUID(str(medicine_id).strip()))
    except (ValueError, AttributeError) as exc:
        raise BadRequestException(
            message="Invalid medicine ID format; expected a valid UUID.",
            code="INVALID_MEDICINE_ID",
        ) from exc


def add_medicine(user_context: Dict[str, Any], payload: MedicineCreate) -> Dict[str, Any]:
    """Create a manual medicine record without blocking similar prescriptions."""
    similar = find_similar_active_medicines(user_context, payload.medicine_name)

    insert_data: Dict[str, Any] = {
        "medicine_name": payload.medicine_name,
        "generic_name": payload.generic_name,
        "strength": payload.strength,
        "medicine_form": payload.medicine_form,
        "prescribed_dosage": payload.prescribed_dosage,
        "prescribed_by": payload.prescribed_by,
        "purpose": payload.purpose,
        "start_date": payload.start_date.isoformat() if payload.start_date else None,
        "end_date": payload.end_date.isoformat() if payload.end_date else None,
        "instructions": payload.instructions,
        "source": "manual",
        "status": "active",
    }

    created = create_medicine(user_context, insert_data)

    duplicate_warning = None
    if similar:
        duplicate_warning = {
            "has_similar_medicines": True,
            "count": len(similar),
            "message": (
                f"You already have {len(similar)} existing medicine entry(ies) "
                f"named '{payload.medicine_name}'. Both prescriptions are preserved separately."
            ),
            "similar_items": similar,
        }

    return {
        "medicine": created,
        "duplicate_warning": duplicate_warning,
    }


def list_medicines(user_context: Dict[str, Any], filters: MedicineFilter) -> Dict[str, Any]:
    """Return paginated owned medicines with total count metadata."""
    items, total = get_medicines(user_context, filters)
    total_pages = math.ceil(total / filters.limit) if total > 0 else 0
    return {
        "items": items,
        "page": filters.page,
        "limit": filters.limit,
        "total": total,
        "total_pages": total_pages,
    }


def get_medicine_detail(user_context: Dict[str, Any], medicine_id: str) -> Dict[str, Any]:
    """Retrieve a single owned medicine by UUID or raise 404 without leaking existence."""
    valid_id = validate_medicine_uuid(medicine_id)
    record = get_medicine_by_id(user_context, valid_id)
    if record is None:
        raise NotFoundException(
            message="Medicine was not found.",
            code="MEDICINE_NOT_FOUND",
        )
    return record


def edit_medicine(
    user_context: Dict[str, Any],
    medicine_id: str,
    update_schema: MedicineUpdate,
) -> Dict[str, Any]:
    """Partially update an owned medicine while preserving source, ownership, and history."""
    existing = get_medicine_detail(user_context, medicine_id)

    try:
        patch = update_schema.build_patch_for_record(existing)
    except ValueError as exc:
        raise ValidationFailedException(
            message=str(exc),
            code="INVALID_DATE_RANGE",
            details=[{"field": "end_date", "message": str(exc)}],
        ) from exc

    updated = update_medicine(user_context, existing["id"], patch)
    if updated is None:
        raise NotFoundException(
            message="Medicine was not found.",
            code="MEDICINE_NOT_FOUND",
        )
    return updated


def archive_user_medicine(
    user_context: Dict[str, Any],
    medicine_id: str,
    confirm_stop_schedules: bool = False,
) -> Dict[str, Any]:
    """Idempotently archive an owned medicine, requiring confirmation if active schedules exist."""
    existing = get_medicine_detail(user_context, medicine_id)
    if existing.get("status") == "archived":
        return existing

    if has_active_schedules(user_context, existing["id"]):
        if not confirm_stop_schedules:
            raise ConflictException(
                message=(
                    "This medicine currently has active, upcoming, or paused schedules. "
                    "Confirm stopping active schedules (confirm_stop_schedules=true) before archiving."
                ),
                code="ACTIVE_SCHEDULES_EXIST",
                details=[{"recommendation": "confirm_stop_schedules"}],
            )
        for sched_id in list_active_medicine_schedule_ids(user_context, existing["id"]):
            cancel_schedule(user_context, sched_id)

    archived = archive_medicine(user_context, existing["id"])
    if archived is None:
        raise NotFoundException(
            message="Medicine was not found.",
            code="MEDICINE_NOT_FOUND",
        )
    return archived


def restore_user_medicine(user_context: Dict[str, Any], medicine_id: str) -> Dict[str, Any]:
    """Idempotently restore an archived medicine to active without auto-restarting schedules."""
    existing = get_medicine_detail(user_context, medicine_id)
    if existing.get("status") == "active":
        return existing

    restored = restore_medicine(user_context, existing["id"])
    if restored is None:
        raise NotFoundException(
            message="Medicine was not found.",
            code="MEDICINE_NOT_FOUND",
        )
    return restored


def delete_user_medicine(user_context: Dict[str, Any], medicine_id: str) -> Dict[str, Any]:
    """Permanently delete an owned medicine only when no protected history references it."""
    existing = get_medicine_detail(user_context, medicine_id)
    deps = get_protected_dependencies(user_context, existing["id"])
    if deps:
        raise ConflictException(
            message=(
                "Medicine cannot be permanently deleted because historical schedules, "
                "dose records, or symptom associations reference it. Archive it instead."
            ),
            code="MEDICINE_HAS_PROTECTED_HISTORY",
            details=[{"dependencies": deps, "recommendation": "archive"}],
        )

    deleted = delete_medicine(user_context, existing["id"])
    if not deleted:
        raise NotFoundException(
            message="Medicine was not found.",
            code="MEDICINE_NOT_FOUND",
        )
    return {"id": existing["id"], "deleted": True}


def get_user_medicine_summary(user_context: Dict[str, Any]) -> Dict[str, Any]:
    """Retrieve aggregate medicine counts and recent entries for dashboard and /medicines."""
    return get_medicine_summary(user_context)
