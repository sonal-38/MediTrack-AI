"""Production WSGI entry point exposing the Flask application instance."""

from app import create_app

app = create_app()
