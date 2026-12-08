"""Security middleware for HTTP response headers and safe CORS configuration."""

from typing import Dict

from flask import Flask, Response, request
from werkzeug.exceptions import RequestEntityTooLarge

from app.extensions import cors


def configure_cors(app: Flask) -> None:
    """Configure environment-based CORS for API endpoints."""
    origins = app.config.get("CORS_ORIGINS", [])
    cors_policy: Dict[str, object] = {
        "origins": origins,
        "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        "allow_headers": ["Authorization", "Content-Type", "X-Request-ID"],
        "expose_headers": ["X-Request-ID"],
        "supports_credentials": False,
        "max_age": 600,
    }
    cors.init_app(
        app,
        resources={
            r"/api/*": cors_policy,
            r"/": cors_policy,
        },
    )


def register_security_headers(app: Flask) -> None:
    """Enforce request size limits and attach defensive HTTP security headers."""

    @app.before_request
    def enforce_max_content_length() -> None:
        max_bytes = app.config.get("MAX_CONTENT_LENGTH")
        if max_bytes and request.content_length and request.content_length > int(max_bytes):
            raise RequestEntityTooLarge()

    @app.after_request
    def apply_security_headers(response: Response) -> Response:
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )

        if request.path.startswith("/api/"):
            response.headers.setdefault(
                "Cache-Control", "no-store, no-cache, must-revalidate, private"
            )
            response.headers.setdefault("Pragma", "no-cache")

        return response
