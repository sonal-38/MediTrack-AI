import React from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  FileScan,
  PlusCircle,
} from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "../ui";

export function QuickActionsCard({ onAddMedicine, onReportSymptom, onScanBill }) {
  const navigate = useNavigate();

  const actions = [
    {
      label: "Add Medicine",
      description: "Add prescription or supplement",
      icon: PlusCircle,
      iconClass: "bg-teal-50 text-[#0D9488]",
      onClick: onAddMedicine,
    },
    {
      label: "Scan Medical Bill",
      description: "Extract medicine list (Preview)",
      icon: FileScan,
      iconClass: "bg-sky-50 text-sky-600",
      onClick: onScanBill,
    },
    {
      label: "Report a Symptom",
      description: "Record side effect observation",
      icon: Activity,
      iconClass: "bg-amber-50 text-[#F59E0B]",
      onClick: onReportSymptom,
    },
    {
      label: "View Health Report",
      description: "Open adherence analytics",
      icon: BarChart3,
      iconClass: "bg-emerald-50 text-[#10B981]",
      onClick: () => navigate("/reports"),
    },
  ];

  return (
    <Card>
      <CardHeader className="mb-3">
        <div>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Common medication and care tasks.</CardDescription>
        </div>
      </CardHeader>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className="group flex items-start gap-3 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 text-left transition-all duration-150 hover:bg-white hover:border-teal-200 hover:shadow-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${action.iconClass}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F172A] group-hover:text-[#0D9488] transition-colors">
                  {action.label}
                </p>
                <p className="text-xs text-[#64748B] truncate">
                  {action.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
