import React from "react";
import {
  Bell,
  Calendar,
  Clock,
  Edit3,
  PauseCircle,
  Pill,
  PlayCircle,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card } from "../ui";
import { formatIsoShortDate } from "../../utils/dateUtils";

const SCHEDULE_STATUS_BADGE = {
  active: { label: "Active", variant: "success" },
  upcoming: { label: "Upcoming", variant: "info" },
  paused: { label: "Paused", variant: "warning" },
  completed: { label: "Completed", variant: "neutral" },
};

const CHANNEL_LABELS = {
  website: "Website Reminders (Simulated)",
  whatsapp: "WhatsApp Reminders (Simulated)",
  both: "Website & WhatsApp (Simulated)",
  none: "No Reminders",
};

export function ScheduleCard({
  schedule,
  onEdit,
  onPauseOrResume,
  onDelete,
}) {
  const statusMeta =
    SCHEDULE_STATUS_BADGE[schedule.status] || SCHEDULE_STATUS_BADGE.active;
  const isPaused = schedule.status === "paused";
  const isCompleted = schedule.status === "completed";

  return (
    <Card hoverable padding="p-5" className="flex flex-col justify-between h-full">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
              <Pill className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0F172A] truncate">
                {schedule.medicineName}
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                {schedule.strength || "Strength not specified"} •{" "}
                {schedule.form || "Tablet"}
              </p>
            </div>
          </div>

          <Badge variant={statusMeta.variant} dot>
            {statusMeta.label}
          </Badge>
        </div>

        {/* Scheduled Timings */}
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1.5">
            Scheduled Timings
          </p>
          <div className="flex flex-wrap gap-2">
            {schedule.timings.map((t) => (
              <div
                key={t.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200/70 bg-teal-50/60 px-2.5 py-1 text-xs font-semibold text-[#0F766E]"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>{t.timeLabel}</span>
                {t.dosage && (
                  <span className="font-normal text-[#64748B]">
                    ({t.dosage})
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Selected Days & Dates */}
        <div className="space-y-2 text-xs text-[#64748B]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-[#0F172A]">Days:</span>
            <span>
              {schedule.days.length === 7
                ? "Every day (Mon–Sun)"
                : schedule.days.join(", ")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
              Start: <strong className="text-[#0F172A]">{formatIsoShortDate(schedule.startDate)}</strong>
            </span>
            {schedule.endDate && (
              <span>
                End: <strong className="text-[#0F172A]">{formatIsoShortDate(schedule.endDate)}</strong>
              </span>
            )}
          </div>

          {/* Dosage Instructions */}
          <div className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-3 space-y-1">
            <p className="text-[11px] font-semibold text-[#0F172A]">
              Dosage &amp; Instructions
            </p>
            {schedule.timings.map((t) => (
              <p key={t.id} className="text-xs text-[#64748B]">
                {t.timeLabel}: {t.dosage || "As prescribed"} •{" "}
                {t.foodInstruction || "Anytime"}
              </p>
            ))}
            {schedule.notes && (
              <p className="text-xs text-[#64748B] pt-1 border-t border-slate-200/70">
                Note: {schedule.notes}
              </p>
            )}
          </div>

          {/* Reminder Status */}
          <div className="flex items-center gap-2 pt-1">
            <Bell className="h-3.5 w-3.5 text-[#0D9488] shrink-0" />
            <span className="text-xs font-medium text-[#0F172A]">
              {CHANNEL_LABELS[schedule.reminderChannels] || CHANNEL_LABELS.website}
            </span>
            {schedule.reminderChannels !== "none" && (
              <span className="text-[11px] text-[#64748B]">
                •{" "}
                {schedule.leadTimeMinutes === 0
                  ? "At time"
                  : `${schedule.leadTimeMinutes}m before`}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Edit3 className="h-3.5 w-3.5" />}
          onClick={() => onEdit(schedule)}
          disabled={isCompleted}
        >
          Edit Schedule
        </Button>

        <div className="flex items-center gap-2">
          {!isCompleted && (
            <Button
              variant="subtle"
              size="sm"
              leftIcon={
                isPaused ? (
                  <PlayCircle className="h-3.5 w-3.5" />
                ) : (
                  <PauseCircle className="h-3.5 w-3.5" />
                )
              }
              onClick={() => onPauseOrResume(schedule)}
            >
              {isPaused ? "Resume" : "Pause Schedule"}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            onClick={() => onDelete(schedule)}
          >
            Delete
          </Button>
        </div>
      </div>
    </Card>
  );
}
