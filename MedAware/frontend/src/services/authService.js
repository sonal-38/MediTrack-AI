import { DEMO_USER } from "../data/mockData";
import { getFirstName, getInitials } from "../utils/dateUtils";

const SESSION_KEY = "medaware_demo_session_v1";

/**
 * Mock authentication service.
 * Strictly avoids storing passwords in browser storage.
 * Replace these functions with Flask + Supabase Auth calls in Phase 2.
 */
function delay(ms = 550) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getStoredSession() {
  try {
    const raw =
      localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearStoredSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

export async function mockLogin({ email, rememberMe = true }) {
  await delay(600);

  const normalizedEmail = String(email || "").trim().toLowerCase();
  const displayName =
    normalizedEmail === DEMO_USER.email
      ? DEMO_USER.fullName
      : "Alex Morgan";

  // Never store password or secret tokens in demo session state
  const sessionUser = {
    id: DEMO_USER.id,
    fullName: displayName,
    firstName: getFirstName(displayName),
    email: normalizedEmail || DEMO_USER.email,
    phone: DEMO_USER.phone,
    avatarInitials: getInitials(displayName),
    planLabel: DEMO_USER.planLabel,
    isDemoSession: true,
  };

  try {
    const storage = rememberMe ? localStorage : sessionStorage;
    clearStoredSession();
    storage.setItem(SESSION_KEY, JSON.stringify(sessionUser));
  } catch {
    // Ignore storage errors
  }

  return sessionUser;
}

export async function mockRegister({ fullName, email, phone }) {
  await delay(700);

  const cleanName = String(fullName || "Alex Morgan").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();

  const sessionUser = {
    id: `usr_demo_${Date.now()}`,
    fullName: cleanName,
    firstName: getFirstName(cleanName),
    email: cleanEmail,
    phone: String(phone || "").trim(),
    avatarInitials: getInitials(cleanName),
    planLabel: "Personal Care (Demo)",
    isDemoSession: true,
  };

  try {
    clearStoredSession();
    localStorage.setItem(SESSION_KEY, JSON.stringify(sessionUser));
  } catch {
    // Ignore storage errors
  }

  return sessionUser;
}

export async function mockForgotPassword({ email }) {
  await delay(600);
  return {
    success: true,
    email: String(email || "").trim(),
    message:
      "If an account exists for that email, reset instructions would be sent (demo simulation).",
  };
}
