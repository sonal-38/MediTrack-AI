"""Automated tests for Groq AI chatbot, symptom extraction, safety rules, and symptom history APIs."""

from collections.abc import Generator
from contextlib import ExitStack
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
from app.middleware.error_handler import ServiceUnavailableException, TooManyRequestsException
from app.services.symptom_extraction_service import (
    extract_symptoms_and_intent,
    get_reportable_present_symptoms,
)
from app.services.symptom_safety_service import (
    assess_initial_message_safety,
    assess_structured_symptom_safety,
)

_PRIV_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUB_KEY = _PRIV_KEY.public_key()
_SUPABASE_URL = "https://mock-chat.supabase.co"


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


class _InMemoryChatStore:
    """Thread-local mock replicating user-scoped conversations, messages, and symptom records."""

    def __init__(self) -> None:
        self.user_a = str(uuid.uuid4())
        self.user_b = str(uuid.uuid4())
        self.conversations: List[Dict[str, Any]] = []
        self.messages: List[Dict[str, Any]] = []
        self.symptoms: List[Dict[str, Any]] = []
        self.associations: List[Dict[str, Any]] = []
        self.updates: List[Dict[str, Any]] = []

    def create_conversation(self, ctx: Dict[str, Any], title: str) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        row = {
            "id": str(uuid.uuid4()),
            "user_id": ctx["user_id"],
            "title": title,
            "status": "active",
            "created_at": now,
            "updated_at": now,
        }
        self.conversations.append(row)
        return dict(row)

    def get_conversations(
        self,
        ctx: Dict[str, Any],
        *,
        status: Optional[str] = None,
        search: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ):
        items = [
            dict(c)
            for c in self.conversations
            if c["user_id"] == ctx["user_id"]
            and (not status or c["status"] == status)
            and (not search or search.lower() in c["title"].lower())
        ]
        items.sort(key=lambda c: c["updated_at"], reverse=True)
        start = (page - 1) * limit
        return items[start : start + limit], len(items)

    def get_conversation_by_id(self, ctx: Dict[str, Any], cid: str) -> Optional[Dict[str, Any]]:
        c = next(
            (x for x in self.conversations if x["id"] == cid and x["user_id"] == ctx["user_id"]),
            None,
        )
        return dict(c) if c else None

    def update_conversation(self, ctx: Dict[str, Any], cid: str, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        for c in self.conversations:
            if c["id"] == cid and c["user_id"] == ctx["user_id"]:
                c.update(data)
                return dict(c)
        return None

    def delete_conversation(self, ctx: Dict[str, Any], cid: str) -> bool:
        before = len(self.conversations)
        self.conversations = [
            c for c in self.conversations if not (c["id"] == cid and c["user_id"] == ctx["user_id"])
        ]
        if len(self.conversations) < before:
            self.messages = [m for m in self.messages if m["conversation_id"] != cid]
            # Preserve confirmed/historical symptom records by nulling conversation_id
            for s in self.symptoms:
                if s.get("conversation_id") == cid:
                    s["conversation_id"] = None
            return True
        return False

    def create_message(self, ctx: Dict[str, Any], cid: str, data: Dict[str, Any]) -> Dict[str, Any]:
        row = {
            "id": str(uuid.uuid4()),
            "user_id": ctx["user_id"],
            "conversation_id": cid,
            "role": data["role"],
            "content": data["content"],
            "message_type": data.get("message_type", "text"),
            "structured_data": data.get("structured_data"),
            "processing_status": data.get("processing_status", "completed"),
            "client_message_id": data.get("client_message_id"),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self.messages.append(row)
        return dict(row)

    def get_messages(self, ctx: Dict[str, Any], cid: str, *, page: int = 1, limit: int = 50):
        items = [
            dict(m)
            for m in self.messages
            if m["conversation_id"] == cid and m["user_id"] == ctx["user_id"]
        ]
        start = (page - 1) * limit
        return items[start : start + limit], len(items)

    def get_recent_messages(self, ctx: Dict[str, Any], cid: str, *, limit: int = 12):
        items = [
            dict(m)
            for m in self.messages
            if m["conversation_id"] == cid and m["user_id"] == ctx["user_id"]
        ]
        return items[-limit:]

    def get_message_by_id(self, ctx: Dict[str, Any], mid: str):
        m = next((x for x in self.messages if x["id"] == mid and x["user_id"] == ctx["user_id"]), None)
        return dict(m) if m else None

    def get_message_by_client_id(self, ctx: Dict[str, Any], cid: str, client_mid: str):
        m = next(
            (
                x
                for x in self.messages
                if x["conversation_id"] == cid
                and x["user_id"] == ctx["user_id"]
                and x.get("client_message_id") == client_mid
            ),
            None,
        )
        return dict(m) if m else None

    def create_symptom(self, ctx: Dict[str, Any], data: Dict[str, Any]) -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        row = {
            "id": str(uuid.uuid4()),
            "user_id": ctx["user_id"],
            "conversation_id": data.get("conversation_id"),
            "source_message_id": data.get("source_message_id"),
            "symptom_name": data["symptom_name"],
            "normalized_symptom_name": data.get("normalized_symptom_name"),
            "side_effect_id": data.get("side_effect_id"),
            "original_description": data.get("original_description"),
            "summary": data.get("summary"),
            "severity": data.get("severity", "unknown"),
            "onset": data.get("onset"),
            "onset_at": data.get("onset_at"),
            "onset_description": data.get("onset_description"),
            "duration": data.get("duration"),
            "duration_description": data.get("duration_description"),
            "reported_at": data.get("reported_at", now),
            "confirmation_status": data.get("confirmation_status", "draft"),
            "resolution_status": data.get("resolution_status", "ongoing"),
            "resolved_at": data.get("resolved_at"),
            "notes": data.get("notes"),
            "created_at": now,
            "updated_at": now,
        }
        self.symptoms.append(row)
        return dict(row)

    def get_symptoms(self, ctx: Dict[str, Any], **kwargs):
        items = [dict(s) for s in self.symptoms if s["user_id"] == ctx["user_id"]]
        if kwargs.get("confirmation_status"):
            items = [s for s in items if s["confirmation_status"] == kwargs["confirmation_status"]]
        if kwargs.get("resolution_status"):
            items = [s for s in items if s["resolution_status"] == kwargs["resolution_status"]]
        if kwargs.get("severity"):
            items = [s for s in items if s["severity"] == kwargs["severity"]]
        if kwargs.get("search"):
            q = kwargs["search"].lower()
            items = [s for s in items if q in s["symptom_name"].lower()]
        return items, len(items)

    def get_symptom_by_id(self, ctx: Dict[str, Any], sid: str):
        s = next((x for x in self.symptoms if x["id"] == sid and x["user_id"] == ctx["user_id"]), None)
        return dict(s) if s else None

    def update_symptom(self, ctx: Dict[str, Any], sid: str, data: Dict[str, Any]):
        for s in self.symptoms:
            if s["id"] == sid and s["user_id"] == ctx["user_id"]:
                s.update(data)
                s["updated_at"] = datetime.now(timezone.utc).isoformat()
                return dict(s)
        return None

    def find_symptoms_by_source_msg(self, ctx: Dict[str, Any], mid: str):
        return [
            dict(s)
            for s in self.symptoms
            if s["user_id"] == ctx["user_id"] and s.get("source_message_id") == mid
        ]

    def find_open_follow_up(self, ctx: Dict[str, Any], *, conversation_id=None, normalized_name=None):
        return [
            dict(s)
            for s in self.symptoms
            if s["user_id"] == ctx["user_id"]
            and s["confirmation_status"] in {"draft", "confirmed"}
            and s["resolution_status"] in {"ongoing", "improving", "unknown"}
            and (not conversation_id or s.get("conversation_id") == conversation_id)
            and (not normalized_name or s.get("normalized_symptom_name") == normalized_name)
        ]

    def create_assocs(self, ctx: Dict[str, Any], rows: List[Dict[str, Any]]):
        saved = []
        for r in rows:
            item = {**r, "id": str(uuid.uuid4()), "user_id": ctx["user_id"]}
            self.associations.append(item)
            saved.append(dict(item))
        return saved

    def get_assocs(self, ctx: Dict[str, Any], sid: str):
        return [
            dict(a)
            for a in self.associations
            if a["user_id"] == ctx["user_id"] and a["symptom_record_id"] == sid
        ]

    def get_assocs_for_ids(self, ctx: Dict[str, Any], ids: List[str]):
        grouped: Dict[str, List[Dict[str, Any]]] = {}
        for a in self.associations:
            if a["user_id"] == ctx["user_id"] and a["symptom_record_id"] in ids:
                grouped.setdefault(a["symptom_record_id"], []).append(dict(a))
        return grouped

    def create_update(self, ctx: Dict[str, Any], **kwargs):
        row = {
            "id": str(uuid.uuid4()),
            "user_id": ctx["user_id"],
            "symptom_record_id": kwargs["symptom_record_id"],
            "source_message_id": kwargs.get("source_message_id"),
            "previous_values": kwargs["previous_values"],
            "updated_values": kwargs["updated_values"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self.updates.append(row)
        return dict(row)

    def get_updates(self, ctx: Dict[str, Any], sid: str):
        return [
            dict(u)
            for u in self.updates
            if u["user_id"] == ctx["user_id"] and u["symptom_record_id"] == sid
        ]

    def get_summary(self, ctx: Dict[str, Any]):
        rows = [s for s in self.symptoms if s["user_id"] == ctx["user_id"]]
        confirmed = [r for r in rows if r["confirmation_status"] == "confirmed"]
        drafts = [r for r in rows if r["confirmation_status"] == "draft"]
        ongoing = [r for r in confirmed if r["resolution_status"] in {"ongoing", "improving", "unknown"}]
        resolved = [r for r in confirmed if r["resolution_status"] == "resolved"]
        return {
            "confirmed_total": len(confirmed),
            "ongoing_count": len(ongoing),
            "resolved_count": len(resolved),
            "draft_count": len(drafts),
        }


@pytest.fixture()
def chat_env() -> Generator[tuple[Flask, _InMemoryChatStore], None, None]:
    store = _InMemoryChatStore()
    fake_jwk = MagicMock()
    fake_jwk.get_signing_key_from_jwt.return_value = MagicMock(key=_PUB_KEY)

    patches = [
        patch("app.middleware.auth_middleware._get_jwks_client", return_value=fake_jwk),
        patch("app.services.conversation_service.create_conversation", side_effect=store.create_conversation),
        patch("app.services.conversation_service.get_conversations", side_effect=store.get_conversations),
        patch("app.services.conversation_service.get_conversation_by_id", side_effect=store.get_conversation_by_id),
        patch("app.services.conversation_service.update_conversation", side_effect=store.update_conversation),
        patch("app.services.conversation_service.delete_conversation", side_effect=store.delete_conversation),
        patch("app.services.conversation_service.get_messages", side_effect=store.get_messages),
        patch("app.services.conversation_service.get_recent_messages", side_effect=store.get_recent_messages),
        patch("app.services.chat_orchestrator.get_conversation_by_id", side_effect=store.get_conversation_by_id),
        patch("app.services.chat_orchestrator.update_conversation", side_effect=store.update_conversation),
        patch("app.services.chat_orchestrator.create_message", side_effect=store.create_message),
        patch("app.services.chat_orchestrator.get_messages", side_effect=store.get_messages),
        patch("app.services.chat_orchestrator.get_message_by_id", side_effect=store.get_message_by_id),
        patch("app.services.chat_orchestrator.get_message_by_client_id", side_effect=store.get_message_by_client_id),
        patch("app.services.symptom_service.create_symptom_record", side_effect=store.create_symptom),
        patch("app.services.symptom_service.get_symptom_records", side_effect=store.get_symptoms),
        patch("app.services.symptom_service.get_symptom_record_by_id", side_effect=store.get_symptom_by_id),
        patch("app.services.symptom_service.update_symptom_record", side_effect=store.update_symptom),
        patch("app.services.symptom_service.find_symptoms_by_source_message", side_effect=store.find_symptoms_by_source_msg),
        patch("app.services.symptom_service.find_open_symptoms_for_follow_up", side_effect=store.find_open_follow_up),
        patch("app.services.symptom_service.create_symptom_associations", side_effect=store.create_assocs),
        patch("app.services.symptom_service.get_symptom_associations", side_effect=store.get_assocs),
        patch("app.services.symptom_service.get_associations_for_record_ids", side_effect=store.get_assocs_for_ids),
        patch("app.services.symptom_service.create_symptom_update", side_effect=store.create_update),
        patch("app.services.symptom_service.get_symptom_updates", side_effect=store.get_updates),
        patch("app.services.symptom_service.get_symptom_summary_counts", side_effect=store.get_summary),
    ]
    with ExitStack() as stack:
        for p in patches:
            stack.enter_context(p)
        app = create_app("testing")
        app.config["SUPABASE_ENABLED"] = True
        app.config["SUPABASE_URL"] = _SUPABASE_URL
        app.config["SUPABASE_PUBLISHABLE_KEY"] = "sb_publishable_test_key"
        yield app, store


def test_safety_rules_handle_emergencies_negation_and_hypotheticals() -> None:
    urgent = assess_initial_message_safety("I am having severe chest pain and cannot breathe.")
    assert urgent["is_emergency"] is True
    assert urgent["guidance_category"] == "emergency_guidance"

    negated = assess_initial_message_safety("I have no chest pain and no shortness of breath.")
    assert negated["is_emergency"] is False

    hypothetical = assess_initial_message_safety("Can this medication cause chest pain?")
    assert hypothetical["is_emergency"] is False

    severe = assess_structured_symptom_safety(
        "I have a severe headache.",
        {
            "intent": "report_symptoms",
            "symptoms": [{"symptom_name": "Headache", "severity": "severe", "assertion": "present", "experiencer": "self"}],
        },
    )
    assert severe["guidance_category"] == "prompt_medical_review"


def test_symptom_extraction_filters_negated_hypothetical_and_third_party() -> None:
    mock_output = {
        "parsed_json": {
            "intent": "report_symptoms",
            "symptoms": [
                {
                    "symptom_name": "Dizziness",
                    "original_text": "feeling dizzy",
                    "onset_description": "yesterday",
                    "severity": "unknown",
                    "assertion": "present",
                    "experiencer": "self",
                },
                {
                    "symptom_name": "Headache",
                    "original_text": "no headache",
                    "severity": "unknown",
                    "assertion": "negated",
                    "experiencer": "self",
                },
                {
                    "symptom_name": "Nausea",
                    "original_text": "mother feels nauseous",
                    "severity": "mild",
                    "assertion": "present",
                    "experiencer": "other",
                },
            ],
            "follow_up_required": True,
            "missing_information": ["Dizziness severity"],
        },
        "model_name": "openai/gpt-oss-20b",
    }
    with patch("app.services.symptom_extraction_service.generate_text_json", return_value=mock_output):
        extracted = extract_symptoms_and_intent("Feeling dizzy since yesterday, no headache, mother feels nauseous")

    reportable = get_reportable_present_symptoms(extracted)
    assert len(reportable) == 1
    assert reportable[0]["symptom_name"] == "Dizziness"
    assert reportable[0]["onset_description"] == "yesterday"


def test_chat_endpoints_require_auth(chat_env: tuple[Flask, _InMemoryChatStore]) -> None:
    app, _ = chat_env
    client = app.test_client()
    assert client.get("/api/v1/chat/conversations").status_code == 401
    assert client.post("/api/v1/chat/conversations").status_code == 401
    assert client.get("/api/v1/symptoms").status_code == 401
    assert client.get("/api/v1/symptoms/summary").status_code == 401


def test_conversation_workflow_idempotency_follow_up_and_preserved_history(
    chat_env: tuple[Flask, _InMemoryChatStore],
) -> None:
    app, store = chat_env
    client = app.test_client()
    headers_a = {"Authorization": f"Bearer {_make_token(store.user_a)}"}
    headers_b = {"Authorization": f"Bearer {_make_token(store.user_b)}"}

    # 1. Create conversation
    c_resp = client.post("/api/v1/chat/conversations", headers=headers_a, json={})
    assert c_resp.status_code == 201
    conv_id = c_resp.get_json()["data"]["conversation"]["id"]

    # 2. Report symptom -> creates 1 draft + SIDER association
    extraction_1 = {
        "intent": "report_symptoms",
        "symptoms": [
            {
                "symptom_name": "Dizziness",
                "original_text": "feeling dizzy",
                "onset_description": "yesterday",
                "severity": "unknown",
                "assertion": "present",
                "experiencer": "self",
            }
        ],
        "follow_up_required": True,
        "missing_information": ["Dizziness severity"],
    }
    sider_mock = {
        "symptoms": [
            {
                "input": "Dizziness",
                "name": "Dizziness",
                "associated_medicines": [
                    {
                        "medicine_id": str(uuid.uuid4()),
                        "medicine_name": "Medicine A",
                        "catalog_drug_id": str(uuid.uuid4()),
                        "catalog_drug_name": "Generic A",
                        "frequency_available": True,
                        "frequency_evidence": [{"frequency_category": "Common", "frequency_display": "5%"}],
                    }
                ],
            }
        ],
        "unresolved_medicines": [],
        "unmatched_symptoms": [],
        "source": "SIDER",
        "dataset_version": "4.1",
    }
    med_ctx_mock = {"active_medicines": [], "unresolved_medicines": [], "recent_7_day_dose_counts": {}}
    reply_mock = {
        "assistant_reply": "Dizziness has a possible documented association with Medicine A in SIDER 4.1. How severe is it?",
        "follow_up_questions": ["How severe is your dizziness?"],
        "model_name": "openai/gpt-oss-20b",
    }

    with (
        patch("app.services.chat_orchestrator.extract_symptoms_and_intent", return_value=extraction_1),
        patch("app.services.chat_orchestrator.get_user_medication_context", return_value=med_ctx_mock),
        patch("app.services.chat_orchestrator.match_user_symptoms_with_medicines", return_value=sider_mock),
        patch("app.services.chat_orchestrator.generate_grounded_assistant_response", return_value=reply_mock),
    ):
        msg_resp = client.post(
            f"/api/v1/chat/conversations/{conv_id}/messages",
            headers=headers_a,
            json={"message": "I am feeling dizzy since yesterday.", "client_message_id": "idem-1"},
        )
        assert msg_resp.status_code == 200
        payload = msg_resp.get_json()["data"]
        assert len(payload["detected_symptoms"]) == 1
        assert payload["detected_symptoms"][0]["confirmation_status"] == "draft"
        assert len(payload["medication_associations"]) == 1

        # Duplicate submission with same client_message_id must NOT create a second draft
        dup_resp = client.post(
            f"/api/v1/chat/conversations/{conv_id}/messages",
            headers=headers_a,
            json={"message": "I am feeling dizzy since yesterday.", "client_message_id": "idem-1"},
        )
        assert dup_resp.status_code == 200
        assert len(store.symptoms) == 1

    symptom_id = payload["detected_symptoms"][0]["id"]

    # 3. Follow-up severity update updates the SAME draft (still 1 record)
    extraction_2 = {
        "intent": "update_symptoms",
        "symptoms": [
            {
                "symptom_name": "Dizziness",
                "original_text": "it is moderate",
                "severity": "moderate",
                "assertion": "present",
                "experiencer": "self",
            }
        ],
        "follow_up_required": False,
        "missing_information": [],
    }
    with (
        patch("app.services.chat_orchestrator.extract_symptoms_and_intent", return_value=extraction_2),
        patch("app.services.chat_orchestrator.get_user_medication_context", return_value=med_ctx_mock),
        patch("app.services.chat_orchestrator.match_user_symptoms_with_medicines", return_value=sider_mock),
        patch("app.services.chat_orchestrator.generate_grounded_assistant_response", return_value=reply_mock),
    ):
        upd_resp = client.post(
            f"/api/v1/chat/conversations/{conv_id}/messages",
            headers=headers_a,
            json={"message": "It is moderate.", "client_message_id": "idem-2"},
        )
        assert upd_resp.status_code == 200
        assert len(store.symptoms) == 1
        assert store.symptoms[0]["severity"] == "moderate"

    # 4. Confirm & resolve symptom, verify audit trail & summary
    assert client.patch(f"/api/v1/symptoms/{symptom_id}/confirm", headers=headers_a).status_code == 200
    assert (
        client.patch(
            f"/api/v1/symptoms/{symptom_id}/resolve",
            headers=headers_a,
            json={"resolution_status": "resolved"},
        ).status_code
        == 200
    )
    updates_resp = client.get(f"/api/v1/symptoms/{symptom_id}/updates", headers=headers_a)
    assert updates_resp.status_code == 200
    assert len(updates_resp.get_json()["data"]["items"]) >= 3

    # 5. Cross-user isolation
    assert client.get(f"/api/v1/chat/conversations/{conv_id}", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/symptoms/{symptom_id}", headers=headers_b).status_code == 404

    # 6. Delete conversation preserves confirmed symptom record
    del_resp = client.delete(f"/api/v1/chat/conversations/{conv_id}", headers=headers_a)
    assert del_resp.status_code == 200
    assert del_resp.get_json()["data"]["symptom_history_preserved"] is True
    sym_after = client.get(f"/api/v1/symptoms/{symptom_id}", headers=headers_a)
    assert sym_after.status_code == 200
    assert sym_after.get_json()["data"]["symptom"]["confirmation_status"] == "confirmed"


def test_emergency_bypass_and_groq_sider_error_resilience(
    chat_env: tuple[Flask, _InMemoryChatStore],
) -> None:
    app, store = chat_env
    client = app.test_client()
    headers_a = {"Authorization": f"Bearer {_make_token(store.user_a)}"}

    conv_id = client.post("/api/v1/chat/conversations", headers=headers_a, json={}).get_json()["data"]["conversation"]["id"]

    # Emergency bypass: should succeed even without calling Groq or SIDER
    em_resp = client.post(
        f"/api/v1/chat/conversations/{conv_id}/messages",
        headers=headers_a,
        json={"message": "I have crushing chest pain right now."},
    )
    assert em_resp.status_code == 200
    assert em_resp.get_json()["data"]["safety_assessment"]["is_emergency"] is True

    # Groq rate-limit preserves user message without creating symptom drafts
    with patch(
        "app.services.chat_orchestrator.extract_symptoms_and_intent",
        side_effect=TooManyRequestsException("Groq rate limited", code="GROQ_RATE_LIMITED"),
    ):
        rl_resp = client.post(
            f"/api/v1/chat/conversations/{conv_id}/messages",
            headers=headers_a,
            json={"message": "I feel nauseous."},
        )
        assert rl_resp.status_code == 429
        assert len(store.symptoms) == 0

    # Consent required check
    no_consent = client.post(
        f"/api/v1/chat/conversations/{conv_id}/messages",
        headers=headers_a,
        json={"message": "Hello", "ai_consent": False},
    )
    assert no_consent.status_code == 400
    assert no_consent.get_json()["error"]["code"] == "AI_CONSENT_REQUIRED"

    # SIDER failure still preserves valid draft symptom without inventing associations
    ext_nausea = {
        "intent": "report_symptoms",
        "symptoms": [
            {
                "symptom_name": "Nausea",
                "original_text": "feeling nauseous",
                "severity": "mild",
                "assertion": "present",
                "experiencer": "self",
            }
        ],
        "follow_up_required": False,
        "missing_information": [],
    }
    with (
        patch("app.services.chat_orchestrator.extract_symptoms_and_intent", return_value=ext_nausea),
        patch(
            "app.services.chat_orchestrator.get_user_medication_context",
            return_value={"active_medicines": [], "unresolved_medicines": [], "recent_7_day_dose_counts": {}},
        ),
        patch(
            "app.services.chat_orchestrator.match_user_symptoms_with_medicines",
            side_effect=ServiceUnavailableException("SIDER down", code="DATABASE_UNAVAILABLE"),
        ),
        patch(
            "app.services.chat_orchestrator.generate_grounded_assistant_response",
            return_value={
                "assistant_reply": "I saved your nausea draft, though medication association checking is temporarily unavailable.",
                "follow_up_questions": [],
                "model_name": "openai/gpt-oss-20b",
            },
        ),
    ):
        sider_down_resp = client.post(
            f"/api/v1/chat/conversations/{conv_id}/messages",
            headers=headers_a,
            json={"message": "I feel mildly nauseous."},
        )
        assert sider_down_resp.status_code == 200
        assert len(sider_down_resp.get_json()["data"]["detected_symptoms"]) == 1
        assert sider_down_resp.get_json()["data"]["medication_associations"] == []
