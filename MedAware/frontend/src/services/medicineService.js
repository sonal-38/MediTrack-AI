import { apiClient } from "../lib/apiClient";

const STATUS_LABELS = {
  active: "Active",
  completed: "Completed",
  archived: "Archived",
};

const SOURCE_LABELS = {
  manual: "Manual Entry",
  ocr_confirmed: "OCR Confirmed",
};

function toOptionalNullableText(value) {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).trim();
  return cleaned ? cleaned : null;
}

function toOptionalNullableDate(value) {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).trim();
  return cleaned ? cleaned : null;
}

/**
 * Normalize a backend snake_case medicine record for React UI consumption.
 */
export function mapApiMedicineToUi(record) {
  if (!record) return null;
  const status = String(record.status || "active").toLowerCase();
  const source = String(record.source || "manual").toLowerCase();
  const createdAt = record.created_at || "";

  return {
    id: record.id,
    userId: record.user_id,
    name: record.medicine_name || "",
    medicine_name: record.medicine_name || "",
    genericName: record.generic_name || "",
    strength: record.strength || "",
    form: record.medicine_form || "Tablet",
    prescribedDosage: record.prescribed_dosage || "",
    prescribedBy: record.prescribed_by || "",
    purpose: record.purpose || "",
    startDate: record.start_date || "",
    endDate: record.end_date || "",
    instructions: record.instructions || "",
    source,
    sourceLabel: SOURCE_LABELS[source] || source,
    status,
    statusLabel: STATUS_LABELS[status] || status,
    dateAdded: createdAt ? String(createdAt).slice(0, 10) : "",
    createdAt,
    updatedAt: record.updated_at || "",
    catalogDrugId: record.catalog_drug_id || null,
    catalogMappingStatus: record.catalog_mapping_status || "unmapped",
  };
}

/**
 * Build a POST /api/v1/medicines payload without inferring missing fields.
 */
export function mapUiMedicineToCreatePayload(data = {}) {
  const payload = {
    medicine_name: String(data.medicine_name ?? data.name ?? "").trim(),
  };

  const formValue = toOptionalNullableText(data.medicine_form ?? data.form);
  if (formValue) {
    payload.medicine_form = formValue;
  }

  const optionalStrings = [
    ["generic_name", data.generic_name ?? data.genericName],
    ["strength", data.strength],
    ["prescribed_dosage", data.prescribed_dosage ?? data.prescribedDosage],
    ["prescribed_by", data.prescribed_by ?? data.prescribedBy],
    ["purpose", data.purpose],
    ["instructions", data.instructions],
  ];

  for (const [key, val] of optionalStrings) {
    const cleaned = toOptionalNullableText(val);
    if (cleaned !== null) {
      payload[key] = cleaned;
    }
  }

  const start = toOptionalNullableDate(data.start_date ?? data.startDate);
  if (start !== null) payload.start_date = start;

  const end = toOptionalNullableDate(data.end_date ?? data.endDate);
  if (end !== null) payload.end_date = end;

  return payload;
}

/**
 * Build a PATCH /api/v1/medicines/:id payload preserving explicit null clears.
 */
export function mapUiMedicineToUpdatePayload(data = {}) {
  const payload = {};

  if ("medicine_name" in data || "name" in data) {
    payload.medicine_name = String(data.medicine_name ?? data.name ?? "").trim();
  }
  if ("medicine_form" in data || "form" in data) {
    const formVal = toOptionalNullableText(data.medicine_form ?? data.form);
    if (formVal !== null) {
      payload.medicine_form = formVal;
    }
  }
  if ("generic_name" in data || "genericName" in data) {
    payload.generic_name = toOptionalNullableText(
      data.generic_name ?? data.genericName
    );
  }
  if ("strength" in data) {
    payload.strength = toOptionalNullableText(data.strength);
  }
  if ("prescribed_dosage" in data || "prescribedDosage" in data) {
    payload.prescribed_dosage = toOptionalNullableText(
      data.prescribed_dosage ?? data.prescribedDosage
    );
  }
  if ("prescribed_by" in data || "prescribedBy" in data) {
    payload.prescribed_by = toOptionalNullableText(
      data.prescribed_by ?? data.prescribedBy
    );
  }
  if ("purpose" in data) {
    payload.purpose = toOptionalNullableText(data.purpose);
  }
  if ("instructions" in data) {
    payload.instructions = toOptionalNullableText(data.instructions);
  }
  if ("start_date" in data || "startDate" in data) {
    payload.start_date = toOptionalNullableDate(data.start_date ?? data.startDate);
  }
  if ("end_date" in data || "endDate" in data) {
    payload.end_date = toOptionalNullableDate(data.end_date ?? data.endDate);
  }
  if ("status" in data && data.status) {
    const normalized = String(data.status).trim().toLowerCase();
    if (normalized === "active" || normalized === "completed") {
      payload.status = normalized;
    }
  }

  return payload;
}

