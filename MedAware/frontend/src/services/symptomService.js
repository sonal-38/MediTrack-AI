import { apiClient } from "../lib/apiClient";
import { formatIsoShortDate } from "../utils/dateUtils.js";

const SEVERITY_DISPLAY_MAP = {
  mild: "Mild",
  moderate: "Moderate",
  severe: "Severe",
  unknown: "Not specified",
  Mild: "Mild",
  Moderate: "Moderate",
  Severe: "Severe",
  "Not specified": "Not specified",
};

function formatTimeLabel(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const datePart = formatIsoShortDate(isoString.slice(0, 10));
  const timePart = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  return `${datePart}, ${timePart}`;
}

export function mapApiSymptomToUi(record) {
  if (!record) return null;
  const reportedAt = record.reported_at || record.created_at || "";
  const reportedDate = reportedAt ? String(reportedAt).slice(0, 10) : "";
  const rawSeverity = record.severity || "unknown";
  const severity = SEVERITY_DISPLAY_MAP[rawSeverity] || "Not specified";
  const associations = Array.isArray(record.associations)
    ? record.associations.map((a) => ({
        id: a.id,
        medicineId: a.medicine_id,
        medicineName: a.medicine_name_snapshot || "Unknown medicine",
        drugCatalogId: a.drug_catalog_id || null,
        matchingSymptoms: [a.matched_symptom || record.symptom_name],
        frequencyEvidence: Array.isArray(a.frequency_evidence_snapshot)
          ? a.frequency_evidence_snapshot
          : [],
        dataSource: `${a.dataset_source || a.association_source || "SIDER"} ${
          a.dataset_version || a.source_version || "4.1"
        }`,
      }))
    : [];

  return {
    id: record.id,
    conversationId: record.conversation_id || null,
    sourceMessageId: record.source_message_id || null,
    symptomName: record.symptom_name || "",
    normalizedSymptomName: record.normalized_symptom_name || "",
    originalDescription: record.original_description || "",
    aiSummary: record.summary || "",
    reportedAt,
    reportedDate,
    reportedLabel: formatTimeLabel(reportedAt),
    onset: record.onset_description || record.onset || null,
    duration: record.duration_description || record.duration || null,
    severity,
    rawSeverity,
    associatedMedicineIds: associations
      .map((a) => a.medicineId)
      .filter(Boolean),
    associations,
    updates: Array.isArray(record.updates) ? record.updates : [],
    confirmationStatus: record.confirmation_status || "draft",
    resolutionStatus: record.resolution_status || "ongoing",
    resolvedAt: record.resolved_at || null,
    notes: record.notes || "",
    createdAt: record.created_at || "",
    updatedAt: record.updated_at || "",
  };
}

export async function getSymptoms(filters = {}) {
  const params = {
    page: filters.page || 1,
    limit: filters.limit || 100,
  };
  if (filters.startDate) params.start_date = filters.startDate;
  if (filters.endDate) params.end_date = filters.endDate;
  if (filters.search) params.search = filters.search;
  if (filters.severity && filters.severity !== "all") {
    params.severity = filters.severity.toLowerCase();
  }
  if (filters.confirmationStatus && filters.confirmationStatus !== "all") {
    params.confirmation_status = filters.confirmationStatus;
  }
  if (filters.resolutionStatus && filters.resolutionStatus !== "all") {
    params.resolution_status = filters.resolutionStatus;
  }
  if (filters.medicineId && filters.medicineId !== "all") {
    params.medicine_id = filters.medicineId;
  }

  const resp = await apiClient.get("/api/v1/symptoms", { params });
  const items = resp.data?.data?.items || [];
  return items.map(mapApiSymptomToUi);
}

export async function getSymptomSummary() {
  const resp = await apiClient.get("/api/v1/symptoms/summary");
  return resp.data?.data || {
    confirmed_total: 0,
    ongoing_count: 0,
    resolved_count: 0,
    draft_count: 0,
  };
}

export async function getSymptomById(id) {
  const resp = await apiClient.get(`/api/v1/symptoms/${id}`);
  return mapApiSymptomToUi(resp.data?.data?.symptom);
}

export async function addManualSymptomRecord(payload = {}) {
  const resp = await apiClient.post("/api/v1/symptoms", {
    symptom_name: payload.symptomName || payload.symptom_name,
    original_description:
      payload.originalDescription || payload.description || null,
    severity: (payload.severity || "unknown").toLowerCase(),
    onset_description: payload.onset || payload.onset_description || null,
    duration_description: payload.duration || payload.duration_description || null,
    resolution_status: payload.resolutionStatus || "ongoing",
    confirmation_status: payload.confirmationStatus || "confirmed",
    notes: payload.notes || null,
  });
  return mapApiSymptomToUi(resp.data?.data?.symptom);
}

export async function updateSymptomRecord(id, updates = {}) {
  const payload = {};
  if (updates.symptomName !== undefined) payload.symptom_name = updates.symptomName;
  if (updates.severity !== undefined) {
    payload.severity = updates.severity
      ? String(updates.severity).toLowerCase()
      : "unknown";
  }
  if (updates.onset !== undefined) payload.onset_description = updates.onset;
  if (updates.duration !== undefined) payload.duration_description = updates.duration;
  if (updates.resolutionStatus !== undefined) {
    payload.resolution_status = updates.resolutionStatus;
  }
  if (updates.notes !== undefined) payload.notes = updates.notes;

  const resp = await apiClient.patch(`/api/v1/symptoms/${id}`, payload);
  return mapApiSymptomToUi(resp.data?.data?.symptom);
}

export async function confirmSymptomRecord(id) {
  const resp = await apiClient.patch(`/api/v1/symptoms/${id}/confirm`);
  return mapApiSymptomToUi(resp.data?.data?.symptom);
}

export async function discardSymptomRecord(id) {
  const resp = await apiClient.patch(`/api/v1/symptoms/${id}/discard`);
  return mapApiSymptomToUi(resp.data?.data?.symptom);
}

export async function markSymptomResolved(id, resolutionStatus = "resolved", notes = null) {
  const resp = await apiClient.patch(`/api/v1/symptoms/${id}/resolve`, {
    resolution_status: resolutionStatus,
    notes,
  });
  return mapApiSymptomToUi(resp.data?.data?.symptom);
}

export async function markSymptomOngoing(id) {
  return markSymptomResolved(id, "ongoing", null);
}

export async function removeSymptomRecord(id) {
  return discardSymptomRecord(id);
}

// Compatibility helpers for AssistantPage draft actions
export async function confirmSymptomDraftGroup(symptomIds = []) {
  const ids = Array.isArray(symptomIds) ? symptomIds : [symptomIds];
  return Promise.all(ids.filter(Boolean).map((id) => confirmSymptomRecord(id)));
}

export async function discardSymptomDraftGroup(symptomIds = []) {
  const ids = Array.isArray(symptomIds) ? symptomIds : [symptomIds];
  return Promise.all(ids.filter(Boolean).map((id) => discardSymptomRecord(id)));
}

export async function updateSymptomFromDraftEdit(symptomId, updates) {
  return updateSymptomRecord(symptomId, updates);
}

export function upsertSymptomsFromExtraction() {
  // Backend chat orchestrator now persists symptom drafts directly; refresh via getSymptoms().
  return [];
}
