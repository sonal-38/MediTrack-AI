import { apiClient } from "../lib/apiClient";
import { DEFAULT_USER_TIMEZONE } from "./scheduleService";

function unwrap(response) {
  return response?.data?.data ?? response?.data ?? null;
}

export function formatTime24To12(time24) {
  if (!time24 || typeof time24 !== "string") return "";
  const [hStr, mStr] = time24.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function getTimePeriod(time24) {
  if (!time24) return "morning";
  const hour = Number(String(time24).split(":")[0]);
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

const FOOD_LABELS = {
  before_food: "Before food",
  after_food: "After food",
  with_food: "With food",
  anytime: "Anytime",
};

export function mapApiDoseToUi(record) {
  if (!record) return null;
  const scheduledTime24 = record.scheduled_time_local || "";
  const actualTakenTime24 = record.actual_taken_time_local || "";
  const normalizedStatus = String(record.status || "upcoming").toLowerCase();
  const formattedTime = formatTime24To12(scheduledTime24);
  const rawFood = record.food_instruction || "";

  return {
    id: record.id,
    userId: record.user_id,
    medicineId: record.medicine_id,
    scheduleId: record.schedule_id || null,
    scheduleTimeId: record.schedule_time_id || null,
    medicineName: record.medicine_name || "Medicine",
    strength: record.strength || "",
    medicineForm: record.medicine_form || "",
    prescribedDosage: record.prescribed_dosage || "",
    dosage: record.prescribed_dosage || "",
    foodInstruction: FOOD_LABELS[rawFood] || rawFood || "",
    scheduledAt: record.scheduled_at || "",
    scheduledDate: record.scheduled_date_local || "",
    scheduledTime24,
    scheduledTime: formattedTime,
    timeLabel: formattedTime,
    period: getTimePeriod(scheduledTime24),
    timezone: record.timezone || DEFAULT_USER_TIMEZONE,
    actualTakenAt: record.actual_taken_at || null,
    actualTakenDate: record.actual_taken_date_local || null,
    actualTakenTime24,
    actualTakenTime: actualTakenTime24
      ? formatTime24To12(actualTakenTime24)
      : null,
    confirmedAt: record.confirmed_at || null,
    confirmationSource: record.confirmation_source || null,
    status: normalizedStatus,
    effectiveStatus: normalizedStatus,
    skipReason: record.skip_reason || "",
    notes: record.notes || "",
    correctedAt: record.corrected_at || null,
    statusHistory: Array.isArray(record.status_history)
      ? record.status_history
      : [],
    createdAt: record.created_at || "",
    updatedAt: record.updated_at || "",
  };
}

export async function getTodayDoses(timezone = DEFAULT_USER_TIMEZONE) {
  const response = await apiClient.get("/api/v1/doses/today", {
    params: { timezone },
  });
  const result = unwrap(response) || {};
  const items = Array.isArray(result.items)
    ? result.items.map(mapApiDoseToUi)
    : [];
  return {
    date: result.date || "",
    timezone: result.timezone || timezone,
    gracePeriodMinutes: Number(result.grace_period_minutes || 120),
    items,
    summary: result.summary || {
      total: items.length,
      taken: items.filter((d) => d.status === "taken").length,
      missed: items.filter((d) => d.status === "missed").length,
      skipped: items.filter((d) => d.status === "skipped").length,
      pending: items.filter((d) => d.status === "pending").length,
      upcoming: items.filter((d) => d.status === "upcoming").length,
    },
  };
}

export async function getUpcomingDoses({
  timezone = DEFAULT_USER_TIMEZONE,
  limit = 20,
} = {}) {
  const response = await apiClient.get("/api/v1/doses/upcoming", {
    params: { timezone, limit },
  });
  const result = unwrap(response) || {};
  const items = Array.isArray(result.items)
    ? result.items.map(mapApiDoseToUi)
    : [];
  return {
    timezone: result.timezone || timezone,
    items,
  };
}

export async function getDoseById(doseId, timezone = DEFAULT_USER_TIMEZONE) {
  const response = await apiClient.get(`/api/v1/doses/${doseId}`, {
    params: { timezone },
  });
  const result = unwrap(response);
  return mapApiDoseToUi(result?.dose || result);
}

export async function markDoseTaken(
  doseId,
  { actualTakenAt = null, notes = null, timezone = DEFAULT_USER_TIMEZONE } = {}
) {
  const payload = {};
  if (actualTakenAt) payload.actual_taken_at = actualTakenAt;
  if (notes !== null && notes !== undefined && String(notes).trim()) {
    payload.notes = String(notes).trim();
  }
  const response = await apiClient.patch(
    `/api/v1/doses/${doseId}/taken`,
    payload,
    { params: { timezone } }
  );
  const result = unwrap(response);
  return mapApiDoseToUi(result?.dose || result);
}

export async function markDoseSkipped(
  doseId,
  { skipReason = null, notes = null, timezone = DEFAULT_USER_TIMEZONE } = {}
) {
  const payload = {};
  if (skipReason && String(skipReason).trim()) {
    payload.skip_reason = String(skipReason).trim();
  }
  if (notes !== null && notes !== undefined && String(notes).trim()) {
    payload.notes = String(notes).trim();
  }
  const response = await apiClient.patch(
    `/api/v1/doses/${doseId}/skipped`,
    payload,
    { params: { timezone } }
  );
  const result = unwrap(response);
  return mapApiDoseToUi(result?.dose || result);
}

export async function correctDoseStatus(
  doseId,
  {
    status,
    actualTakenAt = null,
    skipReason = null,
    notes = null,
    correctionReason = null,
    timezone = DEFAULT_USER_TIMEZONE,
  } = {}
) {
  const payload = { status };
  if (actualTakenAt) payload.actual_taken_at = actualTakenAt;
  if (skipReason !== null && skipReason !== undefined && String(skipReason).trim()) {
    payload.skip_reason = String(skipReason).trim();
  }
  if (notes !== null && notes !== undefined) {
    payload.notes = String(notes).trim() || null;
  }
  if (correctionReason && String(correctionReason).trim()) {
    payload.correction_reason = String(correctionReason).trim();
  }
  const response = await apiClient.patch(
    `/api/v1/doses/${doseId}/correct`,
    payload,
    { params: { timezone } }
  );
  const result = unwrap(response);
  return mapApiDoseToUi(result?.dose || result);
}

export async function getDoseHistory(filters = {}) {
  const params = {
    timezone: filters.timezone || DEFAULT_USER_TIMEZONE,
    page: filters.page || 1,
    limit: filters.limit || 20,
  };
  if (filters.startDate) params.start_date = filters.startDate;
  if (filters.endDate) params.end_date = filters.endDate;
  if (filters.medicineId && filters.medicineId !== "all") {
    params.medicine_id = filters.medicineId;
  }
  if (filters.status && filters.status !== "all") {
    params.status = filters.status;
  }
  if (filters.search && String(filters.search).trim()) {
    params.search = String(filters.search).trim();
  }

  const response = await apiClient.get("/api/v1/doses/history", { params });
  const result = unwrap(response) || {};
  const items = Array.isArray(result.items)
    ? result.items.map(mapApiDoseToUi)
    : [];

  return {
    items,
    page: Number(result.page || 1),
    limit: Number(result.limit || 20),
    total: Number(result.total || items.length),
    totalPages: Number(result.total_pages || 0),
    timezone: result.timezone || params.timezone,
  };
}
