"""Reusable Pydantic base schemas for strict API request validation."""

from pydantic import BaseModel, ConfigDict


class StrictBaseSchema(BaseModel):
    """Base schema stripping whitespace and rejecting unexpected input fields."""

    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid",
    )
