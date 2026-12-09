"""Business logic service for AI assistant conversations and message history."""

from typing import Any, Dict, List, Optional
from uuid import UUID

from flask import current_app

from app.middleware.error_handler import BadRequestException, NotFoundException
from app.repositories.conversation_repository import (
    create_conversation,
    delete_conversation,
    get_conversation_by_id,
    get_conversations,
    get_messages,
    get_recent_messages,
    update_conversation,
)


def validate_conversation_uuid(conversation_id: str, label: str = "conversation_id") -> str:
    try:
        return str(UUID(str(conversation_id).strip()))
    except (TypeError, ValueError) as exc:
        raise BadRequestException(
            message=f"Invalid {label} UUID format",
            code="VALIDATION_ERROR",
        ) from exc


def generate_conversation_title(message_text: str, max_len: int = 52) -> str:
    """Derive a concise, privacy-safe conversation title from the first user message."""
    cleaned = " ".join(str(message_text or "").split()).strip()
    if not cleaned:
        return "New Conversation"
    if len(cleaned) <= max_len:
        return cleaned
    trimmed = cleaned[: max_len - 1].rsplit(" ", 1)[0].strip()
    return f"{trimmed or cleaned[: max_len - 1]}..."


def create_user_conversation(
    user_context: Dict[str, Any],
    *,
    title: Optional[str] = None,
) -> Dict[str, Any]:
    clean_title = " ".join(str(title or "New Conversation").split()).strip() or "New Conversation"
    return create_conversation(user_context, clean_title[:200])


def list_user_conversations(
    user_context: Dict[str, Any],
    *,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 20,
) -> Dict[str, Any]:
    items, total = get_conversations(
        user_context,
        status=status,
        search=search,
        page=page,
        limit=limit,
    )
    return {
        "items": items,
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
        },
    }


def get_user_conversation(
    user_context: Dict[str, Any],
    conversation_id: str,
    *,
    include_messages: bool = True,
    message_limit: int = 50,
) -> Dict[str, Any]:
    valid_id = validate_conversation_uuid(conversation_id)
    conv = get_conversation_by_id(user_context, valid_id)
    if not conv:
        raise NotFoundException("Conversation not found")

    result = dict(conv)
    if include_messages:
        messages, total_messages = get_messages(
            user_context,
            valid_id,
            page=1,
            limit=message_limit,
        )
        result["messages"] = messages
        result["message_count"] = total_messages
    return result


def rename_user_conversation(
    user_context: Dict[str, Any],
    conversation_id: str,
    title: str,
) -> Dict[str, Any]:
    valid_id = validate_conversation_uuid(conversation_id)
    updated = update_conversation(user_context, valid_id, {"title": title})
    if not updated:
        raise NotFoundException("Conversation not found")
    return updated


def archive_user_conversation(
    user_context: Dict[str, Any],
    conversation_id: str,
) -> Dict[str, Any]:
    valid_id = validate_conversation_uuid(conversation_id)
    updated = update_conversation(user_context, valid_id, {"status": "archived"})
    if not updated:
        raise NotFoundException("Conversation not found")
    return updated


def restore_user_conversation(
    user_context: Dict[str, Any],
    conversation_id: str,
) -> Dict[str, Any]:
    valid_id = validate_conversation_uuid(conversation_id)
    updated = update_conversation(user_context, valid_id, {"status": "active"})
    if not updated:
        raise NotFoundException("Conversation not found")
    return updated


def delete_user_conversation(
    user_context: Dict[str, Any],
    conversation_id: str,
) -> Dict[str, Any]:
    """Delete conversation; confirmed symptom records remain preserved (conversation_id -> NULL)."""
    valid_id = validate_conversation_uuid(conversation_id)
    deleted = delete_conversation(user_context, valid_id)
    if not deleted:
        raise NotFoundException("Conversation not found")
    return {"id": valid_id, "deleted": True, "symptom_history_preserved": True}


def list_conversation_messages(
    user_context: Dict[str, Any],
    conversation_id: str,
    *,
    page: int = 1,
    limit: int = 50,
) -> Dict[str, Any]:
    valid_id = validate_conversation_uuid(conversation_id)
    conv = get_conversation_by_id(user_context, valid_id)
    if not conv:
        raise NotFoundException("Conversation not found")
    items, total = get_messages(user_context, valid_id, page=page, limit=limit)
    return {
        "conversation_id": valid_id,
        "items": items,
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
        },
    }


def get_bounded_chat_history(
    user_context: Dict[str, Any],
    conversation_id: str,
) -> List[Dict[str, str]]:
    """Retrieve only the configured bounded window of recent messages for Groq context."""
    max_history = int(current_app.config.get("CHAT_MAX_HISTORY_MESSAGES") or 12)
    rows = get_recent_messages(user_context, conversation_id, limit=max_history)
    return [
        {"role": row["role"], "content": row["content"]}
        for row in rows
        if row.get("role") in {"user", "assistant"} and row.get("content")
    ]
