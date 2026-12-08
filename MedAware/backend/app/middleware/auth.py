"""Compatibility re-export of Flask JWT authentication middleware."""

from app.middleware.auth_middleware import (
    extract_bearer_token,
    require_auth,
    verify_supabase_access_token,
)

__all__ = [
    "extract_bearer_token",
    "require_auth",
    "verify_supabase_access_token",
]
