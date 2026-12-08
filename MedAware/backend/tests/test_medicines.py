"""Comprehensive unit tests for Medicine Management REST APIs and ownership checks."""

from collections.abc import Generator
import copy
import time
from typing import Any, Dict, List, Optional, Tuple
from unittest.mock import MagicMock, patch
import uuid

from cryptography.hazmat.primitives.asymmetric import rsa
from flask import Flask
import jwt
import pytest
import requests

from app import create_app

_PRIV_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUB_KEY = _PRIV_KEY.public_key()
_SUPABASE_URL = "https://mock-meds.supabase.co"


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


class _InMemoryMedicineStore:
    """Thread-local mock replicating user-scoped Supabase RLS + repository state."""

    def __init__(self) -> None:
        self.rows: List[Dict[str, Any]] = []
        self.schedules: List[Dict[str, Any]] = []
        self.dose_records: List[Dict[str, Any]] = []
        self.symptom_assocs: List[Dict[str, Any]] = []

    def create(self, user_ctx: Dict[str, Any], data: Dict[str, Any]) -> Dict[str, Any]:
        uid = user_ctx["user_id"]
        idx = len(self.rows) + 1
        row = {
            "id": str(uuid.uuid4()),
            "user_id": uid,
            "medicine_name": data["medicine_name"],
            "generic_name": data.get("generic_name"),
            "strength": data.get("strength"),
            "medicine_form": data.get("medicine_form", "Tablet"),
            "prescribed_dosage": data.get("prescribed_dosage"),
            "prescribed_by": data.get("prescribed_by"),
            "purpose": data.get("purpose"),
            "start_date": data.get("start_date"),
            "end_date": data.get("end_date"),
            "instructions": data.get("instructions"),
            "source": data.get("source", "manual"),
            "status": data.get("status", "active"),
            "created_at": f"2026-12-08T10:{idx:02d}:00Z",
            "updated_at": f"2026-12-08T10:{idx:02d}:00Z",
        }
        self.rows.append(row)
        return copy.deepcopy(row)

    def get_many(self, user_ctx: Dict[str, Any], filters: Any) -> Tuple[List[Dict[str, Any]], int]:
        uid = user_ctx["user_id"]
        matched = [r for r in self.rows if r["user_id"] == uid]
        if filters.status != "all":
            matched = [r for r in matched if r["status"] == filters.status]
        if filters.medicine_form:
            matched = [r for r in matched if r["medicine_form"] == filters.medicine_form]
        if filters.source != "all":
            matched = [r for r in matched if r["source"] == filters.source]
        if filters.search:
            q = filters.search.lower()
            matched = [
                r
                for r in matched
                if q in r["medicine_name"].lower()
                or q in (r.get("generic_name") or "").lower()
            ]
        matched.sort(
            key=lambda r: (r.get(filters.sort_by) or "", r["id"]),
            reverse=(filters.sort_order == "desc"),
        )
        total = len(matched)
        start = (filters.page - 1) * filters.limit
        return copy.deepcopy(matched[start : start + filters.limit]), total

    def get_one(self, user_ctx: Dict[str, Any], mid: str) -> Optional[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        for r in self.rows:
            if r["id"] == mid and r["user_id"] == uid:
                return copy.deepcopy(r)
        return None

    def update(self, user_ctx: Dict[str, Any], mid: str, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        for r in self.rows:
            if r["id"] == mid and r["user_id"] == uid:
                r.update(data)
                r["updated_at"] = "2026-12-08T12:00:00Z"
                return copy.deepcopy(r)
        return None

    def archive(self, user_ctx: Dict[str, Any], mid: str) -> Optional[Dict[str, Any]]:
        return self.update(user_ctx, mid, {"status": "archived"})

    def restore(self, user_ctx: Dict[str, Any], mid: str) -> Optional[Dict[str, Any]]:
        return self.update(user_ctx, mid, {"status": "active"})

    def delete(self, user_ctx: Dict[str, Any], mid: str) -> bool:
        uid = user_ctx["user_id"]
        for i, r in enumerate(self.rows):
            if r["id"] == mid and r["user_id"] == uid:
                self.rows.pop(i)
                return True
        return False

    def summary(self, user_ctx: Dict[str, Any]) -> Dict[str, Any]:
        uid = user_ctx["user_id"]
        owned = [r for r in self.rows if r["user_id"] == uid]
        owned.sort(key=lambda r: (r["created_at"], r["id"]), reverse=True)
        return {
            "total_medicines": len(owned),
            "active_medicines": sum(1 for r in owned if r["status"] == "active"),
            "archived_medicines": sum(1 for r in owned if r["status"] == "archived"),
            "completed_medicines": sum(1 for r in owned if r["status"] == "completed"),
            "manual_medicines": sum(1 for r in owned if r["source"] == "manual"),
            "ocr_confirmed_medicines": sum(1 for r in owned if r["source"] == "ocr_confirmed"),
            "recent_medicines": copy.deepcopy(owned[:5]),
        }

    def has_active_schedules(self, user_ctx: Dict[str, Any], mid: str) -> bool:
        uid = user_ctx["user_id"]
        return any(
            s["user_id"] == uid
            and s["medicine_id"] == mid
            and s["status"] in {"active", "upcoming", "paused"}
            for s in self.schedules
        )

    def protected_deps(self, user_ctx: Dict[str, Any], mid: str) -> List[str]:
        uid = user_ctx["user_id"]
        deps: List[str] = []
        if any(s["user_id"] == uid and s["medicine_id"] == mid for s in self.schedules):
            deps.append("medication_schedules")
        if any(d["user_id"] == uid and d["medicine_id"] == mid for d in self.dose_records):
            deps.append("dose_records")
        if any(a["user_id"] == uid and a["medicine_id"] == mid for a in self.symptom_assocs):
            deps.append("symptom_associations")
        return deps

    def find_similar(self, user_ctx: Dict[str, Any], name: str) -> List[Dict[str, Any]]:
        uid = user_ctx["user_id"]
        q = name.strip().lower()
        return [
            {"id": r["id"], "medicine_name": r["medicine_name"], "strength": r["strength"]}
            for r in self.rows
            if r["user_id"] == uid
            and r["status"] != "archived"
            and r["medicine_name"].strip().lower() == q
        ]


@pytest.fixture()
def med_env() -> Generator[Tuple[Flask, _InMemoryMedicineStore, str, str], None, None]:
    app = create_app("testing")
    app.config["SUPABASE_ENABLED"] = True
    app.config["SUPABASE_URL"] = _SUPABASE_URL
    app.config["SUPABASE_PUBLISHABLE_KEY"] = "sb_publishable_mock"

    store = _InMemoryMedicineStore()
    user_a = str(uuid.uuid4())
    user_b = str(uuid.uuid4())

    fake_jwk = MagicMock()
    fake_jwk.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    with (
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=fake_jwk),
        patch("app.services.medicine_service.create_medicine", side_effect=store.create),
        patch("app.services.medicine_service.get_medicines", side_effect=store.get_many),
        patch("app.services.medicine_service.get_medicine_by_id", side_effect=store.get_one),
        patch("app.services.medicine_service.update_medicine", side_effect=store.update),
        patch("app.services.medicine_service.archive_medicine", side_effect=store.archive),
        patch("app.services.medicine_service.restore_medicine", side_effect=store.restore),
        patch("app.services.medicine_service.delete_medicine", side_effect=store.delete),
        patch("app.services.medicine_service.get_medicine_summary", side_effect=store.summary),
        patch("app.services.medicine_service.has_active_schedules", side_effect=store.has_active_schedules),
        patch("app.services.medicine_service.get_protected_dependencies", side_effect=store.protected_deps),
        patch("app.services.medicine_service.find_similar_active_medicines", side_effect=store.find_similar),
    ):
        yield app, store, user_a, user_b


def test_create_medicine_minimal_and_optional_fields(
    med_env: Tuple[Flask, _InMemoryMedicineStore, str, str],
) -> None:
    app, _store, user_a, _ = med_env
    client = app.test_client()
    headers = {"Authorization": f"Bearer {_make_token(user_a)}"}

    # 1. Minimal required fields only
    r1 = client.post("/api/v1/medicines", headers=headers, json={"medicine_name": "  Paracetamol  "})
    assert r1.status_code == 201
    med1 = r1.get_json()["data"]["medicine"]
    assert med1["medicine_name"] == "Paracetamol"
    assert med1["user_id"] == user_a
    assert med1["source"] == "manual"
    assert med1["status"] == "active"
    assert med1["strength"] is None
    assert r1.get_json()["data"]["duplicate_warning"] is None

    # 2. Full optional fields including 'other' form
    r2 = client.post(
        "/api/v1/medicines",
        headers=headers,
        json={
            "medicine_name": "B12 NasalMist",
            "generic_name": "Cyanocobalamin",
            "strength": "500 mcg",
            "medicine_form": "other",
            "prescribed_dosage": "1 spray daily",
            "prescribed_by": "Dr. Elena Vance",
            "purpose": "Vitamin supplementation",
            "start_date": "2026-12-01",
            "end_date": "2026-12-30",
            "instructions": "Use in morning",
        },
    )
    assert r2.status_code == 201
    med2 = r2.get_json()["data"]["medicine"]
    assert med2["medicine_form"] == "Other"
    assert med2["start_date"] == "2026-12-01"


def test_create_medicine_rejects_empty_name_invalid_dates_and_protected_fields(
    med_env: Tuple[Flask, _InMemoryMedicineStore, str, str],
) -> None:
    app, _store, user_a, _ = med_env
    client = app.test_client()
    headers = {"Authorization": f"Bearer {_make_token(user_a)}"}

    invalid_payloads = [
        {"medicine_name": ""},
        {"medicine_name": "   "},
        {"medicine_name": "Aspirin", "start_date": "2026-12-20", "end_date": "2026-12-10"},
        {"medicine_name": "Aspirin", "id": str(uuid.uuid4())},
        {"medicine_name": "Aspirin", "user_id": str(uuid.uuid4())},
        {"medicine_name": "Aspirin", "source": "ocr_confirmed"},
        {"medicine_name": "Aspirin", "status": "archived"},
        {"medicine_name": "Aspirin", "created_at": "2026-01-01T00:00:00Z"},
    ]
    for payload in invalid_payloads:
        resp = client.post("/api/v1/medicines", headers=headers, json=payload)
        assert resp.status_code == 422
        assert resp.get_json()["error"]["code"] == "VALIDATION_ERROR"


def test_similar_medicine_warning_does_not_block_legitimate_prescription(
    med_env: Tuple[Flask, _InMemoryMedicineStore, str, str],
) -> None:
    app, store, user_a, _ = med_env
    client = app.test_client()
    headers = {"Authorization": f"Bearer {_make_token(user_a)}"}

    r1 = client.post("/api/v1/medicines", headers=headers, json={"medicine_name": "Metformin", "strength": "500 mg"})
    r2 = client.post("/api/v1/medicines", headers=headers, json={"medicine_name": "Metformin", "strength": "850 mg"})
    assert r1.status_code == 201 and r2.status_code == 201
    warning = r2.get_json()["data"]["duplicate_warning"]
    assert warning["has_similar_medicines"] is True
    assert warning["count"] == 1
    assert len(store.rows) == 2


def test_list_search_filter_pagination_detail_and_summary(
    med_env: Tuple[Flask, _InMemoryMedicineStore, str, str],
) -> None:
    app, store, user_a, _ = med_env
    client = app.test_client()
    headers = {"Authorization": f"Bearer {_make_token(user_a)}"}

    store.create({"user_id": user_a}, {"medicine_name": "Metformin", "generic_name": "Metformin HCl", "medicine_form": "Tablet", "source": "manual", "status": "active"})
    med_arch = store.create({"user_id": user_a}, {"medicine_name": "Amoxicillin", "generic_name": "Amoxicillin", "medicine_form": "Capsule", "source": "ocr_confirmed", "status": "archived"})
    store.create({"user_id": user_a}, {"medicine_name": "Atorvastatin", "generic_name": "Atorvastatin", "medicine_form": "Tablet", "source": "manual", "status": "active"})

    # Search
    r_search = client.get("/api/v1/medicines?search=Metformin", headers=headers)
    assert r_search.status_code == 200
    assert r_search.get_json()["data"]["total"] == 1

    # Filter active & archived
    r_active = client.get("/api/v1/medicines?status=active", headers=headers)
    assert r_active.get_json()["data"]["total"] == 2
    r_archived = client.get("/api/v1/medicines?status=archived", headers=headers)
    assert r_archived.get_json()["data"]["items"][0]["id"] == med_arch["id"]

    # Pagination
    r_page2 = client.get("/api/v1/medicines?page=2&limit=2", headers=headers)
    page2_data = r_page2.get_json()["data"]
    assert page2_data["page"] == 2
    assert page2_data["limit"] == 2
    assert page2_data["total"] == 3
    assert page2_data["total_pages"] == 2
    assert len(page2_data["items"]) == 1

    # Detail by UUID
    r_detail = client.get(f"/api/v1/medicines/{med_arch['id']}", headers=headers)
    assert r_detail.status_code == 200
    assert r_detail.get_json()["data"]["medicine"]["medicine_name"] == "Amoxicillin"

    # Summary
    r_sum = client.get("/api/v1/medicines/summary", headers=headers)
    sum_data = r_sum.get_json()["data"]
    assert sum_data["total_medicines"] == 3
    assert sum_data["active_medicines"] == 2
    assert sum_data["archived_medicines"] == 1
    assert sum_data["manual_medicines"] == 2
    assert sum_data["ocr_confirmed_medicines"] == 1


def test_update_medicine_partial_clear_null_and_merged_date_checks(
    med_env: Tuple[Flask, _InMemoryMedicineStore, str, str],
) -> None:
    app, store, user_a, _ = med_env
    client = app.test_client()
    headers = {"Authorization": f"Bearer {_make_token(user_a)}"}

    med = store.create(
        {"user_id": user_a},
        {
            "medicine_name": "Paracetamol",
            "strength": "500 mg",
            "instructions": "Take twice daily",
            "start_date": "2026-12-10",
            "end_date": "2026-12-20",
        },
    )

    # Partial update + null clearing
    r_upd = client.patch(
        f"/api/v1/medicines/{med['id']}",
        headers=headers,
        json={"strength": "650 mg", "instructions": None},
    )
    assert r_upd.status_code == 200
    updated = r_upd.get_json()["data"]["medicine"]
    assert updated["strength"] == "650 mg"
    assert updated["instructions"] is None
    assert updated["medicine_name"] == "Paracetamol"

    # Merged date check fails if end_date < existing start_date
    r_bad_date = client.patch(
        f"/api/v1/medicines/{med['id']}",
        headers=headers,
        json={"end_date": "2026-12-01"},
    )
    assert r_bad_date.status_code == 422

    # Immutable fields rejected
    for bad in ({"source": "ocr_confirmed"}, {"user_id": str(uuid.uuid4())}, {"id": str(uuid.uuid4())}):
        assert client.patch(f"/api/v1/medicines/{med['id']}", headers=headers, json=bad).status_code == 422


def test_archive_restore_and_safe_deletion_rules(
    med_env: Tuple[Flask, _InMemoryMedicineStore, str, str],
) -> None:
    app, store, user_a, _ = med_env
    client = app.test_client()
    headers = {"Authorization": f"Bearer {_make_token(user_a)}"}

    med_sched = store.create({"user_id": user_a}, {"medicine_name": "Lisinopril"})
    store.schedules.append({"id": str(uuid.uuid4()), "user_id": user_a, "medicine_id": med_sched["id"], "status": "active"})

    # Cannot archive while active schedule exists
    r_arch_conflict = client.patch(f"/api/v1/medicines/{med_sched['id']}/archive", headers=headers)
    assert r_arch_conflict.status_code == 409
    assert r_arch_conflict.get_json()["error"]["code"] == "ACTIVE_SCHEDULES_EXIST"

    # Cannot permanently delete medicine referenced by protected history
    r_del_conflict = client.delete(f"/api/v1/medicines/{med_sched['id']}", headers=headers)
    assert r_del_conflict.status_code == 409
    assert r_del_conflict.get_json()["error"]["code"] == "MEDICINE_HAS_PROTECTED_HISTORY"

    # Unreferenced medicine can be archived, idempotently re-archived, restored, and deleted
    med_free = store.create({"user_id": user_a}, {"medicine_name": "Vitamin C"})
    r_arch = client.patch(f"/api/v1/medicines/{med_free['id']}/archive", headers=headers)
    assert r_arch.status_code == 200 and r_arch.get_json()["data"]["medicine"]["status"] == "archived"

    r_arch_again = client.patch(f"/api/v1/medicines/{med_free['id']}/archive", headers=headers)
    assert r_arch_again.status_code == 200 and r_arch_again.get_json()["data"]["medicine"]["status"] == "archived"

    r_res = client.patch(f"/api/v1/medicines/{med_free['id']}/restore", headers=headers)
    assert r_res.status_code == 200 and r_res.get_json()["data"]["medicine"]["status"] == "active"

    r_del = client.delete(f"/api/v1/medicines/{med_free['id']}", headers=headers)
    assert r_del.status_code == 200 and r_del.get_json()["data"]["deleted"] is True


def test_unauthenticated_cross_user_invalid_uuid_and_supabase_failures(
    med_env: Tuple[Flask, _InMemoryMedicineStore, str, str],
) -> None:
    app, store, user_a, user_b = med_env
    client = app.test_client()
    headers_b = {"Authorization": f"Bearer {_make_token(user_b)}"}

    med_a = store.create({"user_id": user_a}, {"medicine_name": "Private Med A"})

    # 17. Unauthenticated requests rejected 401
    assert client.get("/api/v1/medicines").status_code == 401
    assert client.post("/api/v1/medicines", json={"medicine_name": "X"}).status_code == 401
    assert client.get("/api/v1/medicines/summary").status_code == 401

    # 18. Cross-user access returns 404 without leaking existence
    assert client.get(f"/api/v1/medicines/{med_a['id']}", headers=headers_b).status_code == 404
    assert client.patch(f"/api/v1/medicines/{med_a['id']}", headers=headers_b, json={"strength": "10 mg"}).status_code == 404
    assert client.patch(f"/api/v1/medicines/{med_a['id']}/archive", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/medicines/{med_a['id']}", headers=headers_b).status_code == 404

    # 19. Invalid UUID returns 400
    r_bad_uuid = client.get("/api/v1/medicines/not-a-uuid", headers=headers_b)
    assert r_bad_uuid.status_code == 400
    assert r_bad_uuid.get_json()["error"]["code"] == "INVALID_MEDICINE_ID"

    # 20. Supabase service failure returns safe 503
    with patch("app.repositories.medicine_repository.create_user_supabase_client") as mock_cc:
        mock_cc.return_value.table.return_value.select.return_value.eq.return_value.order.return_value.order.return_value.range.return_value.execute.side_effect = requests.ConnectionError("down")
        # Restore real get_medicines call temporarily to verify repository 503 mapping
        from app.repositories.medicine_repository import get_medicines as real_get_medicines
        with patch("app.services.medicine_service.get_medicines", side_effect=real_get_medicines):
            r_503 = client.get("/api/v1/medicines", headers=headers_b)
            assert r_503.status_code == 503
            assert r_503.get_json()["error"]["code"] == "SUPABASE_UNAVAILABLE"
