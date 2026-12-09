import { apiClient } from "../lib/apiClient";

function formatTimestampLabel(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function mapApiMessageToUi(msg) {
  if (!msg) return null;
  const sdata = msg.structured_data || {};
  const detected = Array.isArray(sdata.detected_symptoms)
    ? sdata.detected_symptoms
    : [];
  const associations = Array.isArray(sdata.medication_associations)
    ? sdata.medication_associations
    : [];
  const followUpQuestions = Array.isArray(sdata.follow_up_questions)
    ? sdata.follow_up_questions
    : [];

  const extractedDraft =
    detected.length > 0
      ? {
          id: `draft-${msg.id}`,
          sourceMessageId: msg.id,
          status:
            detected.every((d) => d.confirmation_status === "confirmed")
              ? "confirmed"
              : detected.every((d) => d.confirmation_status === "discarded")
                ? "discarded"
                : "draft",
          symptoms: detected.map((d) => ({
            id: d.id,
            name: d.symptom_name,
            severity: d.severity || "unknown",
            onset: d.onset_description || d.onset || null,
            duration: d.duration_description || d.duration || null,
            confirmationStatus: d.confirmation_status || "draft",
            resolutionStatus: d.resolution_status || "ongoing",
          })),
        }
      : null;

  return {
    id: msg.id,
    conversationId: msg.conversation_id,
    role: msg.role,
    content: msg.content,
    messageType: msg.message_type || "text",
    timestamp: msg.created_at,
    timestampLabel: formatTimestampLabel(msg.created_at),
    status: msg.processing_status === "failed" ? "error" : "sent",
    extractedDraft,
    associations: associations.map((a) => ({
      medicineId: a.medicine_id,
      medicineName: a.medicine_name,
      strength: a.strength || "",
      genericName: a.catalog_drug_name || "",
      sideEffect: a.side_effect,
      matchingSymptoms: [a.side_effect],
      frequency: a.frequency || "Frequency unknown",
      frequencyAvailable: Boolean(a.frequency_available),
      frequencyEvidence: a.frequency_evidence || [],
      dataSource: `${a.source || "SIDER"} ${a.dataset_version || "4.1"}`,
      associationStatus:
        a.association_status || "Possible documented association",
    })),
    followUpQuestions,
    safetyAssessment: sdata.safety_assessment || null,
    unresolvedMedicines: sdata.unresolved_medicines || [],
    unmatchedSymptoms: sdata.unmatched_symptoms || [],
  };
}

function mapApiConversationToUi(conv) {
  if (!conv) return null;
  return {
    id: conv.id,
    title: conv.title || "New Conversation",
    status: conv.status || "active",
    createdAt: conv.created_at,
    updatedAt: conv.updated_at,
    messages: Array.isArray(conv.messages)
      ? conv.messages.map(mapApiMessageToUi).filter(Boolean)
      : [],
  };
}

export async function getConversations({
  status = "active",
  search = "",
  page = 1,
  limit = 30,
} = {}) {
  const params = { page, limit };
  if (status) params.status = status;
  if (search && search.trim()) params.search = search.trim();
  const resp = await apiClient.get("/api/v1/chat/conversations", { params });
  const items = resp.data?.data?.items || [];
  return items.map(mapApiConversationToUi);
}

export async function getConversationById(id) {
  const resp = await apiClient.get(`/api/v1/chat/conversations/${id}`);
  const conv = resp.data?.data?.conversation;
  return mapApiConversationToUi(conv);
}

export async function createConversation(title = "New Conversation") {
  const resp = await apiClient.post("/api/v1/chat/conversations", { title });
  const conv = resp.data?.data?.conversation;
  return mapApiConversationToUi(conv);
}

export async function renameConversation(id, title) {
  const resp = await apiClient.patch(`/api/v1/chat/conversations/${id}`, {
    title,
  });
  return mapApiConversationToUi(resp.data?.data?.conversation);
}

export async function archiveConversation(id) {
  const resp = await apiClient.patch(
    `/api/v1/chat/conversations/${id}/archive`
  );
  return mapApiConversationToUi(resp.data?.data?.conversation);
}

export async function restoreConversation(id) {
  const resp = await apiClient.patch(
    `/api/v1/chat/conversations/${id}/restore`
  );
  return mapApiConversationToUi(resp.data?.data?.conversation);
}

export async function deleteConversation(id) {
  const resp = await apiClient.delete(`/api/v1/chat/conversations/${id}`);
  return resp.data?.data || { id, deleted: true };
}

export async function sendMessage(
  conversationId,
  text,
  _contextData = {},
  { signal, clientMessageId, aiConsent = true } = {}
) {
  const idempotencyKey =
    clientMessageId ||
    (typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const resp = await apiClient.post(
    `/api/v1/chat/conversations/${conversationId}/messages`,
    {
      message: text,
      client_message_id: idempotencyKey,
      ai_consent: aiConsent,
    },
    { signal, timeout: 65000 }
  );
  const data = resp.data?.data || {};
  return {
    conversationId: data.conversation_id || conversationId,
    intent: data.intent,
    userMessage: mapApiMessageToUi(data.user_message),
    assistantMessage: mapApiMessageToUi(data.assistant_message),
    detectedSymptoms: data.detected_symptoms || [],
    medicationAssociations: data.medication_associations || [],
    followUpQuestions: data.follow_up_questions || [],
    safetyAssessment: data.safety_assessment || null,
    aborted: false,
  };
}

export async function retryMessage(messageId) {
  const resp = await apiClient.post(`/api/v1/chat/messages/${messageId}/retry`, {}, {
    timeout: 65000,
  });
  const data = resp.data?.data || {};
  return {
    conversationId: data.conversation_id,
    userMessage: mapApiMessageToUi(data.user_message),
    assistantMessage: mapApiMessageToUi(data.assistant_message),
    detectedSymptoms: data.detected_symptoms || [],
    medicationAssociations: data.medication_associations || [],
    followUpQuestions: data.follow_up_questions || [],
    safetyAssessment: data.safety_assessment || null,
  };
}

export async function updateConversationMessageMetadata() {
  // Persisted symptom confirmation/discard is handled directly via /api/v1/symptoms/:id endpoints.
  return true;
}
