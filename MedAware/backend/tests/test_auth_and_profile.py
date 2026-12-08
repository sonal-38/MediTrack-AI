"""Unit tests for Supabase JWT authentication, user profile APIs, and service failures."""

from collections.abc import Generator
import time
from typing import Any, Dict, Tuple
from unittest.mock import MagicMock, patch
import uuid

from cryptography.hazmat.primitives.asymmetric import rsa
from flask import Flask
import jwt
from jwt import PyJWKClientError
import pytest
import requests

from app import create_app
from app.middleware.error_handler import ForbiddenException
from app.services.supabase_service import create_private_signed_url, create_user_supabase_client

_TEST_PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_TEST_PUBLIC_KEY = _TEST_PRIVATE_KEY.public_key()
_TEST_SUPABASE_URL = "https://mock-project.supabase.co"


def _make_rs256_token(
    user_id: str,
    *,
    exp_offset_seconds: int = 300,
    issuer: str = f"{_TEST_SUPABASE_URL}/auth/v1",
    audience: str = "authenticated",
    email: str = "patient@example.com",
) -> str:
    now = int(time.time())
    payload = {
        "sub": user_id,
        "aud": audience,
        "iss": issuer,
        "email": email,
        "role": "authenticated",
        "email_verified": True,
        "iat": now - 10,
        "exp": now + exp_offset_seconds,
    }
    return jwt.encode(payload, _TEST_PRIVATE_KEY, algorithm="RS256")


@pytest.fixture()
def supabase_app() -> Generator[Tuple[Flask, str], None, None]:
    app = create_app("testing")
    app.config["SUPABASE_ENABLED"] = True
    app.config["SUPABASE_URL"] = _TEST_SUPABASE_URL
    app.config["SUPABASE_PUBLISHABLE_KEY"] = "sb_publishable_mock_key"
    app.config["SUPABASE_ANON_KEY"] = "sb_anon_mock_key"

    fake_jwk_client = MagicMock()
    fake_jwk_client.get_signing_key_from_jwt.return_value = MagicMock(key=_TEST_PUBLIC_KEY)

    with patch("app.middleware.auth_middleware._get_jwks_client", return_value=fake_jwk_client):
        yield app, str(uuid.uuid4())


def test_missing_authorization_token_returns_401(
    supabase_app: Tuple[Flask, str],
) -> None:
    app, _uid = supabase_app
    client = app.test_client()

    for path in ("/api/v1/auth/me", "/api/v1/profile"):
        resp = client.get(path)
        assert resp.status_code == 401
        body = resp.get_json()
        assert body["success"] is False
        assert body["error"]["code"] == "UNAUTHORIZED"


def test_invalid_forged_and_malformed_tokens_return_401(
    supabase_app: Tuple[Flask, str],
) -> None:
    app, uid = supabase_app
    client = app.test_client()

    # Malformed token
    r_bad = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert r_bad.status_code == 401
    assert r_bad.get_json()["error"]["code"] == "INVALID_TOKEN"

    # alg=none rejection
    unsigned_tok = jwt.encode(
        {"sub": uid, "aud": "authenticated", "iss": f"{_TEST_SUPABASE_URL}/auth/v1", "exp": int(time.time()) + 300},
        None,
        algorithm="none",
    )
    r_none = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {unsigned_tok}"})
    assert r_none.status_code == 401
    assert r_none.get_json()["error"]["code"] == "INVALID_TOKEN"

    # Wrong issuer rejection
    wrong_iss_tok = _make_rs256_token(uid, issuer="https://evil-issuer.example/auth/v1")
    r_iss = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {wrong_iss_tok}"})
    assert r_iss.status_code == 401
    assert r_iss.get_json()["error"]["code"] == "INVALID_TOKEN"


def test_expired_token_returns_401_token_expired(
    supabase_app: Tuple[Flask, str],
) -> None:
    app, uid = supabase_app
    client = app.test_client()

    expired = _make_rs256_token(uid, exp_offset_seconds=-120)
    resp = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert resp.status_code == 401
    assert resp.get_json()["error"]["code"] == "TOKEN_EXPIRED"


def test_valid_jwt_returns_authenticated_identity(
    supabase_app: Tuple[Flask, str],
) -> None:
    app, uid = supabase_app
    client = app.test_client()
    token = _make_rs256_token(uid, email="verified.user@example.com")

    resp = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["success"] is True
    assert body["data"] == {
        "id": uid,
        "email": "verified.user@example.com",
        "role": "authenticated",
        "email_verified": True,
    }


def test_legacy_hs256_token_requires_verified_supabase_lookup(
    supabase_app: Tuple[Flask, str],
) -> None:
    app, uid = supabase_app
    client = app.test_client()

    legacy_tok = jwt.encode({"sub": uid}, "arbitrary-hs256-test-secret-key-32-chars", algorithm="HS256")

    with patch("app.middleware.auth_middleware.requests.get") as mock_get:
        mock_get.return_value = MagicMock(status_code=401)
        rejected = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {legacy_tok}"})
        assert rejected.status_code == 401

        mock_get.return_value = MagicMock(
            status_code=200,
            json=lambda: {
                "id": uid,
                "email": "legacy@example.com",
                "role": "authenticated",
                "aud": "authenticated",
                "email_confirmed_at": "2026-12-08T10:00:00Z",
                "user_metadata": {},
            },
        )
        ok = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {legacy_tok}"})
        assert ok.status_code == 200
        assert ok.get_json()["data"]["id"] == uid


