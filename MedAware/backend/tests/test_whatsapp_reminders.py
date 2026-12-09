"""Automated tests for Twilio WhatsApp configuration, verification, grouped reminders, parser, webhooks, and notifications."""

from collections.abc import Generator
from contextlib import ExitStack
from datetime import datetime, timedelta, timezone
import time
from typing import Any, Dict, List, Optional
from unittest.mock import MagicMock, patch
import uuid

from cryptography.hazmat.primitives.asymmetric import rsa
from flask import Flask
import jwt
import pytest

from app import create_app
from app.services.reminder_message_builder import build_grouped_whatsapp_reminder_text
from app.services.twilio_service import normalize_e164_phone, validate_twilio_configuration
from app.services.whatsapp_reply_parser import parse_whatsapp_reply
from app.services.whatsapp_reply_service import (
    process_incoming_whatsapp_message,
    process_whatsapp_delivery_status,
)

_PRIV_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUB_KEY = _PRIV_KEY.public_key()
_SUPABASE_URL = "https://mock-wa.supabase.co"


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


class _FakeTableQuery:
    """Lightweight table query builder for in-memory worker/webhook tests."""

    def __init__(self, store: "_InMemoryWhatsAppStore", table_name: str) -> None:
        self.store = store
        self.table_name = table_name
        self._op = "select"
        self._filters: List[tuple[str, str, Any]] = []
        self._payload: Any = None
        self._limit: Optional[int] = None
        self._order_col: Optional[str] = None
        self._order_desc: bool = False

    def select(self, *_args, **_kwargs):
        self._op = "select"
        return self

    def insert(self, payload):
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload):
        self._op = "update"
        self._payload = payload
        return self

    def upsert(self, payload, **_kwargs):
        self._op = "upsert"
        self._payload = payload
        return self

    def eq(self, col: str, val: Any):
        self._filters.append(("eq", col, val))
        return self

    def neq(self, col: str, val: Any):
        self._filters.append(("neq", col, val))
        return self

    def gte(self, col: str, val: Any):
        self._filters.append(("gte", col, val))
        return self

    def in_(self, col: str, vals: List[Any]):
        self._filters.append(("in", col, set(vals)))
        return self

    def order(self, col: str, desc: bool = False):
        self._order_col = col
        self._order_desc = desc
        return self

    def limit(self, n: int):
        self._limit = n
        return self

    def _matches(self, row: Dict[str, Any]) -> bool:
        for op, col, val in self._filters:
            rv = row.get(col)
            if op == "eq" and rv != val:
                return False
            if op == "neq" and rv == val:
                return False
            if op == "in" and rv not in val:
                return False
            if op == "gte" and (rv is None or str(rv) < str(val)):
                return False
        return True

    def execute(self):
        rows = self.store.tables[self.table_name]
        resp = MagicMock()

        if self._op == "select":
            matched = [dict(r) for r in rows if self._matches(r)]
            if self._order_col:
                matched.sort(key=lambda r: str(r.get(self._order_col) or ""), reverse=self._order_desc)
            if self._limit is not None:
                matched = matched[: self._limit]
            resp.data = matched
            resp.count = len(matched)
            return resp

        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in items:
                rec = {"id": str(uuid.uuid4()), **item}
                if "created_at" not in rec:
                    rec["created_at"] = datetime.now(timezone.utc).isoformat()
                rows.append(rec)
                inserted.append(dict(rec))
            resp.data = inserted
            return resp

        if self._op == "update":
            updated = []
            for r in rows:
                if self._matches(r):
                    r.update(self._payload)
                    updated.append(dict(r))
            resp.data = updated
            return resp

        if self._op == "upsert":
            sid = self._payload.get("twilio_message_sid")
            existing = next((r for r in rows if sid and r.get("twilio_message_sid") == sid), None)
            if existing:
                existing.update(self._payload)
                resp.data = [dict(existing)]
            else:
                rec = {"id": str(uuid.uuid4()), **self._payload}
                rows.append(rec)
                resp.data = [dict(rec)]
            return resp

        resp.data = []
        return resp


