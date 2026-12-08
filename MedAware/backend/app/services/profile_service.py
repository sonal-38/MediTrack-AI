"""Business logic service for authenticated user identity and profile management."""

from typing import Any, Dict

from app.middleware.error_handler import NotFoundException
from app.repositories.profile_repository import (
    create_profile_for_user,
    get_profile_by_id,
    update_profile_by_id,
)
from app.schemas.profile_schema import ProfileUpdateSchema


def get_authenticated_identity(current_user: Dict[str, Any]) -> Dict[str, Any]:
    """Return public verified identity claims from the validated JWT context."""
    return {
        "id": current_user["id"],
        "email": current_user.get("email", ""),
        "role": current_user.get("role", "authenticated"),
        "email_verified": bool(current_user.get("email_verified", False)),
    }


def _format_profile(profile_row: Dict[str, Any], email: str = "") -> Dict[str, Any]:
    return {
        "id": profile_row["id"],
        "email": email,
        "full_name": profile_row.get("full_name") or "",
        "phone_number": profile_row.get("phone_number"),
        "date_of_birth": profile_row.get("date_of_birth"),
        "timezone": profile_row.get("timezone") or "Asia/Kolkata",
        "preferred_language": profile_row.get("preferred_language") or "en",
        "created_at": profile_row.get("created_at"),
        "updated_at": profile_row.get("updated_at"),
    }


def get_user_profile(access_token: str, current_user: Dict[str, Any]) -> Dict[str, Any]:
    """Retrieve the authenticated user's profile (creating defaults if absent)."""
    user_id = current_user["id"]
    profile = get_profile_by_id(access_token, user_id)

    if profile is None:
        meta = current_user.get("user_metadata") or {}
        fallback_name = (
            str(meta.get("full_name") or meta.get("name") or "").strip()
            or (current_user.get("email") or "").split("@")[0]
            or "MedAware User"
        )[:120]
        profile = create_profile_for_user(
            access_token,
            {
                "id": user_id,
                "full_name": fallback_name,
                "phone_number": meta.get("phone_number") or None,
                "timezone": meta.get("timezone") or "Asia/Kolkata",
                "preferred_language": meta.get("preferred_language") or "en",
            },
        )

    return _format_profile(profile, email=current_user.get("email", ""))


def update_user_profile(
    access_token: str,
    current_user: Dict[str, Any],
    payload: ProfileUpdateSchema,
) -> Dict[str, Any]:
    """Update allowed profile fields for the authenticated user."""
    user_id = current_user["id"]
    updates = payload.to_update_dict()

    # Ensure row exists before patching in case a pre-trigger account signs in
    get_user_profile(access_token, current_user)
    updated = update_profile_by_id(access_token, user_id, updates)
    if updated is None:
        raise NotFoundException(
            message="Authenticated user profile was not found",
            code="PROFILE_NOT_FOUND",
        )
    return _format_profile(updated, email=current_user.get("email", ""))
