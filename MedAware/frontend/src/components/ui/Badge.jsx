import React from "react";
import { cn } from "../../utils/cn";

const BADGE_STYLES = {
  primary: "bg-teal-50 text-[#0F766E] border-teal-200/70",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
  warning: "bg-amber-50 text-amber-700 border-amber-200/70",
  error: "bg-red-50 text-red-700 border-red-200/70",
  neutral: "bg-slate-100 text-[#64748B] border-slate-200",
  info: "bg-sky-50 text-sky-700 border-sky-200/70",
};

const DOT_STYLES = {
  primary: "bg-[#0D9488]",
  success: "bg-[#10B981]",
  warning: "bg-[#F59E0B]",
  error: "bg-[#EF4444]",
  neutral: "bg-slate-400",
  info: "bg-sky-500",
};

export function Badge({
  children,
  variant = "neutral",
  dot = false,
  className = "",
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        BADGE_STYLES[variant] || BADGE_STYLES.neutral,
        className
      )}
    >
      {dot && (
        <span
          className={cn("h-1.5 w-1.5 rounded-full", DOT_STYLES[variant] || DOT_STYLES.neutral)}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
