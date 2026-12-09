"""Secure file validation utilities for medical prescription and bill uploads."""

from dataclasses import dataclass
from io import BytesIO
import os
from pathlib import Path
from typing import Optional
import uuid

from flask import current_app
from PIL import Image, ImageFile, UnidentifiedImageError
import pymupdf
from werkzeug.datastructures import FileStorage

from app.middleware.error_handler import (
    BadRequestException,
    PayloadTooLargeException,
)

# Guard against decompression bombs in Pillow
Image.MAX_IMAGE_PIXELS = 25_000_000
ImageFile.LOAD_TRUNCATED_IMAGES = False

MAX_IMAGE_WIDTH = 10000
MAX_IMAGE_HEIGHT = 10000

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".pdf"}
ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "application/pdf",
}
EXT_TO_CANONICAL_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".pdf": "application/pdf",
}
MIME_TO_ALLOWED_EXTS = {
    "image/jpeg": {".jpg", ".jpeg"},
    "image/png": {".png"},
    "application/pdf": {".pdf"},
}


@dataclass(frozen=True)
class ValidatedUpload:
    """Normalized metadata and raw bytes for a validated medical document."""

    original_filename: str
    generated_filename: str
    extension: str
    mime_type: str
    file_size: int
    page_count: int
    content_bytes: bytes


def sanitize_original_filename(raw_filename: Optional[str]) -> str:
    """Strip path traversal components and control characters from an uploaded filename."""
    cleaned = str(raw_filename or "").replace("\\", "/").split("/")[-1].strip()
    safe = "".join(ch for ch in cleaned if ch.isalnum() or ch in "._- ").strip(" .")
    if not safe:
        return "medical_document"
    return safe[:200]


def _detect_magic_mime(raw_bytes: bytes) -> Optional[str]:
    if raw_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    # Allow minor leading whitespace before %PDF- header
    if raw_bytes[:1024].lstrip().startswith(b"%PDF-"):
        return "application/pdf"
    return None


def _validate_image_bytes(raw_bytes: bytes, expected_mime: str) -> None:
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            width, height = img.size
            if expected_mime == "image/jpeg" and fmt != "JPEG":
                raise BadRequestException(
                    message="File content does not match JPEG image format.",
                    code="INVALID_FILE_CONTENT",
                )
            if expected_mime == "image/png" and fmt != "PNG":
                raise BadRequestException(
                    message="File content does not match PNG image format.",
                    code="INVALID_FILE_CONTENT",
                )
            if width <= 0 or height <= 0 or width > MAX_IMAGE_WIDTH or height > MAX_IMAGE_HEIGHT:
                raise BadRequestException(
                    message="Image dimensions exceed safe processing limits.",
                    code="INVALID_IMAGE_DIMENSIONS",
                )
    except BadRequestException:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as exc:
        raise BadRequestException(
            message="Uploaded image file is corrupted or unreadable.",
            code="CORRUPTED_IMAGE_FILE",
        ) from exc


def _validate_pdf_bytes(raw_bytes: bytes, max_pages: int) -> int:
    try:
        with pymupdf.open(stream=raw_bytes, filetype="pdf") as doc:
            if doc.needs_pass or doc.is_encrypted:
                raise BadRequestException(
                    message="Password-protected or encrypted PDFs are not supported.",
                    code="ENCRYPTED_PDF_NOT_SUPPORTED",
                )
            page_count = doc.page_count
            if page_count <= 0:
                raise BadRequestException(
                    message="Uploaded PDF contains no readable pages.",
                    code="EMPTY_PDF_FILE",
                )
            if page_count > max_pages:
                raise BadRequestException(
                    message=f"PDF exceeds the maximum allowed limit of {max_pages} pages.",
                    code="PDF_PAGE_LIMIT_EXCEEDED",
                )
            # Touch first page to verify structure is parseable
            _ = doc.load_page(0).rect
            return page_count
    except BadRequestException:
        raise
    except Exception as exc:
        raise BadRequestException(
            message="Uploaded PDF file is corrupted or cannot be parsed.",
            code="CORRUPTED_PDF_FILE",
        ) from exc


def validate_uploaded_document(
    file_storage: Optional[FileStorage],
    *,
    max_file_size_bytes: Optional[int] = None,
    max_pdf_pages: Optional[int] = None,
) -> ValidatedUpload:
    """Validate an uploaded FileStorage against extension, MIME, size, magic bytes, and structure."""
    if file_storage is None or not getattr(file_storage, "filename", ""):
        raise BadRequestException(
            message="No medical document file was provided.",
            code="MISSING_UPLOAD_FILE",
        )

    max_bytes = max_file_size_bytes or int(
        current_app.config.get("MAX_DOCUMENT_SIZE_BYTES", 10 * 1024 * 1024)
    )
    max_pages = max_pdf_pages or int(
        current_app.config.get("OCR_MAX_PDF_PAGES", 5)
    )

    original_filename = sanitize_original_filename(file_storage.filename)
    _, ext = os.path.splitext(original_filename.lower())
    if ext not in ALLOWED_EXTENSIONS:
        raise BadRequestException(
            message="Unsupported file extension. Allowed formats: JPG, JPEG, PNG, PDF.",
            code="UNSUPPORTED_FILE_TYPE",
        )

    declared_mime = (file_storage.mimetype or "").split(";")[0].strip().lower()
    if declared_mime in {"image/jpg"}:
        declared_mime = "image/jpeg"

    if declared_mime and declared_mime != "application/octet-stream":
        if declared_mime not in ALLOWED_MIME_TYPES:
            raise BadRequestException(
                message="Unsupported file MIME type. Allowed types: image/jpeg, image/png, application/pdf.",
                code="UNSUPPORTED_MIME_TYPE",
            )
        if ext not in MIME_TO_ALLOWED_EXTS.get(declared_mime, set()):
            raise BadRequestException(
                message="File extension does not match its declared MIME type.",
                code="MIME_EXTENSION_MISMATCH",
            )

    raw_bytes = file_storage.read()
    file_size = len(raw_bytes)
    if file_size == 0:
        raise BadRequestException(
            message="Uploaded file is empty.",
            code="EMPTY_FILE",
        )
    if file_size > max_bytes:
        max_mb = max(1, round(max_bytes / (1024 * 1024)))
        raise PayloadTooLargeException(
            message=f"File exceeds the maximum allowed size of {max_mb} MB.",
            code="FILE_TOO_LARGE",
        )

    detected_mime = _detect_magic_mime(raw_bytes)
    expected_mime = EXT_TO_CANONICAL_MIME[ext]
    if detected_mime != expected_mime:
        raise BadRequestException(
            message="File content signature does not match the uploaded file extension.",
            code="FILE_SIGNATURE_MISMATCH",
        )

    if expected_mime == "application/pdf":
        page_count = _validate_pdf_bytes(raw_bytes, max_pages=max_pages)
    else:
        _validate_image_bytes(raw_bytes, expected_mime)
        page_count = 1

    generated_filename = f"{uuid.uuid4().hex}{ext}"
    return ValidatedUpload(
        original_filename=original_filename,
        generated_filename=generated_filename,
        extension=ext,
        mime_type=expected_mime,
        file_size=file_size,
        page_count=page_count,
        content_bytes=raw_bytes,
    )
