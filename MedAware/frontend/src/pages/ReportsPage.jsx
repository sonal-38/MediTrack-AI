import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Filter,
  SkipForward,
  TrendingUp,
} from "lucide-react";
import { Badge, Button, Card, CardSkeleton, EmptyState } from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { cn } from "../utils/cn";
import {
  addDaysIso,
  getCurrentMinutesInTimezone,
  time24ToMinutes,
} from "../utils/dateUtils";

const DATE_PRESETS = [
  { id: "this_week", label: "This Week" },
  { id: "this_month", label: "This Month" },
  { id: "last_month", label: "Last Month" },
  { id: "last_3_months", label: "Last 3 Months" },
  { id: "custom", label: "Custom Date Range" },
];

const TABS = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "medication", label: "Medication Analytics", icon: TrendingUp },
  { id: "symptom", label: "Symptom Analytics", icon: Activity },
  { id: "doctor", label: "Doctor Reports", icon: FileText },
];

function computePresetBounds(preset, todayIso) {
  const [y, m] = todayIso.split("-").map(Number);

  if (preset === "this_week") {
    return { fromDate: addDaysIso(todayIso, -6), toDate: todayIso };
  }
  if (preset === "this_month") {
    const startOfMonth = `${String(y)}-${String(m).padStart(2, "0")}-01`;
    return { fromDate: startOfMonth, toDate: todayIso };
  }
  if (preset === "last_month") {
    const firstPrev = new Date(y, m - 2, 1);
    const lastPrev = new Date(y, m - 1, 0);
    const fmt = (dt) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
        dt.getDate()
      ).padStart(2, "0")}`;
    return { fromDate: fmt(firstPrev), toDate: fmt(lastPrev) };
  }
  if (preset === "last_3_months") {
    return { fromDate: addDaysIso(todayIso, -89), toDate: todayIso };
  }
  return { fromDate: addDaysIso(todayIso, -29), toDate: todayIso };
}

export default function ReportsPage() {
  usePageTitle("Health Reports & Analytics");
  const {
    medicines,
    doseLogs,
    symptomReports,
    preferences,
    todayIso,
    isLoading,
  } = useMedication();

  const [activeTab, setActiveTab] = useState("overview");
  const [datePreset, setDatePreset] = useState("this_month");
  const [customFrom, setCustomFrom] = useState(() => addDaysIso(todayIso, -29));
  const [customTo, setCustomTo] = useState(() => todayIso);
  const [medicineFilter, setMedicineFilter] = useState("all");

  const dateRange = useMemo(() => {
    if (datePreset === "custom") {
      return { fromDate: customFrom, toDate: customTo };
    }
    return computePresetBounds(datePreset, todayIso);
  }, [datePreset, customFrom, customTo, todayIso]);

  const nowMinutes = getCurrentMinutesInTimezone(
    preferences?.timezone || "Asia/Kolkata"
  );

  // Preliminary summary computation (upgraded to analyticsService in Step 5.2)
  const summary = useMemo(() => {
    const eligibleDoses = doseLogs.filter((d) => {
      const status = d.effectiveStatus || d.status;
      if (status === "cancelled") return false;
      if (d.scheduledDate > todayIso) return false;
      if (
        d.scheduledDate === todayIso &&
        (status === "upcoming" || status === "pending") &&
        time24ToMinutes(d.scheduledTime24) <= nowMinutes
      ) {
        if (status === "pending") return false;
      }
      if (d.scheduledDate === todayIso && status === "upcoming") return false;
      if (dateRange.fromDate && d.scheduledDate < dateRange.fromDate) return false;
      if (dateRange.toDate && d.scheduledDate > dateRange.toDate) return false;
      if (medicineFilter !== "all" && d.medicineId !== medicineFilter) return false;
      return true;
    });

    const totalScheduled = eligibleDoses.length;
    const taken = eligibleDoses.filter((d) => d.effectiveStatus === "taken").length;
    const missed = eligibleDoses.filter((d) => d.effectiveStatus === "missed").length;
    const skipped = eligibleDoses.filter((d) => d.effectiveStatus === "skipped").length;
    const adherencePercentage =
      totalScheduled > 0 ? Math.round((taken / totalScheduled) * 100) : null;

    const filteredSymptoms = symptomReports.filter((s) => {
      if (dateRange.fromDate && s.reportedDate < dateRange.fromDate) return false;
      if (dateRange.toDate && s.reportedDate > dateRange.toDate) return false;
      if (
        medicineFilter !== "all" &&
        !(s.associatedMedicineIds || []).includes(medicineFilter)
      ) {
        return false;
      }
      return true;
    });

    const confirmedSymptoms = filteredSymptoms.filter(
      (s) => s.confirmationStatus === "confirmed"
    ).length;
    const ongoingSymptoms = filteredSymptoms.filter(
      (s) => s.resolutionStatus === "ongoing"
    ).length;

    return {
      adherencePercentage,
      totalScheduled,
      taken,
      missed,
      skipped,
      confirmedSymptoms,
      ongoingSymptoms,
    };
  }, [doseLogs, symptomReports, dateRange, medicineFilter, todayIso, nowMinutes]);

  const summaryCards = [
    {
      label: "Medication adherence",
      value:
        summary.adherencePercentage !== null
          ? `${summary.adherencePercentage}%`
          : "Unavailable",
      icon: TrendingUp,
      iconClass: "bg-teal-50 text-[#0D9488]",
    },
    {
      label: "Total scheduled doses",
      value: summary.totalScheduled,
      icon: ClipboardList,
      iconClass: "bg-sky-50 text-sky-600",
    },
    {
      label: "Taken doses",
      value: summary.taken,
      icon: CheckCircle2,
      iconClass: "bg-emerald-50 text-[#10B981]",
    },
    {
      label: "Missed doses",
      value: summary.missed,
      icon: AlertCircle,
      iconClass: "bg-red-50 text-[#EF4444]",
    },
    {
      label: "Skipped doses",
      value: summary.skipped,
      icon: SkipForward,
      iconClass: "bg-slate-100 text-[#64748B]",
    },
    {
      label: "Confirmed symptom episodes",
      value: summary.confirmedSymptoms,
      icon: Activity,
      iconClass: "bg-amber-50 text-[#F59E0B]",
    },
    {
      label: "Ongoing symptoms",
      value: summary.ongoingSymptoms,
      icon: Clock,
      iconClass: "bg-teal-50 text-[#0D9488]",
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <CardSkeleton className="h-80" />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {/* Page Header */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
            Health Reports &amp; Analytics
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Understand your medication habits, monitor symptoms and prepare for informed conversations with your doctor.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          leftIcon={<FileText className="h-4 w-4" />}
          onClick={() => setActiveTab("doctor")}
        >
          Generate Doctor Report
        </Button>
      </section>

      {/* Filters Bar */}
      <Card padding="p-4" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] mr-1">
              <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
              Period:
            </span>
            {DATE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setDatePreset(preset.id)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all",
                  datePreset === preset.id
                    ? "border-[#0D9488] bg-[#0D9488] text-white shadow-soft"
                    : "border-slate-200 bg-[#F8FAFC] text-[#64748B] hover:bg-white hover:text-[#0F172A]"
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[#64748B] shrink-0" />
            <select
              aria-label="Filter analytics by medicine"
              value={medicineFilter}
              onChange={(e) => setMedicineFilter(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs sm:text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              <option value="all">All Medicines</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.strength ? `(${m.strength})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {datePreset === "custom" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 max-w-md">
            <div>
              <label
                htmlFor="reports-from-date"
                className="block text-xs font-medium text-[#64748B] mb-1"
              >
                Start date
              </label>
              <input
                id="reports-from-date"
                type="date"
                value={customFrom}
                max={customTo || todayIso}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
              />
            </div>
            <div>
              <label
                htmlFor="reports-to-date"
                className="block text-xs font-medium text-[#64748B] mb-1"
              >
                End date
              </label>
              <input
                id="reports-to-date"
                type="date"
                value={customTo}
                min={customFrom}
                max={todayIso}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A]"
              />
            </div>
          </div>
        )}
      </Card>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {summaryCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} hoverable padding="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B] leading-snug">
                    {item.label}
                  </p>
                  <p className="mt-2 text-xl font-extrabold text-[#0F172A]">
                    {item.value}
                  </p>
                </div>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${item.iconClass}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Navigation Tabs */}
      <div
        className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2"
        role="tablist"
        aria-label="Reports and analytics sections"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all",
                active
                  ? "bg-[#0D9488] text-white shadow-soft"
                  : "bg-white border border-slate-200/80 text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {summary.totalScheduled === 0 && activeTab !== "doctor" && activeTab !== "symptom" ? (
        <EmptyState
          icon={BarChart3}
          title="No eligible medication doses in this period"
          description="Adherence is marked Unavailable when there are no eligible scheduled doses in the selected date range or medicine filter."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setDatePreset("last_3_months");
                setMedicineFilter("all");
              }}
            >
              Expand to Last 3 Months
            </Button>
          }
        />
      ) : (
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h3 className="text-base font-bold text-[#0F172A]">
              {TABS.find((t) => t.id === activeTab)?.label}
            </h3>
            <Badge variant="primary">
              {dateRange.fromDate} → {dateRange.toDate}
            </Badge>
          </div>
          <p className="text-sm text-[#64748B]">
            Detailed analytics charts and downloadable doctor reports are being connected to this tab workspace.
          </p>
        </Card>
      )}
    </motion.div>
  );
}
