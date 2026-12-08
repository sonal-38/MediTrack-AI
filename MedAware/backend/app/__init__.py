"""Flask application factory for MedGuardian AI / MedAware backend."""

import os
from typing import Optional

from flask import Flask

from app.extensions import cors
from app.middleware import register_error_handlers
from app.routes import register_blueprints
from app.swagger import init_swagger
from app.utils import configure_logging


def create_app(config_name: Optional[str] = None) -> Flask:
    """Create and configure a modular Flask application instance."""
    app = Flask(__name__)

    resolved_env = (
        config_name
        or os.getenv("APP_ENV")
        or os.getenv("FLASK_ENV")
        or "development"
    ).strip().lower()

    app.config.update(
        APP_ENV=resolved_env,
        TESTING=resolved_env == "testing",
        DEBUG=resolved_env == "development",
        SECRET_KEY=os.getenv("SECRET_KEY", "dev-only-secret-key"),
        LOG_LEVEL=os.getenv("LOG_LEVEL", "INFO"),
        MAX_CONTENT_LENGTH=10 * 1024 * 1024,
        CORS_ORIGINS=["http://localhost:5173", "http://127.0.0.1:5173"],
    )

    # Configure logging first so subsequent setup emits structured output.
    configure_logging(app)

    # Initialize Flask extensions without circular dependencies.
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
    )

    # Configure Swagger documentation, routes, and centralized error handlers.
    init_swagger(app)
    register_blueprints(app)
    register_error_handlers(app)

    return app
