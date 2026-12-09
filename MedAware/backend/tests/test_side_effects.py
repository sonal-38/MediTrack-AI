"""Automated tests for SIDER normalization, side-effect matching engine, and REST APIs."""

from collections.abc import Generator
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
_SUPABASE_URL = "https://mock-sider.supabase.co"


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


class _InMemorySiderStore:
    """In-memory mock for SIDER catalog + user-owned medicines."""

    def __init__(self) -> None:
        self.metformin_id = str(uuid.uuid4())
        self.ibuprofen_id = str(uuid.uuid4())
        self.amox_id = str(uuid.uuid4())
        self.clav_id = str(uuid.uuid4())

        self.se_nausea_id = str(uuid.uuid4())
        self.se_headache_id = str(uuid.uuid4())
        self.se_diarrhea_id = str(uuid.uuid4())

        self.drugs: List[Dict[str, Any]] = [
            {
                "id": self.metformin_id,
                "stitch_flat_id": "CID100004091",
                "drug_name": "Metformin",
                "generic_name": "Metformin",
                "normalized_name": "metformin",
                "source": "SIDER",
                "source_version": "4.1",
            },
            {
                "id": self.ibuprofen_id,
                "stitch_flat_id": "CID100003672",
                "drug_name": "Ibuprofen",
                "generic_name": "Ibuprofen",
                "normalized_name": "ibuprofen",
                "source": "SIDER",
                "source_version": "4.1",
            },
            {
                "id": self.amox_id,
                "stitch_flat_id": "CID100033613",
                "drug_name": "Amoxicillin",
                "generic_name": "Amoxicillin",
                "normalized_name": "amoxicillin",
                "source": "SIDER",
                "source_version": "4.1",
            },
            {
                "id": self.clav_id,
                "stitch_flat_id": "CID100236655",
                "drug_name": "Clavulanic acid",
                "generic_name": "Clavulanic acid",
                "normalized_name": "clavulanic acid",
                "source": "SIDER",
                "source_version": "4.1",
            },
        ]

        self.drug_aliases: List[Dict[str, Any]] = [
            {
                "id": str(uuid.uuid4()),
                "catalog_drug_id": self.metformin_id,
                "alias_name": "Glucophage",
                "normalized_alias": "glucophage",
                "alias_type": "brand",
                "is_verified": True,
            },
            {
                "id": str(uuid.uuid4()),
                "catalog_drug_id": self.ibuprofen_id,
                "alias_name": "Brufen",
                "normalized_alias": "brufen",
                "alias_type": "brand",
                "is_verified": True,
            },
            {
                "id": str(uuid.uuid4()),
                "catalog_drug_id": self.clav_id,
                "alias_name": "Clavulanate",
                "normalized_alias": "clavulanate",
                "alias_type": "salt",
                "is_verified": True,
            },
        ]

        self.side_effects: List[Dict[str, Any]] = [
            {
                "id": self.se_nausea_id,
                "meddra_umls_id": "C0027497",
                "side_effect_name": "Nausea",
                "normalized_name": "nausea",
                "meddra_concept_type": "PT",
                "source": "SIDER",
                "dataset_version": "4.1",
            },
            {
                "id": self.se_headache_id,
                "meddra_umls_id": "C0018681",
                "side_effect_name": "Headache",
                "normalized_name": "headache",
                "meddra_concept_type": "PT",
                "source": "SIDER",
                "dataset_version": "4.1",
            },
            {
                "id": self.se_diarrhea_id,
                "meddra_umls_id": "C0011991",
                "side_effect_name": "Diarrhoea",
                "normalized_name": "diarrhoea",
                "meddra_concept_type": "PT",
                "source": "SIDER",
                "dataset_version": "4.1",
            },
        ]

        self.side_effect_aliases: List[Dict[str, Any]] = [
            {
                "id": str(uuid.uuid4()),
                "side_effect_id": self.se_diarrhea_id,
                "alias_name": "Loose stools",
                "normalized_alias": "loose stools",
                "alias_type": "patient_phrase",
                "is_verified": True,
            },
            {
                "id": str(uuid.uuid4()),
                "side_effect_id": self.se_headache_id,
                "alias_name": "Head hurts",
                "normalized_alias": "head hurts",
                "alias_type": "patient_phrase",
                "is_verified": True,
            },
        ]

        self.associations: Dict[str, List[Dict[str, Any]]] = {
            self.metformin_id: [
                {
                    "side_effect_id": self.se_nausea_id,
                    "side_effect_name": "Nausea",
                    "normalized_side_effect": "nausea",
                    "meddra_umls_id": "C0027497",
                    "meddra_concept_type": "PT",
                    "frequencies": [
                        {
                            "frequency_display": "12%",
                            "frequency_category": "Very common",
                            "lower_bound": 0.12,
                            "upper_bound": 0.12,
                            "placebo_status": "non_placebo",
                        }
                    ],
                },
                {
                    "side_effect_id": self.se_diarrhea_id,
                    "side_effect_name": "Diarrhoea",
                    "normalized_side_effect": "diarrhoea",
                    "meddra_umls_id": "C0011991",
                    "meddra_concept_type": "PT",
                    "frequencies": [
                        {
                            "frequency_display": "10-53%",
                            "frequency_category": "Very common",
                            "lower_bound": 0.10,
                            "upper_bound": 0.53,
                            "placebo_status": "non_placebo",
                        }
                    ],
                },
            ],
            self.ibuprofen_id: [
                {
                    "side_effect_id": self.se_headache_id,
                    "side_effect_name": "Headache",
                    "normalized_side_effect": "headache",
                    "meddra_umls_id": "C0018681",
                    "meddra_concept_type": "PT",
                    "frequencies": [],
                }
            ],
        }

        self.user_a = str(uuid.uuid4())
        self.user_b = str(uuid.uuid4())
        self.med_a1_id = str(uuid.uuid4())
        self.med_a2_id = str(uuid.uuid4())
        self.med_a_unmapped_id = str(uuid.uuid4())
        self.med_b1_id = str(uuid.uuid4())

        self.user_medicines: List[Dict[str, Any]] = [
            {
                "id": self.med_a1_id,
                "user_id": self.user_a,
                "medicine_name": "Glucophage",
                "generic_name": "Metformin",
                "status": "active",
                "catalog_drug_id": self.metformin_id,
                "catalog_mapping_status": "confirmed",
            },
            {
                "id": self.med_a2_id,
                "user_id": self.user_a,
                "medicine_name": "Ibuprofen",
                "generic_name": None,
                "status": "active",
                "catalog_drug_id": self.ibuprofen_id,
                "catalog_mapping_status": "confirmed",
            },
            {
                "id": self.med_a_unmapped_id,
                "user_id": self.user_a,
                "medicine_name": "Custom Herbal Blend",
                "generic_name": None,
                "status": "active",
                "catalog_drug_id": None,
                "catalog_mapping_status": "unmapped",
            },
            {
                "id": self.med_b1_id,
                "user_id": self.user_b,
                "medicine_name": "Ibuprofen",
                "generic_name": None,
                "status": "active",
                "catalog_drug_id": None,
                "catalog_mapping_status": "unmapped",
            },
        ]


