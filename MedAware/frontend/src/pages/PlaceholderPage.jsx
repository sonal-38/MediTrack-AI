import React, { useMemo } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bot,
  CalendarClock,
  Clock,
  History,
  Pill,
  Settings,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";

const PLACEHOLDER_CONFIG = {
  medicines: {
    title: "My Medicines",
    icon: Pill,
    badge: "Phase 2 Module",
    description:
      "Full prescription inventory management, pharmacy bill OCR extraction, and refill tracking will be connected to the Flask + Supabase backend.",
    plannedCapabilities: [
      "Upload & extract medicines from pharmacy bills",
      "Edit strengths, dosage instructions, and prescriber notes",
      "Archive completed courses safely",
    ],
    previewType: "medicines",
  },
  schedule: {
    title: "Medication Schedule",
    icon: CalendarClock,
    badge: "Phase 3 Module",
    description:
      "The interactive medication scheduling interface will be implemented in Phase 3, allowing you to confirm daily times, meal rules, and WhatsApp reminder preferences.",
    plannedCapabilities: [
      "Morning, afternoon, evening, and bedtime schedule builder",
      "Flexible interval rules and quiet-hours preferences",
      "WhatsApp reminder opt-in & delivery logs",
    ],
    previewType: "doses",
  },
  "medication-history": {
    title: "Medication History",
    icon: History,
    badge: "Phase 2 Module",
    description:
      "Searchable chronological dose logs showing taken, skipped, and adjusted doses across weeks and months.",
    plannedCapabilities: [
      "Filter adherence logs by medicine or date range",
      "Review historical dose timestamps",
      "Export clean records for clinic visits",
    ],
  },
  assistant: {
    title: "AI Health Assistant",
    icon: Bot,
    badge: "Phase 3 AI Integration",
    description:
      "Interactive conversational assistant for logging symptoms and exploring general medication timing information with safety guardrails.",
    plannedCapabilities: [
      "Structured symptom check-in conversations",
      "Informational notes highlighting possible medication associations",
      "Safety reminders to consult a healthcare professional",
    ],
  },
  symptoms: {
    title: "Symptom History",
    icon: Activity,
    badge: "Phase 2 Module",
    description:
      "Detailed timeline of your logged symptoms, severity trends, and possible medication associations for clinician review.",
    plannedCapabilities: [
      "Track symptom duration and severity changes",
      "Correlate timing alongside active medications",
      "Generate pre-visit discussion summaries",
    ],
    previewType: "symptoms",
  },
  reports: {
    title: "Reports & Analytics",
    icon: BarChart3,
    badge: "Phase 2 Module",
    description:
      "Monthly adherence charts, consistency insights, and printable health summaries designed for sharing with your doctor.",
    plannedCapabilities: [
      "Multi-week adherence breakdown per medication",
      "Downloadable PDF summary for appointments",
      "Symptom frequency overview",
    ],
  },
  doctors: {
    title: "Consult Doctor",
    icon: Stethoscope,
    badge: "Phase 3 Module",
    description:
      "Prepare clinician-ready medication & symptom summaries and connect with healthcare professionals for follow-up consultations.",
    plannedCapabilities: [
      "Share read-only medication & symptom snapshots",
      "Schedule follow-up telehealth or clinic check-ins",
      "Keep pre-appointment question checklists",
    ],
  },
  settings: {
    title: "Settings",
    icon: Settings,
    badge: "Phase 2 Module",
    description:
      "Manage account profile details, reminder channels, timezone preferences, and privacy controls.",
    plannedCapabilities: [
      "Profile, phone number, and timezone configuration",
      "WhatsApp & email notification toggles",
      "Data export and session security controls",
    ],
  },
};

