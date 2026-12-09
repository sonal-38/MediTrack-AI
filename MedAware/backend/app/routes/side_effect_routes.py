"""Authenticated REST API routes for SIDER catalog and side-effect matching (stub initialized in Step 12.1)."""

from flask import Blueprint

drugs_bp = Blueprint("drugs", __name__, url_prefix="/api/v1/drugs")
side_effects_bp = Blueprint("side_effects", __name__, url_prefix="/api/v1/side-effects")
