import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Bell,
  Clock,
  Globe,
  MessageSquare,
  Save,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import { LEAD_TIME_OPTIONS, TIMEZONE_OPTIONS } from "../data/mockData";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { getMyProfile, updateMyProfile } from "../services/profileService";

const GRACE_PERIOD_OPTIONS = [
  { value: 15, label: "15 minutes" },
  { value: 30, label: "30 minutes" },
  { value: 45, label: "45 minutes" },
  { value: 60, label: "60 minutes (1 hour)" },
  { value: 90, label: "90 minutes" },
  { value: 120, label: "120 minutes (2 hours)" },
];

const LANGUAGE_OPTIONS = [
  { value: "en", label: "English (en)" },
  { value: "hi", label: "Hindi (hi)" },
  { value: "mr", label: "Marathi (mr)" },
  { value: "ta", label: "Tamil (ta)" },
  { value: "te", label: "Telugu (te)" },
];

export default function SettingsPage() {
  usePageTitle("Settings");
  const { user, updateUserProfileState } = useAuth();
  const { preferences, updateReminderPreferences } = useMedication();

  // Authenticated PostgreSQL Profile state
  const [profileForm, setProfileForm] = useState({
    full_name: user?.fullName || "",
    phone_number: user?.phone || "",
    date_of_birth: user?.dateOfBirth || "",
    timezone: user?.timezone || "Asia/Kolkata",
    preferred_language: user?.preferredLanguage || "en",
  });
  const [profileErrors, setProfileErrors] = useState({});
  const [profileApiError, setProfileApiError] = useState("");
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Simulated local reminder preferences state (clearly labeled as mock workspace)
  const [form, setForm] = useState(() => ({
    websiteReminders: Boolean(preferences.websiteReminders),
    whatsappReminders: Boolean(preferences.whatsappReminders),
    phoneNumber: preferences.phoneNumber || user?.phone || "+91 98765 43210",
    whatsappConsent: Boolean(preferences.whatsappConsent),
    defaultLeadTimeMinutes: preferences.defaultLeadTimeMinutes ?? 10,
    timezone: preferences.timezone || "Asia/Kolkata",
    gracePeriodMinutes: preferences.gracePeriodMinutes ?? 60,
  }));
  const [phoneError, setPhoneError] = useState("");
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  useEffect(() => {
    let active = true;

    getMyProfile()
      .then((profile) => {
        if (!active || !profile) return;
        setProfileApiError("");
        setProfileForm({
          full_name: profile.full_name || "",
          phone_number: profile.phone_number || "",
          date_of_birth: profile.date_of_birth || "",
          timezone: profile.timezone || "Asia/Kolkata",
          preferred_language: profile.preferred_language || "en",
        });
        updateUserProfileState(profile);
      })
      .catch((err) => {
        if (!active) return;
        setProfileApiError(
          err?.message ||
            "Profile API could not be reached. Ensure the Flask backend is running."
        );
      })
      .finally(() => {
        if (active) setIsLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, [updateUserProfileState]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!profileForm.full_name.trim()) {
      nextErrors.full_name = "Full name is required.";
    }
    if (
      profileForm.phone_number.trim() &&
      !/^\+?[0-9][0-9\s\-()]{6,19}$/.test(profileForm.phone_number.trim())
    ) {
      nextErrors.phone_number =
        "Enter a valid phone number (7–20 digits/spaces/+/-/()).";
    }
    setProfileErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSavingProfile(true);
    setProfileApiError("");
    try {
      const updated = await updateMyProfile({
        full_name: profileForm.full_name.trim(),
        phone_number: profileForm.phone_number.trim() || null,
        date_of_birth: profileForm.date_of_birth || null,
        timezone: profileForm.timezone,
        preferred_language: profileForm.preferred_language,
      });
      if (updated) {
        updateUserProfileState(updated);
        setProfileForm({
          full_name: updated.full_name || "",
          phone_number: updated.phone_number || "",
          date_of_birth: updated.date_of_birth || "",
          timezone: updated.timezone || "Asia/Kolkata",
          preferred_language: updated.preferred_language || "en",
        });
      }
      toast.success("Profile updated in Supabase PostgreSQL.");
    } catch (err) {
      const details = Array.isArray(err?.details) ? err.details : [];
      if (details.length > 0) {
        const mapped = {};
        details.forEach((d) => {
          if (d?.field) mapped[d.field] = d.message;
        });
        setProfileErrors(mapped);
      }
      const message = err?.message || "Unable to update user profile.";
      setProfileApiError(message);
      toast.error(message);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSubmitPrefs = async (e) => {
    e.preventDefault();
    if (
      form.whatsappReminders &&
      form.phoneNumber.replace(/\D/g, "").length < 7
    ) {
      setPhoneError("Enter a valid phone number with country code.");
      return;
    }

    setPhoneError("");
    setIsSavingPrefs(true);
    try {
      await updateReminderPreferences(form);
      toast.success("Medication reminder preferences saved (demo simulation).");
    } catch {
      toast.error("Unable to save reminder preferences.");
    } finally {
      setIsSavingPrefs(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6 max-w-4xl"
    >
      {/* Authenticated User Profile Card */}
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
              <User className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Account & Profile</CardTitle>
                <Badge variant="success">
                  <ShieldCheck className="h-3 w-3 mr-1 inline" />
                  Supabase Verified
                </Badge>
              </div>
              <CardDescription>
                Manage your authenticated profile stored in Supabase PostgreSQL (protected by Row Level Security).
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {profileApiError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900">
              <AlertCircle className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <span>{profileApiError}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Email address"
                value={user?.email || ""}
                readOnly
                disabled
                helperText="Managed by Supabase Authentication."
              />

              <Input
                label="Full name"
                value={profileForm.full_name}
                onChange={(e) => {
                  setProfileForm((p) => ({ ...p, full_name: e.target.value }));
                  if (profileErrors.full_name) {
                    setProfileErrors((prev) => ({ ...prev, full_name: "" }));
                  }
                }}
                error={profileErrors.full_name}
                disabled={isLoadingProfile}
                required
              />

              <Input
                label="Phone number"
                placeholder="+91 98765 43210"
                value={profileForm.phone_number}
                onChange={(e) => {
                  setProfileForm((p) => ({
                    ...p,
                    phone_number: e.target.value,
                  }));
                  if (profileErrors.phone_number) {
                    setProfileErrors((prev) => ({ ...prev, phone_number: "" }));
                  }
                }}
                error={profileErrors.phone_number}
                disabled={isLoadingProfile}
              />

              <Input
                label="Date of birth"
                type="date"
                value={profileForm.date_of_birth}
                onChange={(e) => {
                  setProfileForm((p) => ({
                    ...p,
                    date_of_birth: e.target.value,
                  }));
                  if (profileErrors.date_of_birth) {
                    setProfileErrors((prev) => ({
                      ...prev,
                      date_of_birth: "",
                    }));
                  }
                }}
                error={profileErrors.date_of_birth}
                disabled={isLoadingProfile}
              />

              <div>
                <label
                  htmlFor="profile-timezone"
                  className="flex items-center gap-1.5 text-sm font-medium text-[#0F172A] mb-1.5"
                >
                  <Globe className="h-3.5 w-3.5 text-[#0D9488]" />
                  Profile timezone
                </label>
                <select
                  id="profile-timezone"
                  value={profileForm.timezone}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, timezone: e.target.value }))
                  }
                  disabled={isLoadingProfile}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
                {profileErrors.timezone && (
                  <p className="mt-1 text-xs font-medium text-[#EF4444]">
                    {profileErrors.timezone}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="profile-language"
                  className="block text-sm font-medium text-[#0F172A] mb-1.5"
                >
                  Preferred language
                </label>
                <select
                  id="profile-language"
                  value={profileForm.preferred_language}
                  onChange={(e) =>
                    setProfileForm((p) => ({
                      ...p,
                      preferred_language: e.target.value,
                    }))
                  }
                  disabled={isLoadingProfile}
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isSavingProfile || isLoadingProfile}
                leftIcon={<Save className="h-4 w-4" />}
              >
                Save Profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Medication Reminders Settings (Simulated Demo Workspace) */}
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Medication Reminders</CardTitle>
                <Badge variant="warning">Simulated Demo Feature</Badge>
              </div>
              <CardDescription>
                Demo reminder simulation preferences. Real WhatsApp and backend reminder jobs will be connected in later phases.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmitPrefs} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 cursor-pointer">
                <div className="flex items-start gap-3">
                  <Bell className="h-5 w-5 text-[#0D9488] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      Website reminders
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Show simulated reminders in the MedAware Notification Centre.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={form.websiteReminders}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, websiteReminders: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                />
              </label>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 cursor-pointer">
                <div className="flex items-start gap-3">
                  <MessageSquare className="h-5 w-5 text-[#10B981] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      WhatsApp reminders
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Simulated preference only — no real WhatsApp messages are sent yet.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={form.whatsappReminders}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      whatsappReminders: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                />
              </label>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
              <Input
                label="Reminder phone number (with country code)"
                placeholder="+91 98765 43210"
                value={form.phoneNumber}
                onChange={(e) => {
                  setForm((p) => ({ ...p, phoneNumber: e.target.value }));
                  if (phoneError) setPhoneError("");
                }}
                error={phoneError}
                helperText="Include country code, e.g. +91 for India or +1 for US/Canada."
              />

              <label className="flex items-start gap-2.5 text-xs text-[#64748B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.whatsappConsent}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, whatsappConsent: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                />
                <span>
                  I consent to receive simulated WhatsApp medication reminder previews once backend integration is enabled.
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="settings-lead-time"
                  className="flex items-center gap-1.5 text-sm font-medium text-[#0F172A] mb-1.5"
                >
                  <Clock className="h-3.5 w-3.5 text-[#0D9488]" />
                  Default lead time
                </label>
                <select
                  id="settings-lead-time"
                  value={form.defaultLeadTimeMinutes}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      defaultLeadTimeMinutes: Number(e.target.value),
                    }))
                  }
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                >
                  {LEAD_TIME_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="settings-timezone"
                  className="flex items-center gap-1.5 text-sm font-medium text-[#0F172A] mb-1.5"
                >
                  <Globe className="h-3.5 w-3.5 text-[#0D9488]" />
                  Demo schedule timezone
                </label>
                <select
                  id="settings-timezone"
                  value={form.timezone}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, timezone: e.target.value }))
                  }
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="settings-grace-period"
                  className="flex items-center gap-1.5 text-sm font-medium text-[#0F172A] mb-1.5"
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-[#F59E0B]" />
                  Missed-dose grace period
                </label>
                <select
                  id="settings-grace-period"
                  value={form.gracePeriodMinutes}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      gracePeriodMinutes: Number(e.target.value),
                    }))
                  }
                  className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                >
                  {GRACE_PERIOD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5 flex items-start gap-2.5 text-xs text-[#64748B]">
              <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <span>
                Reminder delivery and medication tracking remain simulated frontend preview modules and are not migrated into your Supabase account yet.
              </span>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="outline"
                size="md"
                isLoading={isSavingPrefs}
                leftIcon={<Save className="h-4 w-4" />}
              >
                Save Reminder Simulation
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </motion.div>
  );
}