@pytest.fixture()
def sider_env() -> Generator[tuple[Flask, _InMemorySiderStore], None, None]:
    store = _InMemorySiderStore()

    def _search_drugs(_ctx: Dict[str, Any], query: str, *, page: int = 1, limit: int = 20):
        q = (query or "").strip().lower()
        items = [d for d in store.drugs if not q or q in d["normalized_name"]]
        start = (page - 1) * limit
        return items[start : start + limit], len(items)

    def _get_drug_by_id(_ctx: Dict[str, Any], drug_id: str) -> Optional[Dict[str, Any]]:
        return next((d for d in store.drugs if d["id"] == drug_id), None)

    def _find_exact_drugs(_ctx: Dict[str, Any], norm: str) -> List[Dict[str, Any]]:
        return [d for d in store.drugs if d["normalized_name"] == norm]

    def _find_aliases(_ctx: Dict[str, Any], norm: str) -> List[Dict[str, Any]]:
        out = []
        for a in store.drug_aliases:
            if a["normalized_alias"] == norm and a["is_verified"]:
                drug = _get_drug_by_id(_ctx, a["catalog_drug_id"])
                out.append({**a, "drug_catalog": drug})
        return out

    def _get_drug_side_effects(
        _ctx: Dict[str, Any],
        drug_id: str,
        *,
        search: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ) -> Dict[str, Any]:
        items = list(store.associations.get(drug_id, []))
        if search:
            q = search.strip().lower()
            items = [i for i in items if q in i["normalized_side_effect"]]
        start = (page - 1) * limit
        return {
            "items": items[start : start + limit],
            "pagination": {"page": page, "limit": limit, "total": len(items)},
        }

    def _search_side_effects(_ctx: Dict[str, Any], query: str, *, page: int = 1, limit: int = 20):
        q = (query or "").strip().lower()
        items = [s for s in store.side_effects if not q or q in s["normalized_name"]]
        start = (page - 1) * limit
        return items[start : start + limit], len(items)

    def _get_side_effect_by_id(_ctx: Dict[str, Any], se_id: str) -> Optional[Dict[str, Any]]:
        return next((s for s in store.side_effects if s["id"] == se_id), None)

    def _find_exact_se(_ctx: Dict[str, Any], norm: str) -> List[Dict[str, Any]]:
        return [s for s in store.side_effects if s["normalized_name"] == norm]

    def _find_se_aliases(_ctx: Dict[str, Any], norm: str) -> List[Dict[str, Any]]:
        out = []
        for a in store.side_effect_aliases:
            if a["normalized_alias"] == norm and a["is_verified"]:
                se = _get_side_effect_by_id(_ctx, a["side_effect_id"])
                out.append({**a, "side_effect_catalog": se})
        return out

    def _get_dataset_info(_ctx: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "dataset_name": "SIDER",
            "dataset_version": "4.1",
            "status": "completed",
            "attribution": "SIDER 4.1 (Side Effect Resource, EMBL)",
        }

    def _get_med_by_id(ctx: Dict[str, Any], med_id: str) -> Optional[Dict[str, Any]]:
        return next(
            (m for m in store.user_medicines if m["id"] == med_id and m["user_id"] == ctx["user_id"]),
            None,
        )

    def _get_meds(ctx: Dict[str, Any], filters: Any):
        status_f = getattr(filters, "status", None) if not isinstance(filters, dict) else filters.get("status")
        items = [
            m
            for m in store.user_medicines
            if m["user_id"] == ctx["user_id"] and (not status_f or m["status"] == status_f)
        ]
        return items, len(items)

    def _update_med(ctx: Dict[str, Any], med_id: str, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        med = _get_med_by_id(ctx, med_id)
        if not med:
            return None
        med.update(data)
        return dict(med)

    def _find_associations_for_drugs(
        _ctx: Dict[str, Any],
        drug_ids: List[str],
        side_effect_ids: List[str],
    ) -> List[Dict[str, Any]]:
        rows: List[Dict[str, Any]] = []
        for did in drug_ids:
            for item in store.associations.get(did, []):
                if item["side_effect_id"] in side_effect_ids:
                    rows.append(
                        {
                            "drug_id": did,
                            "side_effect_id": item["side_effect_id"],
                            "side_effect_name": item["side_effect_name"],
                            "meddra_umls_id": item["meddra_umls_id"],
                            "frequency_evidence": item["frequencies"],
                        }
                    )
        return rows

    fake_jwk = MagicMock()
    fake_jwk.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    with (
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=fake_jwk),
        patch("app.repositories.drug_repository.search_drugs", side_effect=_search_drugs),
        patch("app.routes.side_effect_routes.search_drugs", side_effect=_search_drugs),
        patch("app.repositories.drug_repository.get_drug_by_id", side_effect=_get_drug_by_id),
        patch("app.routes.side_effect_routes.get_drug_by_id", side_effect=_get_drug_by_id),
        patch("app.services.drug_normalization_service.get_drug_by_id", side_effect=_get_drug_by_id),
        patch("app.services.drug_normalization_service.find_exact_drugs_by_name", side_effect=_find_exact_drugs),
        patch("app.services.drug_normalization_service.find_verified_drug_aliases", side_effect=_find_aliases),
        patch("app.services.drug_normalization_service.search_drugs", side_effect=_search_drugs),
        patch("app.services.drug_normalization_service.get_medicine_by_id", side_effect=_get_med_by_id),
        patch("app.services.drug_normalization_service.update_medicine", side_effect=_update_med),
        patch("app.routes.side_effect_routes.get_drug_side_effects", side_effect=_get_drug_side_effects),
        patch("app.routes.side_effect_routes.search_side_effects", side_effect=_search_side_effects),
        patch("app.routes.side_effect_routes.get_side_effect_by_id", side_effect=_get_side_effect_by_id),
        patch("app.routes.side_effect_routes.get_latest_dataset_info", side_effect=_get_dataset_info),
        patch("app.services.symptom_normalization_service.find_exact_side_effects", side_effect=_find_exact_se),
        patch("app.services.symptom_normalization_service.find_verified_side_effect_aliases", side_effect=_find_se_aliases),
        patch("app.services.side_effect_service.get_medicines", side_effect=_get_meds),
        patch("app.services.side_effect_service.get_drug_by_id", side_effect=_get_drug_by_id),
        patch("app.services.side_effect_service.get_associations_for_drugs_and_concepts", side_effect=_find_associations_for_drugs),
    ):
        app = create_app("testing")
        app.config["SUPABASE_ENABLED"] = True
        app.config["SUPABASE_URL"] = _SUPABASE_URL
        app.config["SUPABASE_PUBLISHABLE_KEY"] = "sb_publishable_test_key"
        yield app, store


