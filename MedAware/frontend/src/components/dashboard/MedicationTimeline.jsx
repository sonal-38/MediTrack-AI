import React from "react";
import toast from "react-hot-toast";
import {
  Check,
  Clock,
  Moon,
  Pill,
  RotateCcw,
  SkipForward,
  Sun,
  Sunrise,
  Sunset,
} from "lucide-react";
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
import { DoseStatusBadge } from "../schedule/DoseStatusBadge";
import { cn } from "../../utils/cn";

const PERIOD_META = [
  { key: "Morning", label: "Morning", icon: Sunrise, iconClass: "text-amber-500" },
  { key: "Afternoon", label: "Afternoon", icon: Sun, iconClass: "text-sky-500" },
  { key: "Evening", label: "Evening", icon: Sunset, iconClass: "text-teal-600" },
  { key: "Night", label: "Night", icon: Moon, iconClass: "text-indigo-500" },
];

export function MedicationTimeline({
  doses,
  onMarkTaken,
  onOpenSkip,
  onOpenCorrect,
  onAddClick,
}) {
  const handleMarkTaken = async (dose) => {
    try {
      await onMarkTaken(dose.id);
      toast.success(`${dose.medicineName} (${dose.scheduledTime}) marked as taken.`);
    } catch {
      toast.error("Unable to update dose status.");
    }
  };

  const takenCount = doses.filter((d) => d.effectiveStatus === "taken").length;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Today&apos;s Medication Timeline</CardTitle>
          <CardDescription>
            Grouped by Morning, Afternoon, Evening, and Night. Confirm individual timings below.
          </CardDescription>
        </div>
        <Badge variant="primary" dot>
          {takenCount} of {doses.length} taken
        </Badge>
      </CardHeader>

      <CardContent>
        {doses.length === 0 ? (
          <EmptyState
            icon={Pill}
            title="No doses scheduled today"
            description="Create a medication schedule or add a medicine to begin tracking today's routine."
            action={
              <Button variant="primary" size="sm" onClick={onAddClick}>
                Add Medicine
              </Button>
            }
          />
        ) : (
          <div className="space-y-6">
            {PERIOD_META.map((period) => {
              const groupDoses = doses.filter((d) => d.period === period.key);
              if (groupDoses.length === 0) return null;
              const PeriodIcon = period.icon;

              return (
                <div key={period.key} className="space-y-2.5">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                    <PeriodIcon
                      className={cn("h-4 w-4", period.iconClass)}
                      aria-hidden="true"
                    />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                      {period.label}
                    </h4>
                    <span className="text-xs text-[#94A3B8]">
                      ({groupDoses.length})
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {groupDoses.map((dose) => {
                      const status = dose.effectiveStatus || dose.status;
                      const isActionable =
                        status === "upcoming" || status === "pending";
                      const canCorrect =
                        status === "taken" ||
                        status === "skipped" ||
                        status === "missed";

                      return (
                        <div
                          key={dose.id}
                          className={cn(
                            "flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border p-4 transition-colors",
                            status === "taken"
                              ? "border-emerald-200/80 bg-emerald-50/30"
                              : status === "missed"
                                ? "border-red-200/80 bg-red-50/30"
                                : status === "skipped"
                                  ? "border-slate-200/80 bg-slate-50/70"
                                  : status === "pending"
                                    ? "border-amber-200 bg-amber-50/30"
                                    : "border-slate-200/90 bg-white hover:border-teal-200"
                          )}
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
                              <Pill className="h-5 w-5" aria-hidden="true" />
                            </div>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h5 className="text-sm font-bold text-[#0F172A]">
                                  {dose.medicineName}
                                </h5>
                                {dose.strength && (
                                  <span className="text-xs font-medium text-[#64748B] bg-slate-100 px-2 py-0.5 rounded-md">
                                    {dose.strength}
                                  </span>
                                )}
                                <DoseStatusBadge status={status} />
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B]">
                                <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A]">
                                  <Clock className="h-3.5 w-3.5 text-[#0D9488]" />
                                  {dose.scheduledTime}
                                </span>
                                {dose.prescribedDosage && (
                                  <span>{dose.prescribedDosage}</span>
                                )}
                                {dose.foodInstruction && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-[#0F172A]">
                                    {dose.foodInstruction}
                                  </span>
                                )}
                                {dose.actualTakenTime && (
                                  <span className="text-emerald-700 font-medium">
                                    Taken at {dose.actualTakenTime}
                                  </span>
                                )}
                                {dose.confirmedAt && (
                                  <span className="text-[#64748B]">
                                    Confirmed:{" "}
                                    {new Intl.DateTimeFormat("en-US", {
                                      hour: "numeric",
                                      minute: "2-digit",
                                    }).format(new Date(dose.confirmedAt))}
                                  </span>
                                )}
                                {dose.confirmationSource && (
                                  <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-[#0D9488]">
                                    Source: {dose.confirmationSource === "whatsapp" ? "WhatsApp" : "Website"}
                                  </span>
                                )}
                                {dose.skipReason && (
                                  <span className="text-[#64748B]">
                                    Reason: {dose.skipReason}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:ml-4">
                            {isActionable && (
                              <>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  leftIcon={<Check className="h-3.5 w-3.5" />}
                                  onClick={() => handleMarkTaken(dose)}
                                >
                                  Mark as Taken
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  leftIcon={<SkipForward className="h-3.5 w-3.5" />}
                                  onClick={() => onOpenSkip(dose)}
                                >
                                  Skip Dose
                                </Button>
                              </>
                            )}
                            {canCorrect && (
                              <Button
                                variant="ghost"
                                size="sm"
                                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                                onClick={() => onOpenCorrect(dose)}
                              >
                                Correct Status
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
