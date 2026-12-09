"""Automated tests for human-reviewed OCR medicine editing and idempotent confirmation."""

from collections.abc import Generator
import copy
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
_SUPABASE_URL = "https://mock-confirm.supabase.co"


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


class _InMemoryConfirmStore:
    def __init__(self, user_id: str) -> None:
        self.user_id = user_id
        self.ext_id = str(uuid.uuid4())
        self.doc_id = str(uuid.uuid4())
        self.item_1 = str(uuid.uuid4())
        self.item_2 = str(uuid.uuid4())
        self.item_3 = str(uuid.uuid4())
        self.medicines: List[Dict[str, Any]] = []

        raw_items = [
            {
                "item_id": self.item_1,
                "medicine_name": "Paracetamol",
                "strength": "500 mg",
                "medicine_form": "tablet",
                "decision": "pending",
                "confirmed_medicine_id": None,
            },
            {
                "item_id": self.item_2,
                "medicine_name": "WrongItem",
                "strength": "10 mg",
                "medicine_form": "tablet",
                "decision": "pending",
                "confirmed_medicine_id": None,
            },
            {
                "item_id": self.item_3,
                "medicine_name": None,
                "strength": "250 mg",
                "medicine_form": "capsule",
                "decision": "pending",
                "confirmed_medicine_id": None,
            },
        ]
        self.extraction: Dict[str, Any] = {
            "id": self.ext_id,
            "user_id": user_id,
            "document_id": self.doc_id,
            "extracted_data": {
                "document_type": "medical_bill",
                "warnings": [],
                "raw_items": copy.deepcopy(raw_items),
                "items": copy.deepcopy(raw_items),
            },
            "review_status": "pending_review",
            "model_name": "grok-vision-test",
            "error_code": None,
            "confirmed_at": None,
        }

    def get_ext(self, user_ctx, ext_id):
        if ext_id == self.ext_id and user_ctx["user_id"] == self.user_id:
            return copy.deepcopy(self.extraction)
        return None

    def update_ext(self, user_ctx, ext_id, updates):
        if ext_id == self.ext_id and user_ctx["user_id"] == self.user_id:
            self.extraction.update(updates)
            return copy.deepcopy(self.extraction)
        return None

    def find_existing_med(self, user_ctx, ext_id, item_id):
        for m in self.medicines:
            if (
                m["user_id"] == user_ctx["user_id"]
                and m.get("ocr_extraction_id") == ext_id
                and m.get("ocr_item_id") == item_id
            ):
                return copy.deepcopy(m)
        return None

    def create_med(self, user_ctx, data):
        med = {"id": str(uuid.uuid4()), "user_id": user_ctx["user_id"], **data}
        self.medicines.append(med)
        return copy.deepcopy(med)


@pytest.fixture()
def confirm_env() -> Generator[Dict[str, Any], None, None]:
    user_id = str(uuid.uuid4())
    store = _InMemoryConfirmStore(user_id)

    app: Flask = create_app("testing")
    app.config["SUPABASE_ENABLED"] = True
    app.config["SUPABASE_URL"] = _SUPABASE_URL
    app.config["SUPABASE_CLIENT_KEY"] = "test-pub-key"

    mock_jwks = MagicMock()
    mock_jwks.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    with (
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=mock_jwks),
        patch("app.services.ocr_service.get_extraction_by_id", side_effect=store.get_ext),
        patch("app.services.ocr_service.update_extraction_record", side_effect=store.update_ext),
        patch("app.services.ocr_service.find_existing_confirmed_ocr_medicine", side_effect=store.find_existing_med),
        patch("app.services.ocr_service.create_medicine", side_effect=store.create_med),
    ):
        yield {
            "client": app.test_client(),
            "store": store,
            "headers": {"Authorization": f"Bearer {_make_token(user_id)}"},
        }


def test_review_edit_partial_confirm_reject_and_idempotency(confirm_env: Dict[str, Any]) -> None:
    client = confirm_env["client"]
    store = confirm_env["store"]
    headers = confirm_env["headers"]

    # 1. Accepting item_3 with missing medicine_name is blocked
    missing_name = client.post(
        f"/api/v1/ocr/extractions/{store.ext_id}/confirm",
        headers=headers,
        json={"accepted_item_ids": [store.item_3]},
    )
    assert missing_name.status_code == 400
    assert missing_name.get_json()["error"]["code"] == "MISSING_ACCEPTED_MEDICINE_NAME"

    # 2. Edit item_1, reject item_2, leave item_3 pending via PATCH /review
    rev = client.patch(
        f"/api/v1/ocr/extractions/{store.ext_id}/review",
        headers=headers,
        json={
            "items": [
                {
                    "item_id": store.item_1,
                    "medicine_name": "Paracetamol Edited",
                    "prescribed_dosage": "1 tablet",
                    "decision": "accepted",
                },
                {"item_id": store.item_2, "decision": "rejected"},
            ]
        },
    )
    assert rev.status_code == 200
    # Original raw_items remain preserved untouched!
    assert store.extraction["extracted_data"]["raw_items"][0]["medicine_name"] == "Paracetamol"
    assert len(store.medicines) == 0  # Review alone does NOT create medicines

    # 3. Partial confirmation saves ONLY item_1 with source='ocr_confirmed'
    conf1 = client.post(
        f"/api/v1/ocr/extractions/{store.ext_id}/confirm",
        headers=headers,
        json={
            "accepted_item_ids": [store.item_1],
            "rejected_item_ids": [store.item_2],
        },
    )
    assert conf1.status_code == 200
    d1 = conf1.get_json()["data"]
    assert len(d1["created_medicine_ids"]) == 1
    assert d1["accepted_count"] == 1
    assert d1["rejected_count"] == 1
    assert d1["pending_count"] == 1
    assert store.medicines[0]["source"] == "ocr_confirmed"
    assert store.medicines[0]["medicine_name"] == "Paracetamol Edited"

    # 4. Repeating confirmation is idempotent (creates 0 duplicates)
    conf2 = client.post(
        f"/api/v1/ocr/extractions/{store.ext_id}/confirm",
        headers=headers,
        json={"accepted_item_ids": [store.item_1]},
    )
    assert conf2.status_code == 200
    d2 = conf2.get_json()["data"]
    assert d2["created_medicine_ids"] == []
    assert d2["already_confirmed_medicine_ids"] == d1["created_medicine_ids"]
    assert len(store.medicines) == 1
