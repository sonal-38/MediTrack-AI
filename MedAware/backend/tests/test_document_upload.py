"""Automated tests for medical document upload validation, private storage, and deletion."""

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
import pymupdf
import pytest

from app import create_app

_PRIV_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUB_KEY = _PRIV_KEY.public_key()
_SUPABASE_URL = "https://mock-doc.supabase.co"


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


def _make_image_bytes(fmt: str = "PNG") -> bytes:
    buf = BytesIO()
    Image.new("RGB", (120, 80), "white").save(buf, format=fmt)
    return buf.getvalue()


def _make_pdf_bytes(pages: int = 1, encrypt_password: Optional[str] = None) -> bytes:
    doc = pymupdf.open()
    for idx in range(pages):
        page = doc.new_page()
        page.insert_text((72, 72), f"Page {idx + 1}: Paracetamol 500 mg")
    if encrypt_password:
        raw = doc.tobytes(
            encryption=pymupdf.PDF_ENCRYPT_AES_256,
            owner_pw=encrypt_password,
            user_pw=encrypt_password,
        )
    else:
        raw = doc.tobytes()
    doc.close()
    return raw


class _InMemoryDocStore:
    def __init__(self) -> None:
        self.storage: Dict[str, bytes] = {}
        self.docs: List[Dict[str, Any]] = []
        self.fail_db_insert = False

    def upload(self, user_context, document_id, generated_filename, content_bytes, mime_type):
        path = f"{user_context['user_id']}/{document_id}/{generated_filename}"
        self.storage[path] = content_bytes
        return path

    def delete_storage(self, user_context, storage_path):
        assert storage_path.startswith(f"{user_context['user_id']}/")
        self.storage.pop(storage_path, None)

    def create_doc(self, user_context, data):
        if self.fail_db_insert:
            raise RuntimeError("Simulated DB insert failure")
        row = {**data, "user_id": user_context["user_id"], "created_at": "2026-12-09T10:00:00+00:00"}
        self.docs.append(row)
        return copy.deepcopy(row)

    def get_docs(self, user_context, *, page=1, limit=20):
        uid = user_context["user_id"]
        rows = [copy.deepcopy(d) for d in self.docs if d["user_id"] == uid]
        return rows, len(rows)

    def get_doc_by_id(self, user_context, document_id):
        uid = user_context["user_id"]
        for d in self.docs:
            if d["id"] == document_id and d["user_id"] == uid:
                return copy.deepcopy(d)
        return None

    def delete_doc(self, user_context, document_id):
        uid = user_context["user_id"]
        before = len(self.docs)
        self.docs = [d for d in self.docs if not (d["id"] == document_id and d["user_id"] == uid)]
        return len(self.docs) < before


@pytest.fixture()
def upload_env() -> Generator[Dict[str, Any], None, None]:
    store = _InMemoryDocStore()
    user_a = str(uuid.uuid4())
    user_b = str(uuid.uuid4())

    app: Flask = create_app("testing")
    app.config["SUPABASE_ENABLED"] = True
    app.config["SUPABASE_URL"] = _SUPABASE_URL
    app.config["SUPABASE_CLIENT_KEY"] = "test-pub-key"

    mock_jwks = MagicMock()
    mock_jwks.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    with (
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=mock_jwks),
        patch("app.services.document_service.upload_private_document", side_effect=store.upload),
        patch("app.services.document_service.delete_private_document", side_effect=store.delete_storage),
        patch("app.services.document_service.create_document_record", side_effect=store.create_doc),
        patch("app.services.document_service.get_documents", side_effect=store.get_docs),
        patch("app.services.document_service.get_document_by_id", side_effect=store.get_doc_by_id),
        patch("app.services.document_service.delete_document_record", side_effect=store.delete_doc),
        patch("app.services.document_service.get_extractions_for_document_ids", return_value={}),
        patch("app.services.document_service.get_latest_extraction_for_document", return_value=None),
        patch(
            "app.services.document_service.create_document_preview_url",
            side_effect=lambda user_context, storage_path, expires_in_seconds=300: {
                "preview_url": f"https://signed.example/{storage_path}?token=short",
                "expires_in_seconds": expires_in_seconds,
            },
        ),
    ):
        yield {
            "app": app,
            "client": app.test_client(),
            "store": store,
            "user_a": user_a,
            "user_b": user_b,
            "headers_a": {"Authorization": f"Bearer {_make_token(user_a)}"},
            "headers_b": {"Authorization": f"Bearer {_make_token(user_b)}"},
        }


