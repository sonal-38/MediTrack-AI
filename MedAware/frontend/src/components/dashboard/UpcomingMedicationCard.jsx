import React from "react";
import { CheckCircle2, Clock } from "lucide-react";
import { Badge, Button, Card } from "../ui";

export function UpcomingMedicationCard({ nextDose, onMarkTaken }) {
  return (
    <Card className="border-teal-200/70 bg-gradient-to-br from-white to-teal-50/40">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#0D9488]">
          Upcoming Medication
        </span>
        {nextDose && (
          <Badge variant="primary" dot>
            {nextDose.scheduledTime}
          </Badge>
        )}
      </div>

      {nextDose ? (
        <div>
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-sm">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#0F172A]">
                {nextDose.medicineName}
              </h3>
              <p className="text-xs font-medium text-[#64748B]">
                {nextDose.strength} • {nextDose.dosageInstructions}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-teal-100 flex items-center justify-between gap-3">
            <span className="text-xs text-[#64748B]">
              Next scheduled at{" "}
              <strong className="text-[#0F172A]">{nextDose.scheduledTime}</strong>
            </span>
            <Button
              variant="subtle"
              size="sm"
              onClick={() => onMarkTaken(nextDose.id)}
            >
              Mark Taken
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 py-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#10B981]">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#0F172A]">
              All scheduled doses addressed
            </p>
            <p className="text-xs text-[#64748B]">
              You have no remaining upcoming doses for today.
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
