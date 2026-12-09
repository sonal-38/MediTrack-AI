"""Authenticated REST API routes for Medical Document Upload and Grok Vision OCR."""

from typing import Dict

from flask import Blueprint, g, request

from app.middleware.auth_middleware import require_auth
from app.schemas.ocr_schema import (
    OCRConfirmationRequest,
    OCRExtractRequest,
    OCRReviewRequest,
)
from app.services.document_service import (
    delete_user_document,
    get_document_preview,
    get_user_document,
    list_user_documents,
    upload_medical_document,
)
from app.services.ocr_service import (
    confirm_extraction_medicines,
    extract_medicines_from_document,
    get_extraction_detail,
    retry_ocr_extraction,
    review_extraction_items,
)
from app.utils.responses import JsonResult, created_response, ok_response
from app.utils.validators import parse_json_body, validate_schema

documents_bp = Blueprint("documents", __name__, url_prefix="/api/v1/documents")
ocr_bp = Blueprint("ocr", __name__, url_prefix="/api/v1/ocr")


def _user_context() -> Dict[str, str]:
    return {
        "user_id": g.current_user_id,
        "access_token": g.access_token,
    }


@documents_bp.post("/upload")
@require_auth
def upload_document_endpoint() -> JsonResult:
    """Upload a prescription or medical bill (JPG, JPEG, PNG, PDF up to 10 MB)
    ---
    tags:
      - Medical Documents
    security:
      - BearerAuth: []
    consumes:
      - multipart/form-data
    parameters:
      - in: formData
        name: file
        type: file
        required: true
        description: Prescription or medical bill image/PDF (max 10 MB, max 5 PDF pages)
    responses:
      201:
        description: Document uploaded to private storage successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Unsupported or corrupted file
        schema:
          $ref: '#/definitions/ErrorResponse'
      413:
        description: File exceeds 10 MB limit
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    file_storage = request.files.get("file")
    result = upload_medical_document(_user_context(), file_storage)
    return created_response(
        data=result,
        message="Medical document uploaded to private storage successfully",
    )


@documents_bp.get("")
@require_auth
def list_documents_endpoint() -> JsonResult:
    """List paginated medical documents owned by the authenticated user
    ---
    tags:
      - Medical Documents
    security:
      - BearerAuth: []
    parameters:
      - in: query
        name: page
        type: integer
        default: 1
      - in: query
        name: limit
        type: integer
        default: 20
    responses:
      200:
        description: Medical documents retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    try:
        page = max(1, int(request.args.get("page", "1")))
    except ValueError:
        page = 1
    try:
        limit = max(1, min(100, int(request.args.get("limit", "20"))))
    except ValueError:
        limit = 20
    result = list_user_documents(_user_context(), page=page, limit=limit)
    return ok_response(data=result, message="Medical documents retrieved successfully")


@documents_bp.get("/<document_id>")
@require_auth
def get_document_endpoint(document_id: str) -> JsonResult:
    """Retrieve metadata for an owned medical document
    ---
    tags:
      - Medical Documents
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: document_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Medical document retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Document not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    doc = get_user_document(_user_context(), document_id)
    return ok_response(
        data={"document": doc},
        message="Medical document retrieved successfully",
    )


@documents_bp.get("/<document_id>/preview")
@require_auth
def get_document_preview_endpoint(document_id: str) -> JsonResult:
    """Generate a short-lived authorized preview URL for an owned medical document
    ---
    tags:
      - Medical Documents
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: document_id
        required: true
        type: string
        format: uuid
      - in: query
        name: expires_in
        type: integer
        default: 300
        description: Signed URL lifetime in seconds (60-900)
    responses:
      200:
        description: Authorized short-lived preview URL generated
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Document not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    try:
        expires_in = int(request.args.get("expires_in", "300"))
    except ValueError:
        expires_in = 300
    preview = get_document_preview(
        _user_context(), document_id, expires_in_seconds=expires_in
    )
    return ok_response(
        data=preview,
        message="Authorized document preview URL generated successfully",
    )


@documents_bp.delete("/<document_id>")
@require_auth
def delete_document_endpoint(document_id: str) -> JsonResult:
    """Delete an owned medical document while preserving confirmed medicines
    ---
    tags:
      - Medical Documents
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: document_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Document deleted successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Document not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    result = delete_user_document(_user_context(), document_id)
    return ok_response(data=result, message="Medical document deleted successfully")


@ocr_bp.post("/extract/<document_id>")
@require_auth
def extract_document_endpoint(document_id: str) -> JsonResult:
    """Extract medicines from an uploaded document using xAI Grok Vision after consent
    ---
    tags:
      - Prescription OCR
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: document_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/OCRExtractRequest'
    responses:
      200:
        description: Medicines extracted for human review
        schema:
          $ref: '#/definitions/SuccessResponse'
      409:
        description: Extraction already in progress
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Explicit consent_given=true is required
        schema:
          $ref: '#/definitions/ErrorResponse'
      429:
        description: Per-user or provider rate limit exceeded
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Grok Vision unavailable or not configured
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    payload = validate_schema(OCRExtractRequest, parse_json_body())
    result = extract_medicines_from_document(
        _user_context(),
        document_id,
        consent_given=payload.consent_given,
    )
    return ok_response(
        data=result,
        message="Medical document extracted for review",
    )


@ocr_bp.get("/extractions/<extraction_id>")
@require_auth
def get_extraction_endpoint(extraction_id: str) -> JsonResult:
    """Retrieve extracted medicines and review status
    ---
    tags:
      - Prescription OCR
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: extraction_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Extraction retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Extraction not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    extraction = get_extraction_detail(_user_context(), extraction_id)
    return ok_response(
        data={"extraction": extraction},
        message="OCR extraction retrieved successfully",
    )


@ocr_bp.post("/extractions/<extraction_id>/retry")
@require_auth
def retry_extraction_endpoint(extraction_id: str) -> JsonResult:
    """Retry a failed OCR extraction
    ---
    tags:
      - Prescription OCR
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: extraction_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Extraction retried successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Extraction not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    result = retry_ocr_extraction(_user_context(), extraction_id)
    return ok_response(
        data=result,
        message="OCR extraction retried successfully",
    )


@ocr_bp.patch("/extractions/<extraction_id>/review")
@require_auth
def review_extraction_endpoint(extraction_id: str) -> JsonResult:
    """Save user corrections and review decisions without saving medicines yet
    ---
    tags:
      - Prescription OCR
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: extraction_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/OCRReviewRequest'
    responses:
      200:
        description: Review changes saved
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    payload = validate_schema(OCRReviewRequest, parse_json_body())
    extraction = review_extraction_items(_user_context(), extraction_id, payload)
    return ok_response(
        data={"extraction": extraction},
        message="OCR extraction review updated successfully",
    )


@ocr_bp.post("/extractions/<extraction_id>/confirm")
@require_auth
def confirm_extraction_endpoint(extraction_id: str) -> JsonResult:
    """Confirm accepted medicines and persist them to Supabase idempotently
    ---
    tags:
      - Prescription OCR
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: extraction_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/OCRConfirmationRequest'
    responses:
      200:
        description: Accepted medicines saved to user medicine collection
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    payload = validate_schema(OCRConfirmationRequest, parse_json_body())
    result = confirm_extraction_medicines(_user_context(), extraction_id, payload)
    return ok_response(
        data=result,
        message="Confirmed OCR medicines saved successfully",
    )
