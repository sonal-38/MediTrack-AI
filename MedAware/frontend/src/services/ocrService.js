import { apiClient } from "../lib/apiClient";

function unwrap(response) {
  return response?.data?.data ?? response?.data ?? null;
}

export function mapExtractedItemToUi(item) {
  if (!item) return null;
  return {
    itemId: item.item_id,
    medicineName: item.medicine_name || "",
    genericName: item.generic_name || "",
    strength: item.strength || "",
    medicineForm: item.medicine_form || "",
    prescribedDosage: item.prescribed_dosage || "",
    frequencyText: item.frequency_text || "",
    timingsText: item.timings_text || "",
    durationText: item.duration_text || "",
    quantity: item.quantity ?? "",
    foodInstruction: item.food_instruction || "",
    instructions: item.instructions || "",
    sourceText: item.source_text || "",
    pageNumber: Number(item.page_number || 1),
    needsReview: Boolean(item.needs_review),
    uncertainFields: Array.isArray(item.uncertain_fields)
      ? item.uncertain_fields
      : [],
    possibleDuplicate: Boolean(item.possible_duplicate),
    decision: item.decision || "pending",
    confirmedMedicineId: item.confirmed_medicine_id || null,
  };
}

export function mapExtractionToUi(ext) {
  if (!ext) return null;
  return {
    id: ext.id,
    userId: ext.user_id,
    documentId: ext.document_id,
    documentType: ext.document_type || "unknown",
    reviewStatus: ext.review_status || "pending_review",
    modelName: ext.model_name || null,
    errorCode: ext.error_code || null,
    items: Array.isArray(ext.items) ? ext.items.map(mapExtractedItemToUi) : [],
    warnings: Array.isArray(ext.warnings) ? ext.warnings : [],
    confirmedAt: ext.confirmed_at || null,
    createdAt: ext.created_at || "",
    updatedAt: ext.updated_at || "",
  };
}

export function mapDocumentToUi(doc) {
  if (!doc) return null;
  return {
    id: doc.id,
    userId: doc.user_id,
    originalFilename: doc.original_filename || "",
    mimeType: doc.mime_type || "",
    fileSize: Number(doc.file_size || 0),
    documentType: doc.document_type || "unknown",
    processingStatus: doc.processing_status || "uploaded",
    extractionId: doc.extraction_id || null,
    reviewStatus: doc.review_status || null,
    extractedCount: Number(doc.extracted_count || 0),
    confirmedCount: Number(doc.confirmed_count || 0),
    errorCode: doc.error_code || null,
    createdAt: doc.created_at || "",
    updatedAt: doc.updated_at || "",
  };
}

export async function uploadDocument(file, { onUploadProgress } = {}) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await apiClient.post("/api/v1/documents/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 30000,
    onUploadProgress: (progressEvent) => {
      if (!onUploadProgress || !progressEvent.total) return;
      const pct = Math.min(
        100,
        Math.round((progressEvent.loaded * 100) / progressEvent.total)
      );
      onUploadProgress(pct);
    },
  });
  const result = unwrap(response) || {};
  return {
    document: mapDocumentToUi(result.document),
    pageCount: Number(result.page_count || 1),
  };
}

export async function getDocuments({ page = 1, limit = 20 } = {}) {
  const response = await apiClient.get("/api/v1/documents", {
    params: { page, limit },
  });
  const result = unwrap(response) || {};
  return {
    items: Array.isArray(result.items)
      ? result.items.map(mapDocumentToUi)
      : [],
    page: Number(result.page || 1),
    limit: Number(result.limit || 20),
    total: Number(result.total || 0),
    totalPages: Number(result.total_pages || 0),
  };
}

export async function getDocumentById(id) {
  const response = await apiClient.get(`/api/v1/documents/${id}`);
  const result = unwrap(response) || {};
  return mapDocumentToUi(result.document || result);
}

