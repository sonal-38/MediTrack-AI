"""Reusable Groq API client built on the OpenAI-compatible Python SDK."""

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


def _get_groq_settings(
    *,
    require_vision: bool = True,
    use_chat_limits: bool = False,
) -> Dict[str, Any]:
    api_key = str(current_app.config.get("GROQ_API_KEY") or "").strip()
    base_url = str(
        current_app.config.get("GROQ_BASE_URL")
        or "https://api.groq.com/openai/v1"
    ).strip()
    vision_model = str(current_app.config.get("GROQ_VISION_MODEL") or "").strip()
    text_model = str(current_app.config.get("GROQ_TEXT_MODEL") or "").strip()
    timeout_key = (
        "CHAT_REQUEST_TIMEOUT_SECONDS"
        if use_chat_limits
        else "OCR_REQUEST_TIMEOUT_SECONDS"
    )
    retries_key = "CHAT_MAX_RETRIES" if use_chat_limits else "OCR_MAX_RETRIES"
    timeout_seconds = int(current_app.config.get(timeout_key) or 60)
    raw_retries = current_app.config.get(retries_key)
    max_retries = max(0, min(int(2 if raw_retries is None else raw_retries), 4))

    if not api_key:
        raise ServiceUnavailableException(
            message="Groq AI service is not configured (missing GROQ_API_KEY).",
            code="GROQ_NOT_CONFIGURED",
        )
    if require_vision and not vision_model:
        raise ServiceUnavailableException(
            message="Groq Vision model is not configured (missing GROQ_VISION_MODEL).",
            code="GROQ_VISION_MODEL_NOT_CONFIGURED",
        )
    if not require_vision and not (text_model or vision_model):
        raise ServiceUnavailableException(
            message="Groq text model is not configured (missing GROQ_TEXT_MODEL).",
            code="GROQ_TEXT_MODEL_NOT_CONFIGURED",
        )

    return {
        "api_key": api_key,
        "base_url": base_url,
        "vision_model": vision_model,
        "text_model": text_model or vision_model,
        "timeout_seconds": timeout_seconds,
        "max_retries": max_retries,
    }


