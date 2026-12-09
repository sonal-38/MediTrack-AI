"""Automated tests for Medication Adherence Analytics calculations and APIs."""

from collections.abc import Generator
from datetime import datetime, timezone
import time
from typing import Any, Dict, List
from unittest.mock import MagicMock, patch
import uuid

from cryptography.hazmat.primitives.asymmetric import rsa
from flask import Flask
import jwt
import pytest

from app import create_app
from app.services.adherence_service import compute_adherence_metrics

_PRIV_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUB_KEY = _PRIV_KEY.public_key()
_SUPABASE_URL = "https://mock-adh.supabase.co"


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


def test_adherence_formula_excludes_future_cancelled_and_in_grace_pending() -> None:
    now_utc = datetime(2026, 12, 9, 12, 0, tzinfo=timezone.utc)
    rows: List[Dict[str, Any]] = [
        {"status": "taken", "scheduled_at": "2026-12-09T03:30:00+00:00"},
        {"status": "taken", "scheduled_at": "2026-12-09T05:30:00+00:00"},
        {"status": "missed", "scheduled_at": "2026-12-09T06:00:00+00:00"},
        {"status": "skipped", "scheduled_at": "2026-12-09T07:00:00+00:00"},
        # In-grace pending (scheduled 30 mins ago, grace=120m) -> excluded from denominator
        {"status": "pending", "scheduled_at": "2026-12-09T11:30:00+00:00"},
        # Cancelled -> excluded
        {"status": "cancelled", "scheduled_at": "2026-12-09T04:00:00+00:00"},
        # Upcoming -> excluded
        {"status": "upcoming", "scheduled_at": "2026-12-09T15:00:00+00:00"},
    ]
    metrics = compute_adherence_metrics(rows, now_utc=now_utc, grace_period_minutes=120)
    assert metrics["total_eligible_doses"] == 4
    assert metrics["taken_doses"] == 2
    assert metrics["missed_doses"] == 1
    assert metrics["skipped_doses"] == 1
    assert metrics["pending_doses"] == 1
    assert metrics["upcoming_doses"] == 1
    assert metrics["cancelled_doses"] == 1
    assert metrics["adherence_percentage"] == 50.0
    assert metrics["adherence_display"] == "50.0%"


def test_adherence_zero_eligible_doses_returns_none_na() -> None:
    now_utc = datetime(2026, 12, 9, 12, 0, tzinfo=timezone.utc)
    metrics = compute_adherence_metrics(
        [{"status": "upcoming", "scheduled_at": "2026-12-10T03:30:00+00:00"}],
        now_utc=now_utc,
    )
    assert metrics["total_eligible_doses"] == 0
    assert metrics["adherence_percentage"] is None
    assert metrics["adherence_display"] == "N/A"


@pytest.fixture()
def adh_env() -> Generator[Dict[str, Any], None, None]:
    user_id = str(uuid.uuid4())
    med_id = str(uuid.uuid4())
    app: Flask = create_app("testing")
    app.config["SUPABASE_ENABLED"] = True
    app.config["SUPABASE_URL"] = _SUPABASE_URL
    app.config["SUPABASE_CLIENT_KEY"] = "test-pub-key"

    mock_jwks = MagicMock()
    mock_jwks.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    # 2026-12-08T19:00:00Z == 2026-12-09 00:30 IST!
    sample_rows = [
        {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "medicine_id": med_id,
            "medicine_name_snapshot": "Metformin",
            "strength_snapshot": "500 mg",
            "scheduled_at": "2026-12-08T19:00:00+00:00",
            "status": "taken",
        },
        {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "medicine_id": med_id,
            "medicine_name_snapshot": "Metformin",
            "strength_snapshot": "500 mg",
            "scheduled_at": "2026-12-09T03:30:00+00:00",
            "status": "missed",
        },
    ]

    with (
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=mock_jwks),
        patch("app.services.adherence_service.reconcile_due_doses_for_user", return_value=None),
        patch("app.services.adherence_service.get_doses_in_utc_range", return_value=sample_rows),
    ):
        yield {
            "client": app.test_client(),
            "headers": {"Authorization": f"Bearer {_make_token(user_id)}"},
            "med_id": med_id,
        }


def test_adherence_endpoints_respect_timezone_and_medicine_grouping(adh_env: Dict[str, Any]) -> None:
    client = adh_env["client"]
    headers = adh_env["headers"]

    summary = client.get(
        "/api/v1/adherence/summary?start_date=2026-12-09&end_date=2026-12-09&timezone=Asia/Kolkata",
        headers=headers,
    )
    assert summary.status_code == 200
    s_data = summary.get_json()["data"]
    assert s_data["taken_doses"] == 1
    assert s_data["missed_doses"] == 1
    assert s_data["adherence_percentage"] == 50.0

    daily = client.get(
        "/api/v1/adherence/daily?start_date=2026-12-09&end_date=2026-12-09&timezone=Asia/Kolkata",
        headers=headers,
    )
    assert daily.status_code == 200
    # Both 19:00Z (Dec 8) and 03:30Z (Dec 9) belong to 2026-12-09 in Asia/Kolkata
    assert daily.get_json()["data"]["items"][0]["total_eligible_doses"] == 2

    by_med = client.get(
        "/api/v1/adherence/by-medicine?start_date=2026-12-09&end_date=2026-12-09",
        headers=headers,
    )
    assert by_med.status_code == 200
    assert by_med.get_json()["data"]["items"][0]["medicine_name"] == "Metformin"
