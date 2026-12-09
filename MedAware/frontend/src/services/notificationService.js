import { apiClient } from "../lib/apiClient";

export async function getNotificationPreferences() {
  const resp = await apiClient.get("/api/v1/notifications/preferences");
  return resp.data?.data || {};
}

export async function updateNotificationPreferences(payload) {
  const resp = await apiClient.patch("/api/v1/notifications/preferences", payload);
  return resp.data?.data?.preferences || {};
}

export async function requestWhatsAppVerification({ phoneNumber, countryCode }) {
  const resp = await apiClient.post("/api/v1/whatsapp/verification/request", {
    phone_number: phoneNumber,
    country_code: countryCode || null,
  });
  return resp.data?.data || {};
}

export async function confirmWhatsAppVerification({ phoneNumber, code }) {
  const resp = await apiClient.post("/api/v1/whatsapp/verification/confirm", {
    phone_number: phoneNumber,
    code,
  });
  return resp.data?.data || {};
}

export async function disconnectWhatsApp() {
  const resp = await apiClient.delete("/api/v1/whatsapp/connection");
  return resp.data?.data || {};
}

export async function getNotifications({ unreadOnly = false, page = 1, limit = 30 } = {}) {
  const resp = await apiClient.get("/api/v1/notifications", {
    params: { unread_only: unreadOnly, page, limit },
  });
  const data = resp.data?.data || {};
  return {
    items: Array.isArray(data.items)
      ? data.items.map((n) => ({
          id: n.id,
          title: n.title,
          message: n.message,
          type: n.notification_type,
          read: Boolean(n.is_read),
          actionUrl: n.action_url || null,
          createdAt: n.created_at,
        }))
      : [],
    unreadCount: Number(data.unread_count ?? 0),
    pagination: data.pagination || { page, limit, total: 0 },
  };
}

export async function getUnreadNotificationCount() {
  const resp = await apiClient.get("/api/v1/notifications/unread-count");
  return Number(resp.data?.data?.unread_count ?? 0);
}

export async function markNotificationAsReadApi(id) {
  const resp = await apiClient.patch(`/api/v1/notifications/${id}/read`);
  return resp.data?.data?.notification || null;
}

export async function markAllNotificationsAsReadApi() {
  const resp = await apiClient.patch("/api/v1/notifications/read-all");
  return resp.data?.data || { updated_count: 0 };
}
