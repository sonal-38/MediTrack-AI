import React from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Calendar,
  CalendarCheck2,
  FileBarChart2,
  Stethoscope,
} from "lucide-react";
import { Badge, Button, Card } from "../ui";

const STATUS_BADGE = {
  Draft: { label: "Draft", variant: "neutral" },
  "Demo request saved": { label: "Demo request saved", variant: "warning" },
  "User-confirmed appointment": { label: "User-confirmed", variant: "primary" },
  Completed: { label: "Completed", variant: "success" },
  Cancelled: { label: "Cancelled", variant: "neutral" },
};

export function DashboardConsultationsCard({
  consultations = [],
  todayIso,
  onOpenReportConfig,
}) {
  const navigate = useNavigate();

  const upcomingPlans = consultations
    .filter(
      (c) =>
        c.status !== "Cancelled" &&
        (c.status === "Demo request saved" ||
          c.status === "Draft" ||
          c.status === "User-confirmed appointment" ||
          (c.followUpDate && (!todayIso || c.followUpDate >= todayIso)))
    )
    .sort((a, b) => {
      const aDate = a.preferredDate || a.followUpDate || "9999-99-99";
      const bDate = b.preferredDate || b.followUpDate || "9999-99-99";
      return aDate.localeCompare(bDate);
    })
    .slice(0, 2);

  const recentCompleted = consultations
    .filter((c) => c.status === "Completed")
    .slice(0, 1);

  const displayedItems =
    upcomingPlans.length > 0 ? upcomingPlans : recentCompleted;

  return (
    <Card padding="p-5" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
            <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">Consultations</h3>
            <p className="text-[11px] text-[#64748B]">
              Demo preparation & follow-up log
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate("/consultations")}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] transition-colors"
        >
          View All
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {displayedItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-center">
          <p className="text-xs font-semibold text-[#0F172A]">
            No consultation plans yet
          </p>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Explore demo profiles and prepare symptom or health report summaries before visiting a doctor.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {displayedItems.map((item) => {
            const badgeCfg =
              STATUS_BADGE[item.status] || {
                label: item.status || "Demo Request",
                variant: "warning",
              };
            return (
              <div
                key={item.id}
                onClick={() => navigate("/consultations")}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate("/consultations");
                  }
                }}
                className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3 hover:border-teal-200 hover:bg-teal-50/30 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A] truncate">
                      {item.doctorName}
                    </p>
                    <p className="text-[11px] text-[#0D9488] font-medium truncate">
                      {item.specialization}
                    </p>
                  </div>
                  <Badge variant={badgeCfg.variant}>{badgeCfg.label}</Badge>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#64748B]">
                  {item.preferredDate && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-[#0D9488]" />
                      {item.preferredDate}
                      {item.preferredTime ? ` · ${item.preferredTime}` : ""}
                    </span>
                  )}
                  {item.followUpDate && (
                    <span className="font-medium text-amber-700">
                      Follow-up: {item.followUpDate}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Stethoscope className="h-3.5 w-3.5" />}
          onClick={() => navigate("/doctors")}
        >
          Find a Doctor
        </Button>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<FileBarChart2 className="h-3.5 w-3.5" />}
          onClick={onOpenReportConfig}
        >
          Prepare Report
        </Button>
      </div>
    </Card>
  );
}
