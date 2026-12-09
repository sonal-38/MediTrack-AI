"""Automated tests for reusable Groq Vision/Text API client and error handling."""

from unittest.mock import MagicMock, patch

from openai import APITimeoutError, AuthenticationError, NotFoundError, RateLimitError
import pytest

from app import create_app
from app.middleware.error_handler import (
    ServiceUnavailableException,
    TooManyRequestsException,
)
from app.prompts.prescription_extraction import PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT
from app.services.groq_service import analyze_document_images, generate_text_json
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


def test_missing_groq_key_and_model_fail_safely() -> None:
    app = create_app("testing")
    with app.app_context():
        app.config["GROQ_API_KEY"] = ""
        with pytest.raises(ServiceUnavailableException) as exc_key:
            analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
        assert exc_key.value.code == "GROQ_NOT_CONFIGURED"

        app.config["GROQ_API_KEY"] = "test-key"
        app.config["GROQ_VISION_MODEL"] = ""
        with pytest.raises(ServiceUnavailableException) as exc_model:
            analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
        assert exc_model.value.code == "GROQ_VISION_MODEL_NOT_CONFIGURED"


def test_groq_timeout_rate_limit_auth_model_and_malformed_json_without_duplicate_retries() -> None:
    app = create_app("testing")
    with app.app_context():
        app.config["GROQ_API_KEY"] = "gsk_test_key"
        app.config["GROQ_VISION_MODEL"] = "qwen/qwen3.8-27b"
        app.config["GROQ_TEXT_MODEL"] = "openai/gpt-oss-20b"
        app.config["OCR_MAX_RETRIES"] = 2

        mock_client = MagicMock()
        with patch(
            "app.services.groq_service.create_groq_client",
            return_value=mock_client,
        ) as mock_factory:
            # 1. Timeout maps to GROQ_TIMEOUT with single SDK call (SDK handles retries internally)
            mock_client.chat.completions.create.side_effect = APITimeoutError(request=MagicMock())
            with pytest.raises(ServiceUnavailableException) as exc_to:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_to.value.code == "GROQ_TIMEOUT"
            assert mock_client.chat.completions.create.call_count == 1
            mock_factory.assert_called_with(
                "gsk_test_key", "https://api.groq.com/openai/v1", 60, 2
            )

            # 2. RateLimitError maps to 429 GROQ_RATE_LIMITED
            mock_client.chat.completions.create.reset_mock()
            mock_client.chat.completions.create.side_effect = RateLimitError(
                message="rate limit", response=MagicMock(status_code=429), body=None
            )
            with pytest.raises(TooManyRequestsException) as exc_rl:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_rl.value.code == "GROQ_RATE_LIMITED"

            # 3. Invalid model (NotFoundError) maps to GROQ_INVALID_MODEL_OR_REQUEST
            mock_client.chat.completions.create.reset_mock()
            mock_client.chat.completions.create.side_effect = NotFoundError(
                message="model not found", response=MagicMock(status_code=404), body=None
            )
            with pytest.raises(ServiceUnavailableException) as exc_nf:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_nf.value.code == "GROQ_INVALID_MODEL_OR_REQUEST"

            # 4. Invalid API key maps to GROQ_AUTH_ERROR
            mock_client.chat.completions.create.reset_mock()
            mock_client.chat.completions.create.side_effect = AuthenticationError(
                message="bad key", response=MagicMock(status_code=401), body=None
            )
            with pytest.raises(ServiceUnavailableException) as exc_auth:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_auth.value.code == "GROQ_AUTH_ERROR"

            # 5. Malformed JSON response raises OCR_MALFORMED_RESPONSE
            mock_client.chat.completions.create.reset_mock()
            mock_client.chat.completions.create.side_effect = None
            bad_choice = MagicMock()
            bad_choice.message.content = "NOT VALID JSON {"
            mock_client.chat.completions.create.return_value = MagicMock(choices=[bad_choice])
            with pytest.raises(ServiceUnavailableException) as exc_json:
                analyze_document_images(_sample_pages(), system_prompt="s", user_prompt="u")
            assert exc_json.value.code == "OCR_MALFORMED_RESPONSE"

            # 6. Reusable text completion uses GROQ_TEXT_MODEL
            ok_choice = MagicMock()
            ok_choice.message.content = '{"answer": "ok"}'
            mock_client.chat.completions.create.return_value = MagicMock(choices=[ok_choice])
            res = generate_text_json(system_prompt="s", user_prompt="u")
            assert res["parsed_json"] == {"answer": "ok"}
            assert res["model_name"] == "openai/gpt-oss-20b"


def test_prompt_contains_anti_injection_and_safety_guardrails() -> None:
    assert "UNTRUSTED DATA" in PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT
    assert "NEVER infer dosage or frequency from medicine strength" in PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT
    assert "NEVER infer treatment duration from purchased quantity" in PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT
