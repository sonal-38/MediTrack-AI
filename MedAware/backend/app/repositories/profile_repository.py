"""Supabase repository for RLS-enforced user profile queries."""

from typing import Any, Dict, Optional

from app.services.supabase_service import (
    create_user_supabase_client,
    execute_supabase_operation,
)

PROFILE_COLUMNS = (
    "id, full_name, phone_number, date_of_birth, timezone, "
    "preferred_language, created_at, updated_at"
)


def get_profile_by_id(access_token: str, user_id: str) -> Optional[Dict[str, Any]]:
    """Fetch the authenticated user's profile via an RLS-scoped client."""
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("profiles")
            .select(PROFILE_COLUMNS)
            .eq("id", user_id)
            .maybe_single()
            .execute()
        )
        return getattr(resp, "data", None)

    return execute_supabase_operation(_run)


def create_profile_for_user(
    access_token: str, profile_payload: Dict[str, Any]
) -> Dict[str, Any]:
    """Initialize a profile row under the authenticated user's RLS ownership."""
    client = create_user_supabase_client(access_token)

    def _run() -> Dict[str, Any]:
        resp = client.table("profiles").insert(profile_payload).execute()
        rows = getattr(resp, "data", None) or []
        return rows[0] if rows else profile_payload

    return execute_supabase_operation(_run)


def update_profile_by_id(
    access_token: str, user_id: str, updates: Dict[str, Any]
) -> Optional[Dict[str, Any]]:
    """Update permitted profile fields for the authenticated user under RLS."""
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("profiles")
            .update(updates)
            .eq("id", user_id)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        if rows:
            return rows[0]
        return get_profile_by_id(access_token, user_id)

    return execute_supabase_operation(_run)
