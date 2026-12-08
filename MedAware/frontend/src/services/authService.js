import { getSupabaseClient, isSupabaseConfigured, supabase } from "../lib/supabase";
import { getFirstName, getInitials } from "../utils/dateUtils";

const LEGACY_DEMO_CACHE_KEYS = [
  "medaware_demo_session_v1",
  "medaware_demo_medicines_v3",
  "medaware_demo_schedules_v3",
  "medaware_demo_doses_v3",
  "medaware_demo_prefs_v3",
  "medaware_demo_notifs_v3",
  "medaware_synced_followup_notifs_v1",
  "medaware_demo_consultations_v1",
];

/**
 * Remove cached application state when user logs out or switches accounts.
 * Never touches Supabase's own internal auth keys directly (handled via signOut).
 */
export function clearUserCachedState() {
  for (const storage of [localStorage, sessionStorage]) {
    try {
      for (const key of LEGACY_DEMO_CACHE_KEYS) {
        storage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }
}

/**
 * Build a sanitized UI user object from a verified Supabase Auth user and optional DB profile.
 * Never attaches passwords or raw access tokens to React user objects.
 */
export function mapSupabaseUser(authUser, profile = null) {
  if (!authUser) return null;
  const meta = authUser.user_metadata || {};
  const fullName =
    String(
      profile?.full_name ||
        meta.full_name ||
        meta.name ||
        authUser.email?.split("@")[0] ||
        "MedAware User"
    ).trim();

  return {
    id: authUser.id,
    email: authUser.email || "",
    emailVerified: Boolean(authUser.email_confirmed_at),
    fullName,
    firstName: getFirstName(fullName),
    phone: String(profile?.phone_number || meta.phone_number || meta.phone || "").trim(),
    dateOfBirth: profile?.date_of_birth || meta.date_of_birth || "",
    timezone: profile?.timezone || meta.timezone || "Asia/Kolkata",
    preferredLanguage: profile?.preferred_language || meta.preferred_language || "en",
    avatarInitials: getInitials(fullName),
    role: authUser.role || "authenticated",
    planLabel: "Authenticated Account",
    isDemoSession: false,
  };
}

export async function getCurrentSession() {
  if (!isSupabaseConfigured || !supabase) {
    return null;
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session || null;
}

export async function getCurrentAccessToken() {
  const session = await getCurrentSession();
  return session?.access_token || null;
}

export async function refreshSupabaseSession() {
  if (!isSupabaseConfigured || !supabase) {
    return null;
  }
  const { data, error } = await supabase.auth.refreshSession();
  if (error) throw error;
  return data.session || null;
}

export async function signInWithPassword({ email, password }) {
  const client = getSupabaseClient();
  const cleanEmail = String(email || "").trim().toLowerCase();

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password: String(password || ""),
  });

  if (error) {
    throw error;
  }

  return {
    session: data.session,
    user: mapSupabaseUser(data.user),
  };
}

export async function signUpWithPassword({ fullName, email, phone, password }) {
  const client = getSupabaseClient();
  const cleanName = String(fullName || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPhone = String(phone || "").trim();

  const redirectTo =
    typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;

  const { data, error } = await client.auth.signUp({
    email: cleanEmail,
    password: String(password || ""),
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: cleanName,
        phone_number: cleanPhone || null,
        timezone: "Asia/Kolkata",
        preferred_language: "en",
      },
    },
  });

  if (error) {
    throw error;
  }

  return {
    session: data.session || null,
    user: mapSupabaseUser(data.user),
    emailVerificationRequired: !data.session,
  };
}

export async function resendVerificationEmail({ email }) {
  const client = getSupabaseClient();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const redirectTo =
    typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;

  const { error } = await client.auth.resend({
    type: "signup",
    email: cleanEmail,
    options: { emailRedirectTo: redirectTo },
  });
  if (error) throw error;
}

export async function sendPasswordResetEmail({ email }) {
  const client = getSupabaseClient();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}/reset-password`
      : undefined;

  const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo,
  });
  if (error) throw error;

  return {
    success: true,
    email: cleanEmail,
  };
}

export async function updatePasswordWithSession({ password }) {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.updateUser({
    password: String(password || ""),
  });
  if (error) throw error;
  return mapSupabaseUser(data.user);
}

export async function signOutSupabase() {
  clearUserCachedState();
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut();
  }
}
