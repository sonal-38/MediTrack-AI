"""Production WSGI entry point exposing the Flask application instance.

Intended for Linux production servers (for example:
``gunicorn --bind 0.0.0.0:$PORT wsgi:app``).
"""

from app import create_app

app = create_app()
