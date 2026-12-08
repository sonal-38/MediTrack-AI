"""Structured application logging and per-request tracing utilities."""

import logging
import re
import sys
import time
from typing import Optional
import uuid

from flask import Flask, Response, g, has_request_context, request

REQUEST_ID_HEADER = "X-Request-ID"
SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{8,64}$")


class RequestContextFilter(logging.Filter):
    """Attach the active request identifier to every log record when available."""

    def filter(self, record: logging.LogRecord) -> bool:
        if has_request_context():
            record.request_id = getattr(g, "request_id", "-")
        else:
            record.request_id = "-"
        return True


def _resolve_request_id(incoming: Optional[str]) -> str:
    if incoming:
        candidate = incoming.strip()
        if SAFE_REQUEST_ID_RE.match(candidate):
            return candidate
    return uuid.uuid4().hex


def configure_logging(app: Flask) -> None:
    """Configure consistent logging format and request lifecycle tracing hooks."""
    level_name = str(app.config.get("LOG_LEVEL", "INFO")).upper()
    level = getattr(logging, level_name, logging.INFO)

    formatter = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-8s | req=%(request_id)s | %(name)s | %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S%z",
    )

    handler = logging.StreamHandler(stream=sys.stdout)
    handler.setLevel(level)
    handler.setFormatter(formatter)
    handler.addFilter(RequestContextFilter())

    # Replace existing handlers cleanly so repeated create_app() calls do not duplicate logs.
    app.logger.handlers.clear()
    app.logger.addHandler(handler)
    app.logger.setLevel(level)
    app.logger.propagate = False

    # Suppress werkzeug's unfiltered default HTTP line noise in production while keeping startup clarity.
    werkzeug_logger = logging.getLogger("werkzeug")
    werkzeug_logger.setLevel(max(level, logging.WARNING))

    if getattr(app, "_request_tracing_registered", False):
        return

    @app.before_request
    def start_request_tracing() -> None:
        g.request_id = _resolve_request_id(request.headers.get(REQUEST_ID_HEADER))
        g.request_started_at = time.perf_counter()
        app.logger.debug(
            "request_started method=%s path=%s",
            request.method,
            request.path,
        )

    @app.after_request
    def finish_request_tracing(response: Response) -> Response:
        req_id = getattr(g, "request_id", None) or uuid.uuid4().hex
        response.headers[REQUEST_ID_HEADER] = req_id

        started = getattr(g, "request_started_at", None)
        duration_ms = (
            round((time.perf_counter() - started) * 1000.0, 2)
            if started is not None
            else 0.0
        )

        # Log strictly request metadata (never headers, tokens, or medical body payloads).
        log_fn = app.logger.info
        if response.status_code >= 500:
            log_fn = app.logger.error
        elif response.status_code >= 400:
            log_fn = app.logger.warning

        log_fn(
            "method=%s path=%s status=%s duration_ms=%.2f",
            request.method,
            request.path,
            response.status_code,
            duration_ms,
        )
        return response

    app._request_tracing_registered = True  # type: ignore[attr-defined]
