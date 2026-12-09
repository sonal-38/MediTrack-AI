"""Reusable xAI Grok API client built on the OpenAI-compatible Python SDK."""

import json
import time
from typing import Any, Dict, List, Optional

from flask import current_app
from openai import (
    APIConnectionError,
    APIError,
    APIStatusError,
    APITimeoutError,
    AuthenticationError,
    BadRequestError,
    NotFoundError,
    OpenAI,
    PermissionDeniedError,
    RateLimitError,
)

from app.middleware.error_handler import (
    ServiceUnavailableException,
    TooManyRequestsException,
)
from app.services.image_processing_service import PreparedPageImage


def _get_grok_settings(*, require_vision: bool = True) -> Dict[str, Any]:
    api_key = str(current_app.config.get("XAI_API_KEY") or "").strip()
    base_url = str(
        current_app.config.get("XAI_BASE_URL") or "https://api.x.ai/v1"
    ).strip()
    vision_model = str(current_app.config.get("XAI_VISION_MODEL") or "").strip()
    text_model = str(current_app.config.get("XAI_TEXT_MODEL") or "").strip()
    timeout_seconds = int(
        current_app.config.get("OCR_REQUEST_TIMEOUT_SECONDS") or 60
    )
    max_retries = max(0, min(int(current_app.config.get("OCR_MAX_RETRIES") or 2), 4))

    if not api_key:
        raise ServiceUnavailableException(
            message="xAI Grok OCR is not configured (missing XAI_API_KEY).",
            code="GROK_NOT_CONFIGURED",
        )
    if require_vision and not vision_model:
        raise ServiceUnavailableException(
            message="xAI Grok Vision model is not configured (missing XAI_VISION_MODEL).",
            code="GROK_VISION_MODEL_NOT_CONFIGURED",
        )
    if not require_vision and not (text_model or vision_model):
        raise ServiceUnavailableException(
            message="xAI Grok text model is not configured (missing XAI_TEXT_MODEL).",
            code="GROK_TEXT_MODEL_NOT_CONFIGURED",
        )

    return {
        "api_key": api_key,
        "base_url": base_url,
        "vision_model": vision_model,
        "text_model": text_model or vision_model,
        "timeout_seconds": timeout_seconds,
        "max_retries": max_retries,
    }


def create_grok_client(api_key: str, base_url: str, timeout_seconds: int) -> OpenAI:
    """Instantiate an OpenAI-compatible client configured for xAI."""
    return OpenAI(
        api_key=api_key,
        base_url=base_url,
        timeout=float(timeout_seconds),
        max_retries=0,  # Managed explicitly via bounded retry loop
    )


def _strip_json_fences(raw_text: str) -> str:
    cleaned = str(raw_text or "").strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    return cleaned


def _parse_json_content(raw_content: str) -> Dict[str, Any]:
    cleaned = _strip_json_fences(raw_content)
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise ServiceUnavailableException(
            message="AI extraction returned malformed structured output. Please retry.",
            code="OCR_MALFORMED_RESPONSE",
        ) from exc
    if not isinstance(parsed, dict):
        raise ServiceUnavailableException(
            message="AI extraction returned an unexpected JSON structure.",
            code="OCR_MALFORMED_RESPONSE",
        )
    return parsed


