"""Flask application factory for MedGuardian AI / MedAware backend."""

from typing import Optional

from flask import Flask

from app.config import get_config
from app.middleware import (
    configure_cors,
    register_error_handlers,
    register_security_headers,
)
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

    # Configure strict CORS and security response headers.
    configure_cors(app)
    register_security_headers(app)

    # Configure Swagger documentation, routes, and centralized error handlers.
    init_swagger(app)
    register_blueprints(app)
    register_error_handlers(app)

    return app
