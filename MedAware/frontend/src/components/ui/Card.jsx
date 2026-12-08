import React from "react";
import { cn } from "../../utils/cn";

export function Card({
  children,
  className = "",
  hoverable = false,
  padding = "p-6",
  ...props
}) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-white border border-slate-200/80 shadow-soft",
        hoverable &&
          "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card hover:border-teal-200/80",
        padding,
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = "" }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 mb-4", className)}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className = "" }) {
  return (
    <h3 className={cn("text-base font-semibold text-[#0F172A]", className)}>
      {children}
    </h3>
  );
}

export function CardDescription({ children, className = "" }) {
  return (
    <p className={cn("text-sm text-[#64748B] mt-0.5", className)}>{children}</p>
  );
}

export function CardContent({ children, className = "" }) {
  return <div className={cn(className)}>{children}</div>;
}

export function CardFooter({ children, className = "" }) {
  return (
    <div
      className={cn(
        "mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3",
        className
      )}
    >
      {children}
    </div>
  );
}
