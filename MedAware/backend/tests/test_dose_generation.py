"""Automated tests for UTC dose generation, DST safety, rolling windows, and APScheduler jobs."""

from datetime import datetime, timezone
from typing import Any, Dict, List
from unittest.mock import MagicMock

from app import create_app
from app.jobs.medication_jobs import (
    create_medication_scheduler,
    extend_rolling_dose_windows,
    reconcile_all_overdue_statuses,
)
from app.services.dose_generation_service import build_candidate_dose_records


def _sample_schedule(**overrides: Any) -> Dict[str, Any]:
    base: Dict[str, Any] = {
        "id": "11111111-1111-1111-1111-111111111111",
        "user_id": "22222222-2222-2222-2222-222222222222",
        "medicine_id": "33333333-3333-3333-3333-333333333333",
        "start_date": "2026-12-09",
        "end_date": "2026-12-15",
        "selected_days": [0, 1, 2, 3, 4],  # Mon-Fri
        "timezone": "Asia/Kolkata",
        "status": "active",
        "timings": [
            {
                "id": "44444444-4444-4444-4444-444444444441",
                "medication_time": "09:00",
                "prescribed_dosage": "1 tablet",
                "food_instruction": "after_food",
            },
            {
                "id": "44444444-4444-4444-4444-444444444442",
                "medication_time": "20:00",
                "prescribed_dosage": "1 tablet",
                "food_instruction": "after_food",
            },
        ],
    }
    base.update(overrides)
    return base


def test_fixed_range_weekday_and_utc_conversion() -> None:
    # 2026-12-09 is Wednesday; Mon-Fri in 2026-12-09..2026-12-15 has 5 days * 2 timings = 10 doses
    candidates = build_candidate_dose_records(
        _sample_schedule(),
        medicine_snapshot={"medicine_name": "Metformin", "strength": "500 mg"},
        now_utc=datetime(2026, 12, 9, 0, 0, tzinfo=timezone.utc),
    )
    assert len(candidates) == 10
    # 09:00 IST (UTC+05:30) == 03:30 UTC
    assert candidates[0]["scheduled_at"] == "2026-12-09T03:30:00+00:00"
    assert candidates[1]["scheduled_at"] == "2026-12-09T14:30:00+00:00"
    assert candidates[0]["medicine_name_snapshot"] == "Metformin"
    assert candidates[0]["strength_snapshot"] == "500 mg"


def test_open_ended_schedule_bounded_to_rolling_30_days() -> None:
    candidates = build_candidate_dose_records(
        _sample_schedule(
            start_date="2026-12-01",
            end_date=None,
            selected_days=[0, 1, 2, 3, 4, 5, 6],
            timings=[{"id": "t1", "medication_time": "08:00"}],
        ),
        now_utc=datetime(2026, 12, 1, 0, 0, tzinfo=timezone.utc),
        rolling_days=30,
    )
    assert len(candidates) == 30


def test_paused_and_cancelled_schedules_generate_zero_doses() -> None:
    for status in ("paused", "cancelled", "completed"):
        assert (
            build_candidate_dose_records(
                _sample_schedule(status=status),
                now_utc=datetime(2026, 12, 9, 0, 0, tzinfo=timezone.utc),
            )
            == []
        )


def test_dst_spring_forward_timezone_conversion() -> None:
    # US Eastern springs forward on 2026-03-08 (EST -05:00 -> EDT -04:00)
    candidates = build_candidate_dose_records(
        _sample_schedule(
            start_date="2026-03-07",
            end_date="2026-03-09",
            selected_days=[0, 5, 6],  # Sat, Sun, Mon
            timezone="America/New_York",
            timings=[{"id": "t1", "medication_time": "09:00"}],
        ),
        now_utc=datetime(2026, 3, 7, 0, 0, tzinfo=timezone.utc),
    )
    assert len(candidates) == 3
    assert candidates[0]["scheduled_at"] == "2026-03-07T14:00:00+00:00"
    assert candidates[1]["scheduled_at"] == "2026-03-08T13:00:00+00:00"
    assert candidates[2]["scheduled_at"] == "2026-03-09T13:00:00+00:00"


def test_apscheduler_jobs_reconcile_idempotently_and_never_start_in_flask() -> None:
    app = create_app("testing")
    scheduler = create_medication_scheduler(app, blocking=False)
    jobs = scheduler.get_jobs()
    assert len(jobs) == 2
    assert all(j.coalesce is True and j.max_instances == 1 for j in jobs)

    # Simulate mock worker Supabase client for status reconciliation
    mock_client = MagicMock()
    pending_exec = MagicMock(data=[{"id": "d1"}])
    missed_exec = MagicMock(data=[{"id": "d2"}, {"id": "d3"}])

    table_mock = mock_client.table.return_value
    update_mock = table_mock.update.return_value
    eq_mock = update_mock.eq.return_value
    lte_mock = eq_mock.lte.return_value
    lte_mock.execute.side_effect = [pending_exec, missed_exec]

    counts = reconcile_all_overdue_statuses(
        now_utc=datetime(2026, 12, 9, 12, 0, tzinfo=timezone.utc),
        grace_period_minutes=120,
        client=mock_client,
    )
    assert counts == {"pending_updated": 1, "missed_updated": 2}


def test_extend_rolling_marks_expired_fixed_schedule_completed() -> None:
    mock_client = MagicMock()
    expired_row: Dict[str, Any] = {
        "id": "sched-expired",
        "user_id": "user-1",
        "medicine_id": "med-1",
        "start_date": "2026-12-01",
        "end_date": "2026-12-05",
        "selected_days": ["Mon"],
        "timezone": "Asia/Kolkata",
        "status": "active",
        "reminder_enabled": True,
        "schedule_times": [],
        "medicines": {"id": "med-1", "medicine_name": "MedA"},
    }
    select_chain = mock_client.table.return_value.select.return_value.eq.return_value
    select_chain.execute.return_value = MagicMock(data=[expired_row])

    res = extend_rolling_dose_windows(
        now_utc=datetime(2026, 12, 9, 12, 0, tzinfo=timezone.utc),
        client=mock_client,
    )
    assert res == {
        "schedules_processed": 1,
        "doses_generated": 0,
        "schedules_completed": 1,
    }
