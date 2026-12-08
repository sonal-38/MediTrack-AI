import React from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowUpRight, Plus } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "../ui";

const SEVERITY_BADGE = {
  Mild: "info",
  Moderate: "warning",
  Severe: "error",
};

export function RecentSymptomsCard({ reports, onReportClick }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Recent Symptom Reports</CardTitle>
          <CardDescription>
            Informational logs to review with a healthcare professional.
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          onClick={onReportClick}
        >
          Log
        </Button>
      </CardHeader>

      <CardContent>
        {reports.length === 0 ? (
          <EmptyState
            icon={AlertCircle}
            title="No symptoms logged"
            description="Record any new symptoms to keep structured notes for your doctor."
          />
        ) : (
          <div className="space-y-3">
            {reports.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {item.symptom}
                  </p>
                  <Badge variant={SEVERITY_BADGE[item.severity] || "neutral"}>
                    {item.severity}
                  </Badge>
                </div>

                <p className="mt-1 text-xs font-medium text-[#0D9488]">
                  {item.possibleAssociation}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span>{item.date}</span>
                  <span>Consult a healthcare professional</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
          <Link
            to="/symptoms"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:text-[#0F766E]"
          >
            View full symptom history
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
