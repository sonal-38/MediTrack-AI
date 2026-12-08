"""Flask application factory for MedGuardian AI / MedAware backend."""

from typing import Optional

from flask import Flask

from app.config import get_config
from app.extensions import cors
from app.middleware import register_error_handlers
from app.routes import register_blueprints
from app.swagger import init_swagger
from app.utils import configure_logging


def create_app(config_name: Optional[str] = None) -> Flask:
    """Create and configure a modular Flask application instance."""
    config_obj = get_config(config_name)

    app = Flask(__name__)
    app.config.from_object(config_obj)

    # Configure logging first so subsequent initialization steps log cleanly.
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
