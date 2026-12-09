"""Medication adherence calculation and analytics service."""

from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.repositories.dose_repository import (
    get_doses_in_utc_range,
    reconcile_due_doses_for_user,
)
from app.schemas.dose_schema import DoseHistoryFilter
from app.services.dose_generation_service import DEFAULT_TIMEZONE, resolve_timezone
from app.services.dose_tracking_service import DEFAULT_GRACE_PERIOD_MINUTES, _parse_utc_dt


def _ensure_utc(now_utc: Optional[datetime]) -> datetime:
    current = now_utc or datetime.now(timezone.utc)
    if current.tzinfo is None:
        return current.replace(tzinfo=timezone.utc)
    return current.astimezone(timezone.utc)


def _resolve_date_window(
    start_date: Optional[date],
    end_date: Optional[date],
    tz_name: str,
    now_utc: datetime,
    default_days: int = 30,
) -> Tuple[date, date, str, str, str]:
    tz = resolve_timezone(tz_name)
    today_local = now_utc.astimezone(tz).date()
    resolved_end = end_date or today_local
    resolved_start = start_date or (resolved_end - timedelta(days=max(0, default_days - 1)))
    if resolved_start > resolved_end:
        resolved_start = resolved_end
    start_utc_iso = (
        datetime.combine(resolved_start, time.min, tzinfo=tz)
        .astimezone(timezone.utc)
        .isoformat()
    )
    end_utc_iso = (
        datetime.combine(resolved_end, time.max, tzinfo=tz)
        .astimezone(timezone.utc)
        .isoformat()
    )
    return resolved_start, resolved_end, start_utc_iso, end_utc_iso, tz.key


def _fetch_reconciled_doses(
    user_context: Dict[str, Any],
    filters: DoseHistoryFilter,
    *,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
    default_days: int = 30,
) -> Tuple[List[Dict[str, Any]], date, date, str, datetime]:
    current_utc = _ensure_utc(now_utc)
    reconcile_due_doses_for_user(
        user_context,
        now_utc=current_utc,
        grace_period_minutes=grace_period_minutes,
    )
    start_d, end_d, start_utc_iso, end_utc_iso, tz_key = _resolve_date_window(
        filters.start_date,
        filters.end_date,
        filters.timezone,
        current_utc,
        default_days=default_days,
    )
    rows = get_doses_in_utc_range(
        user_context,
        start_utc_iso,
        end_utc_iso,
        include_cancelled=True,
    )
    if filters.medicine_id:
        rows = [r for r in rows if str(r.get("medicine_id")) == filters.medicine_id]
    return rows, start_d, end_d, tz_key, current_utc


def compute_adherence_metrics(
    rows: List[Dict[str, Any]],
    *,
    now_utc: datetime,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
) -> Dict[str, Any]:
    """Compute adherence percentage excluding future, cancelled, and in-grace pending doses.

    Formula:
        taken_doses / total_eligible_doses * 100
    where total_eligible_doses = taken + missed + skipped (plus any past-grace pending).
    Returns None and 'N/A' when total_eligible_doses == 0.
    """
    grace_cutoff = now_utc - timedelta(minutes=max(1, int(grace_period_minutes)))

    taken = 0
    missed = 0
    skipped = 0
    pending_in_grace = 0
    upcoming = 0
    cancelled = 0

    for row in rows:
        status = str(row.get("status") or "upcoming").lower()
        scheduled_dt = _parse_utc_dt(row.get("scheduled_at"))

        if status == "cancelled":
            cancelled += 1
            continue
        if status == "upcoming" or (scheduled_dt is not None and scheduled_dt > now_utc and status == "pending"):
            upcoming += 1
            continue
        if status == "taken":
            taken += 1
            continue
        if status == "missed":
            missed += 1
            continue
        if status == "skipped":
            skipped += 1
            continue
        if status == "pending":
            if scheduled_dt is not None and scheduled_dt <= grace_cutoff:
                missed += 1
            else:
                pending_in_grace += 1

    total_eligible = taken + missed + skipped
    adherence_pct: Optional[float] = (
        round((taken / total_eligible) * 100.0, 1) if total_eligible > 0 else None
    )
    return {
        "total_eligible_doses": total_eligible,
        "taken_doses": taken,
        "missed_doses": missed,
        "skipped_doses": skipped,
        "pending_doses": pending_in_grace,
        "upcoming_doses": upcoming,
        "cancelled_doses": cancelled,
        "adherence_percentage": adherence_pct,
        "adherence_display": f"{adherence_pct:.1f}%" if adherence_pct is not None else "N/A",
        "calculation_method": "taken_doses / (taken_doses + missed_doses + skipped_doses) * 100",
    }


def get_adherence_summary(
    user_context: Dict[str, Any],
    filters: DoseHistoryFilter,
    *,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
) -> Dict[str, Any]:
    """Return aggregate adherence summary metrics for the requested window and filters."""
    rows, start_d, end_d, tz_key, current_utc = _fetch_reconciled_doses(
        user_context,
        filters,
        now_utc=now_utc,
        grace_period_minutes=grace_period_minutes,
    )
    metrics = compute_adherence_metrics(
        rows, now_utc=current_utc, grace_period_minutes=grace_period_minutes
    )
    return {
        **metrics,
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "timezone": tz_key,
        "medicine_id": filters.medicine_id,
    }


