import React from "react";
import toast from "react-hot-toast";
import { Check, Clock, Pill, SkipForward } from "lucide-react";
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
import { cn } from "../../utils/cn";

const STATUS_BADGE = {
  taken: { label: "Taken", variant: "success" },
  upcoming: { label: "Upcoming", variant: "primary" },
  due: { label: "Due Now", variant: "warning" },
  skipped: { label: "Skipped", variant: "neutral" },
};

export function MedicationTimeline({ doses, onMarkTaken, onSkipDose, onAddClick }) {
  const handleMarkTaken = (dose) => {
    onMarkTaken(dose.id);
    toast.success(`${dose.medicineName} (${dose.strength}) marked as taken.`);
  };

  const handleSkip = (dose) => {
    onSkipDose(dose.id);
    toast(`${dose.medicineName} skipped for this slot.`, { icon: "⏭️" });
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Today&apos;s Medication Timeline</CardTitle>
          <CardDescription>
            Review scheduled doses and log your progress throughout the day.
          </CardDescription>
        </div>
        <Badge variant="primary" dot>
          {doses.filter((d) => d.status === "taken").length} of {doses.length} taken
        </Badge>
      </CardHeader>

      <CardContent>
        {doses.length === 0 ? (
          <EmptyState
            icon={Pill}
            title="No doses scheduled today"
            description="Add a medicine to start tracking your daily schedule."
            action={
              <Button variant="primary" size="sm" onClick={onAddClick}>
                Add Medicine
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {doses.map((dose) => {
              const badgeInfo = STATUS_BADGE[dose.status] || STATUS_BADGE.upcoming;
              const isActionable =
                dose.status === "upcoming" || dose.status === "due";

              return (
                <div
                  key={dose.id}
                  className={cn(
                    "flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border p-4 transition-colors",
                    dose.status === "taken"
                      ? "border-emerald-100 bg-emerald-50/30"
                      : dose.status === "skipped"
                        ? "border-slate-200/80 bg-slate-50/70 opacity-80"
                        : "border-slate-200/90 bg-white hover:border-teal-200"
                  )}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={cn(
                        "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                        dose.status === "taken"
                          ? "bg-emerald-100 text-[#059669]"
                          : dose.status === "skipped"
                            ? "bg-slate-200 text-[#64748B]"
                            : "bg-teal-50 text-[#0D9488]"
                      )}
                    >
                      <Pill className="h-5 w-5" aria-hidden="true" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-[#0F172A]">
                          {dose.medicineName}
                        </h4>
                        <span className="text-xs font-medium text-[#64748B] bg-slate-100 px-2 py-0.5 rounded-md">
                          {dose.strength}
                        </span>
                        <Badge variant={badgeInfo.variant} dot>
                          {badgeInfo.label}
                        </Badge>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                        <span className="inline-flex items-center gap-1 font-medium text-[#0F172A]">
                          <Clock className="h-3.5 w-3.5 text-[#0D9488]" />
                          {dose.scheduledTime}
                        </span>
                        <span>{dose.dosageInstructions}</span>
                        {dose.takenAt && (
                          <span className="text-[#059669] font-medium">
                            Logged at {dose.takenAt}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isActionable && (
                    <div className="flex items-center gap-2 shrink-0 sm:ml-4">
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
                        onClick={() => handleSkip(dose)}
                      >
                        Skip
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
