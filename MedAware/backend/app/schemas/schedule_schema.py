"""Pydantic validation and response schemas for Medication Scheduling APIs."""

from datetime import date
import re
from typing import Any, Dict, List, Literal, Optional
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.base import StrictBaseSchema
from app.schemas.profile_schema import is_valid_iana_timezone

TIME_24H_REGEX = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$")
MAX_TIMINGS_PER_SCHEDULE = 12

# Canonical mapping between API weekday integers (0=Mon .. 6=Sun) and DB TEXT[] codes
WEEKDAY_INT_TO_DB: Dict[int, str] = {
    0: "Mon",
    1: "Tue",
    2: "Wed",
    3: "Thu",
    4: "Fri",
    5: "Sat",
    6: "Sun",
}
DB_TO_WEEKDAY_INT: Dict[str, int] = {v: k for k, v in WEEKDAY_INT_TO_DB.items()}


def weekdays_to_db_codes(days: List[int]) -> List[str]:
    """Convert [0..6] (Mon..Sun) into PostgreSQL TEXT[] weekday codes."""
    return [WEEKDAY_INT_TO_DB[d] for d in sorted(set(days))]


def db_codes_to_weekdays(codes: Any) -> List[int]:
    """Convert PostgreSQL TEXT[] weekday codes back into sorted [0..6] integers."""
    if not isinstance(codes, list):
        return []
    mapped: List[int] = []
    for item in codes:
        if isinstance(item, int) and 0 <= item <= 6:
            mapped.append(item)
        elif isinstance(item, str) and item in DB_TO_WEEKDAY_INT:
            mapped.append(DB_TO_WEEKDAY_INT[item])
    return sorted(set(mapped))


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


def _validate_uuid_str(value: Any, field_name: str = "id") -> str:
    try:
        return str(uuid.UUID(str(value).strip()))
    except (ValueError, AttributeError) as exc:
        raise ValueError(f"{field_name} must be a valid UUID.") from exc


class ScheduleTimeCreate(StrictBaseSchema):
    """Single daily timing slot within a medication schedule."""

    medication_time: str = Field(description="24-hour time in HH:MM format")
    prescribed_dosage: Optional[str] = Field(default=None, max_length=160)
    food_instruction: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=500)

    @field_validator("medication_time")
    @classmethod
    def validate_time_24h(cls, value: str) -> str:
        cleaned = value.strip()
        match = TIME_24H_REGEX.match(cleaned)
        if not match:
            raise ValueError(
                "medication_time must be in valid 24-hour HH:MM format (e.g., '09:00', '20:30')."
            )
        hour, minute = match.group(1), match.group(2)
        return f"{hour}:{minute}"

    @field_validator("prescribed_dosage", "food_instruction", "notes", mode="before")
    @classmethod
    def clean_optional_fields(cls, value: Any) -> Optional[str]:
        return _normalize_optional_text(value)


def _validate_selected_days(days: List[int]) -> List[int]:
    if not days:
        raise ValueError("Select at least one weekday (0=Monday to 6=Sunday).")
    normalized: List[int] = []
    for day in days:
        if isinstance(day, bool) or not isinstance(day, int) or day < 0 or day > 6:
            raise ValueError("Each selected day must be an integer between 0 (Monday) and 6 (Sunday).")
        if day not in normalized:
            normalized.append(day)
    return sorted(normalized)


def _validate_unique_timings(timings: List[ScheduleTimeCreate]) -> List[ScheduleTimeCreate]:
    if not timings:
        raise ValueError("Provide at least one medication timing.")
    if len(timings) > MAX_TIMINGS_PER_SCHEDULE:
        raise ValueError(f"A schedule cannot exceed {MAX_TIMINGS_PER_SCHEDULE} timings per day.")
    seen = set()
    for item in timings:
        if item.medication_time in seen:
            raise ValueError(
                f"Duplicate timing '{item.medication_time}' within the same schedule is not allowed."
            )
        seen.add(item.medication_time)
    return sorted(timings, key=lambda t: t.medication_time)


class ScheduleCreate(StrictBaseSchema):
    """Request payload for creating a medication schedule (`POST /api/v1/schedules`)."""

    medicine_id: str
    start_date: date
    end_date: Optional[date] = Field(default=None)
    selected_days: List[int] = Field(min_length=1, max_length=7)
    timezone: str = Field(default="Asia/Kolkata", min_length=2, max_length=64)
    timings: List[ScheduleTimeCreate] = Field(min_length=1, max_length=MAX_TIMINGS_PER_SCHEDULE)
    reminder_enabled: bool = Field(default=True)
    confirm_overlap: bool = Field(default=False)

    @field_validator("medicine_id")
    @classmethod
    def validate_medicine_uuid(cls, value: str) -> str:
        return _validate_uuid_str(value, "medicine_id")

    @field_validator("end_date", mode="before")
    @classmethod
    def normalize_end_date(cls, value: Any) -> Any:
        return _normalize_optional_date(value)

    @field_validator("selected_days")
    @classmethod
    def validate_days(cls, value: List[int]) -> List[int]:
        return _validate_selected_days(value)

    @field_validator("timezone")
    @classmethod
    def validate_tz(cls, value: str) -> str:
        if not is_valid_iana_timezone(value):
            raise ValueError("Invalid IANA timezone (e.g., 'Asia/Kolkata').")
        return value

    @field_validator("timings")
    @classmethod
    def validate_timings(cls, value: List[ScheduleTimeCreate]) -> List[ScheduleTimeCreate]:
        return _validate_unique_timings(value)

    @model_validator(mode="after")
    def validate_dates(self) -> "ScheduleCreate":
        if self.start_date < date(2000, 1, 1) or self.start_date > date(2100, 12, 31):
            raise ValueError("start_date must be between 2000-01-01 and 2100-12-31.")
        if self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self