export async function getDocumentPreview(id, { expiresIn = 300 } = {}) {
  const response = await apiClient.get(`/api/v1/documents/${id}/preview`, {
    params: { expires_in: expiresIn },
  });
  const result = unwrap(response) || {};
  return {
    documentId: result.document_id,
    mimeType: result.mime_type,
    originalFilename: result.original_filename,
    previewUrl: result.preview_url,
    expiresInSeconds: Number(result.expires_in_seconds || expiresIn),
  };
}

export async function extractMedicines(documentId, { consentGiven = true } = {}) {
  const response = await apiClient.post(
    `/api/v1/ocr/extract/${documentId}`,
    { consent_given: Boolean(consentGiven) },
    { timeout: 75000 }
  );
  const result = unwrap(response) || {};
  return {
    document: mapDocumentToUi(result.document),
    extraction: mapExtractionToUi(result.extraction),
    alreadyExtracted: Boolean(result.already_extracted),
  };
}

export async function getExtraction(id) {
  const response = await apiClient.get(`/api/v1/ocr/extractions/${id}`);
  const result = unwrap(response) || {};
  return mapExtractionToUi(result.extraction || result);
}

export async function retryExtraction(id) {
  const response = await apiClient.post(
    `/api/v1/ocr/extractions/${id}/retry`,
    {},
    { timeout: 75000 }
  );
  const result = unwrap(response) || {};
  return {
    document: mapDocumentToUi(result.document),
    extraction: mapExtractionToUi(result.extraction),
  };
}

function mapUiReviewItemToApi(item) {
  const toNull = (v) => {
    if (v === null || v === undefined) return null;
    const cleaned = String(v).trim();
    return cleaned ? cleaned : null;
  };
  const qtyNum =
    item.quantity === "" || item.quantity === null || item.quantity === undefined
      ? null
      : Number(item.quantity);
  return {
    item_id: item.itemId,
    decision: item.decision || "pending",
    medicine_name: toNull(item.medicineName),
    generic_name: toNull(item.genericName),
    strength: toNull(item.strength),
    medicine_form: toNull(item.medicineForm),
    prescribed_dosage: toNull(item.prescribedDosage),
    frequency_text: toNull(item.frequencyText),
    timings_text: toNull(item.timingsText),
    duration_text: toNull(item.durationText),
    quantity: Number.isNaN(qtyNum) ? null : qtyNum,
    food_instruction: toNull(item.foodInstruction),
    instructions: toNull(item.instructions),
  };
}

export async function saveExtractionReview(id, items = []) {
  const response = await apiClient.patch(`/api/v1/ocr/extractions/${id}/review`, {
    items: items.map(mapUiReviewItemToApi),
  });
  const result = unwrap(response) || {};
  return mapExtractionToUi(result.extraction || result);
}

export async function confirmMedicines(
  id,
  { acceptedItemIds = [], rejectedItemIds = [], items = null } = {}
) {
  const payload = {
    accepted_item_ids: acceptedItemIds,
    rejected_item_ids: rejectedItemIds,
  };
  if (Array.isArray(items) && items.length > 0) {
    payload.items = items.map(mapUiReviewItemToApi);
  }
  const response = await apiClient.post(
    `/api/v1/ocr/extractions/${id}/confirm`,
    payload
  );
  const result = unwrap(response) || {};
  return {
    extraction: mapExtractionToUi(result.extraction),
    createdMedicineIds: result.created_medicine_ids || [],
    alreadyConfirmedMedicineIds: result.already_confirmed_medicine_ids || [],
    acceptedCount: Number(result.accepted_count || 0),
    rejectedCount: Number(result.rejected_count || 0),
    pendingCount: Number(result.pending_count || 0),
  };
}

export async function deleteDocument(id) {
  const response = await apiClient.delete(`/api/v1/documents/${id}`);
  return unwrap(response) || { id, deleted: true };
}
