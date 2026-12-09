"""Automated unit and API tests for Medication Scheduling & Lifecycle."""

from collections.abc import Generator
import copy
from datetime import datetime, timezone
import time
from typing import Any, Dict, List, Optional
from unittest.mock import MagicMock, patch
import uuid

from cryptography.hazmat.primitives.asymmetric import rsa
from flask import Flask
import jwt
import pytest

from app import create_app

_PRIV_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUB_KEY = _PRIV_KEY.public_key()
_SUPABASE_URL = "https://mock-sched.supabase.co"


def _make_token(user_id: str) -> str:
    now = int(time.time())
    return jwt.encode(
        {
            "sub": user_id,
            "aud": "authenticated",
            "iss": f"{_SUPABASE_URL}/auth/v1",
            "email": f"{user_id[:6]}@example.com",
            "role": "authenticated",
            "iat": now - 10,
            "exp": now + 600,
        },
        _PRIV_KEY,
        algorithm="RS256",
    )


class _InMemoryScheduleStore:
    """In-memory mock replicating user-scoped schedule, medicine, and dose tables."""

    def __init__(self) -> None:
        self.medicines: Dict[str, Dict[str, Any]] = {}
        self.schedules: List[Dict[str, Any]] = []
        self.doses: List[Dict[str, Any]] = []

    def add_medicine(
        self, user_id: str, name: str = "Metformin", status: str = "active"
    ) -> str:
        med_id = str(uuid.uuid4())
        self.medicines[med_id] = {
            "id": med_id,
            "user_id": user_id,
            "medicine_name": name,
            "strength": "500 mg",
            "medicine_form": "Tablet",
            "status": status,
        }
        return med_id

    def get_owned_medicine(
        self, user_ctx: Dict[str, Any], medicine_id: str
    ) -> Optional[Dict[str, Any]]:
        med = self.medicines.get(medicine_id)
        if not med or med["user_id"] != user_ctx["user_id"]:
            return None
        return copy.deepcopy(med)

    def find_overlaps(
        self,
        user_context: Dict[str, Any],
        medicine_id: str,
        start_date_iso: str,
        end_date_iso: Optional[str],
        selected_days: List[int],
        timing_strings: List[str],
        *,
        exclude_schedule_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        uid = user_context["user_id"]
        overlaps: List[Dict[str, Any]] = []
        for s in self.schedules:
            if s["user_id"] != uid or s["medicine_id"] != medicine_id:
                continue
            if s["status"] not in {"active", "paused"}:
                continue
            if exclude_schedule_id and s["id"] == exclude_schedule_id:
                continue
            existing_days = set(s.get("selected_days") or [])
            existing_times = {t["medication_time"] for t in s.get("timings", [])}
            if existing_days.intersection(selected_days) and existing_times.intersection(timing_strings):
                overlaps.append({"id": s["id"], "overlapping_days": list(existing_days.intersection(selected_days))})
        return overlaps

    def get_summary(self, user_ctx: Dict[str, Any]) -> Dict[str, Any]:
        uid = user_ctx["user_id"]
        items = [s for s in self.schedules if s["user_id"] == uid]
        return {
            "total_schedules": len(items),
            "active_schedules": sum(1 for s in items if s["status"] == "active"),
            "paused_schedules": sum(1 for s in items if s["status"] == "paused"),
            "completed_schedules": sum(1 for s in items if s["status"] == "completed"),
            "cancelled_schedules": sum(1 for s in items if s["status"] == "cancelled"),
        }

    def create_schedule(
        self,
        user_ctx: Dict[str, Any],
        sched_row: Dict[str, Any],
        timings_rows: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        uid = user_ctx["user_id"]
        sched_id = str(uuid.uuid4())
        timings = []
        for t in timings_rows:
            timings.append(
                {
                    "id": str(uuid.uuid4()),
                    "user_id": uid,
                    "schedule_id": sched_id,
                    "medication_time": t["medication_time"],
                    "prescribed_dosage": t.get("prescribed_dosage"),
                    "food_instruction": t.get("food_instruction"),
                    "notes": t.get("notes"),
                }
            )
        record = {
            "id": sched_id,
            "user_id": uid,
            "medicine_id": sched_row["medicine_id"],
            "start_date": sched_row["start_date"],
            "end_date": sched_row.get("end_date"),
            "selected_days": [0, 1, 2, 3, 4],
            "selected_day_codes": sched_row["selected_days"],
            "timezone": sched_row["timezone"],
            "status": sched_row.get("status", "active"),
            "reminder_enabled": sched_row.get("reminder_enabled", True),
            "timings": timings,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        # Normalize selected_days back from DB codes
        day_map = {"Mon": 0, "Tue": 1, "Wed": 2, "Thu": 3, "Fri": 4, "Sat": 5, "Sun": 6}
        record["selected_days"] = [day_map[c] for c in sched_row["selected_days"]]
        self.schedules.append(record)
        return copy.deepcopy(record)

    def get_schedule_by_id(
        self, user_ctx: Dict[str, Any], schedule_id: str
    ) -> Optional[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        for s in self.schedules:
            if s["id"] == schedule_id and s["user_id"] == uid:
                return copy.deepcopy(s)
        return None

    def get_schedules(
        self, user_ctx: Dict[str, Any], filters: Any
    ) -> tuple[List[Dict[str, Any]], int]:
        uid = user_ctx["user_id"]
        items = [s for s in self.schedules if s["user_id"] == uid]
        if filters.medicine_id:
            items = [s for s in items if s["medicine_id"] == filters.medicine_id]
        if filters.status != "all":
            items = [s for s in items if s["status"] == filters.status]
        return copy.deepcopy(items), len(items)

    def update_schedule(
        self,
        user_ctx: Dict[str, Any],
        schedule_id: str,
        updates: Dict[str, Any],
        timings_rows: Optional[List[Dict[str, Any]]] = None,
    ) -> Optional[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        for s in self.schedules:
            if s["id"] == schedule_id and s["user_id"] == uid:
                for k, v in updates.items():
                    if k == "selected_days":
                        day_map = {"Mon": 0, "Tue": 1, "Wed": 2, "Thu": 3, "Fri": 4, "Sat": 5, "Sun": 6}
                        s["selected_days"] = [day_map[c] for c in v]
                    else:
                        s[k] = v
                if timings_rows is not None:
                    s["timings"] = [
                        {
                            "id": str(uuid.uuid4()),
                            "user_id": uid,
                            "schedule_id": schedule_id,
                            **t,
                        }
                        for t in timings_rows
                    ]
                return copy.deepcopy(s)
        return None

    def update_status(
        self, user_ctx: Dict[str, Any], schedule_id: str, new_status: str
    ) -> Optional[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        for s in self.schedules:
            if s["id"] == schedule_id and s["user_id"] == uid:
                s["status"] = new_status
                return copy.deepcopy(s)
        return None

    def cancel_future_doses(
        self,
        user_context: Dict[str, Any],
        schedule_id: str,
        *,
        now_utc: Optional[datetime] = None,
    ) -> int:
        uid = user_context["user_id"]
        cutoff_iso = (now_utc or datetime.now(timezone.utc)).isoformat()
        cancelled = 0
        for d in self.doses:
            if (
                d["user_id"] == uid
                and d["schedule_id"] == schedule_id
                and d["status"] == "upcoming"
                and d["scheduled_at"] >= cutoff_iso
            ):
                d["status"] = "cancelled"
                cancelled += 1
        return cancelled


@pytest.fixture()
def sched_env() -> Generator[Dict[str, Any], None, None]:
    store = _InMemoryScheduleStore()
    user_a = str(uuid.uuid4())
    user_b = str(uuid.uuid4())
    med_a = store.add_medicine(user_a, "Metformin", "active")
    med_a_archived = store.add_medicine(user_a, "OldMed", "archived")
    med_b = store.add_medicine(user_b, "Atorvastatin", "active")

    app: Flask = create_app("testing")
    app.config["SUPABASE_ENABLED"] = True
    app.config["SUPABASE_URL"] = _SUPABASE_URL
    app.config["SUPABASE_CLIENT_KEY"] = "test-pub-key"

    mock_jwks = MagicMock()
    mock_jwks.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    def _fake_generate(user_context, schedule, medicine_snapshot=None, **_kwargs):
        if schedule["status"] != "active":
            return []
        created = []
        for t in schedule.get("timings", []):
            dose = {
                "id": str(uuid.uuid4()),
                "user_id": user_context["user_id"],
                "medicine_id": schedule["medicine_id"],
                "schedule_id": schedule["id"],
                "schedule_time_id": t["id"],
                "scheduled_at": "2099-01-10T03:30:00+00:00",
                "status": "upcoming",
            }
            store.doses.append(dose)
            created.append(dose)
        return created

    with (
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=mock_jwks),
        patch("app.services.schedule_service.get_medicine_by_id", side_effect=store.get_owned_medicine),
        patch("app.services.schedule_service.find_overlapping_schedules", side_effect=store.find_overlaps),
        patch("app.services.schedule_service.create_schedule_with_times", side_effect=store.create_schedule),
        patch("app.services.schedule_service.repo_get_schedule_by_id", side_effect=store.get_schedule_by_id),
        patch("app.services.schedule_service.repo_get_schedules", side_effect=store.get_schedules),
        patch("app.services.schedule_service.repo_get_schedule_summary", side_effect=store.get_summary),
        patch("app.services.schedule_service.update_schedule_with_times", side_effect=store.update_schedule),
        patch("app.services.schedule_service.update_schedule_status", side_effect=store.update_status),
        patch("app.services.schedule_service.cancel_future_unrecorded_doses", side_effect=store.cancel_future_doses),
        patch("app.services.schedule_service.generate_doses_for_schedule", side_effect=_fake_generate),
    ):
        yield {
            "app": app,
            "client": app.test_client(),
            "store": store,
            "user_a": user_a,
            "user_b": user_b,
            "med_a": med_a,
            "med_a_archived": med_a_archived,
            "med_b": med_b,
            "headers_a": {"Authorization": f"Bearer {_make_token(user_a)}"},
            "headers_b": {"Authorization": f"Bearer {_make_token(user_b)}"},
        }


def test_create_schedule_and_reject_archived_and_invalid_inputs(sched_env: Dict[str, Any]) -> None:
    client = sched_env["client"]
    headers = sched_env["headers_a"]

    # Unauthenticated returns 401
    assert client.post("/api/v1/schedules", json={}).status_code == 401

    # Valid creation
    resp = client.post(
        "/api/v1/schedules",
        headers=headers,
        json={
            "medicine_id": sched_env["med_a"],
            "start_date": "2026-12-09",
            "end_date": "2026-12-15",
            "selected_days": [0, 1, 2, 3, 4],
            "timings": [
                {"medication_time": "09:00", "prescribed_dosage": "1 tablet", "food_instruction": "after_food"},
                {"medication_time": "20:00", "prescribed_dosage": "1 tablet"},
            ],
        },
    )
    assert resp.status_code == 201
    data = resp.get_json()["data"]
    assert data["schedule"]["timezone"] == "Asia/Kolkata"
    assert len(data["schedule"]["timings"]) == 2
    assert data["generated_doses_count"] == 2

    # Archived medicine rejected with 409
    arch = client.post(
        "/api/v1/schedules",
        headers=headers,
        json={
            "medicine_id": sched_env["med_a_archived"],
            "start_date": "2026-12-09",
            "selected_days": [0],
            "timings": [{"medication_time": "09:00"}],
        },
    )
    assert arch.status_code == 409

    # Invalid payload (duplicate timings & protected user_id) -> 422
    bad = client.post(
        "/api/v1/schedules",
        headers=headers,
        json={
            "medicine_id": sched_env["med_a"],
            "user_id": sched_env["user_a"],
            "start_date": "2026-12-09",
            "selected_days": [0],
            "timings": [{"medication_time": "09:00"}, {"medication_time": "09:00"}],
        },
    )
    assert bad.status_code == 422


def test_overlap_warning_pause_resume_cancel_and_cross_user_isolation(sched_env: Dict[str, Any]) -> None:
    client = sched_env["client"]
    headers_a = sched_env["headers_a"]
    headers_b = sched_env["headers_b"]

    first = client.post(
        "/api/v1/schedules",
        headers=headers_a,
        json={
            "medicine_id": sched_env["med_a"],
            "start_date": "2026-12-09",
            "selected_days": [0, 2],
            "timings": [{"medication_time": "08:00"}],
        },
    )
    assert first.status_code == 201
    sched_id = first.get_json()["data"]["schedule"]["id"]

    # Overlapping schedule requires explicit confirm_overlap=True
    overlap = client.post(
        "/api/v1/schedules",
        headers=headers_a,
        json={
            "medicine_id": sched_env["med_a"],
            "start_date": "2026-12-09",
            "selected_days": [0],
            "timings": [{"medication_time": "08:00"}],
        },
    )
    assert overlap.status_code == 409
    assert overlap.get_json()["error"]["code"] == "OVERLAPPING_SCHEDULE_CONFLICT"

    confirmed = client.post(
        "/api/v1/schedules",
        headers=headers_a,
        json={
            "medicine_id": sched_env["med_a"],
            "start_date": "2026-12-09",
            "selected_days": [0],
            "timings": [{"medication_time": "08:00"}],
            "confirm_overlap": True,
        },
    )
    assert confirmed.status_code == 201

    # Cross-user access returns 404
    assert client.get(f"/api/v1/schedules/{sched_id}", headers=headers_b).status_code == 404
    assert client.patch(f"/api/v1/schedules/{sched_id}/pause", headers=headers_b).status_code == 404

    # Pause cancels upcoming future doses
    paused = client.patch(f"/api/v1/schedules/{sched_id}/pause", headers=headers_a)
    assert paused.status_code == 200
    assert paused.get_json()["data"]["schedule"]["status"] == "paused"
    assert paused.get_json()["data"]["cancelled_future_doses_count"] == 1

    # Resume reactivates and generates future doses
    resumed = client.patch(f"/api/v1/schedules/{sched_id}/resume", headers=headers_a)
    assert resumed.status_code == 200
    assert resumed.get_json()["data"]["schedule"]["status"] == "active"
    assert resumed.get_json()["data"]["generated_doses_count"] == 1

    # Cancel terminates schedule
    cancelled = client.patch(f"/api/v1/schedules/{sched_id}/cancel", headers=headers_a)
    assert cancelled.status_code == 200
    assert cancelled.get_json()["data"]["schedule"]["status"] == "cancelled"

    # Summary endpoint works
    summary = client.get("/api/v1/schedules/summary", headers=headers_a)
    assert summary.status_code == 200
    assert summary.get_json()["data"]["total_schedules"] == 2
