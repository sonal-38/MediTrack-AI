"""User-scoped Supabase repository for medication schedules and timings."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.middleware.error_handler import UnauthorizedException
from app.schemas.schedule_schema import (
    ScheduleFilter,
    db_codes_to_weekdays,
)
from app.services.supabase_service import (
    create_user_supabase_client,
    execute_supabase_operation,
)

SCHEDULE_COLUMNS = (
    "id, user_id, medicine_id, start_date, end_date, selected_days, "
    "timezone, status, reminder_enabled, created_at, updated_at"
)
SCHEDULE_SELECT_WITH_REL = (
    f"{SCHEDULE_COLUMNS}, "
    "medicines(id, medicine_name, strength, medicine_form, status), "
    "schedule_times(id, schedule_id, medication_time, prescribed_dosage, food_instruction, notes)"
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


def serialize_schedule_row(row: Dict[str, Any]) -> Dict[str, Any]:
    """Normalize DB row + nested medicine & schedule_times into API shape."""
    med = row.get("medicines") if isinstance(row.get("medicines"), dict) else {}
    raw_times = row.get("schedule_times")
    times_list = raw_times if isinstance(raw_times, list) else []
    formatted_times = sorted(
        [
            {
                "id": t["id"],
                "schedule_id": t["schedule_id"],
                "medication_time": str(t["medication_time"])[:5],
                "prescribed_dosage": t.get("prescribed_dosage"),
                "food_instruction": t.get("food_instruction"),
                "notes": t.get("notes"),
            }
            for t in times_list
        ],
        key=lambda x: x["medication_time"],
    )

    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "medicine_id": row["medicine_id"],
        "medicine_name": med.get("medicine_name") or row.get("medicine_name"),
        "strength": med.get("strength") if med else row.get("strength"),
        "medicine_form": med.get("medicine_form") if med else row.get("medicine_form"),
        "start_date": str(row["start_date"])[:10],
        "end_date": str(row["end_date"])[:10] if row.get("end_date") else None,
        "selected_days": db_codes_to_weekdays(row.get("selected_days")),
        "timezone": row.get("timezone") or "Asia/Kolkata",
        "status": row.get("status") or "active",
        "reminder_enabled": bool(row.get("reminder_enabled", True)),
        "timings": formatted_times,
        "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"),
    }


def create_schedule_with_times(
    user_context: Dict[str, Any],
    schedule_data: Dict[str, Any],
    timings_data: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Create a medication schedule and its schedule_times rows with rollback compensation."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Dict[str, Any]:
        sched_resp = (
            client.table("medication_schedules")
            .insert({**schedule_data, "user_id": user_id})
            .execute()
        )
        sched_rows = getattr(sched_resp, "data", None) or []
        if not sched_rows:
            raise RuntimeError("Failed to create schedule row")
        created_sched = sched_rows[0]
        sched_id = created_sched["id"]

        try:
            time_rows = [
                {
                    **t,
                    "user_id": user_id,
                    "schedule_id": sched_id,
                }
                for t in timings_data
            ]
            client.table("schedule_times").insert(time_rows).execute()
        except Exception:
            # Compensating rollback if inserting timing rows fails
            client.table("medication_schedules").delete().eq("id", sched_id).eq(
                "user_id", user_id
            ).execute()
            raise

        full = (
            client.table("medication_schedules")
            .select(SCHEDULE_SELECT_WITH_REL)
            .eq("id", sched_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        full_row = getattr(full, "data", None) or created_sched
        return serialize_schedule_row(full_row)

    return execute_supabase_operation(_run)


def get_schedules(
    user_context: Dict[str, Any], filters: ScheduleFilter
) -> Tuple[List[Dict[str, Any]], int]:
    """Retrieve paginated schedules owned by user_id."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    offset = (filters.page - 1) * filters.limit
    end_idx = offset + filters.limit - 1

    def _run() -> Tuple[List[Dict[str, Any]], int]:
        query = (
            client.table("medication_schedules")
            .select(SCHEDULE_SELECT_WITH_REL, count="exact")
            .eq("user_id", user_id)
        )
        if filters.medicine_id:
            query = query.eq("medicine_id", filters.medicine_id)
        if filters.status != "all":
            query = query.eq("status", filters.status)
        if filters.upcoming_only:
            query = query.in_("status", ["active", "upcoming"])
        if filters.start_date:
            query = query.gte("start_date", filters.start_date.isoformat())
        if filters.end_date:
            query = query.lte("start_date", filters.end_date.isoformat())

        resp = (
            query.order("created_at", desc=True)
            .order("id", desc=False)
            .range(offset, end_idx)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        total = getattr(resp, "count", None)
        if total is None:
            total = len(rows)
        return [serialize_schedule_row(r) for r in rows], int(total)

    return execute_supabase_operation(_run)


def get_schedule_by_id(
    user_context: Dict[str, Any], schedule_id: str
) -> Optional[Dict[str, Any]]:
    """Retrieve a single owned schedule with timing slots."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("medication_schedules")
            .select(SCHEDULE_SELECT_WITH_REL)
            .eq("id", schedule_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        row = getattr(resp, "data", None)
        return serialize_schedule_row(row) if row else None

    return execute_supabase_operation(_run)


def update_schedule_with_times(
    user_context: Dict[str, Any],
    schedule_id: str,
    schedule_patch: Dict[str, Any],
    new_timings_data: Optional[List[Dict[str, Any]]] = None,
) -> Optional[Dict[str, Any]]:
    """Update schedule fields and optionally replace schedule_times slots."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        if schedule_patch:
            client.table("medication_schedules").update(schedule_patch).eq(
                "id", schedule_id
            ).eq("user_id", user_id).execute()

        if new_timings_data is not None:
            # dose_records.schedule_time_id uses ON DELETE SET NULL so historical rows survive
            client.table("schedule_times").delete().eq(
                "schedule_id", schedule_id
            ).eq("user_id", user_id).execute()
            rows_to_insert = [
                {**t, "user_id": user_id, "schedule_id": schedule_id}
                for t in new_timings_data
            ]
            client.table("schedule_times").insert(rows_to_insert).execute()

        return get_schedule_by_id(user_context, schedule_id)

    return execute_supabase_operation(_run)


def update_schedule_status(
    user_context: Dict[str, Any], schedule_id: str, status: str
) -> Optional[Dict[str, Any]]:
    """Update lifecycle status for an owned schedule."""
    return update_schedule_with_times(user_context, schedule_id, {"status": status})


def find_overlapping_schedules(
    user_context: Dict[str, Any],
    medicine_id: str,
    start_date_iso: str,
    end_date_iso: Optional[str],
    selected_days: List[int],
    timing_strings: List[str],
    exclude_schedule_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Detect existing active/upcoming schedules for the same medicine sharing overlapping dates, days, and timings."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[Dict[str, Any]]:
        resp = (
            client.table("medication_schedules")
            .select(SCHEDULE_SELECT_WITH_REL)
            .eq("user_id", user_id)
            .eq("medicine_id", medicine_id)
            .in_("status", ["active", "upcoming"])
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        overlaps: List[Dict[str, Any]] = []
        day_set = set(selected_days)
        time_set = set(timing_strings)

        for raw in rows:
            if exclude_schedule_id and raw["id"] == exclude_schedule_id:
                continue
            sched = serialize_schedule_row(raw)
            existing_start = sched["start_date"]
            existing_end = sched["end_date"]

            # Date overlap check
            if end_date_iso and existing_start > end_date_iso:
                continue
            if existing_end and start_date_iso > existing_end:
                continue

            # Weekday & timing overlap check
            if not (day_set & set(sched["selected_days"])):
                continue
            existing_times = {t["medication_time"] for t in sched["timings"]}
            shared_times = sorted(time_set & existing_times)
            if shared_times:
                overlaps.append(
                    {
                        "schedule_id": sched["id"],
                        "overlapping_times": shared_times,
                        "start_date": existing_start,
                        "end_date": existing_end,
                    }
                )
        return overlaps

    return execute_supabase_operation(_run)


def get_schedule_summary(user_context: Dict[str, Any]) -> Dict[str, Any]:
    """Compute aggregate schedule counts and unscheduled active medicine count."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Dict[str, Any]:
        sched_resp = (
            client.table("medication_schedules")
            .select("id, medicine_id, status")
            .eq("user_id", user_id)
            .execute()
        )
        sched_rows = getattr(sched_resp, "data", None) or []

        med_resp = (
            client.table("medicines")
            .select("id, status")
            .eq("user_id", user_id)
            .eq("status", "active")
            .execute()
        )
        active_meds = getattr(med_resp, "data", None) or []

        scheduled_med_ids = {
            r["medicine_id"]
            for r in sched_rows
            if r.get("status") in {"active", "upcoming", "paused"}
        }
        unscheduled_active_meds = sum(
            1 for m in active_meds if m["id"] not in scheduled_med_ids
        )

        return {
            "total_schedules": len(sched_rows),
            "active_schedules": sum(1 for r in sched_rows if r.get("status") == "active"),
            "paused_schedules": sum(1 for r in sched_rows if r.get("status") == "paused"),
            "completed_schedules": sum(1 for r in sched_rows if r.get("status") == "completed"),
            "cancelled_schedules": sum(1 for r in sched_rows if r.get("status") == "cancelled"),
            "unscheduled_active_medicines": unscheduled_active_meds,
        }

    return execute_supabase_operation(_run)


def cancel_future_unrecorded_doses(
    user_context: Dict[str, Any],
    schedule_id: str,
    now_utc: Optional[datetime] = None,
) -> int:
    """Cancel only future upcoming doses (> now_utc), preserving due & historical records."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    cutoff = now_utc or datetime.now(timezone.utc)
    if cutoff.tzinfo is None:
        cutoff = cutoff.replace(tzinfo=timezone.utc)
    cutoff_iso = cutoff.astimezone(timezone.utc).isoformat()

    def _run() -> int:
        resp = (
            client.table("dose_records")
            .update({"status": "cancelled"})
            .eq("user_id", user_id)
            .eq("schedule_id", schedule_id)
            .eq("status", "upcoming")
            .gt("scheduled_at", cutoff_iso)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return len(rows)

    return execute_supabase_operation(_run)


def list_active_medicine_schedule_ids(
    user_context: Dict[str, Any], medicine_id: str
) -> List[str]:
    """Return IDs of active/upcoming/paused schedules for a medicine."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[str]:
        resp = (
            client.table("medication_schedules")
            .select("id")
            .eq("user_id", user_id)
            .eq("medicine_id", medicine_id)
            .in_("status", ["active", "upcoming", "paused"])
            .execute()
        )
        return [r["id"] for r in (getattr(resp, "data", None) or []) if r.get("id")]

    return execute_supabase_operation(_run)
