import React from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  SkipForward,
} from "lucide-react";
import { cn } from "../../utils/cn";

const STATUS_META = {
  taken: {
    label: "Taken",
    icon: CheckCircle2,
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  pending: {
    label: "Pending",
    icon: Clock,
    classes: "bg-amber-50 text-amber-700 border-amber-200",
  },
  missed: {
    label: "Missed",
    icon: AlertCircle,
    classes: "bg-red-50 text-red-700 border-red-200",
  },
  skipped: {
    label: "Skipped",
    icon: SkipForward,
    classes: "bg-slate-100 text-slate-600 border-slate-200",
  },
  upcoming: {
    label: "Upcoming",
    icon: CalendarClock,
    classes: "bg-sky-50 text-sky-700 border-sky-200",
  },
};

export function DoseStatusBadge({ status = "upcoming", className = "" }) {
  const meta = STATUS_META[status] || STATUS_META.upcoming;
  const Icon = meta.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        meta.classes,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
