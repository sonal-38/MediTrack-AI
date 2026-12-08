import React from "react";
import { cn } from "../../utils/cn";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = "",
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10",
        className
      )}
    >
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-[#0D9488]">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>
      )}
      <h4 className="text-sm font-semibold text-[#0F172A]">{title}</h4>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-[#64748B]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
