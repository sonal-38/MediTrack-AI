"""Pydantic validation schemas for AI conversations and chat messages."""

from typing import Literal, Optional

from pydantic import Field, field_validator

from app.schemas.base import StrictBaseSchema


class ConversationCreate(StrictBaseSchema):
    """Request payload for creating a new AI assistant conversation."""

    title: Optional[str] = Field(
        default="New Conversation",
        max_length=200,
        description="Optional short conversation title",
    )

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: Optional[str]) -> str:
        if value is None:
            return "New Conversation"
        cleaned = " ".join(str(value).split()).strip()
        return cleaned or "New Conversation"


class ConversationRename(StrictBaseSchema):
    """Request payload for renaming a conversation."""

    title: str = Field(..., min_length=1, max_length=200)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        cleaned = " ".join(str(value).split()).strip()
        if not cleaned:
            raise ValueError("Conversation title cannot be empty")
        return cleaned


class ConversationFilter(StrictBaseSchema):
    """Query filters for listing conversations."""

    status: Optional[Literal["active", "archived"]] = None
    search: Optional[str] = Field(default=None, max_length=120)
    page: int = Field(default=1, ge=1, le=500)
    limit: int = Field(default=20, ge=1, le=100)


class ChatMessageCreate(StrictBaseSchema):
    """Request payload for sending a user message in a conversation."""

    message: str = Field(
        ...,
        min_length=1,
        max_length=4000,
        description="User message text (max 4000 characters)",
    )
    client_message_id: Optional[str] = Field(
        default=None,
        max_length=120,
        description="Optional client-generated idempotency key to prevent duplicate submissions",
    )
    ai_consent: bool = Field(
        default=True,
        description="Explicit user consent for sending minimized health context to Groq AI",
    )

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty")
        return cleaned

    @field_validator("client_message_id")
    @classmethod
    def validate_client_id(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None
