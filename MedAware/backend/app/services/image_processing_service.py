"""In-memory image and PDF preprocessing for Grok Vision OCR."""

import base64
from dataclasses import dataclass
from io import BytesIO
from typing import List, Optional

from flask import current_app
from PIL import Image, ImageOps, UnidentifiedImageError
import pymupdf

from app.middleware.error_handler import BadRequestException

# Guard against decompression bombs while keeping prescription text sharp
Image.MAX_IMAGE_PIXELS = 25_000_000

MAX_EDGE_PX = 2048
MAX_RENDER_PIXELS = 12_000_000
PDF_RENDER_ZOOM = 2.0


@dataclass(frozen=True)
class PreparedPageImage:
    """Normalized in-memory page image ready for Vision API submission."""

    page_number: int
    mime_type: str
    width: int
    height: int
    data_url: str


def _normalize_pil_image(img: Image.Image, *, page_number: int) -> PreparedPageImage:
    """Correct EXIF orientation, convert to RGB, strip metadata, and encode as JPEG."""
    oriented = ImageOps.exif_transpose(img)
    if oriented.mode not in ("RGB", "L"):
        if oriented.mode in ("RGBA", "LA", "P"):
            background = Image.new("RGB", oriented.size, (255, 255, 255))
            rgba = oriented.convert("RGBA")
            background.paste(rgba, mask=rgba.split()[-1])
            rgb_img = background
        else:
            rgb_img = oriented.convert("RGB")
    elif oriented.mode == "L":
        rgb_img = oriented.convert("RGB")
    else:
        # Copy pixel data to drop EXIF / ancillary chunks
        rgb_img = oriented.copy()

    width, height = rgb_img.size
    if width <= 0 or height <= 0:
        raise BadRequestException(
            message="Document image has invalid zero dimensions.",
            code="INVALID_IMAGE_DIMENSIONS",
        )

    max_dim = max(width, height)
    if max_dim > MAX_EDGE_PX:
        scale = MAX_EDGE_PX / float(max_dim)
        new_size = (max(1, int(round(width * scale))), max(1, int(round(height * scale))))
        rgb_img = rgb_img.resize(new_size, Image.Resampling.LANCZOS)
        width, height = rgb_img.size

    buf = BytesIO()
    rgb_img.save(buf, format="JPEG", quality=90, optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return PreparedPageImage(
        page_number=page_number,
        mime_type="image/jpeg",
        width=width,
        height=height,
        data_url=f"data:image/jpeg;base64,{b64}",
    )


def preprocess_image_bytes(raw_bytes: bytes) -> List[PreparedPageImage]:
    """Validate and normalize a single uploaded image into a Vision-ready page."""
    if not raw_bytes:
        raise BadRequestException(
            message="Empty image data cannot be processed.",
            code="EMPTY_FILE",
        )
    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.load()
            return [_normalize_pil_image(img, page_number=1)]
    except BadRequestException:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as exc:
        raise BadRequestException(
            message="Image file is corrupted or unreadable.",
            code="CORRUPTED_IMAGE_FILE",
        ) from exc


def preprocess_pdf_bytes(
    raw_bytes: bytes,
    *,
    max_pages: Optional[int] = None,
) -> List[PreparedPageImage]:
    """Render all PDF pages (up to max_pages) in order into normalized JPEG data URLs."""
    if not raw_bytes:
        raise BadRequestException(
            message="Empty PDF data cannot be processed.",
            code="EMPTY_FILE",
        )
    page_limit = max_pages or int(current_app.config.get("OCR_MAX_PDF_PAGES", 5))

    try:
        with pymupdf.open(stream=raw_bytes, filetype="pdf") as doc:
            if doc.needs_pass or doc.is_encrypted:
                raise BadRequestException(
                    message="Password-protected or encrypted PDFs are not supported.",
                    code="ENCRYPTED_PDF_NOT_SUPPORTED",
                )
            total_pages = doc.page_count
            if total_pages <= 0:
                raise BadRequestException(
                    message="PDF contains no readable pages.",
                    code="EMPTY_PDF_FILE",
                )
            if total_pages > page_limit:
                raise BadRequestException(
                    message=f"PDF exceeds the maximum allowed limit of {page_limit} pages.",
                    code="PDF_PAGE_LIMIT_EXCEEDED",
                )

            pages: List[PreparedPageImage] = []
            for idx in range(total_pages):
                page = doc.load_page(idx)
                rect = page.rect
                zoom = PDF_RENDER_ZOOM
                est_pixels = (rect.width * zoom) * (rect.height * zoom)
                if est_pixels > MAX_RENDER_PIXELS and est_pixels > 0:
                    zoom *= (MAX_RENDER_PIXELS / est_pixels) ** 0.5
                matrix = pymupdf.Matrix(zoom, zoom)
                pix = page.get_pixmap(matrix=matrix, alpha=False)
                with Image.frombytes("RGB", (pix.width, pix.height), pix.samples) as img:
                    pages.append(_normalize_pil_image(img, page_number=idx + 1))
            return pages
    except BadRequestException:
        raise
    except Exception as exc:
        raise BadRequestException(
            message="PDF file is corrupted or cannot be rendered.",
            code="CORRUPTED_PDF_FILE",
        ) from exc


def preprocess_document_bytes(
    raw_bytes: bytes,
    mime_type: str,
    *,
    max_pages: Optional[int] = None,
) -> List[PreparedPageImage]:
    """Dispatch document preprocessing based on validated MIME type."""
    normalized_mime = str(mime_type or "").strip().lower()
    if normalized_mime == "application/pdf":
        return preprocess_pdf_bytes(raw_bytes, max_pages=max_pages)
    if normalized_mime in {"image/jpeg", "image/png"}:
        return preprocess_image_bytes(raw_bytes)
    raise BadRequestException(
        message="Unsupported document MIME type for OCR preprocessing.",
        code="UNSUPPORTED_MIME_TYPE",
    )
