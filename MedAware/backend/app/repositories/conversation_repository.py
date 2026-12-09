"""User-scoped Supabase repository for conversations and chat messages."""

from typing import Any, Dict, List, Optional, Tuple

from postgrest.exceptions import APIError

from app.middleware.error_handler import ServiceUnavailableException
from app.services.supabase_service import (
    SupabaseUnavailableError,
    create_user_supabase_client,
)

CONVERSATION_COLUMNS = "id, user_id, title, status, created_at, updated_at"
MESSAGE_COLUMNS = (
    "id, user_id, conversation_id, role, content, message_type, "
    "structured_data, processing_status, client_message_id, created_at"
)


def _client(user_context: Dict[str, Any]):
    try:
        return create_user_supabase_client(user_context["access_token"])
    except SupabaseUnavailableError as exc:
        raise ServiceUnavailableException(
            message="Database service is temporarily unavailable.",
            code="DATABASE_UNAVAILABLE",
        ) from exc


def _raise_db_error(exc: Exception) -> None:
    raise ServiceUnavailableException(
        message="Unable to complete conversation database operation.",
        code="DATABASE_ERROR",
    ) from exc


def create_conversation(user_context: Dict[str, Any], title: str) -> Dict[str, Any]:
    client = _client(user_context)
    try:
        resp = (
            client.table("conversations")
            .insert(
                {
                    "user_id": user_context["user_id"],
                    "title": title,
                    "status": "active",
                }
            )
            .execute()
        )
        rows = resp.data or []
        if not rows:
            raise ServiceUnavailableException(
                message="Conversation could not be created.",
                code="DATABASE_ERROR",
            )
        return rows[0]
    except ServiceUnavailableException:
        raise
    except APIError as exc:
        _raise_db_error(exc)


def get_conversations(
    user_context: Dict[str, Any],
    *,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[Dict[str, Any]], int]:
    client = _client(user_context)
    user_id = user_context["user_id"]
    start = (page - 1) * limit
    end = start + limit - 1
    try:
        query = (
            client.table("conversations")
            .select(CONVERSATION_COLUMNS, count="exact")
            .eq("user_id", user_id)
        )
        if status:
            query = query.eq("status", status)
        if search and search.strip():
            query = query.ilike("title", f"%{search.strip()}%")
        resp = (
            query.order("updated_at", desc=True)
            .order("id", desc=True)
            .range(start, end)
            .execute()
        )
        return list(resp.data or []), int(resp.count or 0)
    except APIError as exc:
        _raise_db_error(exc)


def get_conversation_by_id(
    user_context: Dict[str, Any],
    conversation_id: str,
) -> Optional[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("conversations")
            .select(CONVERSATION_COLUMNS)
            .eq("id", conversation_id)
            .eq("user_id", user_context["user_id"])
            .limit(1)
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        _raise_db_error(exc)


def update_conversation(
    user_context: Dict[str, Any],
    conversation_id: str,
    data: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("conversations")
            .update(data)
            .eq("id", conversation_id)
            .eq("user_id", user_context["user_id"])
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        _raise_db_error(exc)


def delete_conversation(
    user_context: Dict[str, Any],
    conversation_id: str,
) -> bool:
    client = _client(user_context)
    try:
        resp = (
            client.table("conversations")
            .delete()
            .eq("id", conversation_id)
            .eq("user_id", user_context["user_id"])
            .execute()
        )
        return bool(resp.data)
    except APIError as exc:
        _raise_db_error(exc)


def create_message(
    user_context: Dict[str, Any],
    conversation_id: str,
    data: Dict[str, Any],
) -> Dict[str, Any]:
    client = _client(user_context)
    payload = {
        "user_id": user_context["user_id"],
        "conversation_id": conversation_id,
        "role": data["role"],
        "content": data["content"],
        "message_type": data.get("message_type", "text"),
        "structured_data": data.get("structured_data"),
        "processing_status": data.get("processing_status", "completed"),
        "client_message_id": data.get("client_message_id"),
    }
    try:
        resp = client.table("chat_messages").insert(payload).execute()
        rows = resp.data or []
        if not rows:
            raise ServiceUnavailableException(
                message="Chat message could not be saved.",
                code="DATABASE_ERROR",
            )
        return rows[0]
    except ServiceUnavailableException:
        raise
    except APIError as exc:
        _raise_db_error(exc)


def get_messages(
    user_context: Dict[str, Any],
    conversation_id: str,
    *,
    page: int = 1,
    limit: int = 50,
) -> Tuple[List[Dict[str, Any]], int]:
    client = _client(user_context)
    start = (page - 1) * limit
    end = start + limit - 1
    try:
        resp = (
            client.table("chat_messages")
            .select(MESSAGE_COLUMNS, count="exact")
            .eq("conversation_id", conversation_id)
            .eq("user_id", user_context["user_id"])
            .order("created_at", desc=False)
            .order("id", desc=False)
            .range(start, end)
            .execute()
        )
        return list(resp.data or []), int(resp.count or 0)
    except APIError as exc:
        _raise_db_error(exc)


def get_recent_messages(
    user_context: Dict[str, Any],
    conversation_id: str,
    *,
    limit: int = 12,
) -> List[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("chat_messages")
            .select(MESSAGE_COLUMNS)
            .eq("conversation_id", conversation_id)
            .eq("user_id", user_context["user_id"])
            .order("created_at", desc=True)
            .order("id", desc=True)
            .limit(limit)
            .execute()
        )
        rows = list(resp.data or [])
        rows.reverse()
        return rows
    except APIError as exc:
        _raise_db_error(exc)


def get_message_by_id(
    user_context: Dict[str, Any],
    message_id: str,
) -> Optional[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("chat_messages")
            .select(MESSAGE_COLUMNS)
            .eq("id", message_id)
            .eq("user_id", user_context["user_id"])
            .limit(1)
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        _raise_db_error(exc)


def get_message_by_client_id(
    user_context: Dict[str, Any],
    conversation_id: str,
    client_message_id: str,
) -> Optional[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("chat_messages")
            .select(MESSAGE_COLUMNS)
            .eq("user_id", user_context["user_id"])
            .eq("conversation_id", conversation_id)
            .eq("client_message_id", client_message_id)
            .limit(1)
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        _raise_db_error(exc)


def update_message(
    user_context: Dict[str, Any],
    message_id: str,
    data: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("chat_messages")
            .update(data)
            .eq("id", message_id)
            .eq("user_id", user_context["user_id"])
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        _raise_db_error(exc)