export default function PlaceholderPage({ section }) {
  const config = PLACEHOLDER_CONFIG[section] || PLACEHOLDER_CONFIG.medicines;
  const Icon = config.icon;
  const { medicines, todayDoses, symptomReports } = useMedication();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const selectedMedicinesForScheduling = useMemo(() => {
    if (section !== "schedule") return [];
    const stateIds = Array.isArray(location.state?.medicineIds)
      ? location.state.medicineIds
      : [];
    const queryIds = (searchParams.get("medicineIds") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const mergedIds = Array.from(new Set([...stateIds, ...queryIds]));
    if (mergedIds.length === 0) return [];
    return medicines.filter((med) => mergedIds.includes(med.id));
  }, [section, location.state, searchParams, medicines]);

  usePageTitle(config.title);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-[#0D9488]">
              <Icon className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                  {config.title}
                </h2>
                <Badge variant="warning" dot>
                  {config.badge} • Placeholder
                </Badge>
              </div>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#64748B]">
                {config.description}
              </p>
            </div>
          </div>

          <Link to="/dashboard" className="shrink-0">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Back to Overview
            </Button>
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {config.plannedCapabilities.map((item, idx) => (
            <div
              key={item}
              className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4"
            >
              <span className="text-xs font-bold text-[#0D9488]">
                Planned 0{idx + 1}
              </span>
              <p className="mt-1.5 text-sm font-medium text-[#0F172A]">{item}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-teal-100 bg-teal-50/50 p-4 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-[#0D9488] shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed text-[#0F766E]">
            Healthcare Safety Reminder: MedAware provides informational tracking only and never diagnoses conditions or confirms side effects. Always consult a healthcare professional before changing any prescribed medication.
          </p>
        </div>
      </Card>

      {section === "schedule" && selectedMedicinesForScheduling.length > 0 && (
        <Card className="border-teal-200 bg-teal-50/40">
          <CardHeader>
            <div>
              <CardTitle>Selected Medicines Queued for Scheduling</CardTitle>
              <p className="mt-1 text-xs text-[#64748B]">
                Passed from your My Medicines / OCR confirmation flow. Interactive time-slot confirmation will be implemented in Phase 3.
              </p>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {selectedMedicinesForScheduling.map((med) => (
              <div
                key={med.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200/80 bg-white px-4 py-3"
              >
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {med.name}{" "}
                    {med.strength && (
                      <span className="font-medium text-[#64748B]">
                        ({med.strength})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {med.form}
                    {med.genericName ? ` • ${med.genericName}` : ""}
                  </p>
                </div>
                <Badge variant="warning">Pending Phase 3 Schedule</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Lightweight Demo Data Preview for relevant sections */}
      {config.previewType === "medicines" && (
        <Card>
          <CardHeader>
            <CardTitle>Active Medicines (Demo Preview)</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {medicines.map((med) => (
              <div
                key={med.id}
                className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#0F172A]">
                    {med.name}
                  </span>
                  <Badge variant="success">{med.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  {med.strength} • {med.form} • {med.frequency}
                </p>
                <p className="mt-2 text-xs text-[#0F172A]">
                  {med.dosageInstructions}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {config.previewType === "doses" && (
        <Card>
          <CardHeader>
            <CardTitle>Today&apos;s Scheduled Slots (Demo Preview)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {todayDoses.map((dose) => (
              <div
                key={dose.id}
                className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <Clock className="h-4 w-4 text-[#0D9488]" />
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {dose.medicineName} ({dose.strength})
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {dose.scheduledTime} • {dose.dosageInstructions}
                    </p>
                  </div>
                </div>
                <Badge
                  variant={
                    dose.status === "taken"
                      ? "success"
                      : dose.status === "skipped"
                        ? "neutral"
                        : "primary"
                  }
                >
                  {dose.status}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {config.previewType === "symptoms" && (
        <Card>
          <CardHeader>
            <CardTitle>Logged Symptoms (Demo Preview)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {symptomReports.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {item.symptom}
                  </p>
                  <Badge variant={item.severity === "Moderate" ? "warning" : "info"}>
                    {item.severity}
                  </Badge>
                </div>
                <p className="mt-1 text-xs font-medium text-[#0D9488]">
                  {item.possibleAssociation}
                </p>
                <p className="mt-1.5 text-xs text-[#64748B]">
                  {item.date} — {item.guidance}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
