"""Authenticated REST API route handlers for Groq AI conversations and messaging."""

from collections import deque
import threading
import time
from typing import Deque, Dict

from flask import Blueprint, current_app, g, request

from app.middleware.auth_middleware import require_auth
from app.middleware.error_handler import TooManyRequestsException
from app.schemas.chat_schema import (
    ChatMessageCreate,
    ConversationCreate,
    ConversationFilter,
    ConversationRename,
)
from app.services.chat_orchestrator import process_chat_message, retry_chat_message
from app.services.conversation_service import (
    archive_user_conversation,
    create_user_conversation,
    delete_user_conversation,
    get_user_conversation,
    list_conversation_messages,
    list_user_conversations,
    rename_user_conversation,
    restore_user_conversation,
)
from app.utils.responses import JsonResult, created_response, ok_response
from app.utils.validators import parse_json_body, validate_schema

chat_bp = Blueprint("chat", __name__, url_prefix="/api/v1/chat")

_RATE_LOCK = threading.Lock()
_USER_MSG_TIMESTAMPS: Dict[str, Deque[float]] = {}
_CHAT_RATE_LIMIT = 20
_CHAT_RATE_WINDOW_SECONDS = 60.0


def _enforce_chat_rate_limit(user_id: str) -> None:
    """Apply per-user sliding-window rate limiting on AI message endpoints."""
    if current_app.config.get("TESTING") and not current_app.config.get("ENABLE_CHAT_RATE_LIMIT_IN_TESTS"):
        return
    now = time.monotonic()
    with _RATE_LOCK:
        bucket = _USER_MSG_TIMESTAMPS.setdefault(user_id, deque())
        while bucket and now - bucket[0] > _CHAT_RATE_WINDOW_SECONDS:
            bucket.popleft()
        if len(bucket) >= _CHAT_RATE_LIMIT:
            raise TooManyRequestsException(
                message="Too many chat requests in a short period. Please wait a moment and try again.",
                code="CHAT_RATE_LIMITED",
            )
        bucket.append(now)


def _build_user_context() -> Dict[str, str]:
    return {
        "user_id": g.current_user_id,
        "access_token": g.access_token,
    }


@chat_bp.post("/conversations")
@require_auth
def create_conversation_endpoint() -> JsonResult:
    """Create a new AI assistant conversation
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Start a new authenticated AI health assistant conversation
    parameters:
      - in: body
        name: body
        required: false
        schema:
          $ref: '#/definitions/ConversationCreateRequest'
    responses:
      201:
        description: Conversation created
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    payload = parse_json_body(require_non_empty=False)
    validated = validate_schema(ConversationCreate, payload)
    conv = create_user_conversation(_build_user_context(), title=validated.title)
    return created_response(
        data={"conversation": conv},
        message="Conversation created successfully",
    )


@chat_bp.get("/conversations")
@require_auth
def list_conversations_endpoint() -> JsonResult:
    """List authenticated user's conversations
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Retrieve paginated active or archived conversations for the current user
    parameters:
      - in: query
        name: status
        type: string
        enum: [active, archived]
      - in: query
        name: search
        type: string
      - in: query
        name: page
        type: integer
        default: 1
      - in: query
        name: limit
        type: integer
        default: 20
    responses:
      200:
        description: Conversations retrieved
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    filters = validate_schema(ConversationFilter, dict(request.args))
    result = list_user_conversations(
        _build_user_context(),
        status=filters.status,
        search=filters.search,
        page=filters.page,
        limit=filters.limit,
    )
    return ok_response(data=result, message="Conversations retrieved successfully")


@chat_bp.get("/conversations/<conversation_id>")
@require_auth
def get_conversation_endpoint(conversation_id: str) -> JsonResult:
    """Get conversation details and recent messages
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Retrieve an owned conversation and its messages
    parameters:
      - in: path
        name: conversation_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Conversation retrieved
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Conversation not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    conv = get_user_conversation(_build_user_context(), conversation_id)
    return ok_response(
        data={"conversation": conv},
        message="Conversation retrieved successfully",
    )


@chat_bp.patch("/conversations/<conversation_id>")
@require_auth
def rename_conversation_endpoint(conversation_id: str) -> JsonResult:
    """Rename an owned conversation
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Rename a conversation owned by the current user
    parameters:
      - in: path
        name: conversation_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/ConversationRenameRequest'
    responses:
      200:
        description: Conversation renamed
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Conversation not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    payload = parse_json_body()
    validated = validate_schema(ConversationRename, payload)
    conv = rename_user_conversation(
        _build_user_context(), conversation_id, validated.title
    )
    return ok_response(
        data={"conversation": conv},
        message="Conversation renamed successfully",
    )


