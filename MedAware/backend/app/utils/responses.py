"""Standardized REST API JSON response builders for MedGuardian AI / MedAware."""

from http import HTTPStatus
from typing import Any, List, Optional, Tuple, Union

from flask import Response, jsonify

JsonResult = Tuple[Response, int]


def success_response(
    data: Optional[Any] = None,
    message: str = "Operation completed successfully",
    status_code: int = HTTPStatus.OK,
) -> JsonResult:
    """Build a standardized JSON success response."""
    payload = {
        "success": True,
        "message": message,
        "data": {} if data is None else data,
    }
    return jsonify(payload), int(status_code)


def error_response(
    message: str = "Request failed",
    code: str = "INTERNAL_SERVER_ERROR",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
    status_code: int = HTTPStatus.INTERNAL_SERVER_ERROR,
) -> JsonResult:
    """Build a standardized JSON error response without exposing internals."""
    normalized_details: List[Any]
    if details is None:
        normalized_details = []
    elif isinstance(details, list):
        normalized_details = details
    else:
        normalized_details = [details]

    payload = {
        "success": False,
        "message": message,
        "error": {
            "code": code,
            "details": normalized_details,
        },
    }
    return jsonify(payload), int(status_code)


def ok_response(
    data: Optional[Any] = None,
    message: str = "Operation completed successfully",
) -> JsonResult:
    """Return HTTP 200 OK response."""
    return success_response(data=data, message=message, status_code=HTTPStatus.OK)


def created_response(
    data: Optional[Any] = None,
    message: str = "Resource created successfully",
) -> JsonResult:
    """Return HTTP 201 Created response."""
    return success_response(data=data, message=message, status_code=HTTPStatus.CREATED)


def bad_request_response(
    message: str = "Bad request",
    code: str = "BAD_REQUEST",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 400 Bad Request response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.BAD_REQUEST,
    )


def unauthorized_response(
    message: str = "Authentication required",
    code: str = "UNAUTHORIZED",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 401 Unauthorized response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.UNAUTHORIZED,
    )


def forbidden_response(
    message: str = "You do not have permission to perform this action",
    code: str = "FORBIDDEN",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 403 Forbidden response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.FORBIDDEN,
    )


def not_found_response(
    message: str = "Requested resource was not found",
    code: str = "NOT_FOUND",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 404 Not Found response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.NOT_FOUND,
    )


def conflict_response(
    message: str = "Resource conflict detected",
    code: str = "CONFLICT",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 409 Conflict response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.CONFLICT,
    )


def payload_too_large_response(
    message: str = "Request payload exceeds the 10 MB limit",
    code: str = "PAYLOAD_TOO_LARGE",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 413 Payload Too Large response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
    )


def unprocessable_entity_response(
    message: str = "Validation failed",
    code: str = "VALIDATION_ERROR",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 422 Unprocessable Entity response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.UNPROCESSABLE_ENTITY,
    )


def too_many_requests_response(
    message: str = "Too many requests; please try again later",
    code: str = "TOO_MANY_REQUESTS",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 429 Too Many Requests response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.TOO_MANY_REQUESTS,
    )


def internal_server_error_response(
    message: str = "An unexpected internal error occurred",
    code: str = "INTERNAL_SERVER_ERROR",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 500 Internal Server Error response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.INTERNAL_SERVER_ERROR,
    )


def service_unavailable_response(
    message: str = "Service is temporarily unavailable",
    code: str = "SERVICE_UNAVAILABLE",
    details: Optional[Union[List[Any], dict[str, Any]]] = None,
) -> JsonResult:
    """Return HTTP 503 Service Unavailable response."""
    return error_response(
        message=message,
        code=code,
        details=details,
        status_code=HTTPStatus.SERVICE_UNAVAILABLE,
    )
