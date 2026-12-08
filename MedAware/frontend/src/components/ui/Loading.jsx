import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../utils/cn";

export function LoadingSpinner({ size = "md", label = "Loading...", className = "" }) {
  const sizeClass =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-8 w-8" : "h-6 w-6";

  return (
    <div
      className={cn("inline-flex items-center gap-2.5 text-[#64748B]", className)}
      role="status"
      aria-live="polite"
    >
      <Loader2 className={cn("animate-spin text-[#0D9488]", sizeClass)} aria-hidden="true" />
      {label && <span className="text-sm font-medium">{label}</span>}
    </div>
  );
}

export function PageLoader({ message = "Loading MedAware..." }) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-8">
      <div className="h-12 w-12 rounded-2xl bg-teal-50 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#0D9488]" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-[#64748B]">{message}</p>
    </div>
  );
}

export function CardSkeleton({ className = "" }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-200/80 bg-white p-6 animate-pulse",
        className
      )}
      aria-hidden="true"
    >
      <div className="h-4 w-1/3 rounded bg-slate-200 mb-3" />
      <div className="h-8 w-1/2 rounded bg-slate-100 mb-4" />
      <div className="space-y-2">
        <div className="h-3 w-full rounded bg-slate-100" />
        <div className="h-3 w-4/5 rounded bg-slate-100" />
      </div>
    </div>
  );
}
