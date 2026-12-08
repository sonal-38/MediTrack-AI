"""Shared pytest fixtures for MedGuardian AI / MedAware Flask backend tests."""

from collections.abc import Generator

from flask import Flask
from flask.testing import FlaskClient
import pytest

from app import create_app


@pytest.fixture()
def app() -> Generator[Flask, None, None]:
    """Create an isolated Flask application configured for TestingConfig."""
    application = create_app("testing")
    yield application


@pytest.fixture()
def client(app: Flask) -> FlaskClient:
    """Return a Flask test client without making any external network calls."""
    return app.test_client()
