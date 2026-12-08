"""Authentication middleware foundation reserved for future Supabase JWT verification."""

from functools import wraps
from typing import Any, Callable, Optional, TypeVar

from flask import request

from app.middleware.error_handler import (
    ServiceUnavailableException,
    UnauthorizedException,
)

F = TypeVar("F", bound=Callable[..., Any])


def extract_bearer_token() -> Optional[str]:
    """Extract a Bearer token from Authorization header if formatted properly."""
    auth_header = request.headers.get("Authorization", "").strip()
    if not auth_header:
        return None
    parts = auth_header.split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


def require_auth(fn: F) -> F:
    """Decorator boundary for future protected endpoints (rejects unconfigured auth safely)."""

    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        token = extract_bearer_token()
        if not token:
            raise UnauthorizedException(
                message="Valid Bearer authorization token is required",
                code="UNAUTHORIZED",
            )
        # Never accept arbitrary bearer tokens when auth verification is not configured.
        raise ServiceUnavailableException(
            message="Authentication verification is not configured in Phase 7",
            code="AUTH_NOT_CONFIGURED",
        )

    return wrapper  # type: ignore[return-value]
