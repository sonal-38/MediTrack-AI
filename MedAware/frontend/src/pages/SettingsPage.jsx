import React, { useState } from "react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  Bell,
  Clock,
  Globe,
  MessageSquare,
  Save,
  ShieldAlert,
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

const GRACE_PERIOD_OPTIONS = [
  { value: 15, label: "15 minutes" },
  { value: 30, label: "30 minutes" },
  { value: 45, label: "45 minutes" },
  { value: 60, label: "60 minutes (1 hour)" },
  { value: 90, label: "90 minutes" },
  { value: 120, label: "120 minutes (2 hours)" },
];

export default function SettingsPage() {
  usePageTitle("Settings");
  const { user } = useAuth();
  const { preferences, updateReminderPreferences } = useMedication();

  const [form, setForm] = useState(() => ({
    websiteReminders: Boolean(preferences.websiteReminders),
    whatsappReminders: Boolean(preferences.whatsappReminders),
    phoneNumber: preferences.phoneNumber || "+91 98765 43210",
    whatsappConsent: Boolean(preferences.whatsappConsent),
    defaultLeadTimeMinutes: preferences.defaultLeadTimeMinutes ?? 10,
    timezone: preferences.timezone || "Asia/Kolkata",
    gracePeriodMinutes: preferences.gracePeriodMinutes ?? 60,
  }));
  const [phoneError, setPhoneError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (
      form.whatsappReminders &&
      form.phoneNumber.replace(/\D/g, "").length < 7
    ) {
      setPhoneError("Enter a valid phone number with country code.");
      return;
    }

    setPhoneError("");
    setIsSaving(true);
    try {
      await updateReminderPreferences(form);
      toast.success("Medication reminder preferences saved (demo simulation).");
    } catch {
      toast.error("Unable to save reminder preferences.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6 max-w-4xl"
    >
      {/* Profile Card */}
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
              <User className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Account Overview</CardTitle>
                <Badge variant="primary">Demo Account</Badge>
              </div>
              <CardDescription>
                Signed-in demonstration profile details.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-100 p-3.5">
            <p className="text-xs text-[#64748B]">Full name</p>
            <p className="mt-1 font-semibold text-[#0F172A]">
              {user?.fullName || "Alex Morgan"}
            </p>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-100 p-3.5">
            <p className="text-xs text-[#64748B]">Email</p>
            <p className="mt-1 font-semibold text-[#0F172A] truncate">
              {user?.email || "alex.morgan@medaware.demo"}
            </p>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-100 p-3.5">
            <p className="text-xs text-[#64748B]">Active timezone</p>
            <p className="mt-1 font-semibold text-[#0F172A]">{form.timezone}</p>
          </div>
        </CardContent>
      </Card>

      {/* Medication Reminders Settings */}
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Medication Reminders</CardTitle>
                <Badge variant="warning">Simulated Delivery</Badge>
              </div>
              <CardDescription>
                Configure website notifications, WhatsApp reminder preferences, timezone, and missed-dose grace periods.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Channels */}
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

            {/* Phone & WhatsApp Consent */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
              <Input
                label="Phone number (with country code)"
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

            {/* Lead time, Timezone, Grace period */}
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
                  User timezone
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
                Reminder delivery is simulated inside this frontend application. Browser push permissions are not requested, and real WhatsApp integration will be connected in backend phases.
              </span>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isSaving}
                leftIcon={<Save className="h-4 w-4" />}
              >
                Save Preferences
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </motion.div>
  );
}
