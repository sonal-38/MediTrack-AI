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
import {
  confirmWhatsAppVerification,
  disconnectWhatsApp,
  getNotificationPreferences,
  requestWhatsAppVerification,
  updateNotificationPreferences,
} from "../services/notificationService";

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

  // Real Notification & WhatsApp Preferences state
  const [form, setForm] = useState(() => ({
    websiteReminders: Boolean(preferences.websiteReminders ?? true),
    whatsappReminders: Boolean(preferences.whatsappReminders),
    phoneNumber: preferences.phoneNumber || user?.phone || "",
    countryCode: "+91",
    whatsappVerified: false,
    whatsappConsent: Boolean(preferences.whatsappConsent),
    includeMedicineNames: false,
    defaultLeadTimeMinutes: preferences.defaultLeadTimeMinutes ?? 15,
    timezone: preferences.timezone || "Asia/Kolkata",
    gracePeriodMinutes: preferences.gracePeriodMinutes ?? 60,
  }));
  const [twilioInfo, setTwilioInfo] = useState({
    enabled: false,
    sandbox_mode: true,
    sender_number: "whatsapp:+14155238886",
  });
  const [otpCode, setOtpCode] = useState("");
  const [otpSentTo, setOtpSentTo] = useState("");
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [isConfirmingOtp, setIsConfirmingOtp] = useState(false);
  const [isDisconnectingWa, setIsDisconnectingWa] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  useEffect(() => {
    let active = true;
    getNotificationPreferences()
      .then((res) => {
        if (!active || !res?.preferences) return;
        const p = res.preferences;
        setForm((prev) => ({
          ...prev,
          websiteReminders: Boolean(
            p.website_notifications_enabled ?? p.website_enabled ?? true
          ),
          whatsappReminders: Boolean(p.whatsapp_enabled),
          phoneNumber: p.whatsapp_phone_number || p.whatsapp_phone || prev.phoneNumber,
          whatsappVerified: Boolean(p.whatsapp_verified),
          whatsappConsent: Boolean(p.whatsapp_consent),
          includeMedicineNames: Boolean(p.include_medicine_names),
          defaultLeadTimeMinutes: p.reminder_lead_minutes ?? 15,
          timezone: p.timezone || prev.timezone,
          gracePeriodMinutes: p.missed_dose_grace_minutes ?? 60,
        }));
        if (res.twilio) {
          setTwilioInfo(res.twilio);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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

  const handleRequestOtp = async () => {
    if (!form.phoneNumber.trim()) {
      setPhoneError("Enter your WhatsApp phone number.");
      return;
    }
    setPhoneError("");
    setIsRequestingOtp(true);
    try {
      const res = await requestWhatsAppVerification({
        phoneNumber: form.phoneNumber.trim(),
        countryCode: form.countryCode,
      });
      setOtpSentTo(res.phone_number || form.phoneNumber.trim());
      setForm((prev) => ({
        ...prev,
        phoneNumber: res.phone_number || prev.phoneNumber,
        whatsappVerified: false,
        whatsappReminders: false,
      }));
      toast.success("Verification code sent via WhatsApp.");
    } catch (err) {
      const msg = err?.message || "Unable to send verification code.";
      setPhoneError(msg);
      toast.error(msg);
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleConfirmOtp = async () => {
    if (!otpCode.trim()) {
      toast.error("Enter the 6-digit verification code.");
      return;
    }
    setIsConfirmingOtp(true);
    try {
      const res = await confirmWhatsAppVerification({
        phoneNumber: otpSentTo || form.phoneNumber.trim(),
        code: otpCode.trim(),
      });
      setForm((prev) => ({
        ...prev,
        whatsappVerified: Boolean(res.verified),
        phoneNumber: res.phone_number || prev.phoneNumber,
      }));
      setOtpCode("");
      setOtpSentTo("");
      toast.success("WhatsApp phone number verified!");
    } catch (err) {
      toast.error(err?.message || "Invalid or expired verification code.");
    } finally {
      setIsConfirmingOtp(false);
    }
  };

  const handleDisconnectWhatsApp = async () => {
    setIsDisconnectingWa(true);
    try {
      await disconnectWhatsApp();
      setForm((prev) => ({
        ...prev,
        whatsappVerified: false,
        whatsappReminders: false,
        whatsappConsent: false,
        phoneNumber: "",
      }));
      setOtpSentTo("");
      setOtpCode("");
      toast.success("WhatsApp disconnected. Medication schedules remain active.");
    } catch (err) {
      toast.error(err?.message || "Unable to disconnect WhatsApp.");
    } finally {
      setIsDisconnectingWa(false);
    }
  };

  const handleSubmitPrefs = async (e) => {
    e.preventDefault();
    if (form.whatsappReminders && !form.whatsappVerified) {
      setPhoneError("Verify your WhatsApp number before enabling WhatsApp reminders.");
      return;
    }

    setPhoneError("");
    setIsSavingPrefs(true);
    try {
      await updateNotificationPreferences({
        website_notifications_enabled: form.websiteReminders,
        whatsapp_consent: form.whatsappConsent,
        whatsapp_enabled: form.whatsappReminders,
        include_medicine_names: form.includeMedicineNames,
        reminder_lead_minutes: form.defaultLeadTimeMinutes,
        missed_dose_grace_minutes: form.gracePeriodMinutes,
        timezone: form.timezone,
      });
      await updateReminderPreferences(form).catch(() => {});
      toast.success("Notification preferences saved.");
    } catch (err) {
      toast.error(err?.message || "Unable to save reminder preferences.");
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
                      Website notifications
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Receive persistent reminders and confirmation alerts in the MedAware Notification Bell.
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
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#0F172A]">
                        WhatsApp reminders
                      </p>
                      <Badge variant={form.whatsappVerified ? "success" : "warning"}>
                        {form.whatsappVerified ? "Verified" : "Unverified"}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Two-way grouped medication reminders via Twilio WhatsApp.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={form.whatsappReminders}
                  disabled={!form.whatsappVerified || !form.whatsappConsent}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      whatsappReminders: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488] disabled:opacity-50"
                />
              </label>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
              {twilioInfo.sandbox_mode && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-xs text-[#0F172A]">
                  <strong>Twilio Sandbox Mode:</strong> Before requesting verification, send your Sandbox join code to{" "}
                  <span className="font-mono font-semibold">{twilioInfo.sender_number}</span> on WhatsApp.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label
                    htmlFor="settings-country-code"
                    className="block text-sm font-medium text-[#0F172A] mb-1.5"
                  >
                    Country code
                  </label>
                  <input
                    id="settings-country-code"
                    type="text"
                    value={form.countryCode}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, countryCode: e.target.value }))
                    }
                    placeholder="+91"
                    className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="WhatsApp phone number"
                    placeholder="9876543210 or +919876543210"
                    value={form.phoneNumber}
                    onChange={(e) => {
                      setForm((p) => ({
                        ...p,
                        phoneNumber: e.target.value,
                        whatsappVerified: false,
                        whatsappReminders: false,
                      }));
                      if (phoneError) setPhoneError("");
                    }}
                    error={phoneError}
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    isLoading={isRequestingOtp}
                    onClick={handleRequestOtp}
                  >
                    {form.whatsappVerified ? "Re-verify" : "Verify Number"}
                  </Button>
                  {form.whatsappVerified && (
                    <Button
                      type="button"
                      variant="ghost"
                      isLoading={isDisconnectingWa}
                      onClick={handleDisconnectWhatsApp}
                    >
                      Disable
                    </Button>
                  )}
                </div>
              </div>

              {otpSentTo && (
                <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                  <div className="flex-1 min-w-[180px]">
                    <Input
                      label={`Enter 6-digit code sent to ${otpSentTo}`}
                      placeholder="123456"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    isLoading={isConfirmingOtp}
                    onClick={handleConfirmOtp}
                  >
                    Confirm Code
                  </Button>
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-[#64748B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.includeMedicineNames}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      includeMedicineNames: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                />
                <span>
                  <strong>Include medicine names in WhatsApp messages</strong> (optional). When unchecked, WhatsApp messages omit medicine names and ask you to check MedAware for details.
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[#64748B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.whatsappConsent}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((p) => ({
                      ...p,
                      whatsappConsent: checked,
                      whatsappReminders: checked ? p.whatsappReminders : false,
                    }));
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                />
                <span>
                  I explicitly consent to receive medication reminders and reply confirmations via WhatsApp (processed via Twilio). Reply <strong>STOP</strong> anytime to opt out without affecting your schedules.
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