def get_daily_adherence(
    user_context: Dict[str, Any],
    filters: DoseHistoryFilter,
    *,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
) -> Dict[str, Any]:
    """Return day-by-day adherence buckets in the user's timezone."""
    rows, start_d, end_d, tz_key, current_utc = _fetch_reconciled_doses(
        user_context,
        filters,
        now_utc=now_utc,
        grace_period_minutes=grace_period_minutes,
        default_days=7,
    )
    tz = resolve_timezone(tz_key)
    grouped: Dict[date, List[Dict[str, Any]]] = defaultdict(list)
    for row in rows:
        dt = _parse_utc_dt(row.get("scheduled_at"))
        if dt is not None:
            grouped[dt.astimezone(tz).date()].append(row)

    items: List[Dict[str, Any]] = []
    cursor = start_d
    while cursor <= end_d:
        metrics = compute_adherence_metrics(
            grouped.get(cursor, []),
            now_utc=current_utc,
            grace_period_minutes=grace_period_minutes,
        )
        items.append(
            {
                "date": cursor.isoformat(),
                "day_label": cursor.strftime("%a"),
                **metrics,
            }
        )
        cursor += timedelta(days=1)

    return {
        "items": items,
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "timezone": tz_key,
    }


def get_weekly_adherence(
    user_context: Dict[str, Any],
    filters: DoseHistoryFilter,
    *,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
) -> Dict[str, Any]:
    """Return ISO-week grouped adherence metrics in the user's timezone."""
    rows, start_d, end_d, tz_key, current_utc = _fetch_reconciled_doses(
        user_context,
        filters,
        now_utc=now_utc,
        grace_period_minutes=grace_period_minutes,
        default_days=28,
    )
    tz = resolve_timezone(tz_key)
    grouped: Dict[date, List[Dict[str, Any]]] = defaultdict(list)
    for row in rows:
        dt = _parse_utc_dt(row.get("scheduled_at"))
        if dt is not None:
            local_d = dt.astimezone(tz).date()
            week_start = local_d - timedelta(days=local_d.weekday())
            grouped[week_start].append(row)

    first_week = start_d - timedelta(days=start_d.weekday())
    last_week = end_d - timedelta(days=end_d.weekday())
    items: List[Dict[str, Any]] = []
    cursor = first_week
    while cursor <= last_week:
        week_end = cursor + timedelta(days=6)
        metrics = compute_adherence_metrics(
            grouped.get(cursor, []),
            now_utc=current_utc,
            grace_period_minutes=grace_period_minutes,
        )
        items.append(
            {
                "week_start": cursor.isoformat(),
                "week_end": week_end.isoformat(),
                "label": f"{cursor.strftime('%b %d')} - {week_end.strftime('%b %d')}",
                **metrics,
            }
        )
        cursor += timedelta(days=7)

    return {
        "items": items,
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "timezone": tz_key,
    }


def get_monthly_adherence(
    user_context: Dict[str, Any],
    filters: DoseHistoryFilter,
    *,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
) -> Dict[str, Any]:
    """Return calendar-month grouped adherence metrics in the user's timezone."""
    rows, start_d, end_d, tz_key, current_utc = _fetch_reconciled_doses(
        user_context,
        filters,
        now_utc=now_utc,
        grace_period_minutes=grace_period_minutes,
        default_days=90,
    )
    tz = resolve_timezone(tz_key)
    grouped: Dict[Tuple[int, int], List[Dict[str, Any]]] = defaultdict(list)
    for row in rows:
        dt = _parse_utc_dt(row.get("scheduled_at"))
        if dt is not None:
            local_d = dt.astimezone(tz).date()
            grouped[(local_d.year, local_d.month)].append(row)

    items: List[Dict[str, Any]] = []
    year, month = start_d.year, start_d.month
    while (year, month) <= (end_d.year, end_d.month):
        month_start = date(year, month, 1)
        metrics = compute_adherence_metrics(
            grouped.get((year, month), []),
            now_utc=current_utc,
            grace_period_minutes=grace_period_minutes,
        )
        items.append(
            {
                "month": f"{year:04d}-{month:02d}",
                "label": month_start.strftime("%b %Y"),
                **metrics,
            }
        )
        if month == 12:
            year += 1
            month = 1
        else:
            month += 1

    return {
        "items": items,
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "timezone": tz_key,
    }


def get_adherence_by_medicine(
    user_context: Dict[str, Any],
    filters: DoseHistoryFilter,
    *,
    now_utc: Optional[datetime] = None,
    grace_period_minutes: int = DEFAULT_GRACE_PERIOD_MINUTES,
) -> Dict[str, Any]:
    """Return adherence breakdown grouped per medicine."""
    rows, start_d, end_d, tz_key, current_utc = _fetch_reconciled_doses(
        user_context,
        filters,
        now_utc=now_utc,
        grace_period_minutes=grace_period_minutes,
        default_days=30,
    )
    grouped: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    names: Dict[str, Dict[str, Any]] = {}
    for row in rows:
        med_id = str(row.get("medicine_id") or "")
        if not med_id:
            continue
        grouped[med_id].append(row)
        if med_id not in names:
            names[med_id] = {
                "medicine_name": row.get("medicine_name_snapshot") or "Medicine",
                "strength": row.get("strength_snapshot"),
            }

    items: List[Dict[str, Any]] = []
    for med_id, med_rows in grouped.items():
        metrics = compute_adherence_metrics(
            med_rows,
            now_utc=current_utc,
            grace_period_minutes=grace_period_minutes,
        )
        items.append(
            {
                "medicine_id": med_id,
                "medicine_name": names[med_id]["medicine_name"],
                "strength": names[med_id]["strength"],
                **metrics,
            }
        )

    items.sort(key=lambda item: (item["medicine_name"].lower(), item["medicine_id"]))
    return {
        "items": items,
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "timezone": tz_key,
    }
