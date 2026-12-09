import { apiClient } from "../lib/apiClient";
import { DEFAULT_USER_TIMEZONE } from "./scheduleService";

function unwrap(response) {
  return response?.data?.data ?? response?.data ?? null;
}

function buildAdherenceParams(filters = {}) {
  const params = {
    timezone: filters.timezone || DEFAULT_USER_TIMEZONE,
  };
  if (filters.startDate) params.start_date = filters.startDate;
  if (filters.endDate) params.end_date = filters.endDate;
  if (filters.medicineId && filters.medicineId !== "all") {
    params.medicine_id = filters.medicineId;
  }
  return params;
}

export async function getAdherenceSummary(filters = {}) {
  const response = await apiClient.get("/api/v1/adherence/summary", {
    params: buildAdherenceParams(filters),
  });
  return unwrap(response) || {};
}

export async function getDailyAdherence(filters = {}) {
  const response = await apiClient.get("/api/v1/adherence/daily", {
    params: buildAdherenceParams(filters),
  });
  return unwrap(response) || { items: [] };
}

export async function getWeeklyAdherence(filters = {}) {
  const response = await apiClient.get("/api/v1/adherence/weekly", {
    params: buildAdherenceParams(filters),
  });
  return unwrap(response) || { items: [] };
}

export async function getMonthlyAdherence(filters = {}) {
  const response = await apiClient.get("/api/v1/adherence/monthly", {
    params: buildAdherenceParams(filters),
  });
  return unwrap(response) || { items: [] };
}

export async function getAdherenceByMedicine(filters = {}) {
  const response = await apiClient.get("/api/v1/adherence/by-medicine", {
    params: buildAdherenceParams(filters),
  });
  return unwrap(response) || { items: [] };
}
