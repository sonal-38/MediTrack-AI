"""Concurrency-safe, user-scoped Supabase client and health helper service."""

from typing import Any, Callable, Dict, Tuple, TypeVar

from flask import current_app
import requests
from supabase import Client, ClientOptions, create_client

from app.middleware.error_handler import (
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
    ServiceUnavailableException,
    UnauthorizedException,
)

T = TypeVar("T")


def get_supabase_settings() -> Tuple[bool, str, str]:
    """Read normalized Supabase settings from Flask config (never returns secret key)."""
    enabled = bool(current_app.config.get("SUPABASE_ENABLED", False))
    url = str(current_app.config.get("SUPABASE_URL", "")).strip().rstrip("/")
    client_key = str(
        current_app.config.get("SUPABASE_CLIENT_KEY")
        or current_app.config.get("SUPABASE_PUBLISHABLE_KEY")
        or current_app.config.get("SUPABASE_ANON_KEY")
        or ""
    ).strip()
    return enabled, url, client_key


def validate_supabase_configuration() -> Tuple[str, str]:
    """Ensure Supabase integration is enabled and minimally configured."""
    enabled, url, client_key = get_supabase_settings()
    if not enabled:
        raise ServiceUnavailableException(
            message="Supabase integration is currently disabled",
            code="SUPABASE_NOT_CONFIGURED",
        )
    if not url or not url.startswith(("https://", "http://")) or not client_key:
        raise ServiceUnavailableException(
            message="Supabase URL or publishable/anon key is not configured",
            code="SUPABASE_NOT_CONFIGURED",
        )
    return url, client_key


def create_anon_supabase_client() -> Client:
    """Create a fresh stateless public-key Supabase client (no session persistence)."""
    url, client_key = validate_supabase_configuration()
    options = ClientOptions(auto_refresh_token=False, persist_session=False)
    return create_client(url, client_key, options=options)


def create_user_supabase_client(access_token: str) -> Client:
    """Create a new per-request, RLS-enforced Supabase client scoped to a user JWT.

    A fresh client instance is constructed per request using the publishable/anon key
    plus the authenticated user's Bearer token so Row Level Security remains active
    and shared global auth state is never mutated across concurrent requests.
    """
    token = (access_token or "").strip()
    if not token:
        raise UnauthorizedException(
            message="Authenticated access token is required",
            code="UNAUTHORIZED",
        )

    url, client_key = validate_supabase_configuration()
    options = ClientOptions(
        headers={"Authorization": f"Bearer {token}"},
        auto_refresh_token=False,
        persist_session=False,
    )
    return create_client(url, client_key, options=options)


def create_service_role_supabase_client() -> Client:
    """Create a privileged Supabase client for background worker jobs ONLY.

    NEVER call this from request-handling routes or routine user CRUD.
    Requires SUPABASE_ENABLED=true, SUPABASE_URL, and SUPABASE_SECRET_KEY.
    """
    enabled = bool(current_app.config.get("SUPABASE_ENABLED", False))
    url = str(current_app.config.get("SUPABASE_URL", "")).strip().rstrip("/")
    secret_key = str(current_app.config.get("SUPABASE_SECRET_KEY", "")).strip()
    if not enabled or not url or not url.startswith(("https://", "http://")) or not secret_key:
        raise ServiceUnavailableException(
            message="Background worker Supabase secret key is not configured",
            code="SUPABASE_WORKER_NOT_CONFIGURED",
        )
    options = ClientOptions(auto_refresh_token=False, persist_session=False)
    return create_client(url, secret_key, options=options)


def execute_supabase_operation(operation: Callable[[], T]) -> T:
    """Execute a Supabase client operation and map upstream errors safely."""
    try:
        return operation()
    except (
        BadRequestException,
        UnauthorizedException,
        ForbiddenException,
        NotFoundException,
        ConflictException,
        ServiceUnavailableException,
    ):
        raise
    except Exception as exc:
        code = str(getattr(exc, "code", "") or "")
        message = str(getattr(exc, "message", "") or "").lower()
        current_app.logger.error(
            "Supabase operation failed (%s code=%s)",
            type(exc).__name__,
            code or "none",
        )

        if code == "PGRST116":
            raise NotFoundException(
                message="Requested record was not found",
                code="NOT_FOUND",
            ) from exc
        if code == "42501" or "row-level security" in message:
            raise ForbiddenException(
                message="Access denied by database security policy",
                code="FORBIDDEN",
            ) from exc
        if code == "23505":
            raise ConflictException(
                message="Record conflicts with existing data",
                code="CONFLICT",
            ) from exc
        if code in {"22P02", "23514", "23502", "23503"}:
            raise BadRequestException(
                message="Submitted data violated database constraints",
                code="DATABASE_CONSTRAINT_ERROR",
            ) from exc

        raise ServiceUnavailableException(
            message="Database service is temporarily unavailable",
            code="SUPABASE_UNAVAILABLE",
        ) from exc


def check_supabase_connectivity(timeout_seconds: float = 3.0) -> Dict[str, Any]:
    """Check Supabase Auth/API reachability safely without using secret credentials."""
    enabled, url, client_key = get_supabase_settings()
    if not enabled or not url or not client_key:
        return {
            "configured": False,
            "connected": False,
            "status": "not_configured",
        }

    try:
        response = requests.get(
            f"{url}/auth/v1/health",
            headers={"apikey": client_key},
            timeout=timeout_seconds,
        )
        is_ok = 200 <= response.status_code < 300
        return {
            "configured": True,
            "connected": is_ok,
            "status": "connected" if is_ok else "degraded",
        }
    except requests.RequestException:
        return {
            "configured": True,
            "connected": False,
            "status": "unreachable",
        }


def build_user_storage_path(user_id: str, item_id: str, filename: str) -> str:
    """Build strict user-scoped storage path: <user_id>/<item_id>/<sanitized_filename>."""
    raw_basename = (filename or "document").replace("\\", "/").split("/")[-1].strip()
    safe_name = "".join(
        ch for ch in raw_basename if ch.isalnum() or ch in "._-"
    ).lstrip(".") or "document"
    return f"{user_id.strip()}/{item_id.strip()}/{safe_name}"


def create_private_signed_url(
    access_token: str,
    user_id: str,
    bucket_name: str,
    storage_path: str,
    expires_in_seconds: int = 300,
) -> str:
    """Create a short-lived signed URL only after verifying user folder ownership."""
    if bucket_name not in {"medical-documents", "health-reports"}:
        raise BadRequestException(
            message="Unsupported storage bucket requested",
            code="INVALID_STORAGE_BUCKET",
        )
    expected_prefix = f"{user_id.strip()}/"
    if not storage_path or not storage_path.startswith(expected_prefix):
        raise ForbiddenException(
            message="Access to another user's storage object is forbidden",
            code="FORBIDDEN",
        )
    bounded_ttl = max(60, min(int(expires_in_seconds), 900))
    client = create_user_supabase_client(access_token)
    result = execute_supabase_operation(
        lambda: client.storage.from_(bucket_name).create_signed_url(
            storage_path, bounded_ttl
        )
    )
    if isinstance(result, dict):
        signed = result.get("signedURL") or result.get("signedUrl") or ""
        if signed:
            return signed
    raise ServiceUnavailableException(
        message="Unable to generate signed storage URL",
        code="STORAGE_SIGNED_URL_ERROR",
    )
