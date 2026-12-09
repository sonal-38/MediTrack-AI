"""Public Twilio WhatsApp webhook endpoints authenticated via X-Twilio-Signature."""

from xml.sax.saxutils import escape

from flask import Blueprint, Response, current_app, request

from app.middleware.error_handler import ForbiddenException
from app.services.twilio_service import validate_twilio_webhook_signature
from app.services.whatsapp_reply_service import (
    process_incoming_whatsapp_message,
    process_whatsapp_delivery_status,
)
from app.utils.responses import JsonResult, ok_response

webhooks_bp = Blueprint("webhooks", __name__, url_prefix="/api/v1/webhooks")


def _verify_twilio_request(expected_path_suffix: str) -> None:
    signature = request.headers.get("X-Twilio-Signature", "")
    params = request.form.to_dict(flat=True)
    configured_base = str(current_app.config.get("TWILIO_WEBHOOK_URL") or "").strip()

    candidate_urls = []
    if configured_base:
        base_clean = configured_base.rstrip("/")
        if base_clean.endswith(expected_path_suffix):
            candidate_urls.append(base_clean)
        elif expected_path_suffix == "/whatsapp":
            candidate_urls.append(base_clean)
        else:
            candidate_urls.append(f"{base_clean}/status")

    forwarded_proto = (request.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip()
    forwarded_host = (request.headers.get("X-Forwarded-Host") or request.host or "").split(",")[0].strip()
    if forwarded_proto and forwarded_host:
        candidate_urls.append(f"{forwarded_proto}://{forwarded_host}{request.full_path.rstrip('?')}")
    candidate_urls.append(request.url)

    for url in candidate_urls:
        if validate_twilio_webhook_signature(url, params, signature):
            return

    raise ForbiddenException(
        message="Invalid Twilio webhook signature",
        code="INVALID_TWILIO_SIGNATURE",
    )


def _twiml_response(message_text: str) -> Response:
    if message_text:
        xml = (
            '<?xml version="1.0" encoding="UTF-8"?>'
            f"<Response><Message>{escape(message_text)}</Message></Response>"
        )
    else:
        xml = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>'
    return Response(xml, status=200, mimetype="application/xml")


@webhooks_bp.post("/whatsapp")
def incoming_whatsapp_webhook() -> Response:
    """Receive incoming WhatsApp replies from Twilio
    ---
    tags:
      - Notifications
    summary: Twilio incoming WhatsApp webhook (authenticated via X-Twilio-Signature, no Bearer JWT)
    consumes:
      - application/x-www-form-urlencoded
    produces:
      - application/xml
    parameters:
      - in: header
        name: X-Twilio-Signature
        required: true
        type: string
      - in: formData
        name: From
        required: true
        type: string
      - in: formData
        name: Body
        required: true
        type: string
      - in: formData
        name: MessageSid
        required: true
        type: string
    responses:
      200:
        description: TwiML confirmation response
      403:
        description: Invalid Twilio signature
    """
    _verify_twilio_request("/whatsapp")

    from_raw = request.form.get("From", "")
    body_raw = request.form.get("Body", "")
    message_sid = request.form.get("MessageSid", "").strip()

    if not message_sid:
        return _twiml_response("")

    result = process_incoming_whatsapp_message(
        from_raw=from_raw,
        body_raw=body_raw,
        message_sid=message_sid,
    )
    return _twiml_response(result.get("reply_text", ""))


@webhooks_bp.post("/whatsapp/status")
def whatsapp_delivery_status_webhook() -> JsonResult:
    """Receive Twilio WhatsApp delivery status callbacks
    ---
    tags:
      - Notifications
    summary: Twilio delivery status callback (authenticated via X-Twilio-Signature)
    consumes:
      - application/x-www-form-urlencoded
    parameters:
      - in: header
        name: X-Twilio-Signature
        required: true
        type: string
      - in: formData
        name: MessageSid
        required: true
        type: string
      - in: formData
        name: MessageStatus
        required: true
        type: string
    responses:
      200:
        description: Delivery status recorded
      403:
        description: Invalid Twilio signature
    """
    _verify_twilio_request("/whatsapp/status")
    message_sid = request.form.get("MessageSid", "").strip()
    message_status = request.form.get("MessageStatus", "").strip()
    error_code = request.form.get("ErrorCode")
    result = process_whatsapp_delivery_status(
        message_sid=message_sid,
        message_status=message_status,
        error_code=error_code,
    )
    return ok_response(data=result, message="Delivery status processed")