class _InMemoryWhatsAppStore:
    def __init__(self) -> None:
        self.user_a = str(uuid.uuid4())
        self.user_b = str(uuid.uuid4())
        self.tables: Dict[str, List[Dict[str, Any]]] = {
            "reminder_preferences": [],
            "phone_verifications": [],
            "whatsapp_reminders": [],
            "whatsapp_reminder_items": [],
            "incoming_whatsapp_messages": [],
            "dose_records": [],
            "reminder_jobs": [],
            "notifications": [],
        }

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)


@pytest.fixture()
def wa_app_env() -> Generator[tuple[Flask, _InMemoryWhatsAppStore], None, None]:
    store = _InMemoryWhatsAppStore()
    fake_jwk = MagicMock()
    fake_jwk.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    patches = [
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=fake_jwk),
        patch(
            "app.repositories.notification_repository.create_user_supabase_client",
            return_value=store,
        ),
        patch(
            "app.repositories.notification_repository.create_service_role_supabase_client",
            return_value=store,
        ),
        patch(
            "app.services.whatsapp_reply_service.create_service_role_supabase_client",
            return_value=store,
        ),
    ]
    with ExitStack() as stack:
        for p in patches:
            stack.enter_context(p)
        app = create_app("testing")
        app.config["SUPABASE_ENABLED"] = True
        app.config["SUPABASE_URL"] = _SUPABASE_URL
        app.config["SUPABASE_PUBLISHABLE_KEY"] = "sb_publishable_test_key"
        app.config["TWILIO_ENABLED"] = True
        app.config["TWILIO_ACCOUNT_SID"] = "AC_TEST_SID"
        app.config["TWILIO_AUTH_TOKEN"] = "test_twilio_auth_token_123"
        app.config["TWILIO_WHATSAPP_NUMBER"] = "whatsapp:+14155238886"
        app.config["TWILIO_SANDBOX_MODE"] = True
        yield app, store


def test_twilio_config_and_phone_normalization() -> None:
    assert normalize_e164_phone("whatsapp:+91 98765 43210") == "+919876543210"
    assert normalize_e164_phone("+1 (415) 523-8886") == "+14155238886"

    app = create_app("testing")
    app.config["TWILIO_ENABLED"] = False
    with app.app_context():
        with pytest.raises(Exception) as exc_info:
            validate_twilio_configuration()
        assert "TWILIO_DISABLED" in str(getattr(exc_info.value, "code", ""))


def test_deterministic_whatsapp_reply_parser() -> None:
    assert parse_whatsapp_reply("1. Yes")["actions"] == [{"item_number": 1, "action": "yes"}]

    multi = parse_whatsapp_reply("1. Yes\n2. Yes\n3. No")
    assert multi["command"] == "items"
    assert multi["actions"] == [
        {"item_number": 1, "action": "yes"},
        {"item_number": 2, "action": "yes"},
        {"item_number": 3, "action": "no"},
    ]

    inline = parse_whatsapp_reply("1 yes 2 skip")
    assert inline["actions"] == [
        {"item_number": 1, "action": "yes"},
        {"item_number": 2, "action": "skip"},
    ]

    prefixed = parse_whatsapp_reply("R7K2 1. Yes 2. Yes")
    assert prefixed["reminder_code"] == "R7K2"
    assert prefixed["command"] == "items"

    all_yes = parse_whatsapp_reply("ALL YES")
    assert all_yes["command"] == "all_yes"

    assert parse_whatsapp_reply("STOP")["command"] == "stop"
    assert parse_whatsapp_reply("1 yes actually no")["command"] == "contradictory"
    assert parse_whatsapp_reply("1. Yes 1. No")["command"] == "contradictory"
    assert parse_whatsapp_reply("how are you?")["command"] == "unknown"


