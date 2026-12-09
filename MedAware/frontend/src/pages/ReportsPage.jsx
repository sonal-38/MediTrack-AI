import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { DoctorReportConfigModal } from "../components/reports/DoctorReportConfigModal";
import { MedicationAnalyticsCharts } from "../components/reports/MedicationAnalyticsCharts";
import { ReportHistoryList } from "../components/reports/ReportHistoryList";
import { SymptomAnalyticsPanel } from "../components/reports/SymptomAnalyticsPanel";
import { Button, Card, CardSkeleton, EmptyState } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  getAdherenceByMedicine as getRealAdherenceByMedicine,
  getAdherenceSummary as getRealAdherenceSummary,
  getDailyAdherence as getRealDailyAdherence,
  getMonthlyAdherence as getRealMonthlyAdherence,
  getWeeklyAdherence as getRealWeeklyAdherence,
} from "../services/adherenceService";
import {
  getAdherenceSummary,
  getDateRangeBounds,
} from "../services/analyticsService";
import { buildReportSnapshot } from "../services/reportService";
import { cn } from "../utils/cn";
import { addDaysIso } from "../utils/dateUtils";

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

export default function ReportsPage() {
  usePageTitle("Health Reports & Analytics");
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const {
    medicines,
    schedules,
    doseLogs,
    symptomReports,
    generatedReports,
    preferences,
    todayIso,
    isLoading,
    generateDoctorReport,
    deleteDoctorReport,
  } = useMedication();

  const [activeTab, setActiveTab] = useState("overview");
  const [datePreset, setDatePreset] = useState("this_month");
  const [customFrom, setCustomFrom] = useState(() => addDaysIso(todayIso, -29));
  const [customTo, setCustomTo] = useState(() => todayIso);
  const [medicineFilter, setMedicineFilter] = useState("all");
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [realAdherenceData, setRealAdherenceData] = useState(null);
  const [adherenceError, setAdherenceError] = useState("");

  const userTimezone = preferences?.timezone || "Asia/Kolkata";

  const dateRange = useMemo(
    () =>
      getDateRangeBounds(datePreset, todayIso, {
        fromDate: customFrom,
        toDate: customTo,
      }),
    [datePreset, customFrom, customTo, todayIso]
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.id || !dateRange.fromDate || !dateRange.toDate) {
      return undefined;
    }
    let active = true;
    const filters = {
      startDate: dateRange.fromDate,
      endDate: dateRange.toDate,
      medicineId: medicineFilter,
      timezone: userTimezone,
    };
    Promise.all([
      getRealAdherenceSummary(filters),
      getRealDailyAdherence(filters),
      getRealWeeklyAdherence(filters),
      getRealMonthlyAdherence(filters),
      getRealAdherenceByMedicine(filters),
    ])
      .then(([summaryRes, dailyRes, weeklyRes, monthlyRes, medRes]) => {
        if (!active) return;
        setAdherenceError("");
        setRealAdherenceData({
          summary: summaryRes,
          daily: (dailyRes?.items || []).map((row) => ({
            date: row.date,
            label: row.date ? row.date.slice(5) : row.day_label,
            adherencePercentage: row.adherence_percentage ?? null,
            taken: row.taken_doses ?? 0,
            missed: row.missed_doses ?? 0,
            skipped: row.skipped_doses ?? 0,
            totalEligible: row.total_eligible_doses ?? 0,
          })),
          weekly: (weeklyRes?.items || []).map((row) => ({
            label: row.label,
            adherencePercentage: row.adherence_percentage ?? null,
            taken: row.taken_doses ?? 0,
            missed: row.missed_doses ?? 0,
            skipped: row.skipped_doses ?? 0,
            totalEligible: row.total_eligible_doses ?? 0,
          })),
          monthly: (monthlyRes?.items || []).map((row) => ({
            label: row.label,
            adherencePercentage: row.adherence_percentage ?? null,
            taken: row.taken_doses ?? 0,
            missed: row.missed_doses ?? 0,
            skipped: row.skipped_doses ?? 0,
            totalEligible: row.total_eligible_doses ?? 0,
          })),
          byMedicine: (medRes?.items || []).map((row) => ({
            medicineId: row.medicine_id,
            displayName: row.strength
              ? `${row.medicine_name} (${row.strength})`
              : row.medicine_name,
            adherenceLabel: row.adherence_display || "N/A",
            adherencePercentage: row.adherence_percentage ?? null,
            taken: row.taken_doses ?? 0,
            totalEligible: row.total_eligible_doses ?? 0,
          })),
        });
      })
      .catch((err) => {
        if (!active) return;
        setAdherenceError(err?.message || "Unable to load live adherence analytics.");
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, dateRange.fromDate, dateRange.toDate, medicineFilter, userTimezone]);

  const analyticsOptions = useMemo(
    () => ({
      doseLogs,
      symptomReports,
      medicineId: medicineFilter,
      timezone: userTimezone,
      gracePeriodMinutes: preferences?.gracePeriodMinutes ?? 60,
    }),
    [doseLogs, symptomReports, medicineFilter, userTimezone, preferences]
  );

  const localSummary = useMemo(
    () => getAdherenceSummary(dateRange, analyticsOptions),
    [dateRange, analyticsOptions]
  );

  const summary = useMemo(() => {
    if (isAuthenticated && user?.id && realAdherenceData?.summary) {
      const s = realAdherenceData.summary;
      return {
        ...localSummary,
        adherenceLabel: s.adherence_display || "N/A",
        totalScheduled: s.total_eligible_doses ?? 0,
        taken: s.taken_doses ?? 0,
        missed: s.missed_doses ?? 0,
        skipped: s.skipped_doses ?? 0,
      };
    }
    return localSummary;
  }, [isAuthenticated, user?.id, realAdherenceData, localSummary]);

  const summaryCards = [
    {
      label: "Medication adherence",
      value: summary.adherenceLabel,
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
      value: summary.confirmedSymptomsCount,
      icon: Activity,
      iconClass: "bg-amber-50 text-[#F59E0B]",
    },
    {
      label: "Ongoing symptoms",
      value: summary.ongoingSymptomsCount,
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
      {adherenceError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {adherenceError}
        </div>
      )}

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
          onClick={() => setReportModalOpen(true)}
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
      {activeTab === "overview" && (
        <div className="space-y-6">
          {summary.totalScheduled === 0 ? (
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
            <MedicationAnalyticsCharts
              dateRange={dateRange}
              analyticsOptions={analyticsOptions}
              realData={isAuthenticated && user?.id ? realAdherenceData : null}
              compactOverview
            />
          )}
        </div>
      )}

      {activeTab === "medication" && (
        <MedicationAnalyticsCharts
          dateRange={dateRange}
          analyticsOptions={analyticsOptions}
          realData={isAuthenticated && user?.id ? realAdherenceData : null}
        />
      )}

      {activeTab === "symptom" && (
        <SymptomAnalyticsPanel
          dateRange={dateRange}
          analyticsOptions={analyticsOptions}
        />
      )}

      {activeTab === "doctor" && (
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Doctor Reports Builder
                </h3>
                <p className="text-sm text-[#64748B] mt-1">
                  Configure a structured medication and symptom summary for your next healthcare visit.
                </p>
              </div>
              <Button
                variant="primary"
                size="md"
                leftIcon={<FileText className="h-4 w-4" />}
                onClick={() => setReportModalOpen(true)}
              >
                Configure New Report
              </Button>
            </div>
          </Card>

          <ReportHistoryList
            reports={generatedReports}
            onDeleteReport={deleteDoctorReport}
            onCreateNew={() => setReportModalOpen(true)}
          />
        </div>
      )}

      <DoctorReportConfigModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        initialDateRange={dateRange}
        defaultPatientName={user?.fullName || "Alex Morgan"}
        onPreviewReport={(cfg) => {
          const snapshot = buildReportSnapshot(cfg, {
            medicines,
            schedules,
            doseLogs,
            symptomReports,
            preferences,
          });
          navigate("/reports/preview", { state: { reportSnapshot: snapshot } });
        }}
        onGenerateReport={(cfg) => {
          const saved = generateDoctorReport(cfg);
          setActiveTab("doctor");
          navigate(`/reports/preview?reportId=${encodeURIComponent(saved.id)}`, {
            state: { reportSnapshot: saved },
          });
        }}
      />
    </motion.div>
  );
}
