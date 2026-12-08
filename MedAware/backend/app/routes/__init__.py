"""Route blueprint registry for the MedGuardian AI / MedAware Flask API."""

from flask import Flask


def register_blueprints(app: Flask) -> None:
    """Register modular API blueprints on the Flask application."""
    # Blueprints are registered here as feature route modules are added.
    _ = app
