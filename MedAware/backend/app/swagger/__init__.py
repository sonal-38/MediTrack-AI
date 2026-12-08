"""Swagger / OpenAPI configuration package."""

from flasgger import Swagger
from flask import Flask

from app.swagger.config import SWAGGER_CONFIG, build_swagger_template


def init_swagger(app: Flask) -> Swagger:
    """Initialize Flasgger documentation on the provided Flask application."""
    template = build_swagger_template(app)
    return Swagger(app, config=SWAGGER_CONFIG, template=template)
