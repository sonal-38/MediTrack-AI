"""Private user-scoped Supabase Storage service for medical documents.

Retention & Deletion Policy:
- All uploaded medical documents are stored in the private `medical-documents` bucket
  at `<user_id>/<document_id>/<generated_filename>`.
- Public bucket URLs are never generated. Preview access uses short-lived signed URLs
  (60-900s, default 300s) after strict user ownership verification.
- Deleting a document removes the storage object and document metadata, while
  previously confirmed medicines and dose history remain preserved.
"""

from typing import Any, Dict, Tuple

from app.middleware.error_handler import (
    BadRequestException,
    ForbiddenException,
    ServiceUnavailableException,
    UnauthorizedException,
)
from app.services.supabase_service import (
    build_user_storage_path,
    create_private_signed_url,
    create_user_supabase_client,
    execute_supabase_operation,
)

MEDICAL_DOCUMENTS_BUCKET = "medical-documents"


def _unpack_user_context(user_context: Dict[str, Any]) -> Tuple[str, str]:
    user_id = str(user_context.get("user_id") or "").strip()
    access_token = str(user_context.get("access_token") or "").strip()
    if not user_id or not access_token:
        raise UnauthorizedException(
            message="Authenticated user context is required.",
            code="UNAUTHORIZED",
        )
    return user_id, access_token


def _assert_owned_storage_path(user_id: str, storage_path: str) -> str:
    cleaned = str(storage_path or "").strip()
    if not cleaned or not cleaned.startswith(f"{user_id}/"):
        raise ForbiddenException(
            message="Access to another user's storage object is forbidden.",
            code="FORBIDDEN",
        )
    return cleaned


def upload_private_document(
    user_context: Dict[str, Any],
    document_id: str,
    generated_filename: str,
    content_bytes: bytes,
    mime_type: str,
) -> str:
    """Upload a validated document to `<user_id>/<document_id>/<generated_filename>`."""
    user_id, access_token = _unpack_user_context(user_context)
    storage_path = build_user_storage_path(user_id, document_id, generated_filename)
    client = create_user_supabase_client(access_token)

    execute_supabase_operation(
        lambda: client.storage.from_(MEDICAL_DOCUMENTS_BUCKET).upload(
            path=storage_path,
            file=content_bytes,
            file_options={
                "content-type": mime_type,
                "upsert": "false",
            },
        )
    )
    return storage_path


def download_private_document(
    user_context: Dict[str, Any],
    storage_path: str,
) -> bytes:
    """Download raw bytes for an owned private document."""
    user_id, access_token = _unpack_user_context(user_context)
    verified_path = _assert_owned_storage_path(user_id, storage_path)
    client = create_user_supabase_client(access_token)

    data = execute_supabase_operation(
        lambda: client.storage.from_(MEDICAL_DOCUMENTS_BUCKET).download(verified_path)
    )
    if not isinstance(data, (bytes, bytearray)) or len(data) == 0:
        raise ServiceUnavailableException(
            message="Unable to read stored medical document.",
            code="STORAGE_DOWNLOAD_ERROR",
        )
    return bytes(data)


def create_document_preview_url(
    user_context: Dict[str, Any],
    storage_path: str,
    expires_in_seconds: int = 300,
) -> Dict[str, Any]:
    """Generate a short-lived authorized signed URL for an owned medical document."""
    user_id, access_token = _unpack_user_context(user_context)
    verified_path = _assert_owned_storage_path(user_id, storage_path)
    bounded_ttl = max(60, min(int(expires_in_seconds), 900))
    signed_url = create_private_signed_url(
        access_token=access_token,
        user_id=user_id,
        bucket_name=MEDICAL_DOCUMENTS_BUCKET,
        storage_path=verified_path,
        expires_in_seconds=bounded_ttl,
    )
    return {
        "preview_url": signed_url,
        "expires_in_seconds": bounded_ttl,
    }


def delete_private_document(
    user_context: Dict[str, Any],
    storage_path: str,
) -> None:
    """Remove an owned document object from private Supabase Storage."""
    user_id, access_token = _unpack_user_context(user_context)
    if not storage_path:
        raise BadRequestException(
            message="Storage path is required for deletion.",
            code="INVALID_STORAGE_PATH",
        )
    verified_path = _assert_owned_storage_path(user_id, storage_path)
    client = create_user_supabase_client(access_token)

    execute_supabase_operation(
        lambda: client.storage.from_(MEDICAL_DOCUMENTS_BUCKET).remove([verified_path])
    )
