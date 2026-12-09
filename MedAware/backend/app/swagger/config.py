"""Reusable Flasgger / OpenAPI configuration for MedGuardian AI API."""

from typing import Any, Dict

from flask import Flask

API_TAGS = [
    {"name": "System", "description": "Service health, readiness, and API metadata"},
    {"name": "Authentication", "description": "Reserved for future Supabase auth routes"},
    {"name": "User Profile", "description": "Reserved for user profile management"},
    {"name": "Medicines", "description": "Reserved for medication catalog & CRUD"},
    {"name": "Medical Documents", "description": "Private medical document upload, preview, and history"},
    {"name": "Prescription OCR", "description": "Groq Vision prescription & medical bill extraction and confirmation"},
    {"name": "Medication Schedules", "description": "Authenticated medication scheduling & lifecycle APIs"},
    {"name": "Dose Tracking", "description": "Daily dose tracking, status updates, corrections & history"},
    {"name": "AI Assistant", "description": "Groq conversational health assistant with symptom extraction and SIDER grounding"},
    {"name": "Symptoms", "description": "Patient symptom drafts, confirmations, longitudinal updates, and SIDER associations"},
    {"name": "Side Effects", "description": "SIDER 4.1 drug catalog lookup and deterministic symptom-side-effect matching"},
    {"name": "Analytics", "description": "Medication adherence analytics and trend reporting"},
    {"name": "Reports", "description": "Reserved for exportable doctor consultation reports"},
    {"name": "Notifications", "description": "Website notifications, reminder preferences, and WhatsApp verification"},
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
            "MedicineCreateRequest": {
                "type": "object",
                "required": ["medicine_name"],
                "properties": {
                    "medicine_name": {"type": "string", "example": "Paracetamol"},
                    "generic_name": {"type": "string", "example": "Paracetamol"},
                    "strength": {"type": "string", "example": "500 mg"},
                    "medicine_form": {"type": "string", "example": "tablet"},
                    "prescribed_dosage": {"type": "string", "example": "1 tablet after food"},
                    "prescribed_by": {"type": "string", "example": "Dr. Elena Vance"},
                    "purpose": {"type": "string", "example": "Fever and mild pain"},
                    "start_date": {"type": "string", "format": "date", "example": "2026-12-08"},
                    "end_date": {"type": "string", "format": "date", "example": "2026-12-15"},
                    "instructions": {"type": "string", "example": "Take with warm water"},
                },
            },
            "MedicineUpdateRequest": {
                "type": "object",
                "properties": {
                    "medicine_name": {"type": "string", "example": "Paracetamol"},
                    "generic_name": {"type": "string", "x-nullable": True, "example": "Acetaminophen"},
                    "strength": {"type": "string", "x-nullable": True, "example": "650 mg"},
                    "medicine_form": {"type": "string", "example": "Tablet"},
                    "prescribed_dosage": {"type": "string", "x-nullable": True, "example": "1 tablet twice daily"},
                    "prescribed_by": {"type": "string", "x-nullable": True, "example": "Dr. Elena Vance"},
                    "purpose": {"type": "string", "x-nullable": True, "example": "Fever management"},
                    "start_date": {"type": "string", "format": "date", "x-nullable": True},
                    "end_date": {"type": "string", "format": "date", "x-nullable": True},
                    "instructions": {"type": "string", "x-nullable": True, "example": "Updated according to prescription"},
                    "status": {"type": "string", "enum": ["active", "completed"], "example": "active"},
                },
            },
            "MedicineRecord": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "format": "uuid", "example": "11111111-2222-4333-8444-555555555555"},
                    "user_id": {"type": "string", "format": "uuid", "example": "9f8e7d6c-1234-4abc-9def-1234567890ab"},
                    "medicine_name": {"type": "string", "example": "Paracetamol"},
                    "generic_name": {"type": "string", "example": "Paracetamol"},
                    "strength": {"type": "string", "example": "500 mg"},
                    "medicine_form": {"type": "string", "example": "Tablet"},
                    "prescribed_dosage": {"type": "string", "example": "1 tablet after meals"},
                    "prescribed_by": {"type": "string", "example": "Dr. Elena Vance"},
                    "purpose": {"type": "string", "example": "Pain relief"},
                    "start_date": {"type": "string", "format": "date", "example": "2026-12-08"},
                    "end_date": {"type": "string", "format": "date", "example": "2026-12-15"},
                    "instructions": {"type": "string", "example": "Take after meals"},
                    "source": {"type": "string", "enum": ["manual", "ocr_confirmed"], "example": "manual"},
                    "status": {"type": "string", "enum": ["active", "completed", "archived"], "example": "active"},
                    "created_at": {"type": "string", "format": "date-time"},
                    "updated_at": {"type": "string", "format": "date-time"},
                },
            },
            "MedicineCreateData": {
                "type": "object",
                "properties": {
                    "medicine": {"$ref": "#/definitions/MedicineRecord"},
                    "duplicate_warning": {
                        "type": "object",
                        "x-nullable": True,
                        "properties": {
                            "has_similar_medicines": {"type": "boolean", "example": True},
                            "count": {"type": "integer", "example": 1},
                            "message": {"type": "string"},
                        },
                    },
                },
            },
            "MedicineDetailData": {
                "type": "object",
                "properties": {
                    "medicine": {"$ref": "#/definitions/MedicineRecord"},
                },
            },
            "MedicineListData": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": {"$ref": "#/definitions/MedicineRecord"},
                    },
                    "page": {"type": "integer", "example": 1},
                    "limit": {"type": "integer", "example": 20},
                    "total": {"type": "integer", "example": 3},
                    "total_pages": {"type": "integer", "example": 1},
                },
            },
            "MedicineSummaryData": {
                "type": "object",
                "properties": {
                    "total_medicines": {"type": "integer", "example": 4},
                    "active_medicines": {"type": "integer", "example": 3},
                    "archived_medicines": {"type": "integer", "example": 1},
                    "completed_medicines": {"type": "integer", "example": 0},
                    "manual_medicines": {"type": "integer", "example": 4},
                    "ocr_confirmed_medicines": {"type": "integer", "example": 0},
                    "recent_medicines": {
                        "type": "array",
                        "items": {"$ref": "#/definitions/MedicineRecord"},
                    },
                },
            },
            "MedicineDeleteData": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "format": "uuid"},
                    "deleted": {"type": "boolean", "example": True},
                },
            },
            "ScheduleTimeInput": {
                "type": "object",
                "required": ["medication_time"],
                "properties": {
                    "medication_time": {"type": "string", "example": "09:00"},
                    "prescribed_dosage": {"type": "string", "x-nullable": True, "example": "1 tablet"},
                    "food_instruction": {
                        "type": "string",
                        "enum": ["before_food", "after_food", "with_food", "anytime"],
                        "x-nullable": True,
                    },
                    "notes": {"type": "string", "x-nullable": True},
                },
            },
            "ScheduleCreateRequest": {
                "type": "object",
                "required": ["medicine_id", "start_date", "selected_days", "timings"],
                "properties": {
                    "medicine_id": {"type": "string", "format": "uuid"},
                    "start_date": {"type": "string", "format": "date", "example": "2026-12-09"},
                    "end_date": {"type": "string", "format": "date", "x-nullable": True},
                    "selected_days": {
                        "type": "array",
                        "items": {"type": "integer", "minimum": 0, "maximum": 6},
                        "example": [0, 1, 2, 3, 4],
                    },
                    "timezone": {"type": "string", "example": "Asia/Kolkata"},
                    "timings": {
                        "type": "array",
                        "items": {"$ref": "#/definitions/ScheduleTimeInput"},
                    },
                    "reminder_enabled": {"type": "boolean", "example": True},
                    "confirm_overlap": {"type": "boolean", "example": False},
                },
            },
            "ScheduleUpdateRequest": {
                "type": "object",
                "properties": {
                    "start_date": {"type": "string", "format": "date"},
                    "end_date": {"type": "string", "format": "date", "x-nullable": True},
                    "selected_days": {
                        "type": "array",
                        "items": {"type": "integer", "minimum": 0, "maximum": 6},
                    },
                    "timezone": {"type": "string"},
                    "timings": {
                        "type": "array",
                        "items": {"$ref": "#/definitions/ScheduleTimeInput"},
                    },
                    "reminder_enabled": {"type": "boolean"},
                    "confirm_overlap": {"type": "boolean"},
                },
            },
            "ScheduleRecord": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "format": "uuid"},
                    "user_id": {"type": "string", "format": "uuid"},
                    "medicine_id": {"type": "string", "format": "uuid"},
                    "start_date": {"type": "string", "format": "date"},
                    "end_date": {"type": "string", "format": "date", "x-nullable": True},
                    "selected_days": {"type": "array", "items": {"type": "integer"}},
                    "timezone": {"type": "string"},
                    "status": {"type": "string", "enum": ["active", "paused", "completed", "cancelled"]},
                    "reminder_enabled": {"type": "boolean"},
                    "timings": {
                        "type": "array",
                        "items": {"$ref": "#/definitions/ScheduleTimeInput"},
                    },
                },
            },
            "DoseStatusUpdateRequest": {
                "type": "object",
                "properties": {
                    "status": {"type": "string", "enum": ["taken", "skipped", "pending", "missed"]},
                    "actual_taken_at": {"type": "string", "format": "date-time", "x-nullable": True},
                    "skip_reason": {"type": "string", "x-nullable": True},
                    "notes": {"type": "string", "x-nullable": True},
                    "correction_reason": {"type": "string", "x-nullable": True},
                },
            },
            "DoseRecord": {
                "type": "object",
                "properties": {
                    "id": {"type": "string", "format": "uuid"},
                    "medicine_id": {"type": "string", "format": "uuid"},
                    "schedule_id": {"type": "string", "format": "uuid", "x-nullable": True},
                    "medicine_name": {"type": "string", "example": "Metformin"},
                    "strength": {"type": "string", "x-nullable": True, "example": "500 mg"},
                    "prescribed_dosage": {"type": "string", "x-nullable": True},
                    "food_instruction": {"type": "string", "x-nullable": True},
                    "scheduled_at": {"type": "string", "format": "date-time"},
                    "scheduled_date_local": {"type": "string", "format": "date"},
                    "scheduled_time_local": {"type": "string", "example": "09:00"},
                    "actual_taken_at": {"type": "string", "format": "date-time", "x-nullable": True},
                    "status": {
                        "type": "string",
                        "enum": ["upcoming", "pending", "taken", "skipped", "missed", "cancelled"],
                    },
                    "skip_reason": {"type": "string", "x-nullable": True},
                    "notes": {"type": "string", "x-nullable": True},
                },
            },
            "AdherenceSummaryData": {
                "type": "object",
                "properties": {
                    "total_eligible_doses": {"type": "integer", "example": 14},
                    "taken_doses": {"type": "integer", "example": 12},
                    "missed_doses": {"type": "integer", "example": 1},
                    "skipped_doses": {"type": "integer", "example": 1},
                    "pending_doses": {"type": "integer", "example": 0},
                    "upcoming_doses": {"type": "integer", "example": 2},
                    "adherence_percentage": {"type": "number", "x-nullable": True, "example": 85.7},
                    "adherence_display": {"type": "string", "example": "85.7%"},
                },
            },
            "OCRExtractRequest": {
                "type": "object",
                "required": ["consent_given"],
                "properties": {
                    "consent_given": {"type": "boolean", "example": True},
                },
            },
            "OCRReviewItemUpdate": {
                "type": "object",
                "required": ["item_id"],
                "properties": {
                    "item_id": {"type": "string", "example": "item-uuid"},
                    "decision": {"type": "string", "enum": ["pending", "accepted", "rejected"]},
                    "medicine_name": {"type": "string", "x-nullable": True, "example": "Paracetamol"},
                    "generic_name": {"type": "string", "x-nullable": True},
                    "strength": {"type": "string", "x-nullable": True, "example": "500 mg"},
                    "medicine_form": {"type": "string", "x-nullable": True, "example": "tablet"},
                    "prescribed_dosage": {"type": "string", "x-nullable": True},
                    "frequency_text": {"type": "string", "x-nullable": True},
                    "timings_text": {"type": "string", "x-nullable": True},
                    "duration_text": {"type": "string", "x-nullable": True},
                    "quantity": {"type": "integer", "x-nullable": True},
                    "food_instruction": {"type": "string", "x-nullable": True},
                    "instructions": {"type": "string", "x-nullable": True},
                },
            },
            "OCRReviewRequest": {
                "type": "object",
                "required": ["items"],
                "properties": {
                    "items": {
                        "type": "array",
                        "items": {"$ref": "#/definitions/OCRReviewItemUpdate"},
                    },
                },
            },
            "OCRConfirmationRequest": {
                "type": "object",
                "properties": {
                    "accepted_item_ids": {
                        "type": "array",
                        "items": {"type": "string"},
                    },
                    "rejected_item_ids": {
                        "type": "array",
                        "items": {"type": "string"},
                    },
                    "items": {
                        "type": "array",
                        "items": {"$ref": "#/definitions/OCRReviewItemUpdate"},
                    },
                },
            },
            "CatalogMappingUpdateRequest": {
                "type": "object",
                "properties": {
                    "catalog_drug_id": {"type": "string", "format": "uuid", "x-nullable": True},
                    "mapping_status": {
                        "type": "string",
                        "enum": ["confirmed", "manual_entry", "unmapped"],
                        "default": "confirmed",
                    },
                },
            },
            "SideEffectMatchRequest": {
                "type": "object",
                "required": ["symptoms"],
                "properties": {
                    "symptoms": {
                        "type": "array",
                        "items": {"type": "string"},
                        "example": ["headache", "feeling dizzy"],
                    },
                },
            },
            "ConversationCreateRequest": {
                "type": "object",
                "properties": {
                    "title": {"type": "string", "example": "New Conversation"},
                },
            },
            "ConversationRenameRequest": {
                "type": "object",
                "required": ["title"],
                "properties": {
                    "title": {"type": "string", "example": "Dizziness discussion"},
                },
            },
            "ChatMessageCreateRequest": {
                "type": "object",
                "required": ["message"],
                "properties": {
                    "message": {"type": "string", "example": "I am feeling dizzy since yesterday."},
                    "client_message_id": {"type": "string", "x-nullable": True},
                    "ai_consent": {"type": "boolean", "default": True},
                },
            },
            "SymptomCreateRequest": {
                "type": "object",
                "required": ["symptom_name"],
                "properties": {
                    "symptom_name": {"type": "string", "example": "Headache"},
                    "original_description": {"type": "string", "x-nullable": True},
                    "severity": {"type": "string", "enum": ["mild", "moderate", "severe", "unknown"]},
                    "onset_description": {"type": "string", "x-nullable": True},
                    "duration_description": {"type": "string", "x-nullable": True},
                    "resolution_status": {"type": "string", "enum": ["ongoing", "improving", "resolved", "unknown"]},
                    "confirmation_status": {"type": "string", "enum": ["draft", "confirmed"]},
                    "notes": {"type": "string", "x-nullable": True},
                },
            },
            "SymptomUpdateRequest": {
                "type": "object",
                "properties": {
                    "symptom_name": {"type": "string"},
                    "severity": {"type": "string", "enum": ["mild", "moderate", "severe", "unknown"]},
                    "onset_description": {"type": "string", "x-nullable": True},
                    "duration_description": {"type": "string", "x-nullable": True},
                    "resolution_status": {"type": "string", "enum": ["ongoing", "improving", "resolved", "unknown"]},
                    "notes": {"type": "string", "x-nullable": True},
                },
            },
            "SymptomResolveRequest": {
                "type": "object",
                "properties": {
                    "resolution_status": {"type": "string", "enum": ["ongoing", "improving", "resolved"], "default": "resolved"},
                    "notes": {"type": "string", "x-nullable": True},
                },
            },
            "NotificationPreferencesUpdateRequest": {
                "type": "object",
                "properties": {
                    "website_notifications_enabled": {"type": "boolean"},
                    "whatsapp_enabled": {"type": "boolean"},
                    "whatsapp_consent": {"type": "boolean"},
                    "include_medicine_names": {"type": "boolean"},
                    "reminder_lead_minutes": {"type": "integer"},
                    "missed_dose_grace_minutes": {"type": "integer"},
                    "timezone": {"type": "string"},
                },
            },
            "WhatsAppVerificationRequest": {
                "type": "object",
                "required": ["phone_number"],
                "properties": {
                    "phone_number": {"type": "string", "example": "+919876543210"},
                    "country_code": {"type": "string", "x-nullable": True, "example": "+91"},
                },
            },
            "WhatsAppVerificationConfirmRequest": {
                "type": "object",
                "required": ["phone_number", "code"],
                "properties": {
                    "phone_number": {"type": "string", "example": "+919876543210"},
                    "code": {"type": "string", "example": "123456"},
                },
            },
        },
    }