def _call_with_bounded_retry(
    client: OpenAI,
    request_kwargs: Dict[str, Any],
    *,
    max_retries: int,
    operation_label: str,
) -> Dict[str, Any]:
    """Execute a Grok chat completion with bounded exponential backoff on transient errors."""
    started = time.monotonic()
    last_error_code = "GROK_UNAVAILABLE"

    for attempt in range(max_retries + 1):
        try:
            response = client.chat.completions.create(**request_kwargs)
            duration_ms = round((time.monotonic() - started) * 1000, 1)
            choices = getattr(response, "choices", None) or []
            if not choices or not getattr(choices[0], "message", None):
                raise ServiceUnavailableException(
                    message="AI extraction returned an empty response.",
                    code="OCR_EMPTY_RESPONSE",
                )
            content = choices[0].message.content or ""
            parsed = _parse_json_content(content)
            current_app.logger.info(
                "Grok %s succeeded in %sms (attempt=%s)",
                operation_label,
                duration_ms,
                attempt + 1,
            )
            return {
                "parsed_json": parsed,
                "model_name": request_kwargs.get("model"),
                "duration_ms": duration_ms,
            }
        except ServiceUnavailableException:
            raise
        except (AuthenticationError, PermissionDeniedError) as exc:
            current_app.logger.error(
                "Grok %s failed with auth/permission error (%s)",
                operation_label,
                type(exc).__name__,
            )
            raise ServiceUnavailableException(
                message="AI OCR provider authentication failed. Please check backend configuration.",
                code="GROK_AUTH_ERROR",
            ) from exc
        except (NotFoundError, BadRequestError) as exc:
            current_app.logger.warning(
                "Grok %s failed with non-retryable model/request error (%s)",
                operation_label,
                type(exc).__name__,
            )
            raise ServiceUnavailableException(
                message="Configured AI OCR model or request format was rejected by the provider.",
                code="GROK_INVALID_MODEL_OR_REQUEST",
            ) from exc
        except RateLimitError as exc:
            last_error_code = "GROK_RATE_LIMITED"
            current_app.logger.warning(
                "Grok %s rate limited (attempt=%s/%s)",
                operation_label,
                attempt + 1,
                max_retries + 1,
            )
            if attempt >= max_retries:
                raise TooManyRequestsException(
                    message="AI OCR service is currently rate limited. Please wait and retry.",
                    code="GROK_RATE_LIMITED",
                ) from exc
        except APITimeoutError as exc:
            last_error_code = "GROK_TIMEOUT"
            current_app.logger.warning(
                "Grok %s timed out (attempt=%s/%s)",
                operation_label,
                attempt + 1,
                max_retries + 1,
            )
            if attempt >= max_retries:
                raise ServiceUnavailableException(
                    message="AI OCR request timed out. Please retry.",
                    code="GROK_TIMEOUT",
                ) from exc
        except (APIConnectionError, APIStatusError, APIError) as exc:
            status_code = getattr(exc, "status_code", None)
            if status_code is not None and 400 <= int(status_code) < 500 and int(status_code) != 429:
                current_app.logger.warning(
                    "Grok %s failed with client status=%s", operation_label, status_code
                )
                raise ServiceUnavailableException(
                    message="AI OCR request could not be processed by the provider.",
                    code="GROK_PROVIDER_REJECTED",
                ) from exc
            last_error_code = "GROK_PROVIDER_ERROR"
            current_app.logger.warning(
                "Grok %s transient error (%s, attempt=%s/%s)",
                operation_label,
                type(exc).__name__,
                attempt + 1,
                max_retries + 1,
            )
            if attempt >= max_retries:
                raise ServiceUnavailableException(
                    message="AI OCR provider is temporarily unavailable. Please retry.",
                    code=last_error_code,
                ) from exc

        backoff_seconds = min(4.0, 0.5 * (2**attempt))
        time.sleep(backoff_seconds)

    raise ServiceUnavailableException(
        message="AI OCR provider is temporarily unavailable.",
        code=last_error_code,
    )


def analyze_document_images(
    pages: List[PreparedPageImage],
    *,
    system_prompt: str,
    user_prompt: str,
) -> Dict[str, Any]:
    """Send one or more preprocessed document page images to Grok Vision for JSON extraction."""
    if not pages:
        raise ServiceUnavailableException(
            message="No preprocessed document pages were available for extraction.",
            code="OCR_NO_PAGES",
        )

    settings = _get_grok_settings(require_vision=True)
    client = create_grok_client(
        settings["api_key"],
        settings["base_url"],
        settings["timeout_seconds"],
    )

    user_content: List[Dict[str, Any]] = [
        {"type": "text", "text": user_prompt},
    ]
    for page in pages:
        user_content.append(
            {
                "type": "image_url",
                "image_url": {
                    "url": page.data_url,
                    "detail": "high",
                },
            }
        )

    request_kwargs: Dict[str, Any] = {
        "model": settings["vision_model"],
        "temperature": 0.0,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
    }

    return _call_with_bounded_retry(
        client,
        request_kwargs,
        max_retries=settings["max_retries"],
        operation_label=f"vision_ocr(pages={len(pages)})",
    )


def generate_text_json(
    *,
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.2,
) -> Dict[str, Any]:
    """Reusable structured-JSON text completion method for future AI features."""
    settings = _get_grok_settings(require_vision=False)
    client = create_grok_client(
        settings["api_key"],
        settings["base_url"],
        settings["timeout_seconds"],
    )
    request_kwargs: Dict[str, Any] = {
        "model": settings["text_model"],
        "temperature": temperature,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    return _call_with_bounded_retry(
        client,
        request_kwargs,
        max_retries=settings["max_retries"],
        operation_label="text_json",
    )