@chat_bp.patch("/conversations/<conversation_id>/archive")
@require_auth
def archive_conversation_endpoint(conversation_id: str) -> JsonResult:
    """Archive an owned conversation
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Archive a conversation without deleting symptom history
    parameters:
      - in: path
        name: conversation_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Conversation archived
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    conv = archive_user_conversation(_build_user_context(), conversation_id)
    return ok_response(
        data={"conversation": conv},
        message="Conversation archived successfully",
    )


@chat_bp.patch("/conversations/<conversation_id>/restore")
@require_auth
def restore_conversation_endpoint(conversation_id: str) -> JsonResult:
    """Restore an archived conversation
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Restore an archived conversation to active status
    parameters:
      - in: path
        name: conversation_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Conversation restored
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    conv = restore_user_conversation(_build_user_context(), conversation_id)
    return ok_response(
        data={"conversation": conv},
        message="Conversation restored successfully",
    )


@chat_bp.delete("/conversations/<conversation_id>")
@require_auth
def delete_conversation_endpoint(conversation_id: str) -> JsonResult:
    """Delete an owned conversation while preserving symptom history
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Delete a conversation; confirmed symptom records remain preserved
    parameters:
      - in: path
        name: conversation_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Conversation deleted
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Conversation not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    deleted = delete_user_conversation(_build_user_context(), conversation_id)
    return ok_response(
        data=deleted,
        message="Conversation deleted successfully",
    )


@chat_bp.post("/conversations/<conversation_id>/messages")
@require_auth
def send_message_endpoint(conversation_id: str) -> JsonResult:
    """Send a user message and generate a Groq + SIDER grounded response
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Process a natural-language message with symptom extraction, safety assessment, and SIDER matching
    parameters:
      - in: path
        name: conversation_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/ChatMessageCreateRequest'
    responses:
      200:
        description: Assistant response generated
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Unauthorized
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation failed
        schema:
          $ref: '#/definitions/ErrorResponse'
      429:
        description: Rate limit exceeded
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    _enforce_chat_rate_limit(g.current_user_id)
    payload = parse_json_body()
    validated = validate_schema(ChatMessageCreate, payload)
    result = process_chat_message(
        _build_user_context(),
        conversation_id=conversation_id,
        message_text=validated.message,
        client_message_id=validated.client_message_id,
        ai_consent=validated.ai_consent,
    )
    return ok_response(data=result, message="Assistant response generated")


@chat_bp.get("/conversations/<conversation_id>/messages")
@require_auth
def list_messages_endpoint(conversation_id: str) -> JsonResult:
    """List paginated messages in a conversation
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Retrieve ordered messages for an owned conversation
    parameters:
      - in: path
        name: conversation_id
        required: true
        type: string
        format: uuid
      - in: query
        name: page
        type: integer
        default: 1
      - in: query
        name: limit
        type: integer
        default: 50
    responses:
      200:
        description: Messages retrieved
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    try:
        page = max(1, int(request.args.get("page", 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        limit = min(100, max(1, int(request.args.get("limit", 50))))
    except (TypeError, ValueError):
        limit = 50
    result = list_conversation_messages(
        _build_user_context(),
        conversation_id,
        page=page,
        limit=limit,
    )
    return ok_response(data=result, message="Conversation messages retrieved")


@chat_bp.post("/messages/<message_id>/retry")
@require_auth
def retry_message_endpoint(message_id: str) -> JsonResult:
    """Retry processing for an existing user message
    ---
    tags:
      - AI Assistant
    security:
      - BearerAuth: []
    summary: Retry AI processing for a previously saved user message without duplicating it
    parameters:
      - in: path
        name: message_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Assistant response generated on retry
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Message not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    _enforce_chat_rate_limit(g.current_user_id)
    result = retry_chat_message(_build_user_context(), message_id=message_id)
    return ok_response(data=result, message="Assistant response generated")