export async function createMedicine(data) {
  const payload = mapUiMedicineToCreatePayload(data);
  const response = await apiClient.post("/api/v1/medicines", payload);
  const result = response.data?.data || {};
  return {
    medicine: mapApiMedicineToUi(result.medicine),
    duplicateWarning: result.duplicate_warning || null,
  };
}

export async function getMedicines(filters = {}) {
  const params = {};
  if (filters.page) params.page = filters.page;
  if (filters.limit) params.limit = filters.limit;
  if (filters.search && String(filters.search).trim()) {
    params.search = String(filters.search).trim();
  }
  if (filters.status && filters.status !== "all") {
    params.status = String(filters.status).toLowerCase();
  }
  if (filters.medicineForm && filters.medicineForm !== "all") {
    params.medicine_form = filters.medicineForm;
  }
  if (filters.source && filters.source !== "all") {
    params.source = filters.source;
  }
  if (filters.sortBy) params.sort_by = filters.sortBy;
  if (filters.sortOrder) params.sort_order = filters.sortOrder;

  const response = await apiClient.get("/api/v1/medicines", { params });
  const data = response.data?.data || {};
  return {
    items: Array.isArray(data.items)
      ? data.items.map(mapApiMedicineToUi)
      : [],
    page: Number(data.page || 1),
    limit: Number(data.limit || 20),
    total: Number(data.total || 0),
    totalPages: Number(data.total_pages || 0),
  };
}

export async function getMedicineById(id) {
  const response = await apiClient.get(
    `/api/v1/medicines/${encodeURIComponent(id)}`
  );
  return mapApiMedicineToUi(response.data?.data?.medicine || null);
}

export async function updateMedicine(id, data) {
  const payload = mapUiMedicineToUpdatePayload(data);
  const response = await apiClient.patch(
    `/api/v1/medicines/${encodeURIComponent(id)}`,
    payload
  );
  return mapApiMedicineToUi(response.data?.data?.medicine || null);
}

export async function archiveMedicine(id) {
  const response = await apiClient.patch(
    `/api/v1/medicines/${encodeURIComponent(id)}/archive`
  );
  return mapApiMedicineToUi(response.data?.data?.medicine || null);
}

export async function restoreMedicine(id) {
  const response = await apiClient.patch(
    `/api/v1/medicines/${encodeURIComponent(id)}/restore`
  );
  return mapApiMedicineToUi(response.data?.data?.medicine || null);
}

export async function deleteMedicine(id) {
  const response = await apiClient.delete(
    `/api/v1/medicines/${encodeURIComponent(id)}`
  );
  return response.data?.data || { id, deleted: true };
}

export async function getMedicineSummary() {
  const response = await apiClient.get("/api/v1/medicines/summary");
  const data = response.data?.data || {};
  return {
    totalMedicines: Number(data.total_medicines || 0),
    activeMedicines: Number(data.active_medicines || 0),
    archivedMedicines: Number(data.archived_medicines || 0),
    completedMedicines: Number(data.completed_medicines || 0),
    manualMedicines: Number(data.manual_medicines || 0),
    ocrConfirmedMedicines: Number(data.ocr_confirmed_medicines || 0),
    recentMedicines: Array.isArray(data.recent_medicines)
      ? data.recent_medicines.map(mapApiMedicineToUi)
      : [],
  };
}
