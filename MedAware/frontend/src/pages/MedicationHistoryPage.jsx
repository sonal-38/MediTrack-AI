import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  History,
  RotateCcw,
  Search,
  SkipForward,
  Table2,
  TrendingUp,
} from "lucide-react";
import { CorrectStatusModal } from "../components/dashboard/CorrectStatusModal";
import { DoseStatusBadge } from "../components/schedule/DoseStatusBadge";
import { MonthlyCalendar } from "../components/schedule/MonthlyCalendar";
import {
  Button,
  Card,
  CardSkeleton,
  EmptyState,
} from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { getAdherenceSummary } from "../services/adherenceService";
import { getDoseHistory } from "../services/doseService";
import { cn } from "../utils/cn";
import {
  addDaysIso,
  formatIsoShortDate,
  getCurrentMinutesInTimezone,
  time24ToMinutes,
} from "../utils/dateUtils";

export default function MedicationHistoryPage() {
  usePageTitle("Medication History");
  const { user, isAuthenticated } = useAuth();
  const {
    medicines,
    doseLogs,
    preferences,
    todayIso,
    isLoading,
    updateDoseStatus,
  } = useMedication();

  const [fromDate, setFromDate] = useState(() => addDaysIso(todayIso, -14));
  const [toDate, setToDate] = useState(() => todayIso);
  const [medicineFilter, setMedicineFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState("table"); // table | calendar
  const [correctTarget, setCorrectTarget] = useState(null);
  const [page, setPage] = useState(1);

  const [apiHistory, setApiHistory] = useState({
    items: [],
    total: 0,
    totalPages: 0,
  });
  const [apiSummary, setApiSummary] = useState(null);
  const [apiError, setApiError] = useState("");
  const [historyTick, setHistoryTick] = useState(0);

  const userTimezone = preferences?.timezone || "Asia/Kolkata";

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return undefined;
    let active = true;
    Promise.all([
      getDoseHistory({
        startDate: fromDate || undefined,
        endDate: toDate || undefined,
        medicineId: medicineFilter,
        status: statusFilter,
        search: searchQuery,
        timezone: userTimezone,
        page: viewMode === "calendar" ? 1 : page,
        limit: viewMode === "calendar" ? 100 : 15,
      }),
      getAdherenceSummary({
        startDate: fromDate || undefined,
        endDate: toDate || undefined,
        medicineId: medicineFilter,
        timezone: userTimezone,
      }),
    ])
      .then(([histRes, sumRes]) => {
        if (!active) return;
        setApiHistory(histRes);
        setApiSummary(sumRes);
        setApiError("");
      })
      .catch((err) => {
        if (!active) return;
        setApiError(err?.message || "Unable to load medication history.");
      });
    return () => {
      active = false;
    };
  }, [
    isAuthenticated,
    user?.id,
    fromDate,
    toDate,
    medicineFilter,
    statusFilter,
    searchQuery,
    userTimezone,
    page,
    viewMode,
    historyTick,
  ]);

  const nowMinutes = getCurrentMinutesInTimezone(userTimezone);

  // Eligible historical & current-window doses (excludes future doses and cancelled doses)
  const eligibleFilteredRecords = useMemo(() => {
    if (isAuthenticated && user?.id) {
      return (apiHistory.items || []).filter(
        (d) => (d.effectiveStatus || d.status) !== "cancelled"
      );
    }

    const q = searchQuery.trim().toLowerCase();

    return doseLogs
      .filter((d) => {
        const status = d.effectiveStatus || d.status;
        if (status === "cancelled") return false;
        if (d.scheduledDate > todayIso) return false;
        if (
          d.scheduledDate === todayIso &&
          status === "upcoming" &&
          time24ToMinutes(d.scheduledTime24) > nowMinutes
        ) {
          return false;
        }
        if (fromDate && d.scheduledDate < fromDate) return false;
        if (toDate && d.scheduledDate > toDate) return false;
        if (medicineFilter !== "all" && d.medicineId !== medicineFilter) {
          return false;
        }
        if (statusFilter !== "all" && status !== statusFilter) {
          return false;
        }
        if (q) {
          const match =
            d.medicineName.toLowerCase().includes(q) ||
            (d.skipReason || "").toLowerCase().includes(q) ||
            (d.statusNotes || "").toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.scheduledDate !== b.scheduledDate) {
          return b.scheduledDate.localeCompare(a.scheduledDate);
        }
        return (
          time24ToMinutes(b.scheduledTime24) - time24ToMinutes(a.scheduledTime24)
        );
      });
  }, [
    isAuthenticated,
    user?.id,
    apiHistory.items,
    doseLogs,
    todayIso,
    nowMinutes,
    fromDate,
    toDate,
    medicineFilter,
    statusFilter,
    searchQuery,
  ]);

  // Adherence stats over the filtered date/medicine scope (before status filter narrows)
  const stats = useMemo(() => {
    if (isAuthenticated && user?.id && apiSummary) {
      return {
        totalScheduled: apiSummary.total_eligible_doses ?? 0,
        taken: apiSummary.taken_doses ?? 0,
        missed: apiSummary.missed_doses ?? 0,
        skipped: apiSummary.skipped_doses ?? 0,
        adherenceDisplay: apiSummary.adherence_display || "N/A",
      };
    }

    const scope = doseLogs.filter((d) => {
      const status = d.effectiveStatus || d.status;
      if (status === "cancelled") return false;
      if (d.scheduledDate > todayIso) return false;
      if (
        d.scheduledDate === todayIso &&
        status === "upcoming" &&
        time24ToMinutes(d.scheduledTime24) > nowMinutes
      ) {
        return false;
      }
      if (fromDate && d.scheduledDate < fromDate) return false;
      if (toDate && d.scheduledDate > toDate) return false;
      if (medicineFilter !== "all" && d.medicineId !== medicineFilter) {
        return false;
      }
      return true;
    });

    const totalScheduled = scope.length;
    const taken = scope.filter((d) => d.effectiveStatus === "taken").length;
    const missed = scope.filter((d) => d.effectiveStatus === "missed").length;
    const skipped = scope.filter((d) => d.effectiveStatus === "skipped").length;
    const adherenceDisplay =
      totalScheduled > 0 ? `${Math.round((taken / totalScheduled) * 100)}%` : "N/A";

    return { totalScheduled, taken, missed, skipped, adherenceDisplay };
  }, [
    isAuthenticated,
    user?.id,
    apiSummary,
    doseLogs,
    todayIso,
    nowMinutes,
    fromDate,
    toDate,
    medicineFilter,
  ]);

  const summaryCards = [
    {
      label: "Total scheduled doses",
      value: stats.totalScheduled,
      icon: ClipboardList,
      iconClass: "bg-teal-50 text-[#0D9488]",
    },
    {
      label: "Taken doses",
      value: stats.taken,
      icon: CheckCircle2,
      iconClass: "bg-emerald-50 text-[#10B981]",
    },
    {
      label: "Missed doses",
      value: stats.missed,
      icon: AlertCircle,
      iconClass: "bg-red-50 text-[#EF4444]",
    },
    {
      label: "Skipped doses",
      value: stats.skipped,
      icon: SkipForward,
      iconClass: "bg-slate-100 text-[#64748B]",
    },
    {
      label: "Adherence percentage",
      value: stats.adherenceDisplay,
      icon: TrendingUp,
      iconClass: "bg-amber-50 text-[#F59E0B]",
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <CardSkeleton className="h-72" />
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
      {/* Header */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
            Medication History
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Review your medication activity and adherence.
          </p>
        </div>

        <div
          className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1 self-start"
          role="group"
          aria-label="Select history view mode"
        >
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
              viewMode === "table"
                ? "bg-white text-[#0D9488] shadow-soft"
                : "text-[#64748B] hover:text-[#0F172A]"
            )}
          >
            <Table2 className="h-4 w-4" />
            Table View
          </button>
          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
              viewMode === "calendar"
                ? "bg-white text-[#0D9488] shadow-soft"
                : "text-[#64748B] hover:text-[#0F172A]"
            )}
          >
            <CalendarDays className="h-4 w-4" />
            Calendar View
          </button>
        </div>
      </section>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {summaryCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} hoverable padding="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    {item.label}
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-[#0F172A]">
                    {item.value}
                  </p>
                </div>
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.iconClass}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Filters */}
      <Card padding="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12 items-end">
          <div className="xl:col-span-3">
            <label
              htmlFor="history-search"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
              <input
                id="history-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search medicine, reason, notes..."
                className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] pl-9 pr-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
              />
            </div>
          </div>

          <div className="xl:col-span-2">
            <label
              htmlFor="history-from-date"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              From date
            </label>
            <input
              id="history-from-date"
              type="date"
              value={fromDate}
              max={toDate || todayIso}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div className="xl:col-span-2">
            <label
              htmlFor="history-to-date"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              To date
            </label>
            <input
              id="history-to-date"
              type="date"
              value={toDate}
              min={fromDate}
              max={todayIso}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div className="xl:col-span-3">
            <label
              htmlFor="history-medicine-filter"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Medicine
            </label>
            <select
              id="history-medicine-filter"
              value={medicineFilter}
              onChange={(e) => setMedicineFilter(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              <option value="all">All Medicines</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.strength ? `(${m.strength})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-2">
            <label
              htmlFor="history-status-filter"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Status
            </label>
            <select
              id="history-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            >
              <option value="all">All Statuses</option>
              <option value="taken">Taken</option>
              <option value="pending">Pending</option>
              <option value="missed">Missed</option>
              <option value="skipped">Skipped</option>
            </select>
          </div>
        </div>
      </Card>

      {apiError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {apiError}
        </div>
      )}

      {/* Main Content */}
      {viewMode === "calendar" ? (
        <MonthlyCalendar
          doseLogs={isAuthenticated && user?.id ? apiHistory.items : doseLogs}
          todayIso={todayIso}
          onSelectAction={(dose) => setCorrectTarget(dose)}
        />
      ) : eligibleFilteredRecords.length === 0 ? (
        <EmptyState
          icon={History}
          title="No medication history records found"
          description="Try widening your date range or resetting your medicine and status filters."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setFromDate(addDaysIso(todayIso, -14));
                setToDate(todayIso);
                setMedicineFilter("all");
                setStatusFilter("all");
                setSearchQuery("");
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <Card padding="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="px-4 py-3.5">Medicine</th>
                  <th className="px-4 py-3.5">Scheduled Date</th>
                  <th className="px-4 py-3.5">Scheduled Time</th>
                  <th className="px-4 py-3.5">Actual Taken Time</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Skip Reason</th>
                  <th className="px-4 py-3.5">Notes</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {eligibleFilteredRecords.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-bold text-[#0F172A]">
                        {row.medicineName}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {row.strength || "Dose"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[#0F172A]">
                      {formatIsoShortDate(row.scheduledDate)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs font-medium text-[#0F172A]">
                      {row.scheduledTime}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[#64748B]">
                      {row.actualTakenTime || "—"}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <DoseStatusBadge status={row.effectiveStatus} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[#64748B]">
                      {row.skipReason || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B] max-w-xs truncate">
                      {row.statusNotes || row.notes || "—"}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                        onClick={() => setCorrectTarget(row)}
                      >
                        Correct Status
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {isAuthenticated && user?.id && apiHistory.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
              <span>
                Showing page {page} of {apiHistory.totalPages} ({apiHistory.total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= apiHistory.totalPages}
                  rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setPage((p) => Math.min(apiHistory.totalPages, p + 1))
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <CorrectStatusModal
        dose={correctTarget}
        isOpen={Boolean(correctTarget)}
        onClose={() => setCorrectTarget(null)}
        onSave={async (doseId, payload) => {
          const updated = await updateDoseStatus(doseId, payload);
          setHistoryTick((t) => t + 1);
          return updated;
        }}
      />
    </motion.div>
  );
}