def test_profile_retrieval_and_auto_initialization(
    supabase_app: Tuple[Flask, str],
) -> None:
    app, uid = supabase_app
    client = app.test_client()
    token = _make_rs256_token(uid, email="alex@example.com")

    created_row: Dict[str, Any] = {
        "id": uid,
        "full_name": "alex",
        "phone_number": None,
        "date_of_birth": None,
        "timezone": "Asia/Kolkata",
        "preferred_language": "en",
        "created_at": "2026-12-08T10:00:00Z",
        "updated_at": "2026-12-08T10:00:00Z",
    }

    with (
        patch("app.services.profile_service.get_profile_by_id", return_value=None) as mock_get,
        patch("app.services.profile_service.create_profile_for_user", return_value=created_row) as mock_create,
    ):
        resp = client.get("/api/v1/profile", headers={"Authorization": f"Bearer {token}"})
        assert resp.status_code == 200
        data = resp.get_json()["data"]
        assert data["id"] == uid
        assert data["timezone"] == "Asia/Kolkata"
        mock_get.assert_called_once_with(token, uid)
        mock_create.assert_called_once()


def test_profile_update_validates_fields_and_rejects_unauthorized_keys(
    supabase_app: Tuple[Flask, str],
) -> None:
    app, uid = supabase_app
    client = app.test_client()
    token = _make_rs256_token(uid)

    existing_row = {
        "id": uid,
        "full_name": "Old Name",
        "phone_number": None,
        "date_of_birth": None,
        "timezone": "Asia/Kolkata",
        "preferred_language": "en",
        "created_at": "2026-12-08T10:00:00Z",
        "updated_at": "2026-12-08T10:00:00Z",
    }
    updated_row = {
        **existing_row,
        "full_name": "Alex Morgan",
        "phone_number": "+91 98765 43210",
        "date_of_birth": "1994-05-14",
        "timezone": "Europe/London",
    }

    with (
        patch("app.services.profile_service.get_profile_by_id", return_value=existing_row),
        patch("app.services.profile_service.update_profile_by_id", return_value=updated_row) as mock_upd,
    ):
        ok_resp = client.patch(
            "/api/v1/profile",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "full_name": "  Alex Morgan  ",
                "phone_number": "+91 98765 43210",
                "date_of_birth": "1994-05-14",
                "timezone": "Europe/London",
            },
        )
        assert ok_resp.status_code == 200
        assert ok_resp.get_json()["data"]["full_name"] == "Alex Morgan"
        assert ok_resp.get_json()["data"]["timezone"] == "Europe/London"
        mock_upd.assert_called_once()

        # Unauthorized fields (id, user_id, role) must be rejected cleanly
        for bad_payload in (
            {"id": str(uuid.uuid4())},
            {"user_id": str(uuid.uuid4())},
            {"role": "service_role"},
            {"phone_number": "abc"},
            {"date_of_birth": "2099-01-01"},
            {"timezone": "Invalid/NotATimezone"},
            {},
        ):
            bad_resp = client.patch(
                "/api/v1/profile",
                headers={"Authorization": f"Bearer {token}"},
                json=bad_payload,
            )
            assert bad_resp.status_code == 422
            assert bad_resp.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_supabase_service_and_jwks_failures_return_safe_503(
    supabase_app: Tuple[Flask, str],
) -> None:
    app, uid = supabase_app
    client = app.test_client()
    token = _make_rs256_token(uid)

    # DB connectivity failure inside repository
    with patch(
        "app.repositories.profile_repository.create_user_supabase_client",
        side_effect=RuntimeError("db connection lost"),
    ):
        # execute_supabase_operation wraps the repo lambda; simulate failure inside execute_supabase_operation
        with patch("app.repositories.profile_repository.create_user_supabase_client") as mock_client:
            mock_client.return_value.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.side_effect = requests.ConnectionError("boom")
            r503 = client.get("/api/v1/profile", headers={"Authorization": f"Bearer {token}"})
            assert r503.status_code == 503
            assert r503.get_json()["error"]["code"] == "SUPABASE_UNAVAILABLE"

    # JWKS fetch failure
    failing_jwk = MagicMock()
    failing_jwk.get_signing_key_from_jwt.side_effect = PyJWKClientError("network timeout")
    with patch("app.middleware.auth_middleware._get_jwks_client", return_value=failing_jwk):
        r_jwks = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r_jwks.status_code == 503
        assert r_jwks.get_json()["error"]["code"] == "AUTH_UNAVAILABLE"


def test_user_scoped_client_isolation_and_storage_ownership(
    supabase_app: Tuple[Flask, str],
) -> None:
    app, uid = supabase_app
    other_uid = str(uuid.uuid4())

    with app.app_context():
        with patch(
            "app.services.supabase_service.create_client",
            side_effect=lambda *a, **kw: MagicMock(),
        ) as mock_cc:
            c1 = create_user_supabase_client("user-a-jwt")
            c2 = create_user_supabase_client("user-b-jwt")
            assert c1 is not c2
            assert mock_cc.call_args_list[0].kwargs["options"].headers["Authorization"] == "Bearer user-a-jwt"
            assert mock_cc.call_args_list[1].kwargs["options"].headers["Authorization"] == "Bearer user-b-jwt"

        with pytest.raises(ForbiddenException):
            create_private_signed_url(
                "user-a-jwt",
                uid,
                "medical-documents",
                f"{other_uid}/doc-1/bill.pdf",
            )
