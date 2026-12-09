"""User-scoped Supabase repository for daily dose tracking and history."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.middleware.error_handler import ConflictException, UnauthorizedException
from app.schemas.dose_schema import DoseHistoryFilter
from app.services.supabase_service import (
    create_user_supabase_client,
    execute_supabase_operation,
)

DOSE_COLUMNS = (
    "id, user_id, medicine_id, schedule_id, schedule_time_id, "
    "scheduled_at, actual_taken_at, status, skip_reason, notes, "
    "medicine_name_snapshot, strength_snapshot, medicine_form_snapshot, "
    "prescribed_dosage_snapshot, food_instruction_snapshot, "
    "corrected_at, status_history, created_at, updated_at"
)


def _unpack_user_context(user_context: Dict[str, Any]) -> Tuple[str, str]:
    user_id = str(user_context.get("user_id") or "").strip()
    access_token = str(user_context.get("access_token") or "").strip()
    if not user_id or not access_token:
        raise UnauthorizedException(
            message="Authenticated user context is required",
            code="UNAUTHORIZED",
        )
    return user_id, access_token


def reconcile_due_doses_for_user(
    user_context: Dict[str, Any],
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = 120,
) -> None:
    """Idempotently transition due upcoming->pending and expired pending->missed for user_id."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    current_utc = now_utc or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)
    now_iso = current_utc.astimezone(timezone.utc).isoformat()
    missed_cutoff_iso = (
        current_utc - timedelta(minutes=max(1, int(grace_period_minutes)))
    ).astimezone(timezone.utc).isoformat()

    def _run() -> None:
        client.table("dose_records").update({"status": "pending"}).eq(
            "user_id", user_id
        ).eq("status", "upcoming").lte("scheduled_at", now_iso).execute()

        client.table("dose_records").update({"status": "missed"}).eq(
            "user_id", user_id
        ).eq("status", "pending").lte("scheduled_at", missed_cutoff_iso).execute()

    execute_supabase_operation(_run)


def get_doses_in_utc_range(
    user_context: Dict[str, Any],
    start_utc_iso: str,
    end_utc_iso: str,
    *,
    include_cancelled: bool = False,
) -> List[Dict[str, Any]]:
    """Fetch owned doses within an inclusive UTC timestamp window."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[Dict[str, Any]]:
        query = (
            client.table("dose_records")
            .select(DOSE_COLUMNS)
            .eq("user_id", user_id)
            .gte("scheduled_at", start_utc_iso)
            .lte("scheduled_at", end_utc_iso)
        )
        if not include_cancelled:
            query = query.neq("status", "cancelled")
        resp = query.order("scheduled_at", desc=False).order("id", desc=False).execute()
        return getattr(resp, "data", None) or []

    return execute_supabase_operation(_run)


def get_upcoming_doses(
    user_context: Dict[str, Any],
    now_utc_iso: str,
    limit: int = 20,
) -> List[Dict[str, Any]]:
    """Fetch upcoming or currently pending doses sorted chronologically."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[Dict[str, Any]]:
        resp = (
            client.table("dose_records")
            .select(DOSE_COLUMNS)
            .eq("user_id", user_id)
            .in_("status", ["pending", "upcoming"])
            .gte("scheduled_at", now_utc_iso)
            .order("scheduled_at", desc=False)
            .order("id", desc=False)
            .limit(max(1, min(int(limit), 100)))
            .execute()
        )
        return getattr(resp, "data", None) or []

    return execute_supabase_operation(_run)


def get_dose_by_id(
    user_context: Dict[str, Any], dose_id: str
) -> Optional[Dict[str, Any]]:
    """Fetch a single owned dose record or return None."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("dose_records")
            .select(DOSE_COLUMNS)
            .eq("id", dose_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        return getattr(resp, "data", None)

    return execute_supabase_operation(_run)


def update_dose_record(
    user_context: Dict[str, Any],
    dose_id: str,
    updates: Dict[str, Any],
    *,
    expected_status: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Conditionally update an owned dose record with optimistic status check."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        query = (
            client.table("dose_records")
            .update(updates)
            .eq("id", dose_id)
            .eq("user_id", user_id)
        )
        if expected_status is not None:
            query = query.eq("status", expected_status)
        resp = query.execute()
        rows = getattr(resp, "data", None) or []
        if not rows:
            if expected_status is not None:
                raise ConflictException(
                    message="Dose status changed concurrently; refresh and try again.",
                    code="CONCURRENT_DOSE_UPDATE",
                )
            return None
        return rows[0]

    return execute_supabase_operation(_run)


def get_dose_history(
    user_context: Dict[str, Any],
    filters: DoseHistoryFilter,
    *,
    start_utc_iso: Optional[str] = None,
    end_utc_iso: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], int]:
    """Retrieve paginated historical dose records ordered deterministically."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    offset = (filters.page - 1) * filters.limit
    end_idx = offset + filters.limit - 1

    def _run() -> Tuple[List[Dict[str, Any]], int]:
        query = (
            client.table("dose_records")
            .select(DOSE_COLUMNS, count="exact")
            .eq("user_id", user_id)
        )
        if filters.medicine_id:
            query = query.eq("medicine_id", filters.medicine_id)
        if filters.status != "all":
            query = query.eq("status", filters.status)
        if filters.search:
            safe_term = filters.search.replace("%", "").replace("_", "")
            if safe_term:
                query = query.ilike("medicine_name_snapshot", f"%{safe_term}%")
        if start_utc_iso:
            query = query.gte("scheduled_at", start_utc_iso)
        if end_utc_iso:
            query = query.lte("scheduled_at", end_utc_iso)

        resp = (
            query.order("scheduled_at", desc=True)
            .order("id", desc=False)
            .range(offset, end_idx)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        total = getattr(resp, "count", None)
        if total is None:
            total = len(rows)
        return rows, int(total)

    return execute_supabase_operation(_run)
