"""Centralized exception classes and Flask error handlers."""

from http import HTTPStatus
from typing import Any, List, Optional

from flask import Flask, current_app, request
from pydantic import ValidationError
from werkzeug.exceptions import (
    BadRequest,
    HTTPException,
    MethodNotAllowed,
    NotFound,
    RequestEntityTooLarge,
    ServiceUnavailable,
    TooManyRequests,
)

from app.utils.responses import (
    JsonResult,
    bad_request_response,
    error_response,
    internal_server_error_response,
    not_found_response,
    payload_too_large_response,
    service_unavailable_response,
    too_many_requests_response,
    unprocessable_entity_response,
)


class AppException(Exception):
    """Base application exception mapped to standardized JSON API errors."""

    status_code: int = int(HTTPStatus.INTERNAL_SERVER_ERROR)
    code: str = "INTERNAL_SERVER_ERROR"

    def __init__(
        self,
        message: str = "Request failed",
        status_code: Optional[int] = None,
        code: Optional[str] = None,
        details: Optional[List[Any]] = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        if status_code is not None:
            self.status_code = int(status_code)
        if code is not None:
            self.code = code
        self.details = details or []


class BadRequestException(AppException):
    """HTTP 400 Bad Request application exception."""

    status_code = int(HTTPStatus.BAD_REQUEST)
    code = "BAD_REQUEST"


class UnauthorizedException(AppException):
    """HTTP 401 Unauthorized application exception."""

    status_code = int(HTTPStatus.UNAUTHORIZED)
    code = "UNAUTHORIZED"


class ForbiddenException(AppException):
    """HTTP 403 Forbidden application exception."""

    status_code = int(HTTPStatus.FORBIDDEN)
    code = "FORBIDDEN"


class NotFoundException(AppException):
    """HTTP 404 Not Found application exception."""

    status_code = int(HTTPStatus.NOT_FOUND)
    code = "NOT_FOUND"


class ConflictException(AppException):
    """HTTP 409 Conflict application exception."""

    status_code = int(HTTPStatus.CONFLICT)
    code = "CONFLICT"


class ValidationFailedException(AppException):
    """HTTP 422 Unprocessable Entity validation exception."""

    status_code = int(HTTPStatus.UNPROCESSABLE_ENTITY)
    code = "VALIDATION_ERROR"


class PayloadTooLargeException(AppException):
    """HTTP 413 Payload Too Large application exception."""

    status_code = int(HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
    code = "PAYLOAD_TOO_LARGE"


class TooManyRequestsException(AppException):
    """HTTP 429 Too Many Requests application exception."""

    status_code = int(HTTPStatus.TOO_MANY_REQUESTS)
    code = "RATE_LIMIT_EXCEEDED"


class ServiceUnavailableException(AppException):
    """HTTP 503 Service Unavailable application exception."""

    status_code = int(HTTPStatus.SERVICE_UNAVAILABLE)
    code = "SERVICE_UNAVAILABLE"


def format_pydantic_errors(exc: ValidationError) -> List[dict[str, str]]:
    """Convert Pydantic validation errors into safe field-level API details."""
    formatted: List[dict[str, str]] = []
    for err in exc.errors():
        loc = ".".join(str(part) for part in err.get("loc", ())) or "body"
        formatted.append(
            {
                "field": loc,
                "message": str(err.get("msg", "Invalid value")),
                "type": str(err.get("type", "value_error")),
            }
        )
    return formatted


def register_error_handlers(app: Flask) -> None:
    """Register centralized exception and HTTP error handlers on Flask."""

    @app.errorhandler(AppException)
    def handle_app_exception(exc: AppException) -> JsonResult:
        if exc.status_code >= 500:
            current_app.logger.error(
                "Application error on %s %s (%s)",
                request.method,
                request.path,
                exc.code,
            )
        else:
            current_app.logger.warning(
                "Client error on %s %s (%s)",
                request.method,
                request.path,
                exc.code,
            )
        return error_response(
            message=exc.message,
            code=exc.code,
            details=exc.details,
            status_code=exc.status_code,
        )

    @app.errorhandler(ValidationError)
    def handle_pydantic_validation_error(exc: ValidationError) -> JsonResult:
        current_app.logger.warning(
            "Validation error on %s %s", request.method, request.path
        )
        return unprocessable_entity_response(
            message="Request validation failed",
            code="VALIDATION_ERROR",
            details=format_pydantic_errors(exc),
        )

    @app.errorhandler(BadRequest)
    def handle_bad_request(exc: BadRequest) -> JsonResult:
        is_json_error = "json" in (exc.description or "").lower()
        return bad_request_response(
            message="Malformed JSON request body" if is_json_error else "Bad request",
            code="INVALID_JSON" if is_json_error else "BAD_REQUEST",
        )

    @app.errorhandler(NotFound)
    def handle_not_found(_exc: NotFound) -> JsonResult:
        return not_found_response(
            message=f"Endpoint '{request.path}' was not found",
            code="ROUTE_NOT_FOUND",
        )

    @app.errorhandler(MethodNotAllowed)
    def handle_method_not_allowed(exc: MethodNotAllowed) -> JsonResult:
        allowed = sorted(exc.valid_methods or [])
        return error_response(
            message=f"Method {request.method} is not allowed for '{request.path}'",
            code="METHOD_NOT_ALLOWED",
            details=[{"allowed_methods": allowed}] if allowed else [],
            status_code=HTTPStatus.METHOD_NOT_ALLOWED,
        )

    @app.errorhandler(RequestEntityTooLarge)
    def handle_payload_too_large(_exc: RequestEntityTooLarge) -> JsonResult:
        max_bytes = current_app.config.get("MAX_CONTENT_LENGTH", 10 * 1024 * 1024)
        max_mb = max(1, round(int(max_bytes) / (1024 * 1024)))
        return payload_too_large_response(
            message=f"Request body exceeds maximum allowed size of {max_mb} MB",
            code="PAYLOAD_TOO_LARGE",
        )

    @app.errorhandler(TooManyRequests)
    def handle_too_many_requests(_exc: TooManyRequests) -> JsonResult:
        return too_many_requests_response()

    @app.errorhandler(ServiceUnavailable)
    def handle_service_unavailable(_exc: ServiceUnavailable) -> JsonResult:
        return service_unavailable_response()

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException) -> JsonResult:
        status_code = exc.code or int(HTTPStatus.INTERNAL_SERVER_ERROR)
        safe_code = (exc.name or "HTTP_ERROR").upper().replace(" ", "_")
        return error_response(
            message=exc.name or "HTTP request error",
            code=safe_code,
            status_code=status_code,
        )

    @app.errorhandler(Exception)
    def handle_unexpected_exception(exc: Exception) -> JsonResult:
        # Log securely on the server without exposing raw exception text or secrets to clients.
        current_app.logger.error(
            "Unhandled server exception on %s %s (%s)",
            request.method,
            request.path,
            type(exc).__name__,
            exc_info=not current_app.config.get("PRODUCTION_SILENT_TRACEBACK", False),
        )
        return internal_server_error_response(
            message="An unexpected internal server error occurred",
            code="INTERNAL_SERVER_ERROR",
        )