def test_grouped_reminder_builder_respects_privacy_preference() -> None:
    items = [
        {"item_number": 1, "medicine_name_snapshot": "Panexira 500"},
        {"item_number": 2, "medicine_name_snapshot": "Cetrix 10"},
    ]
    with_names = build_grouped_whatsapp_reminder_text(
        scheduled_time_label="9:00 AM",
        reminder_code="R7K2",
        items=items,
        include_medicine_names=True,
    )
    assert "1. Panexira 500" in with_names
    assert "Reminder reference: R7K2" in with_names

    private_msg = build_grouped_whatsapp_reminder_text(
        scheduled_time_label="9:00 AM",
        reminder_code="R7K2",
        items=items,
        include_medicine_names=False,
    )
    assert "Panexira" not in private_msg
    assert "2 medicines scheduled for 9:00 AM" in private_msg
    assert "Reminder reference: R7K2" in private_msg


def test_whatsapp_verification_and_preferences_flow(
    wa_app_env: tuple[Flask, _InMemoryWhatsAppStore],
) -> None:
    app, store = wa_app_env
    client = app.test_client()
    headers_a = {"Authorization": f"Bearer {_make_token(store.user_a)}"}
    headers_b = {"Authorization": f"Bearer {_make_token(store.user_b)}"}

    # Unauthenticated rejected
    assert client.get("/api/v1/notifications/preferences").status_code == 401

    # Cannot enable WhatsApp before verification
    bad_enable = client.patch(
        "/api/v1/notifications/preferences",
        headers=headers_a,
        json={"whatsapp_enabled": True, "whatsapp_consent": True},
    )
    assert bad_enable.status_code == 400

    # Request OTP -> capture sent code from mocked Twilio body, verify hash stored (not plaintext)
    captured_bodies: List[str] = []

    def _fake_send(to_phone: str, **kwargs):
        captured_bodies.append(kwargs.get("body") or "")
        return {"message_sid": "SM_OTP_1", "status": "queued", "to": to_phone, "from": "whatsapp:+14155238886"}

    with patch("app.services.notification_service.send_whatsapp_message", side_effect=_fake_send):
        req_resp = client.post(
            "/api/v1/whatsapp/verification/request",
            headers=headers_a,
            json={"phone_number": "9876543210", "country_code": "+91"},
        )
        assert req_resp.status_code == 200
        assert len(store.tables["phone_verifications"]) == 1
        otp_code = captured_bodies[0].split("code: ")[1][:6]
        assert store.tables["phone_verifications"][0]["verification_code_hash"] != otp_code

        # Wrong OTP increments attempts
        wrong_resp = client.post(
            "/api/v1/whatsapp/verification/confirm",
            headers=headers_a,
            json={"phone_number": "+919876543210", "code": "000000"},
        )
        assert wrong_resp.status_code == 400

        # Valid OTP succeeds
        ok_resp = client.post(
            "/api/v1/whatsapp/verification/confirm",
            headers=headers_a,
            json={"phone_number": "+919876543210", "code": otp_code},
        )
        assert ok_resp.status_code == 200
        assert ok_resp.get_json()["data"]["verified"] is True

        # User B cannot claim the same verified number
        dup_resp = client.post(
            "/api/v1/whatsapp/verification/request",
            headers=headers_b,
            json={"phone_number": "+919876543210"},
        )
        assert dup_resp.status_code == 409


