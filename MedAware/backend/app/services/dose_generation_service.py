"""Automatic, timezone-aware, idempotent medication dose generation engine."""

from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from supabase import Client

from app.services.supabase_service import (
    create_user_supabase_client,
    execute_supabase_operation,
)

DEFAULT_ROLLING_WINDOW_DAYS = 30
DEFAULT_TIMEZONE = "Asia/Kolkata"


def resolve_timezone(tz_name: Optional[str]) -> ZoneInfo:
    """Resolve an IANA timezone safely, defaulting to Asia/Kolkata."""
    candidate = str(tz_name or DEFAULT_TIMEZONE).strip() or DEFAULT_TIMEZONE
    try:
        return ZoneInfo(candidate)
    except ZoneInfoNotFoundError:
        return ZoneInfo(DEFAULT_TIMEZONE)


def _parse_time_24(value: str) -> time:
    parts = str(value).strip().split(":")
    hour = int(parts[0])
    minute = int(parts[1])
    return time(hour=hour, minute=minute, second=0, microsecond=0)


def _normalize_utc_iso(iso_or_dt: Any) -> str:
    if isinstance(iso_or_dt, datetime):
        dt = iso_or_dt
    else:
        raw = str(iso_or_dt).replace("Z", "+00:00")
        dt = datetime.fromisoformat(raw)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()


def build_candidate_dose_records(
    schedule: Dict[str, Any],
    medicine_snapshot: Optional[Dict[str, Any]] = None,
    *,
    now_utc: Optional[datetime] = None,
    rolling_days: int = DEFAULT_ROLLING_WINDOW_DAYS,
) -> List[Dict[str, Any]]:
    """Build bounded, UTC-converted dose rows for an active schedule.

    - Never generates doses for non-active schedules (paused/cancelled/completed/archived).
    - Never creates historical doses before `now_utc`.
    - Caps generation at `rolling_days` (default 30 days) for both open-ended and long schedules.
    """
    status = str(schedule.get("status") or "").lower()
    if status not in {"active", "upcoming"}:
        return []

    timings = schedule.get("timings") or []
    selected_days = set(schedule.get("selected_days") or [])
    if not timings or not selected_days:
        return []

    current_utc = now_utc or datetime.now(timezone.utc)
    if current_utc.tzinfo is None:
        current_utc = current_utc.replace(tzinfo=timezone.utc)

    tz = resolve_timezone(schedule.get("timezone"))
    today_local = current_utc.astimezone(tz).date()

    start_date = (
        schedule["start_date"]
        if isinstance(schedule["start_date"], date)
        else date.fromisoformat(str(schedule["start_date"])[:10])
    )
    end_date_raw = schedule.get("end_date")
    end_date = (
        None
        if not end_date_raw
        else (
            end_date_raw
            if isinstance(end_date_raw, date)
            else date.fromisoformat(str(end_date_raw)[:10])
        )
    )

    window_start = max(start_date, today_local)
    rolling_cap = today_local + timedelta(days=max(1, int(rolling_days)) - 1)
    window_end = min(end_date, rolling_cap) if end_date is not None else rolling_cap

    if window_end < window_start:
        return []

    med = medicine_snapshot or {}
    med_name = med.get("medicine_name") or schedule.get("medicine_name") or "Medicine"
    med_strength = med.get("strength") if med else schedule.get("strength")
    med_form = med.get("medicine_form") if med else schedule.get("medicine_form")

    candidates: List[Dict[str, Any]] = []
    cursor = window_start
    while cursor <= window_end:
        if cursor.weekday() in selected_days:
            for slot in timings:
                parsed_t = _parse_time_24(slot["medication_time"])
                # Combine in local IANA timezone so DST offsets are applied accurately, then convert to UTC
                local_dt = datetime.combine(cursor, parsed_t, tzinfo=tz)
                scheduled_utc = local_dt.astimezone(timezone.utc)

                # Never generate past/missed doses before schedule creation/resumption time
                if scheduled_utc < current_utc:
                    continue

                candidates.append(
                    {
                        "user_id": schedule["user_id"],
                        "medicine_id": schedule["medicine_id"],
                        "schedule_id": schedule["id"],
                        "schedule_time_id": slot["id"],
                        "scheduled_at": scheduled_utc.isoformat(),
                        "status": "upcoming",
                        "medicine_name_snapshot": med_name,
                        "strength_snapshot": med_strength,
                        "medicine_form_snapshot": med_form,
                        "prescribed_dosage_snapshot": slot.get("prescribed_dosage"),
                        "food_instruction_snapshot": slot.get("food_instruction"),
                        "notes": slot.get("notes"),
                    }
                )
        cursor += timedelta(days=1)

    return candidates


def insert_non_duplicate_doses(
    client: Client,
    user_id: str,
    schedule_id: str,
    candidates: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Idempotently insert candidate doses without overwriting existing records."""
    if not candidates:
        return []

    def _run() -> List[Dict[str, Any]]:
        existing_resp = (
            client.table("dose_records")
            .select("schedule_time_id, scheduled_at")
            .eq("user_id", user_id)
            .eq("schedule_id", schedule_id)
            .execute()
        )
        existing_rows = getattr(existing_resp, "data", None) or []
        existing_keys: Set[Tuple[Optional[str], str]] = {
            (r.get("schedule_time_id"), _normalize_utc_iso(r["scheduled_at"]))
            for r in existing_rows
            if r.get("scheduled_at")
        }

        to_insert = [
            row
            for row in candidates
            if (row.get("schedule_time_id"), _normalize_utc_iso(row["scheduled_at"]))
            not in existing_keys
        ]
        if not to_insert:
            return []

        resp = (
            client.table("dose_records")
            .upsert(
                to_insert,
                on_conflict="user_id,schedule_time_id,scheduled_at",
                ignore_duplicates=True,
            )
            .execute()
        )
        return getattr(resp, "data", None) or to_insert

    return execute_supabase_operation(_run)


def generate_doses_for_schedule(
    user_context: Dict[str, Any],
    schedule: Dict[str, Any],
    medicine_snapshot: Optional[Dict[str, Any]] = None,
    *,
    now_utc: Optional[datetime] = None,
    rolling_days: int = DEFAULT_ROLLING_WINDOW_DAYS,
    supabase_client: Optional[Client] = None,
) -> List[Dict[str, Any]]:
    """Generate and persist future doses for a single active schedule idempotently."""
    candidates = build_candidate_dose_records(
        schedule,
        medicine_snapshot=medicine_snapshot,
        now_utc=now_utc,
        rolling_days=rolling_days,
    )
    if not candidates:
        return []

    client = supabase_client or create_user_supabase_client(user_context["access_token"])
    return insert_non_duplicate_doses(
        client=client,
        user_id=schedule["user_id"],
        schedule_id=schedule["id"],
        candidates=candidates,
    )
