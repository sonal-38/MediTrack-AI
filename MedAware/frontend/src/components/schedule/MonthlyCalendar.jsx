import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  SkipForward,
} from "lucide-react";
import { Button, Card, EmptyState } from "../ui";
import { DoseStatusBadge } from "./DoseStatusBadge";
import { cn } from "../../utils/cn";
import { formatIsoShortDate, getTodayIsoDate } from "../../utils/dateUtils";

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function buildMonthGrid(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  // Monday=0 .. Sunday=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dt = new Date(year, monthIndex, day);
    cells.push({
      day,
      iso: getTodayIsoDate(dt),
    });
  }
  return cells;
}

function summarizeDayDoses(dayDoses) {
  if (!dayDoses || dayDoses.length === 0) return null;

  const hasMissed = dayDoses.some((d) => d.effectiveStatus === "missed");
  const hasSkipped = dayDoses.some((d) => d.effectiveStatus === "skipped");
  const hasPending = dayDoses.some((d) => d.effectiveStatus === "pending");
  const allTaken = dayDoses.every((d) => d.effectiveStatus === "taken");
  const hasUpcoming = dayDoses.some((d) => d.effectiveStatus === "upcoming");

  if (hasMissed) {
    return {
      key: "missed",
      label: "Missed",
      icon: AlertCircle,
      pillClass: "bg-red-50 text-red-700 border-red-200",
    };
  }
  if (hasSkipped) {
    return {
      key: "skipped",
      label: "Skipped",
      icon: SkipForward,
      pillClass: "bg-slate-100 text-slate-600 border-slate-200",
    };
  }
  if (allTaken) {
    return {
      key: "completed",
      label: "Done",
      icon: CheckCircle2,
      pillClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }
  if (hasPending) {
    return {
      key: "pending",
      label: "Due",
      icon: Clock,
      pillClass: "bg-amber-50 text-amber-700 border-amber-200",
    };
  }
  if (hasUpcoming) {
    return {
      key: "upcoming",
      label: "Scheduled",
      icon: CalendarClock,
      pillClass: "bg-sky-50 text-sky-700 border-sky-200",
    };
  }
  return null;
}

export function MonthlyCalendar({
  doseLogs,
  todayIso,
  onSelectAction = null,
}) {
  const [initialYear, initialMonth] = todayIso.split("-").map(Number);
  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth, setViewMonth] = useState(initialMonth - 1);
  const [selectedIso, setSelectedIso] = useState(todayIso);

  const dosesByDate = useMemo(() => {
    const map = {};
    doseLogs.forEach((dose) => {
      if (dose.effectiveStatus === "cancelled") return;
      if (!map[dose.scheduledDate]) map[dose.scheduledDate] = [];
      map[dose.scheduledDate].push(dose);
    });
    return map;
  }, [doseLogs]);

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
    }).format(new Date(viewYear, viewMonth, 1));
  }, [viewYear, viewMonth]);

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const selectedDoses = useMemo(() => {
    return (dosesByDate[selectedIso] || []).slice().sort((a, b) =>
      a.scheduledTime24.localeCompare(b.scheduledTime24)
    );
  }, [dosesByDate, selectedIso]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const [y, m] = todayIso.split("-").map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    setSelectedIso(todayIso);
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
      <Card className="xl:col-span-8 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-lg font-bold text-[#0F172A]">{monthLabel}</h3>
            <p className="text-xs text-[#64748B]">
              Select any date to inspect scheduled or completed medication doses.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={goPrevMonth}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="subtle" size="sm" onClick={goToday}>
              Today
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={goNextMonth}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Status Legend (Icon + Text + Color) */}
        <div className="mb-4 flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-emerald-700 font-medium">
            <CheckCircle2 className="h-3 w-3" /> Completed
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-sky-700 font-medium">
            <CalendarClock className="h-3 w-3" /> Scheduled / Upcoming
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-amber-700 font-medium">
            <Clock className="h-3 w-3" /> Pending
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-red-700 font-medium">
            <AlertCircle className="h-3 w-3" /> Missed
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-slate-600 font-medium">
            <SkipForward className="h-3 w-3" /> Skipped
          </span>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-[#64748B] mb-2">
          {WEEKDAY_HEADERS.map((wd) => (
            <div key={wd} className="py-1.5">
              {wd}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="h-20 sm:h-24 rounded-xl bg-slate-50/40" />;
            }

            const dayDoses = dosesByDate[cell.iso] || [];
            const summary = summarizeDayDoses(dayDoses);
            const SummaryIcon = summary?.icon;
            const isSelected = cell.iso === selectedIso;
            const isToday = cell.iso === todayIso;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedIso(cell.iso)}
                className={cn(
                  "h-20 sm:h-24 rounded-xl border p-2 text-left flex flex-col justify-between transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]",
                  isSelected
                    ? "border-[#0D9488] bg-teal-50/60 ring-1 ring-[#0D9488]"
                    : "border-slate-200/80 bg-white hover:border-teal-200 hover:bg-slate-50/60",
                  isToday && !isSelected && "border-teal-300"
                )}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={cn(
                      "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold",
                      isToday
                        ? "bg-[#0D9488] text-white"
                        : "text-[#0F172A]"
                    )}
                  >
                    {cell.day}
                  </span>
                  {dayDoses.length > 0 && (
                    <span className="text-[10px] font-semibold text-[#64748B]">
                      {dayDoses.length}
                    </span>
                  )}
                </div>

                {summary && SummaryIcon && (
                  <div
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold truncate max-w-full",
                      summary.pillClass
                    )}
                  >
                    <SummaryIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline truncate">
                      {summary.label}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Selected Day Doses Panel */}
      <Card className="xl:col-span-4 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#0D9488]">
              Selected Date
            </p>
            <h4 className="text-base font-bold text-[#0F172A] mt-0.5">
              {formatIsoShortDate(selectedIso)}
              {selectedIso === todayIso && " (Today)"}
            </h4>
          </div>
          <span className="text-xs font-semibold text-[#64748B]">
            {selectedDoses.length} dose(s)
          </span>
        </div>

        <div className="mt-4 space-y-3 max-h-[420px] overflow-y-auto scrollbar-thin">
          {selectedDoses.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No scheduled doses"
              description="There are no medication doses scheduled for this date."
            />
          ) : (
            selectedDoses.map((dose) => (
              <div
                key={dose.id}
                className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      {dose.medicineName}{" "}
                      {dose.strength && (
                        <span className="font-medium text-[#64748B]">
                          ({dose.strength})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {dose.scheduledTime}
                      {dose.prescribedDosage ? ` • ${dose.prescribedDosage}` : ""}
                      {dose.foodInstruction ? ` • ${dose.foodInstruction}` : ""}
                    </p>
                  </div>
                  <DoseStatusBadge status={dose.effectiveStatus} />
                </div>

                {dose.actualTakenTime && (
                  <p className="text-[11px] font-medium text-emerald-700">
                    Taken at {dose.actualTakenTime}
                  </p>
                )}
                {dose.skipReason && (
                  <p className="text-[11px] text-[#64748B]">
                    Reason: {dose.skipReason}
                  </p>
                )}

                {onSelectAction && (
                  <div className="pt-1 flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onSelectAction(dose)}
                    >
                      Update Status
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