def test_webhook_signature_dose_sync_idempotency_and_stop_opt_out(
    wa_app_env: tuple[Flask, _InMemoryWhatsAppStore],
) -> None:
    app, store = wa_app_env
    client = app.test_client()
    uid = store.user_a

    # Seed verified user, 3 doses, and 1 grouped reminder batch R7K2
    store.tables["reminder_preferences"].append(
        {
            "id": str(uuid.uuid4()),
            "user_id": uid,
            "whatsapp_phone_number": "+919876543210",
            "whatsapp_verified": True,
            "whatsapp_consent": True,
            "whatsapp_enabled": True,
            "include_medicine_names": True,
            "timezone": "Asia/Kolkata",
        }
    )
    d1, d2, d3 = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    for did in (d1, d2, d3):
        store.tables["dose_records"].append(
            {
                "id": did,
                "user_id": uid,
                "status": "pending",
                "actual_taken_at": None,
                "confirmed_at": None,
                "confirmation_source": None,
            }
        )
    batch_id = str(uuid.uuid4())
    store.tables["whatsapp_reminders"].append(
        {
            "id": batch_id,
            "user_id": uid,
            "reminder_code": "R7K2",
            "scheduled_at": now_iso,
            "expires_at": (datetime.now(timezone.utc) + timedelta(hours=6)).isoformat(),
            "twilio_message_sid": "SM_BATCH_1",
            "delivery_status": "sent",
        }
    )
    store.tables["whatsapp_reminder_items"].extend(
        [
            {"id": str(uuid.uuid4()), "reminder_id": batch_id, "user_id": uid, "dose_id": d1, "item_number": 1, "medicine_name_snapshot": "Panexira 500", "response_status": "pending"},
            {"id": str(uuid.uuid4()), "reminder_id": batch_id, "user_id": uid, "dose_id": d2, "item_number": 2, "medicine_name_snapshot": "Cetrix 10", "response_status": "pending"},
            {"id": str(uuid.uuid4()), "reminder_id": batch_id, "user_id": uid, "dose_id": d3, "item_number": 3, "medicine_name_snapshot": "Pantorid 40", "response_status": "pending"},
        ]
    )

    # Invalid signature rejected
    bad_sig = client.post(
        "/api/v1/webhooks/whatsapp",
        data={"From": "whatsapp:+919876543210", "Body": "1. Yes", "MessageSid": "SM_BAD"},
        headers={"X-Twilio-Signature": "invalid"},
    )
    assert bad_sig.status_code == 403

    # Valid signature processes 1. Yes, 2. Skip, 3. No
    with patch("app.routes.whatsapp_routes.validate_twilio_webhook_signature", return_value=True):
        ok_hook = client.post(
            "/api/v1/webhooks/whatsapp",
            data={
                "From": "whatsapp:+919876543210",
                "Body": "1. Yes\n2. Skip\n3. No",
                "MessageSid": "SM_IN_1",
            },
            headers={"X-Twilio-Signature": "valid"},
        )
        assert ok_hook.status_code == 200
        xml_body = ok_hook.get_data(as_text=True)
        assert "Panexira 500 - Taken" in xml_body
        assert "Cetrix 10 - Skipped" in xml_body
        assert "Pantorid 40 - Not taken yet" in xml_body

        # Check dose_records updates & actual_taken_at kept separate
        by_id = {d["id"]: d for d in store.tables["dose_records"]}
        assert by_id[d1]["status"] == "taken"
        assert by_id[d1]["confirmation_source"] == "whatsapp"
        assert by_id[d1]["confirmed_at"] is not None
        assert by_id[d1]["actual_taken_at"] is None
        assert by_id[d2]["status"] == "skipped"
        assert by_id[d3]["status"] == "pending"

        # Duplicate MessageSid ignored cleanly
        dup_res = process_incoming_whatsapp_message(
            from_raw="whatsapp:+919876543210",
            body_raw="1. Yes",
            message_sid="SM_IN_1",
            client=store,
        )
        assert dup_res["status"] == "duplicate_ignored"

        # Delivery status callback updates reminder delivery_status without changing adherence
        status_resp = client.post(
            "/api/v1/webhooks/whatsapp/status",
            data={"MessageSid": "SM_BATCH_1", "MessageStatus": "delivered"},
            headers={"X-Twilio-Signature": "valid"},
        )
        assert status_resp.status_code == 200
        assert store.tables["whatsapp_reminders"][0]["delivery_status"] == "delivered"

        # STOP opt-out revokes consent
        stop_resp = client.post(
            "/api/v1/webhooks/whatsapp",
            data={"From": "whatsapp:+919876543210", "Body": "STOP", "MessageSid": "SM_STOP_1"},
            headers={"X-Twilio-Signature": "valid"},
        )
        assert stop_resp.status_code == 200
        assert store.tables["reminder_preferences"][0]["whatsapp_consent"] is False
        assert store.tables["reminder_preferences"][0]["whatsapp_enabled"] is False
