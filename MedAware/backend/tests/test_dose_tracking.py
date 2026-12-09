"""Automated unit and API tests for Daily Dose Tracking, Corrections, and History."""

from collections.abc import Generator
import copy
from datetime import datetime, timezone
import time
from typing import Any, Dict, List, Optional, Tuple
from unittest.mock import MagicMock, patch
import uuid

from cryptography.hazmat.primitives.asymmetric import rsa
from flask import Flask
import jwt
import pytest

from app import create_app
from app.middleware.error_handler import ConflictException

_PRIV_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUB_KEY = _PRIV_KEY.public_key()
_SUPABASE_URL = "https://mock-dose.supabase.co"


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


class _InMemoryDoseStore:
    def __init__(self, user_a: str, user_b: str) -> None:
        self.user_a = user_a
        self.user_b = user_b
        self.doses: List[Dict[str, Any]] = [
            {
                "id": str(uuid.uuid4()),
                "user_id": user_a,
                "medicine_id": str(uuid.uuid4()),
                "schedule_id": str(uuid.uuid4()),
                "schedule_time_id": str(uuid.uuid4()),
                "medicine_name_snapshot": "Metformin",
                "strength_snapshot": "500 mg",
                "prescribed_dosage_snapshot": "1 tablet",
                "food_instruction_snapshot": "after_food",
                "scheduled_at": datetime.now(timezone.utc).isoformat(),
                "actual_taken_at": None,
                "status": "pending",
                "skip_reason": None,
                "notes": None,
                "corrected_at": None,
                "status_history": [],
            },
            {
                "id": str(uuid.uuid4()),
                "user_id": user_a,
                "medicine_id": str(uuid.uuid4()),
                "schedule_id": str(uuid.uuid4()),
                "schedule_time_id": str(uuid.uuid4()),
                "medicine_name_snapshot": "CancelledMed",
                "strength_snapshot": "10 mg",
                "scheduled_at": datetime.now(timezone.utc).isoformat(),
                "actual_taken_at": None,
                "status": "cancelled",
                "skip_reason": None,
                "notes": None,
                "corrected_at": None,
                "status_history": [],
            },
            {
                "id": str(uuid.uuid4()),
                "user_id": user_b,
                "medicine_id": str(uuid.uuid4()),
                "schedule_id": str(uuid.uuid4()),
                "schedule_time_id": str(uuid.uuid4()),
                "medicine_name_snapshot": "OtherUserMed",
                "scheduled_at": datetime.now(timezone.utc).isoformat(),
                "actual_taken_at": None,
                "status": "pending",
                "skip_reason": None,
                "notes": None,
                "corrected_at": None,
                "status_history": [],
            },
        ]

    def reconcile(self, user_ctx: Dict[str, Any], **_kwargs: Any) -> None:
        return None

    def get_in_range(
        self, user_ctx: Dict[str, Any], start_iso: str, end_iso: str, *, include_cancelled: bool = False
    ) -> List[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        return [
            copy.deepcopy(d)
            for d in self.doses
            if d["user_id"] == uid and (include_cancelled or d["status"] != "cancelled")
        ]

    def get_upcoming(
        self, user_ctx: Dict[str, Any], now_iso: str, limit: int = 20
    ) -> List[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        return [
            copy.deepcopy(d)
            for d in self.doses
            if d["user_id"] == uid and d["status"] in {"pending", "upcoming"}
        ][:limit]

    def get_by_id(self, user_ctx: Dict[str, Any], dose_id: str) -> Optional[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        for d in self.doses:
            if d["id"] == dose_id and d["user_id"] == uid:
                return copy.deepcopy(d)
        return None

    def update(
        self,
        user_ctx: Dict[str, Any],
        dose_id: str,
        updates: Dict[str, Any],
        *,
        expected_status: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        for d in self.doses:
            if d["id"] == dose_id and d["user_id"] == uid:
                if expected_status is not None and d["status"] != expected_status:
                    raise ConflictException("Dose status changed concurrently", code="CONCURRENT_DOSE_UPDATE")
                d.update(updates)
                return copy.deepcopy(d)
        return None

    def history(
        self, user_ctx: Dict[str, Any], filters: Any, **_kwargs: Any
    ) -> Tuple[List[Dict[str, Any]], int]:
        uid = user_ctx["user_id"]
        items = [d for d in self.doses if d["user_id"] == uid]
        if filters.status != "all":
            items = [d for d in items if d["status"] == filters.status]
        if filters.search:
            term = filters.search.lower()
            items = [d for d in items if term in (d.get("medicine_name_snapshot") or "").lower()]
        return copy.deepcopy(items), len(items)


@pytest.fixture()
def dose_env() -> Generator[Dict[str, Any], None, None]:
    user_a = str(uuid.uuid4())
    user_b = str(uuid.uuid4())
    store = _InMemoryDoseStore(user_a, user_b)

    app: Flask = create_app("testing")
    app.config["SUPABASE_ENABLED"] = True
    app.config["SUPABASE_URL"] = _SUPABASE_URL
    app.config["SUPABASE_CLIENT_KEY"] = "test-pub-key"

    mock_jwks = MagicMock()
    mock_jwks.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    with (
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=mock_jwks),
        patch("app.services.dose_tracking_service.reconcile_due_doses_for_user", side_effect=store.reconcile),
        patch("app.services.dose_tracking_service.get_doses_in_utc_range", side_effect=store.get_in_range),
        patch("app.services.dose_tracking_service.repo_get_upcoming_doses", side_effect=store.get_upcoming),
        patch("app.services.dose_tracking_service.get_dose_by_id", side_effect=store.get_by_id),
        patch("app.services.dose_tracking_service.update_dose_record", side_effect=store.update),
        patch("app.services.dose_tracking_service.repo_get_dose_history", side_effect=store.history),
    ):
        yield {
            "app": app,
            "client": app.test_client(),
            "store": store,
            "dose_a_id": store.doses[0]["id"],
            "dose_cancelled_id": store.doses[1]["id"],
            "dose_b_id": store.doses[2]["id"],
            "headers_a": {"Authorization": f"Bearer {_make_token(user_a)}"},
            "headers_b": {"Authorization": f"Bearer {_make_token(user_b)}"},
        }


def test_today_upcoming_taken_skip_correct_and_history(dose_env: Dict[str, Any]) -> None:
    client = dose_env["client"]
    headers_a = dose_env["headers_a"]
    headers_b = dose_env["headers_b"]
    dose_id = dose_env["dose_a_id"]

    # Today excludes cancelled doses
    today = client.get("/api/v1/doses/today?timezone=Asia/Kolkata", headers=headers_a)
    assert today.status_code == 200
    assert today.get_json()["data"]["summary"]["total"] == 1
    assert today.get_json()["data"]["items"][0]["medicine_name"] == "Metformin"

    # Cross-user access returns 404
    assert client.get(f"/api/v1/doses/{dose_id}", headers=headers_b).status_code == 404

    # Cancelled dose cannot be marked taken
    canc = client.patch(
        f"/api/v1/doses/{dose_env['dose_cancelled_id']}/taken",
        headers=headers_a,
        json={},
    )
    assert canc.status_code == 409

    # Mark taken
    taken = client.patch(
        f"/api/v1/doses/{dose_id}/taken",
        headers=headers_a,
        json={"notes": "Taken with water"},
    )
    assert taken.status_code == 200
    dose_data = taken.get_json()["data"]["dose"]
    assert dose_data["status"] == "taken"
    assert dose_data["actual_taken_at"] is not None
    assert len(dose_data["status_history"]) == 1

    # Duplicate taken returns 409
    dup = client.patch(f"/api/v1/doses/{dose_id}/taken", headers=headers_a, json={})
    assert dup.status_code == 409

    # Correct status to skipped with reason -> clears actual_taken_at and records audit entry
    corr = client.patch(
        f"/api/v1/doses/{dose_id}/correct",
        headers=headers_a,
        json={
            "status": "skipped",
            "skip_reason": "Doctor advised",
            "correction_reason": "Recorded by mistake",
        },
    )
    assert corr.status_code == 200
    corr_data = corr.get_json()["data"]["dose"]
    assert corr_data["status"] == "skipped"
    assert corr_data["actual_taken_at"] is None
    assert corr_data["skip_reason"] == "Doctor advised"
    assert corr_data["corrected_at"] is not None
    assert len(corr_data["status_history"]) == 2

    # History search & status filter
    hist = client.get("/api/v1/doses/history?search=Metformin&status=skipped", headers=headers_a)
    assert hist.status_code == 200
    assert hist.get_json()["data"]["total"] == 1
    assert hist.get_json()["data"]["items"][0]["id"] == dose_id
