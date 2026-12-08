import axios from "axios";
import {
  getCurrentAccessToken,
  refreshSupabaseSession,
  signOutSupabase,
} from "../services/authService";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000"
)
  .trim()
  .replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, { status = 0, code = "API_ERROR", details = [] } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

let inFlightRefreshPromise = null;

async function getRefreshedAccessToken() {
  if (!inFlightRefreshPromise) {
    inFlightRefreshPromise = refreshSupabaseSession()
      .then((session) => session?.access_token || null)
      .finally(() => {
        inFlightRefreshPromise = null;
      });
  }
  return inFlightRefreshPromise;
}

function normalizeAxiosError(error) {
  if (!error.response) {
    return new ApiError(
      "Unable to reach the MedAware API server. Please check your connection.",
      { status: 0, code: "NETWORK_ERROR" }
    );
  }

  const { status, data } = error.response;
  const serverMessage = data?.message;
  const serverCode = data?.error?.code;
  const serverDetails = Array.isArray(data?.error?.details)
    ? data.error.details
    : [];

  if (status === 401) {
    return new ApiError(
      serverMessage || "Your session has expired. Please sign in again.",
      { status, code: serverCode || "UNAUTHORIZED", details: serverDetails }
    );
  }

  if (status === 403) {
    return new ApiError(
      serverMessage || "You do not have permission to perform this action.",
      { status, code: serverCode || "FORBIDDEN", details: serverDetails }
    );
  }

  if (status === 400 || status === 422) {
    return new ApiError(
      serverMessage || "Please review your input and try again.",
      {
        status,
        code: serverCode || "VALIDATION_ERROR",
        details: serverDetails,
      }
    );
  }

  if (status >= 500) {
    return new ApiError(
      serverMessage || "The server encountered an error. Please try again later.",
      { status, code: serverCode || "SERVER_ERROR", details: serverDetails }
    );
  }

  return new ApiError(serverMessage || "Request failed.", {
    status,
    code: serverCode || "REQUEST_ERROR",
    details: serverDetails,
  });
}

apiClient.interceptors.request.use(
  async (config) => {
    const token = await getCurrentAccessToken();
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;

    // Attempt a single Supabase session refresh on 401 while preventing retry loops.
    if (status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const refreshedToken = await getRefreshedAccessToken();
        if (refreshedToken) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${refreshedToken}`;
          return apiClient(originalRequest);
        }
      } catch {
        // Fall through to clean sign-out when refresh fails
      }
      await signOutSupabase();
    }

    return Promise.reject(normalizeAxiosError(error));
  }
);
