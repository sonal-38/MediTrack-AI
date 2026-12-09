"""Route blueprint registry for the MedGuardian AI / MedAware Flask API."""

from flask import Flask

from app.routes.adherence_routes import adherence_bp
from app.routes.chat_routes import chat_bp
from app.routes.dose_routes import dose_bp
from app.routes.health_routes import health_bp, root_bp
from app.routes.medicine_routes import medicine_bp
from app.routes.notification_routes import notifications_bp, whatsapp_bp
from app.routes.ocr_routes import documents_bp, ocr_bp
from app.routes.profile_routes import profile_bp
from app.routes.schedule_routes import schedule_bp
from app.routes.side_effect_routes import drugs_bp, side_effects_bp
from app.routes.symptom_routes import symptom_bp
from app.routes.whatsapp_routes import webhooks_bp


def register_blueprints(app: Flask) -> None:
    """Register modular API blueprints on the Flask application."""
    app.register_blueprint(root_bp)
    app.register_blueprint(health_bp)
    app.register_blueprint(profile_bp)
    app.register_blueprint(medicine_bp)
    app.register_blueprint(schedule_bp)
    app.register_blueprint(dose_bp)
    app.register_blueprint(adherence_bp)
    app.register_blueprint(documents_bp)
    app.register_blueprint(ocr_bp)
    app.register_blueprint(drugs_bp)
    app.register_blueprint(side_effects_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(symptom_bp)
    app.register_blueprint(notifications_bp)
    app.register_blueprint(whatsapp_bp)
    app.register_blueprint(webhooks_bp)
