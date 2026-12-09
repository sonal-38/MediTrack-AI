"""Automated tests for reusable xAI Grok Vision service, retries, and error handling."""

from unittest.mock import MagicMock, patch

from openai import APITimeoutError, AuthenticationError, NotFoundError, RateLimitError
import pytest

from app import create_app
from app.middleware.error_handler import (
    ServiceUnavailableException,
    TooManyRequestsException,
)
from app.prompts.prescription_extraction import PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT
from app.services.grok_service import analyze_document_images
from app.services.image_processing_service import PreparedPageImage


def _sample_pages() -> list[PreparedPageImage]:
    return [
        PreparedPageImage(
            page_number=1,
            mime_type="image/jpeg",
            width=400,
            height=400,
            data_url="data:image/jpeg;base64,abc123",
        )
    ]


def test_missing_grok_key_and_model_fail_safely() -> None:
    app = create_app("testing")
    with app.app_context():
        app.config["XAI_API_KEY"] = ""
        with pytest.raises(ServiceUnavailableException) as exc_key:
            analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
        assert exc_key.value.code == "GROK_NOT_CONFIGURED"

        app.config["XAI_API_KEY"] = "test-key"
        app.config["XAI_VISION_MODEL"] = ""
        with pytest.raises(ServiceUnavailableException) as exc_model:
            analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
        assert exc_model.value.code == "GROK_VISION_MODEL_NOT_CONFIGURED"


def test_grok_timeout_rate_limit_auth_and_malformed_json_handling() -> None:
    app = create_app("testing")
    with app.app_context():
        app.config["XAI_API_KEY"] = "test-key"
        app.config["XAI_VISION_MODEL"] = "grok-vision-test"
        app.config["OCR_MAX_RETRIES"] = 1

        mock_client = MagicMock()
        with (
            patch("app.services.grok_service.create_grok_client", return_value=mock_client),
            patch("app.services.grok_service.time.sleep", return_value=None),
        ):
            # 1. Timeout retries once then raises GROK_TIMEOUT
            mock_client.chat.completions.create.side_effect = APITimeoutError(request=MagicMock())
            with pytest.raises(ServiceUnavailableException) as exc_to:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_to.value.code == "GROK_TIMEOUT"
            assert mock_client.chat.completions.create.call_count == 2

            # 2. RateLimitError retries once then raises 429 TooManyRequestsException
            mock_client.chat.completions.create.reset_mock()
            mock_client.chat.completions.create.side_effect = RateLimitError(
                message="rate limit", response=MagicMock(status_code=429), body=None
            )
            with pytest.raises(TooManyRequestsException) as exc_rl:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_rl.value.code == "GROK_RATE_LIMITED"
            assert mock_client.chat.completions.create.call_count == 2

            # 3. Invalid model (NotFoundError) does NOT retry
            mock_client.chat.completions.create.reset_mock()
            mock_client.chat.completions.create.side_effect = NotFoundError(
                message="model not found", response=MagicMock(status_code=404), body=None
            )
            with pytest.raises(ServiceUnavailableException) as exc_nf:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_nf.value.code == "GROK_INVALID_MODEL_OR_REQUEST"
            assert mock_client.chat.completions.create.call_count == 1

            # 4. Invalid API key does NOT retry
            mock_client.chat.completions.create.reset_mock()
            mock_client.chat.completions.create.side_effect = AuthenticationError(
                message="bad key", response=MagicMock(status_code=401), body=None
            )
            with pytest.raises(ServiceUnavailableException) as exc_auth:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_auth.value.code == "GROK_AUTH_ERROR"
            assert mock_client.chat.completions.create.call_count == 1

            # 5. Malformed JSON response raises OCR_MALFORMED_RESPONSE
            mock_client.chat.completions.create.reset_mock()
            mock_client.chat.completions.create.side_effect = None
            bad_choice = MagicMock()
            bad_choice.message.content = "NOT VALID JSON {"
            mock_client.chat.completions.create.return_value = MagicMock(choices=[bad_choice])
            with pytest.raises(ServiceUnavailableException) as exc_json:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_json.value.code == "OCR_MALFORMED_RESPONSE"


def test_prompt_contains_anti_injection_and_safety_guardrails() -> None:
    assert "UNTRUSTED DATA" in PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT
    assert "NEVER infer dosage or frequency from medicine strength" in PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT
    assert "NEVER infer treatment duration from purchased quantity" in PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT
