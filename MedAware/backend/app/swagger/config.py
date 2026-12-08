"""Reusable Flasgger / OpenAPI configuration for MedGuardian AI API."""

from typing import Any, Dict

from flask import Flask

API_TAGS = [
    {"name": "System", "description": "Service health, readiness, and API metadata"},
    {"name": "Authentication", "description": "Reserved for future Supabase auth routes"},
    {"name": "User Profile", "description": "Reserved for user profile management"},
    {"name": "Medicines", "description": "Reserved for medication catalog & CRUD"},
    {"name": "Medical Documents", "description": "Reserved for prescription OCR uploads"},
    {"name": "Medication Schedules", "description": "Reserved for dosage scheduling"},
    {"name": "Dose Tracking", "description": "Reserved for daily dose adherence logs"},
    {"name": "AI Assistant", "description": "Reserved for Gemini clinical Q&A assistant"},
    {"name": "Symptoms", "description": "Reserved for patient symptom episode tracking"},
    {"name": "Side Effects", "description": "Reserved for SIDER side-effect associations"},
    {"name": "Analytics", "description": "Reserved for adherence and symptom trends"},
    {"name": "Reports", "description": "Reserved for exportable doctor consultation reports"},
    {"name": "Notifications", "description": "Reserved for reminders and WhatsApp alerts"},
    {"name": "Consultations", "description": "Reserved for doctor consultation planning"},
]

SWAGGER_CONFIG: Dict[str, Any] = {
    "headers": [],
    "specs": [
        {
            "endpoint": "apispec_1",
            "route": "/apispec_1.json",
            "rule_filter": lambda rule: True,
            "model_filter": lambda tag: True,
        }
    ],
    "static_url_path": "/flasgger_static",
    "swagger_ui": True,
    "specs_route": "/apidocs/",
}


def build_swagger_template(app: Flask) -> Dict[str, Any]:
    """Build the OpenAPI 2.0 template including shared schemas and BearerAuth."""
    return {
        "swagger": "2.0",
        "info": {
            "title": app.config.get("API_TITLE", "MedGuardian AI API"),
            "version": app.config.get("API_VERSION", "1.0.0"),
            "description": app.config.get(
                "API_DESCRIPTION",
                "Modular Flask REST API foundation for MedAware / MedGuardian AI.",
            ),
        },
        "basePath": "/",
        "schemes": ["http", "https"],
        "consumes": ["application/json"],
        "produces": ["application/json"],
        "tags": API_TAGS,
        "securityDefinitions": {
            "BearerAuth": {
                "type": "apiKey",
                "name": "Authorization",
                "in": "header",
                "description": (
                    "JWT Authorization header using the Bearer scheme "
                    "(example: 'Bearer <token>'). Reserved for future protected routes."
                ),
            }
        },
        "definitions": {
            "SuccessResponse": {
                "type": "object",
                "properties": {
                    "success": {"type": "boolean", "example": True},
                    "message": {
                        "type": "string",
                        "example": "Operation completed successfully",
                    },
                    "data": {"type": "object"},
                },
                "required": ["success", "message", "data"],
            },
            "ErrorDetail": {
                "type": "object",
                "properties": {
                    "field": {"type": "string", "example": "body"},
                    "message": {"type": "string", "example": "Invalid JSON payload"},
                },
            },
            "ErrorResponse": {
                "type": "object",
                "properties": {
                    "success": {"type": "boolean", "example": False},
                    "message": {"type": "string", "example": "Request failed"},
                    "error": {
                        "type": "object",
                        "properties": {
                            "code": {"type": "string", "example": "VALIDATION_ERROR"},
                            "details": {
                                "type": "array",
                                "items": {"$ref": "#/definitions/ErrorDetail"},
                            },
                        },
                        "required": ["code", "details"],
                    },
                },
                "required": ["success", "message", "error"],
            },
            "HealthStatusData": {
                "type": "object",
                "properties": {
                    "status": {"type": "string", "example": "healthy"},
                    "service": {
                        "type": "string",
                        "example": "MedGuardian AI / MedAware Backend",
                    },
                    "version": {"type": "string", "example": "1.0.0"},
                    "timestamp": {
                        "type": "string",
                        "format": "date-time",
                        "example": "2026-12-08T16:45:00+00:00",
                    },
                },
            },
            "IntegrationState": {
                "type": "object",
                "properties": {
                    "configured": {"type": "boolean", "example": False},
                    "connected": {"type": "boolean", "example": False},
                    "status": {"type": "string", "example": "not_configured"},
                },
            },
            "ReadinessStatusData": {
                "type": "object",
                "properties": {
                    "ready": {"type": "boolean", "example": True},
                    "status": {
                        "type": "string",
                        "example": "core_ready_integrations_unconfigured",
                    },
                    "message": {"type": "string"},
                    "integrations": {
                        "type": "object",
                        "properties": {
                            "supabase": {"$ref": "#/definitions/IntegrationState"},
                            "gemini": {"$ref": "#/definitions/IntegrationState"},
                            "sider": {"$ref": "#/definitions/IntegrationState"},
                            "twilio": {"$ref": "#/definitions/IntegrationState"},
                        },
                    },
                },
            },
            "ApiInfoData": {
                "type": "object",
                "properties": {
                    "name": {"type": "string", "example": "MedGuardian AI API"},
                    "application": {
                        "type": "string",
                        "example": "MedAware — AI-Powered Medication Management & Side Effect Monitoring System",
                    },
                    "version": {"type": "string", "example": "1.0.0"},
                    "description": {"type": "string"},
                    "documentation": {
                        "type": "object",
                        "properties": {
                            "swagger_ui": {"type": "string", "example": "/apidocs/"},
                            "openapi_spec": {
                                "type": "string",
                                "example": "/apispec_1.json",
                            },
                        },
                    },
                    "endpoints": {"type": "object"},
                },
            },
            "AuthIdentityData": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "example": "9f8e7d6c-1234-4abc-9def-1234567890ab"},
                    "email": {"type": "string", "example": "alex.morgan@example.com"},
                    "role": {"type": "string", "example": "authenticated"},
                    "email_verified": {"type": "boolean", "example": True},
                },
            },
            "ProfileData": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "example": "9f8e7d6c-1234-4abc-9def-1234567890ab"},
                    "email": {"type": "string", "example": "alex.morgan@example.com"},
                    "full_name": {"type": "string", "example": "Alex Morgan"},
                    "phone_number": {"type": "string", "example": "+91 98765 43210"},
                    "date_of_birth": {"type": "string", "format": "date", "example": "1994-05-14"},
                    "timezone": {"type": "string", "example": "Asia/Kolkata"},
                    "preferred_language": {"type": "string", "example": "en"},
                    "created_at": {"type": "string", "format": "date-time"},
                    "updated_at": {"type": "string", "format": "date-time"},
                },
            },
            "ProfileUpdateRequest": {
                "type": "object",
                "properties": {
                    "full_name": {"type": "string", "example": "Alex Morgan"},
                    "phone_number": {"type": "string", "example": "+91 98765 43210"},
                    "date_of_birth": {"type": "string", "format": "date", "example": "1994-05-14"},
                    "timezone": {"type": "string", "example": "Asia/Kolkata"},
                    "preferred_language": {"type": "string", "example": "en"},
                },
            },
        },
    }
