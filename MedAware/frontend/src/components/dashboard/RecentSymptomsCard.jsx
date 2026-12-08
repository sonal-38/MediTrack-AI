import React from "react";
import { useNavigate } from "react-router-dom";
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
  "Not specified": "neutral",
};

export function RecentSymptomsCard({
  reports,
  ongoingCount = 0,
  onReportClick,
}) {
  const navigate = useNavigate();

  return (
    <Card>
      <CardHeader>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Recent Symptom Reports</CardTitle>
            <Badge variant={ongoingCount > 0 ? "warning" : "success"} dot>
              {ongoingCount} ongoing
            </Badge>
          </div>
          <CardDescription>
            Shared logs from your symptom history &amp; AI assistant.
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
            description="Record any new symptoms in the AI Health Assistant to track patterns for your clinician."
          />
        ) : (
          <div className="space-y-3">
            {reports.slice(0, 3).map((item) => {
              const title = item.symptomName || item.symptom;
              const assocNames = (item.associations || [])
                .map((a) => `${a.medicineName}${a.strength ? ` (${a.strength})` : ""}`)
                .join(", ");
              const assocText = assocNames
                ? `Possible medication association: ${assocNames}`
                : "No matching association in demo dataset";

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {title}
                      </p>
                      <Badge
                        variant={
                          item.resolutionStatus === "resolved"
                            ? "success"
                            : "warning"
                        }
                      >
                        {item.resolutionStatus === "resolved"
                          ? "Resolved"
                          : "Ongoing"}
                      </Badge>
                    </div>
                    <Badge variant={SEVERITY_BADGE[item.severity] || "neutral"}>
                      {item.severity || "Not specified"}
                    </Badge>
                  </div>

                  <p className="text-xs font-medium text-[#0D9488]">
                    {assocText}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                    <span>{item.reportedLabel || item.date}</span>
                    <span>Consult a healthcare professional</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
          <Button
            variant="subtle"
            size="sm"
            rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
            onClick={() => navigate("/symptoms")}
          >
            View Symptom History
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
