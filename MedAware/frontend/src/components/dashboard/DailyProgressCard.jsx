import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui";

export function DailyProgressCard({ metrics }) {
  const percentage =
    metrics.adherencePercentage !== null &&
    metrics.adherencePercentage !== undefined
      ? Math.max(0, Math.min(100, Number(metrics.adherencePercentage)))
      : 0;
  const displayLabel =
    metrics.adherenceDisplay ||
    (metrics.adherencePercentage !== null &&
    metrics.adherencePercentage !== undefined
      ? `${Math.round(percentage)}%`
      : "N/A");
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  const pendingAndUpcoming =
    (metrics.pendingTodayCount || 0) + (metrics.upcomingTodayCount || 0);

  const statRows = [
    { label: "Total scheduled today", value: metrics.scheduledTodayCount, dot: "bg-[#0F172A]" },
    { label: "Taken doses", value: metrics.takenTodayCount, dot: "bg-[#10B981]" },
    { label: "Pending & upcoming", value: pendingAndUpcoming, dot: "bg-sky-500" },
    { label: "Skipped doses", value: metrics.skippedTodayCount, dot: "bg-slate-400" },
    { label: "Missed doses", value: metrics.missedTodayCount, dot: "bg-[#EF4444]" },
  ];

  return (
    <Card>
      <CardHeader className="mb-3">
        <div>
          <CardTitle>Daily Medication Progress</CardTitle>
          <CardDescription>Live completion breakdown for today.</CardDescription>
        </div>
      </CardHeader>

      <CardContent>
        <div className="flex items-center gap-5">
          {/* Circular SVG Progress Indicator */}
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
            <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
              <circle
                cx="48"
                cy="48"
                r={radius}
                stroke="#E2E8F0"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                stroke="#0D9488"
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-base font-extrabold text-[#0F172A]">
                {displayLabel}
              </span>
              <span className="text-[10px] font-medium text-[#64748B]">
                Adherence
              </span>
            </div>
          </div>

          {/* Breakdown list */}
          <div className="flex-1 space-y-1.5">
            {statRows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between text-xs"
              >
                <span className="inline-flex items-center gap-2 text-[#64748B]">
                  <span className={`h-2 w-2 rounded-full ${row.dot}`} />
                  {row.label}
                </span>
                <span className="font-bold text-[#0F172A]">{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
