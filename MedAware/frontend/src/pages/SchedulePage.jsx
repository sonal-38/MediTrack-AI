import React, { useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  Calendar,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  Clock,
  List,
  Plus,
} from "lucide-react";
import { DoseStatusBadge } from "../components/schedule/DoseStatusBadge";
import { MonthlyCalendar } from "../components/schedule/MonthlyCalendar";
import { ScheduleCard } from "../components/schedule/ScheduleCard";
import { ScheduleWizardModal } from "../components/schedule/ScheduleWizardModal";
import {
  Button,
  Card,
  CardSkeleton,
  ConfirmDialog,
  EmptyState,
} from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { cn } from "../utils/cn";
import {
  addDaysIso,
  formatIsoShortDate,
  getDayCodeFromIso,
  getTodayDisplayDate,
} from "../utils/dateUtils";

export default function SchedulePage() {
  usePageTitle("Medication Schedule");
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    medicines,
    schedules,
    doseLogs,
    todayDoses,
    preferences,
    todayIso,
    metrics,
    isLoading,
    schedulingError,
    createSchedule,
    updateSchedule,
    pauseSchedule,
    resumeSchedule,
    deleteSchedule,
  } = useMedication();

  // Read preselected medicine IDs if navigated from My Medicines or OCR Confirmation
  const initialQueuedIds = useMemo(() => {
    const stateIds = Array.isArray(location.state?.medicineIds)
      ? location.state.medicineIds
      : [];
    const queryIds = (searchParams.get("medicineIds") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const validConfirmedIds = new Set(medicines.map((m) => m.id));
    return Array.from(new Set([...stateIds, ...queryIds])).filter((id) =>
      validConfirmedIds.has(id)
    );
  }, [location.state, searchParams, medicines]);

  const [wizardOpen, setWizardOpen] = useState(
    () => Boolean(location.state?.medicineIds?.length || searchParams.get("medicineIds"))
  );
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [viewMode, setViewMode] = useState("list"); // list | calendar
  const [timeframeMode, setTimeframeMode] = useState("all"); // all | daily | weekly
  const [medicineFilter, setMedicineFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [pauseTarget, setPauseTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const todayDisplay = getTodayDisplayDate();

  const filteredSchedules = useMemo(() => {
    return schedules.filter((sch) => {
      if (medicineFilter !== "all" && sch.medicineId !== medicineFilter) {
        return false;
      }
      if (statusFilter !== "all" && sch.status !== statusFilter) {
        return false;
      }
      if (timeframeMode === "daily") {
        const todayCode = getDayCodeFromIso(todayIso);
        return (
          sch.status === "active" &&
          sch.startDate <= todayIso &&
          (!sch.endDate || sch.endDate >= todayIso) &&
          sch.days.includes(todayCode)
        );
      }
      return true;
    });
  }, [schedules, medicineFilter, statusFilter, timeframeMode, todayIso]);

  const weeklyScheduleDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const dateIso = addDaysIso(todayIso, idx);
      const dayCode = getDayCodeFromIso(dateIso);
      const dayDoses = doseLogs
        .filter((d) => {
          if (d.scheduledDate !== dateIso || d.effectiveStatus === "cancelled") {
            return false;
          }
          if (medicineFilter !== "all" && d.medicineId !== medicineFilter) {
            return false;
          }
          return true;
        })
        .sort((a, b) => a.scheduledTime24.localeCompare(b.scheduledTime24));
      return { dateIso, dayCode, doses: dayDoses };
    });
  }, [doseLogs, todayIso, medicineFilter]);

  const clearRouteSelectionParams = () => {
    if (searchParams.get("medicineIds")) {
      searchParams.delete("medicineIds");
      setSearchParams(searchParams, { replace: true });
    }
    if (location.state?.medicineIds) {
      navigate("/schedule", { replace: true, state: null });
    }
  };

  const handleOpenCreate = () => {
    setEditingSchedule(null);
    setWizardOpen(true);
  };

  const handleOpenEdit = (schedule) => {
    setEditingSchedule(schedule);
    setWizardOpen(true);
  };

  const handlePauseOrResume = async (schedule) => {
    if (schedule.status === "paused") {
      try {
        await resumeSchedule(schedule.id);
        toast.success(`Schedule resumed for ${schedule.medicineName}.`);
      } catch {
        toast.error("Unable to resume schedule.");
      }
    } else {
      setPauseTarget(schedule);
    }
  };

  const confirmPause = async () => {
    if (!pauseTarget) return;
    setActionLoading(true);
    try {
      await pauseSchedule(pauseTarget.id);
      toast.success(
        `Schedule paused for ${pauseTarget.medicineName}. Historical records preserved.`
      );
      setPauseTarget(null);
    } catch {
      toast.error("Unable to pause schedule.");
    } finally {
      setActionLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      await deleteSchedule(deleteTarget.id);
      toast.success(
        `Schedule deleted for ${deleteTarget.medicineName}. Past medication history preserved.`
      );
      setDeleteTarget(null);
    } catch {
      toast.error("Unable to delete schedule.");
    } finally {
      setActionLoading(false);
    }
  };

  const summaryCards = [
    {
      label: "Active schedules",
      value: metrics.activeSchedulesCount,
      icon: CalendarClock,
      iconClass: "bg-teal-50 text-[#0D9488]",
    },
    {
      label: "Today's scheduled doses",
      value: metrics.scheduledTodayCount,
      icon: Clock,
      iconClass: "bg-sky-50 text-sky-600",
    },
    {
      label: "Upcoming doses",
      value: metrics.upcomingDosesTotalCount,
      icon: CalendarDays,
      iconClass: "bg-emerald-50 text-[#10B981]",
    },
    {
      label: "Medicines without schedules",
      value: metrics.unscheduledMedicinesCount,
      icon: CalendarX2,
      iconClass: "bg-amber-50 text-[#F59E0B]",
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
      {schedulingError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {schedulingError}
        </div>
      )}

      {/* Header */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] mb-1">
            <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
            {todayDisplay}
          </span>
          <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
            Medication Schedule
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Organize your medications and stay consistent with your health routine.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={handleOpenCreate}
          disabled={medicines.length === 0}
        >
          Create Schedule
        </Button>
      </section>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} hoverable padding="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    {item.label}
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-[#0F172A]">
                    {item.value}
                  </p>
                </div>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.iconClass}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Filters & View Switcher */}
      <Card padding="p-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Medicine filter */}
            <select
              aria-label="Filter schedules by medicine"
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

            {/* Status filter */}
            <div
              className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
              role="group"
              aria-label="Filter schedules by status"
            >
              {[
                { id: "all", label: "All" },
                { id: "active", label: "Active" },
                { id: "upcoming", label: "Upcoming" },
                { id: "paused", label: "Paused" },
                { id: "completed", label: "Completed" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                    statusFilter === tab.id
                      ? "bg-white text-[#0D9488] shadow-soft"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
            {/* Daily / Weekly / All */}
            {viewMode === "list" && (
              <div
                className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
                role="group"
                aria-label="Select schedule timeframe"
              >
                {[
                  { id: "all", label: "All Schedules" },
                  { id: "daily", label: "Daily View" },
                  { id: "weekly", label: "Weekly View" },
                ].map((tf) => (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => setTimeframeMode(tf.id)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                      timeframeMode === tf.id
                        ? "bg-white text-[#0D9488] shadow-soft"
                        : "text-[#64748B] hover:text-[#0F172A]"
                    )}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>
            )}

            {/* List / Calendar */}
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
              role="group"
              aria-label="Select schedule view mode"
            >
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                  viewMode === "list"
                    ? "bg-white text-[#0D9488] shadow-soft"
                    : "text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                <List className="h-4 w-4" />
                List View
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
          </div>
        </div>
      </Card>

      {/* Main Content */}
      {viewMode === "calendar" ? (
        <MonthlyCalendar doseLogs={doseLogs} todayIso={todayIso} />
      ) : timeframeMode === "weekly" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {weeklyScheduleDays.map((day) => (
            <Card key={day.dateIso} padding="p-4" className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div>
                  <p className="text-xs font-bold text-[#0D9488]">
                    {day.dayCode}
                    {day.dateIso === todayIso ? " • Today" : ""}
                  </p>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {formatIsoShortDate(day.dateIso)}
                  </p>
                </div>
                <span className="text-xs font-medium text-[#64748B]">
                  {day.doses.length} dose(s)
                </span>
              </div>

              {day.doses.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4 text-center">
                  No doses scheduled.
                </p>
              ) : (
                <div className="space-y-2">
                  {day.doses.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F172A] truncate">
                          {d.medicineName}
                        </span>
                        <DoseStatusBadge status={d.effectiveStatus} />
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        {d.scheduledTime}
                        {d.prescribedDosage ? ` • ${d.prescribedDosage}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {timeframeMode === "daily" && (
            <Card padding="p-4" className="bg-teal-50/40 border-teal-200/70">
              <p className="text-xs font-semibold text-[#0F766E]">
                Daily View: Showing schedules active today ({todayDoses.length} scheduled doses).
              </p>
            </Card>
          )}

          {filteredSchedules.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No matching schedules"
              description="Create a medication schedule or adjust your filters to see schedules."
              action={
                <Button variant="primary" onClick={handleOpenCreate}>
                  Create Schedule
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredSchedules.map((sch) => (
                <ScheduleCard
                  key={sch.id}
                  schedule={sch}
                  onEdit={handleOpenEdit}
                  onPauseOrResume={handlePauseOrResume}
                  onDelete={(item) => setDeleteTarget(item)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Multi-step Schedule Wizard */}
      <ScheduleWizardModal
        isOpen={wizardOpen}
        onClose={() => {
          setWizardOpen(false);
          setEditingSchedule(null);
          clearRouteSelectionParams();
        }}
        medicines={medicines.filter(
          (m) => m.status !== "Archived" && m.status !== "archived"
        )}
        preferences={preferences}
        editingSchedule={editingSchedule}
        queuedMedicineIds={initialQueuedIds}
        onSaveSchedule={(payload) =>
          editingSchedule
            ? updateSchedule(editingSchedule.id, payload)
            : createSchedule(payload)
        }
        onCompleteAll={clearRouteSelectionParams}
      />

      {/* Pause Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(pauseTarget)}
        onClose={() => setPauseTarget(null)}
        onConfirm={confirmPause}
        isLoading={actionLoading}
        variant="primary"
        title="Pause medication schedule?"
        description={
          pauseTarget
            ? `Pausing "${pauseTarget.medicineName}" will stop future scheduled doses and reminders until resumed. Past medication history will be preserved.`
            : ""
        }
        confirmLabel="Pause Schedule"
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        isLoading={actionLoading}
        title="Delete medication schedule?"
        description={
          deleteTarget
            ? `Are you sure you want to delete the schedule for "${deleteTarget.medicineName}"? Future unlogged doses will be removed while historical medication records remain preserved.`
            : ""
        }
        confirmLabel="Delete Schedule"
      />
    </motion.div>
  );
}
