"""Automated tests for OCR extraction pipeline, consent, concurrency, retry, and isolation."""

from collections.abc import Generator
import copy
from io import BytesIO
import time
from typing import Any, Dict, List, Optional
from unittest.mock import MagicMock, patch
import uuid

from cryptography.hazmat.primitives.asymmetric import rsa
from flask import Flask
import jwt
from PIL import Image
import pytest

from app import create_app
from app.middleware.error_handler import ServiceUnavailableException

_PRIV_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUB_KEY = _PRIV_KEY.public_key()
_SUPABASE_URL = "https://mock-ocr.supabase.co"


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


def _png_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (80, 80), "white").save(buf, format="PNG")
    return buf.getvalue()


class _InMemoryOcrStore:
    def __init__(self, user_a: str, user_b: str) -> None:
        self.doc_id = str(uuid.uuid4())
        self.docs: Dict[str, Dict[str, Any]] = {
            self.doc_id: {
                "id": self.doc_id,
                "user_id": user_a,
                "original_filename": "rx.png",
                "storage_path": f"{user_a}/{self.doc_id}/rx.png",
                "mime_type": "image/png",
                "file_size": 1000,
                "document_type": "unknown",
                "processing_status": "uploaded",
            }
        }
        self.extractions: List[Dict[str, Any]] = []
        self.raw_bytes = _png_bytes()

    def get_doc(self, user_ctx, document_id):
        d = self.docs.get(document_id)
        if not d or d["user_id"] != user_ctx["user_id"]:
            return None
        return copy.deepcopy(d)

    def update_doc_status(self, user_ctx, document_id, *, processing_status=None, document_type=None, expected_statuses=None):
        d = self.docs.get(document_id)
        if not d or d["user_id"] != user_ctx["user_id"]:
            return None
        if expected_statuses and d["processing_status"] not in expected_statuses:
            from app.middleware.error_handler import ConflictException
            raise ConflictException("Already processing", code="DOCUMENT_STATUS_CONFLICT")
        if processing_status is not None:
            d["processing_status"] = processing_status
        if document_type is not None:
            d["document_type"] = document_type
        return copy.deepcopy(d)

    def create_ext(self, user_ctx, data):
        row = {
            "id": str(uuid.uuid4()),
            "user_id": user_ctx["user_id"],
            **data,
            "created_at": "2026-12-09T10:00:00+00:00",
        }
        self.extractions.append(row)
        return copy.deepcopy(row)

    def get_ext(self, user_ctx, ext_id):
        for e in self.extractions:
            if e["id"] == ext_id and e["user_id"] == user_ctx["user_id"]:
                return copy.deepcopy(e)
        return None

    def get_latest_ext(self, user_ctx, doc_id):
        matches = [
            e for e in self.extractions if e["document_id"] == doc_id and e["user_id"] == user_ctx["user_id"]
        ]
        return copy.deepcopy(matches[-1]) if matches else None

    def update_ext(self, user_ctx, ext_id, updates):
        for e in self.extractions:
            if e["id"] == ext_id and e["user_id"] == user_ctx["user_id"]:
                e.update(updates)
                return copy.deepcopy(e)
        return None


@pytest.fixture()
def ocr_env() -> Generator[Dict[str, Any], None, None]:
    user_a = str(uuid.uuid4())
    user_b = str(uuid.uuid4())
    store = _InMemoryOcrStore(user_a, user_b)

    app: Flask = create_app("testing")
    app.config["SUPABASE_ENABLED"] = True
    app.config["SUPABASE_URL"] = _SUPABASE_URL
    app.config["SUPABASE_CLIENT_KEY"] = "test-pub-key"

    mock_jwks = MagicMock()
    mock_jwks.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    with (
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=mock_jwks),
        patch("app.services.ocr_service.get_document_by_id", side_effect=store.get_doc),
        patch("app.services.ocr_service.update_document_status", side_effect=store.update_doc_status),
        patch("app.services.ocr_service.create_extraction_record", side_effect=store.create_ext),
        patch("app.services.ocr_service.get_extraction_by_id", side_effect=store.get_ext),
        patch("app.services.ocr_service.get_latest_extraction_for_document", side_effect=store.get_latest_ext),
        patch("app.services.ocr_service.update_extraction_record", side_effect=store.update_ext),
        patch("app.services.ocr_service.download_private_document", return_value=store.raw_bytes),
    ):
        yield {
            "client": app.test_client(),
            "store": store,
            "doc_id": store.doc_id,
            "headers_a": {"Authorization": f"Bearer {_make_token(user_a)}"},
            "headers_b": {"Authorization": f"Bearer {_make_token(user_b)}"},
        }


