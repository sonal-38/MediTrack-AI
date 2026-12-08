"""Request/response middleware and error handlers package."""

from flask import Flask


def register_error_handlers(app: Flask) -> None:
    """Register default application error handlers."""
    _ = app