class ScheduleUpdate(StrictBaseSchema):
    """Partial update payload (`PATCH /api/v1/schedules/{schedule_id}`)."""

    start_date: Optional[date] = Field(default=None)
    end_date: Optional[date] = Field(default=None)
    selected_days: Optional[List[int]] = Field(default=None, min_length=1, max_length=7)
    timezone: Optional[str] = Field(default=None, min_length=2, max_length=64)
    timings: Optional[List[ScheduleTimeCreate]] = Field(
        default=None, min_length=1, max_length=MAX_TIMINGS_PER_SCHEDULE
    )
    reminder_enabled: Optional[bool] = Field(default=None)
    confirm_overlap: bool = Field(default=False)

    @field_validator("start_date", "end_date", mode="before")
    @classmethod
    def normalize_dates(cls, value: Any) -> Any:
        return _normalize_optional_date(value)

    @field_validator("selected_days")
    @classmethod
    def validate_days(cls, value: Optional[List[int]]) -> Optional[List[int]]:
        if value is None:
            return None
        return _validate_selected_days(value)

    @field_validator("timezone")
    @classmethod
    def validate_tz(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        if not is_valid_iana_timezone(value):
            raise ValueError("Invalid IANA timezone (e.g., 'Asia/Kolkata').")
        return value

    @field_validator("timings")
    @classmethod
    def validate_timings(
        cls, value: Optional[List[ScheduleTimeCreate]]
    ) -> Optional[List[ScheduleTimeCreate]]:
        if value is None:
            return None
        return _validate_unique_timings(value)

    @model_validator(mode="after")
    def validate_update_fields(self) -> "ScheduleUpdate":
        editable = self.model_fields_set - {"confirm_overlap"}
        if not editable:
            raise ValueError("Provide at least one schedule field to update.")
        if "start_date" in self.model_fields_set and self.start_date is None:
            raise ValueError("start_date cannot be null.")
        if "selected_days" in self.model_fields_set and not self.selected_days:
            raise ValueError("selected_days cannot be empty.")
        if "timings" in self.model_fields_set and not self.timings:
            raise ValueError("timings cannot be empty.")
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self


class ScheduleFilter(StrictBaseSchema):
    """Query parameter validation for `GET /api/v1/schedules`."""

    medicine_id: Optional[str] = Field(default=None)
    status: Literal[
        "active", "paused", "upcoming", "completed", "cancelled", "archived", "all"
    ] = Field(default="all")
    start_date: Optional[date] = Field(default=None)
    end_date: Optional[date] = Field(default=None)
    upcoming_only: bool = Field(default=False)
    page: int = Field(default=1, ge=1)
    limit: int = Field(default=20, ge=1, le=100)

    @field_validator("medicine_id", mode="before")
    @classmethod
    def validate_optional_med_uuid(cls, value: Any) -> Optional[str]:
        cleaned = _normalize_optional_text(value)
        if not cleaned or cleaned.lower() == "all":
            return None
        return _validate_uuid_str(cleaned, "medicine_id")

    @field_validator("status", mode="before")
    @classmethod
    def normalize_status(cls, value: Any) -> str:
        if value is None or not str(value).strip():
            return "all"
        return str(value).strip().lower()

    @field_validator("start_date", "end_date", mode="before")
    @classmethod
    def normalize_dates(cls, value: Any) -> Any:
        return _normalize_optional_date(value)

    @model_validator(mode="after")
    def validate_date_window(self) -> "ScheduleFilter":
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self


class ScheduleTimeResponse(BaseModel):
    """Serialized schedule timing slot."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    schedule_id: str
    medication_time: str
    prescribed_dosage: Optional[str] = None
    food_instruction: Optional[str] = None
    notes: Optional[str] = None


class ScheduleResponse(BaseModel):
    """Serialized medication schedule with timing slots."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    medicine_id: str
    medicine_name: Optional[str] = None
    strength: Optional[str] = None
    medicine_form: Optional[str] = None
    start_date: str
    end_date: Optional[str] = None
    selected_days: List[int]
    timezone: str
    status: str
    reminder_enabled: bool
    timings: List[ScheduleTimeResponse] = Field(default_factory=list)
    created_at: Optional[str] = None
    updated_at: Optional[str] = None
