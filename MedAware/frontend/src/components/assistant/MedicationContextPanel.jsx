import React from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  CalendarClock,
  PanelRightClose,
  Pill,
} from "lucide-react";
import { Badge } from "../ui";

export function MedicationContextPanel({
  medicines,
  schedules,
  symptomReports,
  isOpen,
  onClose,
}) {
  if (!isOpen) return null;

  const activeMedicines = medicines.filter(
    (m) => String(m.status || "").toLowerCase() === "active"
  );

  return (
    <aside className="w-full lg:w-80 border-t lg:border-t-0 lg:border-l border-slate-200/80 bg-white flex flex-col shrink-0 max-h-96 lg:max-h-none overflow-y-auto scrollbar-thin">
      <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A]">
            Medication Context
          </h3>
          <p className="text-[11px] text-[#64748B]">
            Live data used by the assistant
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse medication context panel"
          className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>

      <div className="p-4 space-y-5">
        {/* Active Medicines */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#64748B]">
              <Pill className="h-3.5 w-3.5 text-[#0D9488]" />
              Current Medicines ({activeMedicines.length})
            </span>
            <Link
              to="/medicines"
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#0D9488] hover:underline"
            >
              My Medicines
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          {activeMedicines.length === 0 ? (
            <p className="text-xs text-[#64748B] rounded-xl bg-[#F8FAFC] p-3 border border-slate-100">
              No active medicines recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {activeMedicines.map((med) => {
                const medSchedules = schedules.filter(
                  (s) => s.medicineId === med.id && s.status === "active"
                );
                const timingSummary =
                  medSchedules.length > 0
                    ? medSchedules
                        .flatMap((s) => s.timings.map((t) => t.timeLabel))
                        .join(", ")
                    : null;

                return (
                  <div
                    key={med.id}
                    className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#0F172A] truncate">
                        {med.name}{" "}
                        {med.strength && (
                          <span className="font-normal text-[#64748B]">
                            ({med.strength})
                          </span>
                        )}
                      </p>
                      <Badge variant="success" className="text-[10px] py-0">
                        {med.status}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                      <CalendarClock className="h-3 w-3 text-[#0D9488] shrink-0" />
                      <span className="truncate">
                        {timingSummary || "Not scheduled"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recently Reported Symptoms */}
        <div className="space-y-2.5 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#64748B]">
              <Activity className="h-3.5 w-3.5 text-[#F59E0B]" />
              Recent Symptoms ({symptomReports.length})
            </span>
            <Link
              to="/symptoms"
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Symptom History
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          {symptomReports.length === 0 ? (
            <p className="text-xs text-[#64748B] rounded-xl bg-[#F8FAFC] p-3 border border-slate-100">
              No recent symptoms reported.
            </p>
          ) : (
            <div className="space-y-2">
              {symptomReports.slice(0, 4).map((sym) => (
                <div
                  key={sym.id}
                  className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0F172A] truncate">
                      {sym.symptomName || sym.symptom}
                    </p>
                    <Badge
                      variant={
                        sym.severity === "Severe"
                          ? "error"
                          : sym.severity === "Moderate"
                            ? "warning"
                            : "info"
                      }
                      className="text-[10px] py-0"
                    >
                      {sym.severity || "Not specified"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    {sym.date || sym.reportedLabel || "Recent"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
