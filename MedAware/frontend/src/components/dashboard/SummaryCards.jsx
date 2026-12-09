import React from "react";
import { CalendarCheck2, CheckCircle2, Pill, TrendingUp } from "lucide-react";
import { Card } from "../ui";

export function SummaryCards({ metrics, medicineSummary }) {
  const activeCount = medicineSummary?.activeMedicines ?? 0;
  const totalCount = medicineSummary?.totalMedicines ?? 0;
  const archivedCount = medicineSummary?.archivedMedicines ?? 0;

  const cards = [
    {
      label: "Active Medicines (Live)",
      value: activeCount,
      sublabel: `${totalCount} total · ${archivedCount} archived`,
      icon: Pill,
      iconBg: "bg-teal-50 text-[#0D9488]",
    },
    {
      label: "Scheduled Doses Today",
      value: metrics.scheduledTodayCount,
      sublabel:
        metrics.pendingTodayCount > 0
          ? `${metrics.pendingTodayCount} pending · ${metrics.upcomingTodayCount} upcoming`
          : "Live schedule for today",
      icon: CalendarCheck2,
      iconBg: "bg-sky-50 text-sky-600",
    },
    {
      label: "Doses Taken Today",
      value: `${metrics.takenTodayCount} / ${metrics.scheduledTodayCount}`,
      sublabel:
        metrics.skippedTodayCount > 0 || metrics.missedTodayCount > 0
          ? `${metrics.skippedTodayCount} skipped · ${metrics.missedTodayCount} missed`
          : "Live adherence tracking",
      icon: CheckCircle2,
      iconBg: "bg-emerald-50 text-[#10B981]",
    },
    {
      label: "Adherence Rate",
      value:
        metrics.adherenceDisplay ||
        (metrics.adherencePercentage !== null &&
        metrics.adherencePercentage !== undefined
          ? `${metrics.adherencePercentage}%`
          : "N/A"),
      sublabel: "Eligible scheduled doses",
      icon: TrendingUp,
      iconBg: "bg-amber-50 text-[#F59E0B]",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((item) => {
        const Icon = item.icon;
        return (
          <Card key={item.label} hoverable padding="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#64748B]">
                  {item.label}
                </p>
                <p className="mt-2 text-2xl font-extrabold text-[#0F172A] tracking-tight">
                  {item.value}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">{item.sublabel}</p>
              </div>
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.iconBg}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