def test_valid_jpg_png_and_multipage_pdf_uploads_and_ownership(upload_env: Dict[str, Any]) -> None:
    client = upload_env["client"]
    headers_a = upload_env["headers_a"]
    headers_b = upload_env["headers_b"]

    for filename, raw, mime in [
        ("rx.jpg", _make_image_bytes("JPEG"), "image/jpeg"),
        ("rx.png", _make_image_bytes("PNG"), "image/png"),
        ("bill.pdf", _make_pdf_bytes(pages=3), "application/pdf"),
    ]:
        resp = client.post(
            "/api/v1/documents/upload",
            headers=headers_a,
            data={"file": (BytesIO(raw), filename, mime)},
            content_type="multipart/form-data",
        )
        assert resp.status_code == 201
        doc = resp.get_json()["data"]["document"]
        assert doc["storage_path"].startswith(f"{upload_env['user_a']}/{doc['id']}/")

    # List returns 3 docs for User A, 0 for User B
    assert client.get("/api/v1/documents", headers=headers_a).get_json()["data"]["total"] == 3
    assert client.get("/api/v1/documents", headers=headers_b).get_json()["data"]["total"] == 0

    first_doc_id = upload_env["store"].docs[0]["id"]
    # Preview URL works for owner, 404 for User B
    prev = client.get(f"/api/v1/documents/{first_doc_id}/preview", headers=headers_a)
    assert prev.status_code == 200
    assert "signed.example" in prev.get_json()["data"]["preview_url"]
    assert client.get(f"/api/v1/documents/{first_doc_id}/preview", headers=headers_b).status_code == 404

    # Delete removes storage and DB while preserving confirmed medicines
    deleted = client.delete(f"/api/v1/documents/{first_doc_id}", headers=headers_a)
    assert deleted.status_code == 200
    assert deleted.get_json()["data"]["confirmed_medicines_preserved"] is True


def test_invalid_corrupted_encrypted_oversized_and_excess_pages_rejected(
    upload_env: Dict[str, Any],
) -> None:
    client = upload_env["client"]
    headers_a = upload_env["headers_a"]

    # Invalid extension
    r_ext = client.post(
        "/api/v1/documents/upload",
        headers=headers_a,
        data={"file": (BytesIO(b"hello"), "notes.txt", "text/plain")},
        content_type="multipart/form-data",
    )
    assert r_ext.status_code == 400

    # Spoofed MIME / signature mismatch
    r_sig = client.post(
        "/api/v1/documents/upload",
        headers=headers_a,
        data={"file": (BytesIO(b"not-a-png"), "fake.png", "image/png")},
        content_type="multipart/form-data",
    )
    assert r_sig.status_code == 400

    # Corrupted JPEG signature
    r_corrupt = client.post(
        "/api/v1/documents/upload",
        headers=headers_a,
        data={"file": (BytesIO(b"\xff\xd8\xffcorrupted"), "bad.jpg", "image/jpeg")},
        content_type="multipart/form-data",
    )
    assert r_corrupt.status_code == 400

    # Encrypted PDF rejected
    r_enc = client.post(
        "/api/v1/documents/upload",
        headers=headers_a,
        data={"file": (BytesIO(_make_pdf_bytes(1, encrypt_password="secret")), "enc.pdf", "application/pdf")},
        content_type="multipart/form-data",
    )
    assert r_enc.status_code == 400
    assert r_enc.get_json()["error"]["code"] == "ENCRYPTED_PDF_NOT_SUPPORTED"

    # > 5 pages PDF rejected
    r_pages = client.post(
        "/api/v1/documents/upload",
        headers=headers_a,
        data={"file": (BytesIO(_make_pdf_bytes(6)), "long.pdf", "application/pdf")},
        content_type="multipart/form-data",
    )
    assert r_pages.status_code == 400
    assert r_pages.get_json()["error"]["code"] == "PDF_PAGE_LIMIT_EXCEEDED"

    # Oversized file (> 10 MB) -> 413
    upload_env["app"].config["MAX_DOCUMENT_SIZE_BYTES"] = 100
    r_big = client.post(
        "/api/v1/documents/upload",
        headers=headers_a,
        data={"file": (BytesIO(_make_image_bytes("PNG")), "big.png", "image/png")},
        content_type="multipart/form-data",
    )
    assert r_big.status_code == 413


def test_orphan_storage_cleanup_when_db_insert_fails(upload_env: Dict[str, Any]) -> None:
    upload_env["store"].fail_db_insert = True
    resp = upload_env["client"].post(
        "/api/v1/documents/upload",
        headers=upload_env["headers_a"],
        data={"file": (BytesIO(_make_image_bytes("PNG")), "rx.png", "image/png")},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 500
    assert upload_env["store"].storage == {}