def test_consent_required_concurrent_guard_and_multipage_duplicate_flag(ocr_env: Dict[str, Any]) -> None:
    client = ocr_env["client"]
    doc_id = ocr_env["doc_id"]
    headers_a = ocr_env["headers_a"]
    headers_b = ocr_env["headers_b"]

    # Missing/false consent rejected with 422
    no_consent = client.post(
        f"/api/v1/ocr/extract/{doc_id}",
        headers=headers_a,
        json={"consent_given": False},
    )
    assert no_consent.status_code == 422

    # Simultaneous extraction blocked with 409
    ocr_env["store"].docs[doc_id]["processing_status"] = "processing"
    busy = client.post(
        f"/api/v1/ocr/extract/{doc_id}",
        headers=headers_a,
        json={"consent_given": True},
    )
    assert busy.status_code == 409
    ocr_env["store"].docs[doc_id]["processing_status"] = "uploaded"

    # Successful extraction with multipage duplicate & unreadable item
    grok_mock_result = {
        "model_name": "grok-vision-test",
        "duration_ms": 123.4,
        "parsed_json": {
            "document_type": "medical_bill",
            "medicines": [
                {
                    "medicine_name": "Paracetamol",
                    "strength": "500 mg",
                    "medicine_form": "tablet",
                    "quantity": 10,
                    "page_number": 1,
                    "needs_review": False,
                    "uncertain_fields": [],
                },
                {
                    "medicine_name": "paracetamol",
                    "strength": "500 mg",
                    "page_number": 2,
                    "needs_review": True,
                    "uncertain_fields": ["strength"],
                },
                {
                    "medicine_name": None,
                    "source_text": "illegible smudge",
                    "page_number": 2,
                    "needs_review": True,
                    "uncertain_fields": ["medicine_name"],
                },
            ],
            "warnings": [],
        },
    }
    with patch("app.services.ocr_service.analyze_document_images", return_value=grok_mock_result):
        ok = client.post(
            f"/api/v1/ocr/extract/{doc_id}",
            headers=headers_a,
            json={"consent_given": True},
        )
    assert ok.status_code == 200
    ext = ok.get_json()["data"]["extraction"]
    assert ext["document_type"] == "medical_bill"
    assert len(ext["items"]) == 3
    assert ext["items"][0]["possible_duplicate"] is True
    assert ext["items"][1]["possible_duplicate"] is True
    assert ext["items"][2]["medicine_name"] is None
    assert "medicine_name" in ext["items"][2]["uncertain_fields"]

    # Cross-user retrieval blocked with 404
    assert client.get(f"/api/v1/ocr/extractions/{ext['id']}", headers=headers_b).status_code == 404


def test_failed_extraction_sets_error_code_and_retry_recovers(ocr_env: Dict[str, Any]) -> None:
    client = ocr_env["client"]
    doc_id = ocr_env["doc_id"]
    headers_a = ocr_env["headers_a"]

    with patch(
        "app.services.ocr_service.analyze_document_images",
        side_effect=ServiceUnavailableException("timeout", code="GROK_TIMEOUT"),
    ):
        fail = client.post(
            f"/api/v1/ocr/extract/{doc_id}",
            headers=headers_a,
            json={"consent_given": True},
        )
    assert fail.status_code == 503
    assert ocr_env["store"].docs[doc_id]["processing_status"] == "failed"
    ext_id = ocr_env["store"].extractions[0]["id"]
    assert ocr_env["store"].extractions[0]["error_code"] == "GROK_TIMEOUT"

    # Retry succeeds
    recovered_json = {
        "model_name": "grok-vision-test",
        "duration_ms": 80.0,
        "parsed_json": {
            "document_type": "prescription",
            "medicines": [{"medicine_name": "Metformin", "strength": "500 mg"}],
            "warnings": [],
        },
    }
    with patch("app.services.ocr_service.analyze_document_images", return_value=recovered_json):
        retry = client.post(f"/api/v1/ocr/extractions/{ext_id}/retry", headers=headers_a)
    assert retry.status_code == 200
    assert ocr_env["store"].docs[doc_id]["processing_status"] == "completed"
    assert retry.get_json()["data"]["extraction"]["error_code"] is None