def test_side_effect_endpoints_require_authentication(sider_env: tuple[Flask, _InMemorySiderStore]) -> None:
    app, store = sider_env
    client = app.test_client()

    assert client.get("/api/v1/drugs/search?q=metformin").status_code == 401
    assert client.get(f"/api/v1/drugs/{store.metformin_id}/side-effects").status_code == 401
    assert client.post("/api/v1/side-effects/match", json={"symptoms": ["headache"]}).status_code == 401
    assert client.post(f"/api/v1/medicines/{store.med_a1_id}/resolve").status_code == 401
    assert (
        client.patch(
            f"/api/v1/medicines/{store.med_a1_id}/catalog-mapping",
            json={"catalog_drug_id": store.metformin_id, "mapping_status": "confirmed"},
        ).status_code
        == 401
    )


def test_drug_catalog_search_side_effects_and_dataset_info(
    sider_env: tuple[Flask, _InMemorySiderStore],
) -> None:
    app, store = sider_env
    client = app.test_client()
    headers = {"Authorization": f"Bearer {_make_token(store.user_a)}"}

    search_resp = client.get("/api/v1/drugs/search?q=met", headers=headers)
    assert search_resp.status_code == 200
    assert len(search_resp.get_json()["data"]["items"]) == 1

    se_resp = client.get(f"/api/v1/drugs/{store.metformin_id}/side-effects", headers=headers)
    assert se_resp.status_code == 200
    se_data = se_resp.get_json()["data"]
    assert se_data["pagination"]["total"] == 2
    assert "educational reference only" in se_data["disclaimer"]

    info_resp = client.get("/api/v1/side-effects/dataset-info", headers=headers)
    assert info_resp.status_code == 200
    assert info_resp.get_json()["data"]["dataset_version"] == "4.1"


