"""End-to-end orchestration for MedAware conversational AI & symptom monitoring."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from flask import current_app

from app.middleware.error_handler import BadRequestException, NotFoundException
from app.repositories.conversation_repository import (
    create_message,
    get_conversation_by_id,
    get_message_by_client_id,
    get_message_by_id,
    get_messages,
    update_conversation,
)
from app.services.chat_response_service import generate_grounded_assistant_response
from app.services.conversation_service import (
    generate_conversation_title,
    get_bounded_chat_history,
    validate_conversation_uuid,
)
from app.services.medication_context_service import get_user_medication_context
from app.services.side_effect_service import (
    build_medication_association_cards,
    match_user_symptoms_with_medicines,
)
from app.services.symptom_extraction_service import (
    extract_symptoms_and_intent,
    get_reportable_present_symptoms,
)
from app.services.symptom_safety_service import (
    assess_initial_message_safety,
    assess_structured_symptom_safety,
)
from app.services.symptom_service import persist_chat_symptom_drafts_and_updates


def _validate_message_uuid(message_id: str) -> str:
    try:
        return str(UUID(str(message_id).strip()))
    except (TypeError, ValueError) as exc:
        raise BadRequestException(
            message="Invalid message_id UUID format",
            code="VALIDATION_ERROR",
        ) from exc


def _build_orchestration_response(
    *,
    conversation_id: str,
    user_msg: Dict[str, Any],
    assistant_msg: Dict[str, Any],
    detected_symptoms: List[Dict[str, Any]],
    medication_associations: List[Dict[str, Any]],
    follow_up_questions: List[str],
    safety_assessment: Dict[str, Any],
    intent: str,
    unresolved_medicines: Optional[List[Dict[str, Any]]] = None,
    unmatched_symptoms: Optional[List[str]] = None,
) -> Dict[str, Any]:
    return {
        "conversation_id": conversation_id,
        "intent": intent,
        "user_message": user_msg,
        "assistant_message": assistant_msg,
        "detected_symptoms": detected_symptoms,
        "medication_associations": medication_associations,
        "follow_up_questions": follow_up_questions,
        "safety_assessment": safety_assessment,
        "unresolved_medicines": unresolved_medicines or [],
        "unmatched_symptoms": unmatched_symptoms or [],
    }


def process_chat_message(
    user_context: Dict[str, Any],
    *,
    conversation_id: str,
    message_text: str,
    client_message_id: Optional[str] = None,
    ai_consent: bool = True,
) -> Dict[str, Any]:
    """Run the full 14-step conversational symptom monitoring pipeline."""
    valid_conv_id = validate_conversation_uuid(conversation_id)
    conv = get_conversation_by_id(user_context, valid_conv_id)
    if not conv:
        raise NotFoundException("Conversation not found")

    max_len = int(current_app.config.get("CHAT_MAX_MESSAGE_LENGTH") or 4000)
    cleaned_text = str(message_text or "").strip()
    if not cleaned_text:
        raise BadRequestException(message="Message cannot be empty", code="VALIDATION_ERROR")
    if len(cleaned_text) > max_len:
        raise BadRequestException(
            message=f"Message exceeds maximum allowed length of {max_len} characters",
            code="VALIDATION_ERROR",
        )

    if not ai_consent:
        raise BadRequestException(
            message="Explicit user consent is required before sending health context to Groq AI.",
            code="AI_CONSENT_REQUIRED",
        )

    # Idempotency: return existing processed response if client_message_id was already handled
    if client_message_id:
        existing_user_msg = get_message_by_client_id(
            user_context, valid_conv_id, client_message_id
        )
        if existing_user_msg:
            msgs, _ = get_messages(user_context, valid_conv_id, page=1, limit=50)
            following_assistant = next(
                (
                    m
                    for m in msgs
                    if m.get("role") == "assistant"
                    and str(m.get("created_at") or "") >= str(existing_user_msg.get("created_at") or "")
                    and m.get("id") != existing_user_msg.get("id")
                ),
                None,
            )
            if following_assistant:
                sdata = following_assistant.get("structured_data") or {}
                return _build_orchestration_response(
                    conversation_id=valid_conv_id,
                    user_msg=existing_user_msg,
                    assistant_msg=following_assistant,
                    detected_symptoms=sdata.get("detected_symptoms", []),
                    medication_associations=sdata.get("medication_associations", []),
                    follow_up_questions=sdata.get("follow_up_questions", []),
                    safety_assessment=sdata.get("safety_assessment", {}),
                    intent=sdata.get("intent", "general_question"),
                    unresolved_medicines=sdata.get("unresolved_medicines", []),
                    unmatched_symptoms=sdata.get("unmatched_symptoms", []),
                )
            # Previous attempt saved user message but failed before assistant reply -> continue!
            user_msg = existing_user_msg
        else:
            user_msg = create_message(
                user_context,
                valid_conv_id,
                {
                    "role": "user",
                    "content": cleaned_text,
                    "message_type": "text",
                    "processing_status": "completed",
                    "client_message_id": client_message_id,
                },
            )
    else:
        user_msg = create_message(
            user_context,
            valid_conv_id,
            {
                "role": "user",
                "content": cleaned_text,
                "message_type": "text",
                "processing_status": "completed",
            },
        )

    return _run_pipeline_for_user_message(
        user_context,
        conv=conv,
        user_msg=user_msg,
    )


def retry_chat_message(
    user_context: Dict[str, Any],
    *,
    message_id: str,
) -> Dict[str, Any]:
    """Retry assistant processing for an existing user message without duplicating it."""
    valid_msg_id = _validate_message_uuid(message_id)
    user_msg = get_message_by_id(user_context, valid_msg_id)
    if not user_msg or user_msg.get("role") != "user":
        raise NotFoundException("User message not found")

    conv = get_conversation_by_id(user_context, str(user_msg["conversation_id"]))
    if not conv:
        raise NotFoundException("Conversation not found")

    return _run_pipeline_for_user_message(
        user_context,
        conv=conv,
        user_msg=user_msg,
    )


def _run_pipeline_for_user_message(
    user_context: Dict[str, Any],
    *,
    conv: Dict[str, Any],
    user_msg: Dict[str, Any],
) -> Dict[str, Any]:
    valid_conv_id = str(conv["id"])
    cleaned_text = str(user_msg["content"])

    # Auto-generate short title from the first user message
    if not conv.get("title") or conv.get("title") == "New Conversation":
        update_conversation(
            user_context,
            valid_conv_id,
            {
                "title": generate_conversation_title(cleaned_text),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )

    # Step 5: Fast pre-LLM safety check — never delay emergency guidance for SIDER/LLM
    initial_safety = assess_initial_message_safety(cleaned_text)
    if initial_safety["is_emergency"]:
        structured_payload = {
            "intent": "report_symptoms",
            "detected_symptoms": [],
            "medication_associations": [],
            "follow_up_questions": [],
            "safety_assessment": initial_safety,
            "unresolved_medicines": [],
            "unmatched_symptoms": [],
        }
        assistant_msg = create_message(
            user_context,
            valid_conv_id,
            {
                "role": "assistant",
                "content": initial_safety["guidance_message"],
                "message_type": "safety_guidance",
                "structured_data": structured_payload,
                "processing_status": "completed",
            },
        )
        return _build_orchestration_response(
            conversation_id=valid_conv_id,
            user_msg=user_msg,
            assistant_msg=assistant_msg,
            detected_symptoms=[],
            medication_associations=[],
            follow_up_questions=[],
            safety_assessment=initial_safety,
            intent="report_symptoms",
        )

    # Step 6: Bounded recent conversation context
    recent_history = get_bounded_chat_history(user_context, valid_conv_id)
    if recent_history and recent_history[-1].get("content") == cleaned_text:
        recent_history = recent_history[:-1]

    # Step 7: Groq structured symptom extraction & intent classification
    extraction = extract_symptoms_and_intent(
        cleaned_text,
        recent_history=recent_history,
    )
    intent = extraction.get("intent", "general_question")

    # Step 8: Structured safety assessment
    safety_assessment = assess_structured_symptom_safety(cleaned_text, extraction)

    # Step 9: Medication context (skip for greetings or unrelated questions)
    medication_context: Dict[str, Any] = {
        "active_medicines": [],
        "unresolved_medicines": [],
        "recent_7_day_dose_counts": {},
    }
    needs_med_context = intent in {
        "report_symptoms",
        "update_symptoms",
        "symptom_resolution",
        "medication_question",
        "side_effect_question",
        "adherence_question",
        "clarification",
    }
    if needs_med_context:
        medication_context = get_user_medication_context(
            user_context,
            include_archived=False,
            include_schedules_and_doses=intent in {"medication_question", "adherence_question"},
        )

    # Step 10: Query SIDER side-effect matching when applicable
    reportable_present = get_reportable_present_symptoms(extraction)
    sider_symptoms_to_query = [s["symptom_name"] for s in reportable_present]
    if intent == "side_effect_question" and not sider_symptoms_to_query:
        sider_symptoms_to_query = [
            s["symptom_name"]
            for s in extraction.get("symptoms", [])
            if s.get("symptom_name")
        ]

    sider_result: Optional[Dict[str, Any]] = None
    sider_unavailable = False
    medication_associations: List[Dict[str, Any]] = []

    if sider_symptoms_to_query:
        try:
            sider_result = match_user_symptoms_with_medicines(
                user_context, sider_symptoms_to_query
            )
            medication_associations = build_medication_association_cards(sider_result)
        except Exception:
            sider_unavailable = True
            sider_result = None

    # Step 11: Create/update draft symptom records ONLY for actual self-reported/updated symptoms
    detected_symptoms: List[Dict[str, Any]] = []
    ambiguous_follow_ups: List[str] = []
    if intent in {"report_symptoms", "update_symptoms", "symptom_resolution"} or reportable_present:
        draft_outcome = persist_chat_symptom_drafts_and_updates(
            user_context,
            conversation_id=valid_conv_id,
            source_message_id=str(user_msg["id"]),
            intent=intent,
            extracted_symptoms=extraction.get("symptoms", []),
            sider_result=sider_result,
        )
        detected_symptoms = draft_outcome["created_or_updated"]
        ambiguous_follow_ups = draft_outcome["ambiguous_follow_ups"]

    # Step 12: Generate evidence-grounded Groq assistant response
    if ambiguous_follow_ups and not extraction.get("follow_up_required"):
        extraction["follow_up_required"] = True
        extraction.setdefault("missing_information", []).append(
            f"Clarify which episode of {', '.join(ambiguous_follow_ups)} you are updating"
        )

    grounded = generate_grounded_assistant_response(
        user_message=cleaned_text,
        recent_history=recent_history,
        extraction=extraction,
        medication_context=medication_context,
        sider_matches=sider_result,
        safety_assessment=safety_assessment,
        sider_unavailable=sider_unavailable,
    )

    follow_up_questions = grounded.get("follow_up_questions") or []
    message_type = "text"
    if safety_assessment.get("is_emergency"):
        message_type = "safety_guidance"
    elif medication_associations:
        message_type = "medication_association"
    elif detected_symptoms:
        message_type = "symptom_extraction"
    elif follow_up_questions:
        message_type = "follow_up"

    unresolved_medicines = (
        sider_result.get("unresolved_medicines", [])
        if sider_result
        else medication_context.get("unresolved_medicines", [])
    )
    unmatched_symptoms = sider_result.get("unmatched_symptoms", []) if sider_result else []

    structured_payload = {
        "intent": intent,
        "detected_symptoms": detected_symptoms,
        "medication_associations": medication_associations,
        "follow_up_questions": follow_up_questions,
        "safety_assessment": safety_assessment,
        "unresolved_medicines": unresolved_medicines,
        "unmatched_symptoms": unmatched_symptoms,
    }

    # Step 13: Persist assistant message and update conversation timestamp
    assistant_msg = create_message(
        user_context,
        valid_conv_id,
        {
            "role": "assistant",
            "content": grounded["assistant_reply"],
            "message_type": message_type,
            "structured_data": structured_payload,
            "processing_status": "completed",
        },
    )
    update_conversation(
        user_context,
        valid_conv_id,
        {"updated_at": datetime.now(timezone.utc).isoformat()},
    )

    return _build_orchestration_response(
        conversation_id=valid_conv_id,
        user_msg=user_msg,
        assistant_msg=assistant_msg,
        detected_symptoms=detected_symptoms,
        medication_associations=medication_associations,
        follow_up_questions=follow_up_questions,
        safety_assessment=safety_assessment,
        intent=intent,
        unresolved_medicines=unresolved_medicines,
        unmatched_symptoms=unmatched_symptoms,
    )
