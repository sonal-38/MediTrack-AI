"""Reusable request parsing and Pydantic validation helpers."""

from typing import Any, Dict, Iterable, Type, TypeVar

from flask import request
from pydantic import BaseModel, ValidationError
from werkzeug.exceptions import BadRequest

from app.middleware.error_handler import (
    BadRequestException,
    ValidationFailedException,
    format_pydantic_errors,
)

SchemaT = TypeVar("SchemaT", bound=BaseModel)


def parse_json_body(require_non_empty: bool = True) -> Dict[str, Any]:
    """Parse and return a JSON object body or raise BadRequestException."""
    try:
        payload = request.get_json(silent=False)
    except BadRequest as exc:
        raise BadRequestException(
            message="Malformed JSON request body",
            code="INVALID_JSON",
        ) from exc

    if payload is None:
        if require_non_empty:
            raise BadRequestException(
                message="JSON request body is required",
                code="INVALID_JSON",
            )
        return {}

    if not isinstance(payload, dict):
        raise BadRequestException(
            message="JSON request body must be a JSON object",
            code="INVALID_JSON",
        )
    return payload


def require_fields(payload: Dict[str, Any], required_fields: Iterable[str]) -> None:
    """Validate that required keys are present and non-empty in payload."""
    missing = [
        {"field": field, "message": "Field is required"}
        for field in required_fields
        if field not in payload or payload[field] is None or str(payload[field]).strip() == ""
    ]
    if missing:
        raise ValidationFailedException(
            message="Missing required fields",
            code="MISSING_REQUIRED_FIELDS",
            details=missing,
        )


def validate_schema(schema_cls: Type[SchemaT], payload: Dict[str, Any]) -> SchemaT:
    """Validate payload with a Pydantic schema, raising ValidationFailedException on error."""
    try:
        return schema_cls.model_validate(payload)
    except ValidationError as exc:
        raise ValidationFailedException(
            message="Request validation failed",
            code="VALIDATION_ERROR",
            details=format_pydantic_errors(exc),
        ) from exc