def test_medicine_resolution_and_cross_user_isolation(
    sider_env: tuple[Flask, _InMemorySiderStore],
) -> None:
    app, store = sider_env
    client = app.test_client()
    headers_a = {"Authorization": f"Bearer {_make_token(store.user_a)}"}
    headers_b = {"Authorization": f"Bearer {_make_token(store.user_b)}"}

    # User A resolves their own unmapped medicine -> unmatched
    res_unmapped = client.post(f"/api/v1/medicines/{store.med_a_unmapped_id}/resolve", headers=headers_a)
    assert res_unmapped.status_code == 200
    assert res_unmapped.get_json()["data"]["status"] == "unmatched"

    # User B resolves their Ibuprofen -> matched
    res_b = client.post(f"/api/v1/medicines/{store.med_b1_id}/resolve", headers=headers_b)
    assert res_b.status_code == 200
    assert res_b.get_json()["data"]["status"] == "matched"
    assert res_b.get_json()["data"]["matched_drug"]["id"] == store.ibuprofen_id

    # Cross-user isolation: User A cannot resolve or update User B's medicine
    assert client.post(f"/api/v1/medicines/{store.med_b1_id}/resolve", headers=headers_a).status_code == 404
    assert (
        client.patch(
            f"/api/v1/medicines/{store.med_b1_id}/catalog-mapping",
            headers=headers_a,
            json={"catalog_drug_id": store.ibuprofen_id, "mapping_status": "confirmed"},
        ).status_code
        == 404
    )

    # Validation: confirmed status requires catalog_drug_id
    bad_map = client.patch(
        f"/api/v1/medicines/{store.med_a1_id}/catalog-mapping",
        headers=headers_a,
        json={"mapping_status": "confirmed"},
    )
    assert bad_map.status_code == 422


def test_symptom_matching_engine_with_synonyms_and_unmapped_medicines(
    sider_env: tuple[Flask, _InMemorySiderStore],
) -> None:
    app, store = sider_env
    client = app.test_client()
    headers_a = {"Authorization": f"Bearer {_make_token(store.user_a)}"}

    resp = client.post(
        "/api/v1/side-effects/match",
        headers=headers_a,
        json={"symptoms": ["loose stools", "head hurts", "unusual tingling"]},
    )
    assert resp.status_code == 200
    data = resp.get_json()["data"]

    matched_pairs = set()
    for sym_entry in data["symptoms"]:
        for assoc in sym_entry["associated_medicines"]:
            matched_pairs.add((assoc["catalog_drug_name"], sym_entry["name"]))

    assert ("Metformin", "Diarrhoea") in matched_pairs
    assert ("Ibuprofen", "Headache") in matched_pairs

    assert data["unmatched_symptoms"] == ["unusual tingling"]
    assert len(data["unresolved_medicines"]) == 1
    assert data["unresolved_medicines"][0]["medicine_name"] == "Custom Herbal Blend"
    assert "healthcare professional" in data["disclaimer"].lower()

    # Empty symptoms rejected with 422
    bad_resp = client.post("/api/v1/side-effects/match", headers=headers_a, json={"symptoms": []})
    assert bad_resp.status_code == 422
