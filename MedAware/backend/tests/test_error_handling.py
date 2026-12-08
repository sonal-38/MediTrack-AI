"""Tests for centralized error handling, HTTP errors, and Pydantic validation."""

from flask import Flask
from flask.testing import FlaskClient
from pydantic import Field

from app.middleware.auth import require_auth
from app.schemas.base import StrictBaseSchema
from app.utils.responses import ok_response
from app.utils.validators import parse_json_body, require_fields, validate_schema


class _SamplePayloadSchema(StrictBaseSchema):
    medicine_name: str = Field(min_length=2)


def test_invalid_route_returns_standardized_404(client: FlaskClient) -> None:
    resp = client.get("/api/v1/non-existent-route")
    assert resp.status_code == 404
    body = resp.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "ROUTE_NOT_FOUND"
    assert isinstance(body["error"]["details"], list)


def test_unsupported_http_method_returns_405(client: FlaskClient) -> None:
    resp = client.post("/api/v1/health")
    assert resp.status_code == 405
    body = resp.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "METHOD_NOT_ALLOWED"
    assert "GET" in body["error"]["details"][0]["allowed_methods"]


def test_validation_invalid_json_missing_fields_and_pydantic(app: Flask) -> None:
    @app.post("/_test/items")
    def _create_item():
        payload = parse_json_body()
        require_fields(payload, ["medicine_name"])
        model = validate_schema(_SamplePayloadSchema, payload)
        return ok_response({"medicine_name": model.medicine_name})

    test_client = app.test_client()

    bad_json = test_client.post(
        "/_test/items", data="{invalid", content_type="application/json"
    )
    assert bad_json.status_code == 400
    assert bad_json.get_json()["error"]["code"] == "INVALID_JSON"

    missing = test_client.post("/_test/items", json={})
    assert missing.status_code == 422
    assert missing.get_json()["error"]["code"] == "MISSING_REQUIRED_FIELDS"

    invalid_schema = test_client.post("/_test/items", json={"medicine_name": "A"})
    assert invalid_schema.status_code == 422
    assert invalid_schema.get_json()["error"]["code"] == "VALIDATION_ERROR"

    valid = test_client.post("/_test/items", json={"medicine_name": "  Aspirin  "})
    assert valid.status_code == 200
    assert valid.get_json()["data"]["medicine_name"] == "Aspirin"


def test_payload_too_large_and_unexpected_500_hide_internals(app: Flask) -> None:
    app.config["PROPAGATE_EXCEPTIONS"] = False
    app.config["MAX_CONTENT_LENGTH"] = 16

    @app.post("/_test/upload")
    def _upload():
        return ok_response()

    @app.get("/_test/unhandled")
    def _unhandled():
        raise RuntimeError("PRIVATE_DB_CONNECTION_STRING_DO_NOT_LEAK")

    test_client = app.test_client()

    r413 = test_client.post(
        "/_test/upload", data="x" * 100, content_type="application/json"
    )
    assert r413.status_code == 413
    assert r413.get_json()["error"]["code"] == "PAYLOAD_TOO_LARGE"

    r500 = test_client.get("/_test/unhandled")
    assert r500.status_code == 500
    body = r500.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert "PRIVATE_DB_CONNECTION_STRING_DO_NOT_LEAK" not in r500.get_data(as_text=True)


def test_auth_middleware_stub_never_accepts_arbitrary_bearer_tokens(app: Flask) -> None:
    @app.get("/_test/private")
    @require_auth
    def _private():
        return ok_response()

    test_client = app.test_client()

    unauth = test_client.get("/_test/private")
    assert unauth.status_code == 401
    assert unauth.get_json()["error"]["code"] == "UNAUTHORIZED"

    fake_token = test_client.get(
        "/_test/private", headers={"Authorization": "Bearer arbitrary-fake-token"}
    )
    assert fake_token.status_code == 503
    assert fake_token.get_json()["error"]["code"] == "AUTH_NOT_CONFIGURED"
