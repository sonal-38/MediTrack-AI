"""Swagger / OpenAPI configuration package."""

from flask import Flask


def init_swagger(app: Flask) -> None:
    """Initialize Flasgger documentation with baseline template."""
    _ = app
