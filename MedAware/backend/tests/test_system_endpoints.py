"""Tests for system, health, readiness, API info, root, and Swagger endpoints."""

from flask.testing import FlaskClient


def test_root_endpoint_returns_api_info_and_swagger_path(client: FlaskClient) -> None:
    resp = client.get("/")
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["success"] is True
    assert body["data"]["name"] == "MedGuardian AI API"
    assert body["data"]["documentation"]["swagger_ui"] == "/apidocs/"
    assert body["data"]["documentation"]["openapi_spec"] == "/apispec_1.json"


def test_health_endpoint_returns_healthy_status(client: FlaskClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["success"] is True
    assert body["data"]["status"] == "healthy"
    assert body["data"]["version"] == "1.0.0"
    assert body["data"]["service"] == "MedGuardian AI / MedAware Backend"
    assert "timestamp" in body["data"]


def test_readiness_endpoint_marks_external_integrations_not_configured(
    client: FlaskClient,
) -> None:
    resp = client.get("/api/v1/ready")
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["success"] is True
    assert body["data"]["ready"] is True
    integrations = body["data"]["integrations"]
    for key in ("supabase", "gemini", "sider", "twilio"):
        assert integrations[key]["configured"] is False
        assert integrations[key]["connected"] is False
        assert integrations[key]["status"] == "not_configured"


def test_info_endpoint_returns_metadata_without_secrets(client: FlaskClient) -> None:
    resp = client.get("/api/v1/info")
    assert resp.status_code == 200
    raw = resp.get_data(as_text=True)
    body = resp.get_json()
    assert body["success"] is True
    assert body["data"]["name"] == "MedGuardian AI API"
    assert body["data"]["version"] == "1.0.0"
    assert body["data"]["documentation"]["swagger_ui"] == "/apidocs/"
    for sensitive_key in ("SECRET_KEY", "SUPABASE_SECRET_KEY", "GEMINI_API_KEY", "TWILIO_AUTH_TOKEN"):
        assert sensitive_key not in raw


def test_swagger_ui_and_openapi_spec_are_available(client: FlaskClient) -> None:
    ui_resp = client.get("/apidocs/")
    assert ui_resp.status_code == 200
    assert "text/html" in ui_resp.content_type

    spec_resp = client.get("/apispec_1.json")
    assert spec_resp.status_code == 200
    spec = spec_resp.get_json()
    assert spec["swagger"] == "2.0"
    assert spec["info"]["title"] == "MedGuardian AI API"
    assert spec["info"]["version"] == "1.0.0"
    assert "BearerAuth" in spec["securityDefinitions"]
    assert len(spec["tags"]) == 15
    assert sorted(spec["paths"].keys()) == [
        "/",
        "/api/v1/adherence/by-medicine",
        "/api/v1/adherence/daily",
        "/api/v1/adherence/monthly",
        "/api/v1/adherence/summary",
        "/api/v1/adherence/weekly",
        "/api/v1/auth/me",
        "/api/v1/chat/conversations",
        "/api/v1/chat/conversations/{conversation_id}",
        "/api/v1/chat/conversations/{conversation_id}/archive",
        "/api/v1/chat/conversations/{conversation_id}/messages",
        "/api/v1/chat/conversations/{conversation_id}/restore",
        "/api/v1/chat/messages/{message_id}/retry",
        "/api/v1/documents",
        "/api/v1/documents/upload",
        "/api/v1/documents/{document_id}",
        "/api/v1/documents/{document_id}/preview",
        "/api/v1/doses/history",
        "/api/v1/doses/today",
        "/api/v1/doses/upcoming",
        "/api/v1/doses/{dose_id}",
        "/api/v1/doses/{dose_id}/correct",
        "/api/v1/doses/{dose_id}/skipped",
        "/api/v1/doses/{dose_id}/taken",
        "/api/v1/drugs/search",
        "/api/v1/drugs/{drug_id}",
        "/api/v1/drugs/{drug_id}/side-effects",
        "/api/v1/health",
        "/api/v1/info",
        "/api/v1/medicines",
        "/api/v1/medicines/summary",
        "/api/v1/medicines/{medicine_id}",
        "/api/v1/medicines/{medicine_id}/archive",
        "/api/v1/medicines/{medicine_id}/catalog-mapping",
        "/api/v1/medicines/{medicine_id}/resolve",
        "/api/v1/medicines/{medicine_id}/restore",
        "/api/v1/notifications",
        "/api/v1/notifications/preferences",
        "/api/v1/notifications/read-all",
        "/api/v1/notifications/unread-count",
        "/api/v1/notifications/{notification_id}/read",
        "/api/v1/ocr/extract/{document_id}",
        "/api/v1/ocr/extractions/{extraction_id}",
        "/api/v1/ocr/extractions/{extraction_id}/confirm",
        "/api/v1/ocr/extractions/{extraction_id}/retry",
        "/api/v1/ocr/extractions/{extraction_id}/review",
        "/api/v1/profile",
        "/api/v1/ready",
        "/api/v1/schedules",
        "/api/v1/schedules/summary",
        "/api/v1/schedules/{schedule_id}",
        "/api/v1/schedules/{schedule_id}/cancel",
        "/api/v1/schedules/{schedule_id}/pause",
        "/api/v1/schedules/{schedule_id}/resume",
        "/api/v1/side-effects/dataset-info",
        "/api/v1/side-effects/match",
        "/api/v1/side-effects/search",
        "/api/v1/side-effects/{side_effect_id}",
        "/api/v1/symptoms",
        "/api/v1/symptoms/summary",
        "/api/v1/symptoms/{symptom_id}",
        "/api/v1/symptoms/{symptom_id}/associations",
        "/api/v1/symptoms/{symptom_id}/confirm",
        "/api/v1/symptoms/{symptom_id}/discard",
        "/api/v1/symptoms/{symptom_id}/resolve",
        "/api/v1/symptoms/{symptom_id}/updates",
        "/api/v1/webhooks/whatsapp",
        "/api/v1/webhooks/whatsapp/status",
        "/api/v1/whatsapp/connection",
        "/api/v1/whatsapp/verification/confirm",
        "/api/v1/whatsapp/verification/request",
    ]
    assert spec["paths"]["/api/v1/auth/me"]["get"]["security"] == [{"BearerAuth": []}]
    assert "get" in spec["paths"]["/api/v1/profile"]
    assert "patch" in spec["paths"]["/api/v1/profile"]
