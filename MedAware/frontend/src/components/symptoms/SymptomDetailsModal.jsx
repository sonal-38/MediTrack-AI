import React from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  CheckCircle2,
  Clock,
  MessageSquare,
  Pill,
  ShieldAlert,
} from "lucide-react";
import { Badge, Button, Modal } from "../ui";
import { formatIsoShortDate } from "../../utils/dateUtils";

export function SymptomDetailsModal({
  symptom,
  isOpen,
  onClose,
  onToggleResolution,
  onOpenEdit,
}) {
  const navigate = useNavigate();

  if (!isOpen || !symptom) return null;

  const isResolved = symptom.resolutionStatus === "resolved";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={symptom.symptomName}
      description={`Reported ${symptom.reportedLabel || formatIsoShortDate(symptom.reportedDate)}`}
      maxWidth="max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Button
            variant="outline"
            onClick={() => {
              onClose();
              onOpenEdit(symptom);
            }}
          >
            Edit Details
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={isResolved ? "outline" : "secondary"}
              leftIcon={
                isResolved ? (
                  <Clock className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )
              }
              onClick={() => onToggleResolution(symptom)}
            >
              {isResolved ? "Mark as Ongoing" : "Mark as Resolved"}
            </Button>
            <Button variant="primary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Status Badges */}
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={
              symptom.severity === "Severe"
                ? "error"
                : symptom.severity === "Moderate"
                  ? "warning"
                  : symptom.severity === "Mild"
                    ? "info"
                    : "neutral"
            }
          >
            Severity: {symptom.severity || "Not specified"}
          </Badge>
          <Badge variant={isResolved ? "success" : "warning"} dot>
            {isResolved ? "Resolved" : "Ongoing"}
          </Badge>
          <Badge
            variant={
              symptom.confirmationStatus === "confirmed" ? "primary" : "neutral"
            }
          >
            {symptom.confirmationStatus === "confirmed" ? "Confirmed" : "Draft"}
          </Badge>
        </div>

        {/* Original Description */}
        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Original User Description
          </p>
          <p className="text-sm text-[#0F172A] leading-relaxed">
            &ldquo;{symptom.originalDescription}&rdquo;
          </p>
          {symptom.aiSummary && (
            <p className="text-xs text-[#64748B] pt-1">
              AI Summary: {symptom.aiSummary}
            </p>
          )}
        </div>

        {/* Structured Details */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-[#64748B]">Onset</p>
            <p className="mt-1 font-bold text-[#0F172A]">
              {symptom.onset || "Not specified"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-[#64748B]">Duration</p>
            <p className="mt-1 font-bold text-[#0F172A]">
              {symptom.duration || "Not specified"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
            <p className="text-[#64748B]">Resolution Status</p>
            <p className="mt-1 font-bold text-[#0F172A]">
              {isResolved
                ? `Resolved${symptom.resolvedAt ? ` (${formatIsoShortDate(symptom.resolvedAt.slice(0, 10))})` : ""}`
                : "Ongoing"}
            </p>
          </div>
        </div>

        {/* Potentially Associated Medicines */}
        <div className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
            <Pill className="h-3.5 w-3.5 text-[#0D9488]" />
            Possible Medication Associations
          </p>

          {!symptom.associations || symptom.associations.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs text-[#64748B]">
              No matching association was found in the available dataset. This does not rule out a medication-related side effect.
            </div>
          ) : (
            <div className="space-y-2">
              {symptom.associations.map((assoc) => (
                <div
                  key={assoc.medicineId || assoc.medicineName}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#0F172A]">
                      {assoc.medicineName}{" "}
                      {assoc.strength && (
                        <span className="font-normal text-[#64748B]">
                          ({assoc.strength})
                        </span>
                      )}
                    </p>
                    <p className="text-[#64748B]">
                      {assoc.genericName ? `Generic: ${assoc.genericName} • ` : ""}
                      Data source: {assoc.dataSource || "Demo dataset"}
                    </p>
                  </div>
                  <Badge variant="warning">Possible association</Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Source Conversation */}
        {symptom.conversationId && (
          <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-[#0F766E]">
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>Logged during an AI Health Assistant conversation</span>
            </div>
            <Button
              variant="subtle"
              size="sm"
              onClick={() => {
                onClose();
                navigate(
                  `/assistant?conversationId=${encodeURIComponent(symptom.conversationId)}`,
                  { state: { conversationId: symptom.conversationId } }
                );
              }}
            >
              View Original Conversation
            </Button>
          </div>
        )}

        {/* Notes */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
          <p className="font-bold text-[#0F172A] mb-1 flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-[#0D9488]" />
            Personal Notes
          </p>
          <p className="text-[#64748B]">
            {symptom.notes || "No additional notes recorded."}
          </p>
        </div>

        <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-xs text-[#64748B]">
          <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <span>
            Informational tracking only. Consult a qualified healthcare professional before changing any prescribed medication.
          </span>
        </div>
      </div>
    </Modal>
  );
}
