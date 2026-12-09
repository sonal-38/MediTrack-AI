import { apiClient } from "../lib/apiClient";
import { formatTime24To12 } from "./doseService";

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

const FOOD_UI_TO_API = {
  "Before food": "before_food",
  "After food": "after_food",
  "With food": "with_food",
  Anytime: "anytime",
  before_food: "before_food",
  after_food: "after_food",
  with_food: "with_food",
  anytime: "anytime",
};

const FOOD_API_TO_UI = {
  before_food: "Before food",
  after_food: "After food",
  with_food: "With food",
  anytime: "Anytime",
};

function inferDayPreset(days) {
  if (days.length === 7) return "everyday";
  const key = [...days].join(",");
  if (key === "Mon,Tue,Wed,Thu,Fri") return "weekdays";
  if (key === "Sat,Sun") return "weekends";
  return "custom";
}

function unwrap(response) {
  return response?.data?.data ?? response?.data ?? null;
}

export function mapApiScheduleToUi(record) {
  if (!record) return null;
  const timings = Array.isArray(record.timings)
    ? record.timings.map((t) => {
        const time24 = String(t.medication_time || "").slice(0, 5);
        const dosage = t.prescribed_dosage || "";
        const rawFood = t.food_instruction || "";
        return {
          id: t.id,
          medicationTime: time24,
          time24,
          timeLabel: formatTime24To12(time24),
          prescribedDosage: dosage,
          dosage,
          foodInstruction: FOOD_API_TO_UI[rawFood] || rawFood || "Anytime",
          notes: t.notes || "",
        };
      })
    : [];

  const selectedDays = Array.isArray(record.selected_days)
    ? record.selected_days.map((d) => Number(d)).filter((d) => d >= 0 && d <= 6)
    : [];
  const days = selectedDays.map((d) => WEEKDAY_LABELS[d]).filter(Boolean);
  const reminderEnabled = Boolean(record.reminder_enabled ?? true);

  return {
    id: record.id,
    userId: record.user_id,
    medicineId: record.medicine_id,
    medicineName: record.medicine_name || "",
    strength: record.strength || "",
    medicineForm: record.medicine_form || "",
    form: record.medicine_form || "Tablet",
    startDate: record.start_date || "",
    endDate: record.end_date || "",
    selectedDays,
    days,
    dayPreset: inferDayPreset(days),
    timezone: record.timezone || DEFAULT_USER_TIMEZONE,
    status: String(record.status || "active").toLowerCase(),
    reminderEnabled,
    reminderChannels: reminderEnabled ? "website" : "none",
    leadTimeMinutes: 10,
    timings,
    notes: timings.find((t) => t.notes)?.notes || "",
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
  } else if (Array.isArray(data.days)) {
    payload.selected_days = data.days
      .map((label) => WEEKDAY_LABELS.indexOf(label))
      .filter((idx) => idx >= 0);
  }
  if (data.timezone) {
    payload.timezone = String(data.timezone).trim();
  } else if (!isUpdate) {
    payload.timezone = DEFAULT_USER_TIMEZONE;
  }
  if (Array.isArray(data.timings)) {
    const fallbackNote = String(data.notes || "").trim() || null;
    payload.timings = data.timings.map((t, index) => {
      const rawFood = String(
        t.foodInstruction ?? t.food_instruction ?? ""
      ).trim();
      return {
        medication_time: String(
          t.medicationTime || t.medication_time || t.time24 || ""
        )
          .trim()
          .slice(0, 5),
        prescribed_dosage:
          String(
            t.prescribedDosage ?? t.prescribed_dosage ?? t.dosage ?? ""
          ).trim() || null,
        food_instruction: FOOD_UI_TO_API[rawFood] || null,
        notes:
          String(t.notes || "").trim() ||
          (index === 0 ? fallbackNote : null),
      };
    });
  }
  if (data.reminderEnabled !== undefined) {
    payload.reminder_enabled = Boolean(data.reminderEnabled);
  } else if (data.reminderChannels !== undefined) {
    payload.reminder_enabled = data.reminderChannels !== "none";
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
