import { apiClient } from "../lib/apiClient";

export const DEFAULT_USER_TIMEZONE = "Asia/Kolkata";

export const WEEKDAY_LABELS = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
];

function unwrap(response) {
  return response?.data?.data ?? response?.data ?? null;
}

export function mapApiScheduleToUi(record) {
  if (!record) return null;
  const timings = Array.isArray(record.timings)
    ? record.timings.map((t) => ({
        id: t.id,
        medicationTime: String(t.medication_time || "").slice(0, 5),
        prescribedDosage: t.prescribed_dosage || "",
        foodInstruction: t.food_instruction || "",
        notes: t.notes || "",
      }))
    : [];

  return {
    id: record.id,
    userId: record.user_id,
    medicineId: record.medicine_id,
    medicineName: record.medicine_name || "",
    strength: record.strength || "",
    medicineForm: record.medicine_form || "",
    startDate: record.start_date || "",
    endDate: record.end_date || "",
    selectedDays: Array.isArray(record.selected_days)
      ? record.selected_days
      : [],
    timezone: record.timezone || DEFAULT_USER_TIMEZONE,
    status: String(record.status || "active").toLowerCase(),
    reminderEnabled: Boolean(record.reminder_enabled ?? true),
    timings,
    createdAt: record.created_at || "",
    updatedAt: record.updated_at || "",
  };
}

export function mapUiScheduleToPayload(data = {}, { isUpdate = false } = {}) {
  const payload = {};

  if (!isUpdate && data.medicineId) {
    payload.medicine_id = String(data.medicineId).trim();
  }
  if (data.startDate !== undefined) {
    payload.start_date = String(data.startDate || "").trim();
  }
  if (data.endDate !== undefined) {
    const cleanedEnd = String(data.endDate || "").trim();
    payload.end_date = cleanedEnd || null;
  }
  if (Array.isArray(data.selectedDays)) {
    payload.selected_days = data.selectedDays.map((d) => Number(d));
  }
  if (data.timezone) {
    payload.timezone = String(data.timezone).trim();
  } else if (!isUpdate) {
    payload.timezone = DEFAULT_USER_TIMEZONE;
  }
  if (Array.isArray(data.timings)) {
    payload.timings = data.timings.map((t) => ({
      medication_time: String(t.medicationTime || t.medication_time || "")
        .trim()
        .slice(0, 5),
      prescribed_dosage: String(
        t.prescribedDosage ?? t.prescribed_dosage ?? ""
      ).trim() || null,
      food_instruction:
        String(t.foodInstruction ?? t.food_instruction ?? "").trim() || null,
      notes: String(t.notes || "").trim() || null,
    }));
  }
  if (data.reminderEnabled !== undefined) {
    payload.reminder_enabled = Boolean(data.reminderEnabled);
  }
  if (data.confirmOverlap !== undefined) {
    payload.confirm_overlap = Boolean(data.confirmOverlap);
  }

  return payload;
}

export async function createSchedule(data) {
  const payload = mapUiScheduleToPayload(data, { isUpdate: false });
  const response = await apiClient.post("/api/v1/schedules", payload);
  const result = unwrap(response);
  return {
    schedule: mapApiScheduleToUi(result?.schedule),
    generatedDosesCount: Number(result?.generated_doses_count || 0),
  };
}

export async function getSchedules(filters = {}) {
  const params = {};
  if (filters.medicineId && filters.medicineId !== "all") {
    params.medicine_id = filters.medicineId;
  }
  if (filters.status && filters.status !== "all") {
    params.status = filters.status;
  }
  if (filters.startDate) params.start_date = filters.startDate;
  if (filters.endDate) params.end_date = filters.endDate;
  if (filters.upcomingOnly) params.upcoming_only = true;
  if (filters.page) params.page = filters.page;
  if (filters.limit) params.limit = filters.limit;

  const response = await apiClient.get("/api/v1/schedules", { params });
  const result = unwrap(response) || {};
  const items = Array.isArray(result.items)
    ? result.items.map(mapApiScheduleToUi)
    : [];

  return {
    items,
    page: Number(result.page || 1),
    limit: Number(result.limit || 20),
    total: Number(result.total || items.length),
    totalPages: Number(result.total_pages || 1),
  };
}

export async function getScheduleById(scheduleId) {
  const response = await apiClient.get(`/api/v1/schedules/${scheduleId}`);
  const result = unwrap(response);
  return mapApiScheduleToUi(result?.schedule || result);
}

export async function updateSchedule(scheduleId, data) {
  const payload = mapUiScheduleToPayload(data, { isUpdate: true });
  const response = await apiClient.patch(
    `/api/v1/schedules/${scheduleId}`,
    payload
  );
  const result = unwrap(response);
  return {
    schedule: mapApiScheduleToUi(result?.schedule),
    cancelledFutureDosesCount: Number(result?.cancelled_future_doses_count || 0),
    generatedDosesCount: Number(result?.generated_doses_count || 0),
  };
}

export async function pauseSchedule(scheduleId) {
  const response = await apiClient.patch(
    `/api/v1/schedules/${scheduleId}/pause`
  );
  const result = unwrap(response);
  return {
    schedule: mapApiScheduleToUi(result?.schedule),
    cancelledFutureDosesCount: Number(result?.cancelled_future_doses_count || 0),
  };
}

export async function resumeSchedule(scheduleId) {
  const response = await apiClient.patch(
    `/api/v1/schedules/${scheduleId}/resume`
  );
  const result = unwrap(response);
  return {
    schedule: mapApiScheduleToUi(result?.schedule),
    generatedDosesCount: Number(result?.generated_doses_count || 0),
  };
}

export async function cancelSchedule(scheduleId) {
  const response = await apiClient.patch(
    `/api/v1/schedules/${scheduleId}/cancel`
  );
  const result = unwrap(response);
  return {
    schedule: mapApiScheduleToUi(result?.schedule),
    cancelledFutureDosesCount: Number(result?.cancelled_future_doses_count || 0),
  };
}

export async function getScheduleSummary() {
  const response = await apiClient.get("/api/v1/schedules/summary");
  return unwrap(response) || {};
}
