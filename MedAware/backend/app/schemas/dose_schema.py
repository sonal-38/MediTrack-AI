"""Pydantic validation and response schemas for Dose Tracking and Adherence Analytics."""

from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.base import StrictBaseSchema
from app.schemas.profile_schema import is_valid_iana_timezone


def _normalize_optional_text(value: Any) -> Optional[str]:
    if value is None:
        return None
    cleaned = str(value).strip()
    return cleaned if cleaned else None


def _normalize_optional_date(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, str) and not value.strip():
        return None
    return value


class DoseStatusUpdate(StrictBaseSchema):
    """Payload for marking a dose taken, skipped, or correcting a recorded status."""

    status: Optional[Literal["taken", "skipped", "pending", "missed"]] = Field(default=None)
    actual_taken_at: Optional[datetime] = Field(default=None)
    skip_reason: Optional[str] = Field(default=None, max_length=240)
    notes: Optional[str] = Field(default=None, max_length=500)
    correction_reason: Optional[str] = Field(default=None, max_length=240)

    @field_validator("skip_reason", "notes", "correction_reason", mode="before")
    @classmethod
    def clean_text(cls, value: Any) -> Optional[str]:
        return _normalize_optional_text(value)

    @field_validator("status", mode="before")
    @classmethod
    def normalize_status(cls, value: Any) -> Any:
        if isinstance(value, str):
            return value.strip().lower()
        return value


class DoseHistoryFilter(StrictBaseSchema):
    """Query filter validation for `GET /api/v1/doses/history` and adherence endpoints."""

    start_date: Optional[date] = Field(default=None)
    end_date: Optional[date] = Field(default=None)
    medicine_id: Optional[str] = Field(default=None)
    status: Literal[
        "upcoming", "pending", "taken", "skipped", "missed", "cancelled", "all"
    ] = Field(default="all")
    search: Optional[str] = Field(default=None, max_length=120)
    timezone: str = Field(default="Asia/Kolkata", min_length=2, max_length=64)
    page: int = Field(default=1, ge=1)
    limit: int = Field(default=20, ge=1, le=100)

    @field_validator("search", mode="before")
    @classmethod
    def clean_search(cls, value: Any) -> Optional[str]:
        return _normalize_optional_text(value)

    @field_validator("start_date", "end_date", mode="before")
    @classmethod
    def normalize_dates(cls, value: Any) -> Any:
        return _normalize_optional_date(value)

    @field_validator("medicine_id", mode="before")
    @classmethod
    def validate_med_id(cls, value: Any) -> Optional[str]:
        cleaned = _normalize_optional_text(value)
        if not cleaned or cleaned.lower() == "all":
            return None
        try:
            return str(uuid.UUID(cleaned))
        except ValueError as exc:
            raise ValueError("medicine_id must be a valid UUID.") from exc

    @field_validator("status", mode="before")
    @classmethod
    def normalize_status(cls, value: Any) -> str:
        if value is None or not str(value).strip():
            return "all"
        return str(value).strip().lower()

    @field_validator("timezone")
    @classmethod
    def validate_tz(cls, value: str) -> str:
        if not is_valid_iana_timezone(value):
            raise ValueError("Invalid IANA timezone.")
        return value

    @model_validator(mode="after")
    def validate_dates(self) -> "DoseHistoryFilter":
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self


class DoseResponse(BaseModel):
    """Serialized dose record with UTC timestamp and user-timezone display fields."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    medicine_id: str
    schedule_id: Optional[str] = None
    schedule_time_id: Optional[str] = None
    medicine_name: str
    strength: Optional[str] = None
    medicine_form: Optional[str] = None
    prescribed_dosage: Optional[str] = None
    food_instruction: Optional[str] = None
    scheduled_at: str
    scheduled_date_local: Optional[str] = None
    scheduled_time_local: Optional[str] = None
    timezone: str = "Asia/Kolkata"
    actual_taken_at: Optional[str] = None
    actual_taken_date_local: Optional[str] = None
    actual_taken_time_local: Optional[str] = None
    status: str
    skip_reason: Optional[str] = None
    notes: Optional[str] = None
    corrected_at: Optional[str] = None
    status_history: List[Dict[str, Any]] = Field(default_factory=list)
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class AdherenceSummaryResponse(BaseModel):
    """Medication adherence aggregate statistics."""

    total_eligible: int
    taken: int
    missed: int
    skipped: int
    pending: int
    upcoming: int
    cancelled: int
    adherence_percentage: Optional[float] = None
    adherence_label: str