def create_groq_client(
    api_key: str,
    base_url: str,
    timeout_seconds: int,
    max_retries: int = 2,
) -> OpenAI:
    """Instantiate an OpenAI-compatible client configured for Groq."""
    return OpenAI(
        api_key=api_key,
        base_url=base_url,
        timeout=float(timeout_seconds),
        max_retries=max_retries,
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


def _execute_groq_completion(
    client: OpenAI,
    request_kwargs: Dict[str, Any],
    *,
    operation_label: str,
) -> Dict[str, Any]:
    """Execute a Groq chat completion using the SDK's controlled retry policy."""
    started = time.monotonic()
    try:
        response = client.chat.completions.create(**request_kwargs)
        duration_ms = round((time.monotonic() - started) * 1000, 1)
        choices = getattr(response, "choices", None) or []
        if not choices or not getattr(choices[0], "message", None):
            raise ServiceUnavailableException(
                message="Groq AI returned an empty response.",
                code="OCR_EMPTY_RESPONSE",
            )
        content = choices[0].message.content or ""
        parsed = _parse_json_content(content)
        current_app.logger.info(
            "Groq %s succeeded in %sms",
            operation_label,
            duration_ms,
        )
        return {
            "parsed_json": parsed,
            "model_name": request_kwargs.get("model"),
            "duration_ms": duration_ms,
        }
    except ServiceUnavailableException:
        raise
    except AuthenticationError as exc:
        current_app.logger.error(
            "Groq %s failed with auth error (%s)",
            operation_label,
            type(exc).__name__,
        )
        raise ServiceUnavailableException(
            message="Groq API authentication failed. Please check backend GROQ_API_KEY configuration.",
            code="GROQ_AUTH_ERROR",
        ) from exc
    except PermissionDeniedError as exc:
        failed_model = request_kwargs.get("model") or "unknown"
        current_app.logger.error(
            "Groq %s failed with permission error (%s) model=%s",
            operation_label,
            type(exc).__name__,
            failed_model,
        )
        raise ServiceUnavailableException(
            message=f"Configured Groq model '{failed_model}' is blocked or not permitted on this Groq organization. Check GROQ_TEXT_MODEL or Groq Console limits.",
            code="GROQ_MODEL_PERMISSION_DENIED",
        ) from exc
    except (NotFoundError, BadRequestError) as exc:
        current_app.logger.warning(
            "Groq %s failed with non-retryable model/request error (%s)",
            operation_label,
            type(exc).__name__,
        )
        raise ServiceUnavailableException(
            message="Configured Groq model or request format was rejected by Groq API.",
            code="GROQ_INVALID_MODEL_OR_REQUEST",
        ) from exc
    except RateLimitError as exc:
        current_app.logger.warning("Groq %s rate limited", operation_label)
        raise TooManyRequestsException(
            message="Groq AI service is currently rate limited. Please wait and retry.",
            code="GROQ_RATE_LIMITED",
        ) from exc
    except APITimeoutError as exc:
        current_app.logger.warning("Groq %s timed out", operation_label)
        raise ServiceUnavailableException(
            message="Groq AI request timed out. Please retry.",
            code="GROQ_TIMEOUT",
        ) from exc
    except (APIConnectionError, APIStatusError, APIError) as exc:
        status_code = getattr(exc, "status_code", None)
        if status_code is not None and 400 <= int(status_code) < 500 and int(status_code) != 429:
            current_app.logger.warning(
                "Groq %s failed with client status=%s", operation_label, status_code
            )
            raise ServiceUnavailableException(
                message="Groq AI request could not be processed.",
                code="GROQ_PROVIDER_REJECTED",
            ) from exc
        current_app.logger.warning(
            "Groq %s provider error (%s)", operation_label, type(exc).__name__
        )
        raise ServiceUnavailableException(
            message="Groq AI service is temporarily unavailable. Please retry.",
            code="GROQ_PROVIDER_ERROR",
        ) from exc


def analyze_document_images(
    pages: List[PreparedPageImage],
    *,
    system_prompt: str,
    user_prompt: str,
) -> Dict[str, Any]:
    """Send one or more preprocessed document page images to Groq Vision for JSON extraction."""
    if not pages:
        raise ServiceUnavailableException(
            message="No preprocessed document pages were available for extraction.",
            code="OCR_NO_PAGES",
        )

    settings = _get_groq_settings(require_vision=True)
    client = create_groq_client(
        settings["api_key"],
        settings["base_url"],
        settings["timeout_seconds"],
        settings["max_retries"],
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

    return _execute_groq_completion(
        client,
        request_kwargs,
        operation_label=f"vision_ocr(pages={len(pages)})",
    )


def generate_text_json(
    *,
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.2,
    history_messages: Optional[List[Dict[str, str]]] = None,
    operation_label: str = "text_json",
    use_chat_limits: bool = False,
) -> Dict[str, Any]:
    """Reusable structured-JSON text completion method for Groq text/chat features."""
    settings = _get_groq_settings(
        require_vision=False,
        use_chat_limits=use_chat_limits,
    )
    client = create_groq_client(
        settings["api_key"],
        settings["base_url"],
        settings["timeout_seconds"],
        settings["max_retries"],
    )
    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
    if history_messages:
        for msg in history_messages:
            role = str(msg.get("role") or "").strip().lower()
            content = str(msg.get("content") or "").strip()
            if role in {"user", "assistant"} and content:
                messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": user_prompt})

    request_kwargs: Dict[str, Any] = {
        "model": settings["text_model"],
        "temperature": temperature,
        "response_format": {"type": "json_object"},
        "messages": messages,
    }
    return _execute_groq_completion(
        client,
        request_kwargs,
        operation_label=operation_label,
    )
