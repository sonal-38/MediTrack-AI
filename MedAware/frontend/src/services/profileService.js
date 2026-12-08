import { apiClient } from "../lib/apiClient";

export async function getAuthIdentity() {
  const response = await apiClient.get("/api/v1/auth/me");
  return response.data?.data || null;
}

export async function getMyProfile() {
  const response = await apiClient.get("/api/v1/profile");
  return response.data?.data || null;
}

export async function updateMyProfile(payload) {
  const response = await apiClient.patch("/api/v1/profile", payload);
  return response.data?.data || null;
}
