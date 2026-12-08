"""Shared backend utilities package."""

import logging

from flask import Flask


def configure_logging(app: Flask) -> None:
    """Configure baseline application logging."""
    level_name = str(app.config.get("LOG_LEVEL", "INFO")).upper()
    level = getattr(logging, level_name, logging.INFO)
    app.logger.setLevel(level)
