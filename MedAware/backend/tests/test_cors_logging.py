"""Tests for CORS origins, security headers, request IDs, and log redaction."""

import io
import logging

from flask import Flask
from flask.testing import FlaskClient


def test_cors_allows_configured_frontend_origins(client: FlaskClient) -> None:
    for origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
        resp = client.get("/api/v1/health", headers={"Origin": origin})
        assert resp.status_code == 200
        assert resp.headers.get("Access-Control-Allow-Origin") == origin


def test_cors_preflight_allows_authorization_and_content_type(client: FlaskClient) -> None:
    resp = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"
    allowed_headers = resp.headers.get("Access-Control-Allow-Headers", "")
    assert "Authorization" in allowed_headers
    assert "Content-Type" in allowed_headers


def test_cors_rejects_disallowed_origin(client: FlaskClient) -> None:
    resp = client.get("/api/v1/health", headers={"Origin": "https://untrusted.example.com"})
    assert resp.status_code == 200
    assert "Access-Control-Allow-Origin" not in resp.headers


def test_security_headers_and_request_id_tracing(app: Flask) -> None:
    app.logger.setLevel(logging.INFO)
    app.logger.handlers[0].setLevel(logging.INFO)
    stream = io.StringIO()
    app.logger.handlers[0].setStream(stream)

    test_client = app.test_client()

    r_generated = test_client.get("/api/v1/health")
    generated_id = r_generated.headers.get("X-Request-ID", "")
    assert len(generated_id) == 32
    assert r_generated.headers.get("X-Content-Type-Options") == "nosniff"
    assert r_generated.headers.get("X-Frame-Options") == "DENY"
    assert "no-store" in r_generated.headers.get("Cache-Control", "")

    r_echo = test_client.post(
        "/api/v1/health",
        headers={
            "X-Request-ID": "req-client-trace-01",
            "Authorization": "Bearer SHOULD_NEVER_BE_LOGGED",
        },
        json={"symptom": "SECRET_PATIENT_SYMPTOM_TEXT"},
    )
    assert r_echo.headers.get("X-Request-ID") == "req-client-trace-01"

    log_output = stream.getvalue()
    assert "req=req-client-trace-01" in log_output
    assert "method=GET path=/api/v1/health status=200 duration_ms=" in log_output
    assert "SHOULD_NEVER_BE_LOGGED" not in log_output
    assert "SECRET_PATIENT_SYMPTOM_TEXT" not in log_output
