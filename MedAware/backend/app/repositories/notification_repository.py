"""Supabase repository for reminder_preferences, phone_verifications, and notifications."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from postgrest.exceptions import APIError

from app.middleware.error_handler import ServiceUnavailableException
from app.services.supabase_service import (
    create_service_role_supabase_client,
    create_user_supabase_client,
)

PREF_COLUMNS = (
    "id, user_id, website_enabled, website_notifications_enabled, "
    "whatsapp_enabled, whatsapp_phone, whatsapp_phone_number, "
    "whatsapp_verified, whatsapp_verified_at, whatsapp_consent, "
    "whatsapp_consent_at, consent_revoked_at, include_medicine_names, "
    "reminder_lead_minutes, missed_dose_grace_minutes, timezone, created_at, updated_at"
)

VERIFICATION_COLUMNS = (
    "id, user_id, phone_number, verification_code_hash, expires_at, "
    "attempt_count, verification_status, created_at"
)

NOTIFICATION_COLUMNS = (
    "id, user_id, title, message, notification_type, is_read, "
    "related_entity_type, related_entity_id, action_url, idempotency_key, created_at"
)


def _user_client(user_context: Dict[str, Any]):
    try:
        return create_user_supabase_client(user_context["access_token"])
    except ServiceUnavailableException:
        raise
    except Exception as exc:
        raise ServiceUnavailableException(
            message="Database service is temporarily unavailable.",
            code="DATABASE_UNAVAILABLE",
        ) from exc


def get_or_create_preferences(user_context: Dict[str, Any]) -> Dict[str, Any]:
    client = _user_client(user_context)
    uid = user_context["user_id"]
    try:
        resp = (
            client.table("reminder_preferences")
            .select(PREF_COLUMNS)
            .eq("user_id", uid)
            .limit(1)
            .execute()
        )
        rows = resp.data or []
        if rows:
            return rows[0]
        ins = (
            client.table("reminder_preferences")
            .insert({"user_id": uid})
            .execute()
        )
        if ins.data:
            return ins.data[0]
        raise ServiceUnavailableException(
            message="Unable to initialize reminder preferences.",
            code="DATABASE_ERROR",
        )
    except ServiceUnavailableException:
        raise
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to retrieve reminder preferences.",
            code="DATABASE_ERROR",
        ) from exc


def update_preferences(
    user_context: Dict[str, Any],
    updates: Dict[str, Any],
) -> Dict[str, Any]:
    client = _user_client(user_context)
    uid = user_context["user_id"]
    get_or_create_preferences(user_context)
    try:
        resp = (
            client.table("reminder_preferences")
            .update(updates)
            .eq("user_id", uid)
            .execute()
        )
        rows = resp.data or []
        if not rows:
            raise ServiceUnavailableException(
                message="Unable to update reminder preferences.",
                code="DATABASE_ERROR",
            )
        return rows[0]
    except ServiceUnavailableException:
        raise
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to save reminder preferences.",
            code="DATABASE_ERROR",
        ) from exc


def is_phone_verified_by_other_user(
    phone_number: str,
    *,
    exclude_user_id: str,
) -> bool:
    """Check globally whether another account already owns this verified phone number."""
    try:
        admin = create_service_role_supabase_client()
        resp = (
            admin.table("reminder_preferences")
            .select("user_id")
            .eq("whatsapp_phone_number", phone_number)
            .eq("whatsapp_verified", True)
            .neq("user_id", exclude_user_id)
            .limit(1)
            .execute()
        )
        return bool(resp.data)
    except ServiceUnavailableException:
        raise
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to verify phone uniqueness.",
            code="DATABASE_ERROR",
        ) from exc


def count_recent_verifications(
    user_context: Dict[str, Any],
    *,
    minutes: int = 60,
) -> Tuple[int, Optional[Dict[str, Any]]]:
    client = _user_client(user_context)
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat()
    try:
        resp = (
            client.table("phone_verifications")
            .select(VERIFICATION_COLUMNS)
            .eq("user_id", user_context["user_id"])
            .gte("created_at", cutoff)
            .order("created_at", desc=True)
            .execute()
        )
        rows = list(resp.data or [])
        return len(rows), (rows[0] if rows else None)
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to check verification rate limits.",
            code="DATABASE_ERROR",
        ) from exc


def create_phone_verification(
    user_context: Dict[str, Any],
    *,
    phone_number: str,
    code_hash: str,
    expires_at_iso: str,
) -> Dict[str, Any]:
    client = _user_client(user_context)
    try:
        # Cancel prior pending verifications for this user
        (
            client.table("phone_verifications")
            .update({"verification_status": "cancelled"})
            .eq("user_id", user_context["user_id"])
            .eq("verification_status", "pending")
            .execute()
        )
        resp = (
            client.table("phone_verifications")
            .insert(
                {
                    "user_id": user_context["user_id"],
                    "phone_number": phone_number,
                    "verification_code_hash": code_hash,
                    "expires_at": expires_at_iso,
                    "attempt_count": 0,
                    "verification_status": "pending",
                }
            )
            .execute()
        )
        return (resp.data or [{}])[0]
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to store verification request.",
            code="DATABASE_ERROR",
        ) from exc


def get_latest_pending_verification(
    user_context: Dict[str, Any],
    *,
    phone_number: str,
) -> Optional[Dict[str, Any]]:
    client = _user_client(user_context)
    try:
        resp = (
            client.table("phone_verifications")
            .select(VERIFICATION_COLUMNS)
            .eq("user_id", user_context["user_id"])
            .eq("phone_number", phone_number)
            .eq("verification_status", "pending")
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to retrieve pending verification.",
            code="DATABASE_ERROR",
        ) from exc


def update_phone_verification(
    user_context: Dict[str, Any],
    verification_id: str,
    updates: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    client = _user_client(user_context)
    try:
        resp = (
            client.table("phone_verifications")
            .update(updates)
            .eq("id", verification_id)
            .eq("user_id", user_context["user_id"])
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to update verification record.",
            code="DATABASE_ERROR",
        ) from exc


def get_notifications(
    user_context: Dict[str, Any],
    *,
    unread_only: bool = False,
    page: int = 1,
    limit: int = 30,
) -> Tuple[List[Dict[str, Any]], int]:
    client = _user_client(user_context)
    start = (page - 1) * limit
    end = start + limit - 1
    try:
        query = (
            client.table("notifications")
            .select(NOTIFICATION_COLUMNS, count="exact")
            .eq("user_id", user_context["user_id"])
        )
        if unread_only:
            query = query.eq("is_read", False)
        resp = (
            query.order("created_at", desc=True)
            .order("id", desc=True)
            .range(start, end)
            .execute()
        )
        return list(resp.data or []), int(resp.count or 0)
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to retrieve notifications.",
            code="DATABASE_ERROR",
        ) from exc


def get_unread_notification_count(user_context: Dict[str, Any]) -> int:
    client = _user_client(user_context)
    try:
        resp = (
            client.table("notifications")
            .select("id", count="exact")
            .eq("user_id", user_context["user_id"])
            .eq("is_read", False)
            .execute()
        )
        return int(resp.count or 0)
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to retrieve unread notification count.",
            code="DATABASE_ERROR",
        ) from exc


def mark_notification_read(
    user_context: Dict[str, Any],
    notification_id: str,
) -> Optional[Dict[str, Any]]:
    client = _user_client(user_context)
    try:
        resp = (
            client.table("notifications")
            .update({"is_read": True})
            .eq("id", notification_id)
            .eq("user_id", user_context["user_id"])
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to update notification.",
            code="DATABASE_ERROR",
        ) from exc


def mark_all_notifications_read(user_context: Dict[str, Any]) -> int:
    client = _user_client(user_context)
    try:
        resp = (
            client.table("notifications")
            .update({"is_read": True})
            .eq("user_id", user_context["user_id"])
            .eq("is_read", False)
            .execute()
        )
        return len(resp.data or [])
    except APIError as exc:
        raise ServiceUnavailableException(
            message="Unable to mark notifications as read.",
            code="DATABASE_ERROR",
        ) from exc


def create_system_notification(
    worker_client: Any,
    *,
    user_id: str,
    title: str,
    message: str,
    notification_type: str = "reminder",
    related_entity_type: Optional[str] = None,
    related_entity_id: Optional[str] = None,
    action_url: Optional[str] = None,
    idempotency_key: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Create a persistent website notification idempotently (safe for worker calls)."""
    try:
        if idempotency_key:
            existing = (
                worker_client.table("notifications")
                .select(NOTIFICATION_COLUMNS)
                .eq("user_id", user_id)
                .eq("idempotency_key", idempotency_key)
                .limit(1)
                .execute()
            )
            if existing.data:
                return existing.data[0]
        resp = (
            worker_client.table("notifications")
            .insert(
                {
                    "user_id": user_id,
                    "title": title[:180],
                    "message": message[:1000],
                    "notification_type": notification_type,
                    "related_entity_type": related_entity_type,
                    "related_entity_id": related_entity_id,
                    "action_url": action_url,
                    "idempotency_key": idempotency_key,
                    "is_read": False,
                }
            )
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError:
        return None
