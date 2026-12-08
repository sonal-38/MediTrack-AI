import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Calendar,
  CheckCircle2,
  FileText,
  Save,
  ShieldAlert,
} from "lucide-react";
import { Badge, Button, Input, Modal } from "../ui";
import { useMedication } from "../../hooks/useMedication";
import { formatIsoShortDate } from "../../utils/dateUtils";

const STATUS_BADGE = {
  Draft: "neutral",
  "Demo request saved": "warning",
  "User-confirmed appointment": "info",
  Completed: "success",
  Cancelled: "error",
};

function DetailsBody({ consultation, onClose, onSaveNotes, onMarkConfirmed }) {
  const navigate = useNavigate();
  const { symptomReports, generatedReports } = useMedication();

  const [doctorAdvice, setDoctorAdvice] = useState(
    consultation.doctorAdvice || ""
  );
  const [followUpDate, setFollowUpDate] = useState(
    consultation.followUpDate || ""
  );
  const [prescribedChanges, setPrescribedChanges] = useState(
    consultation.prescribedChanges || ""
  );
  const [notes, setNotes] = useState(consultation.notes || "");
  const [isSaving, setIsSaving] = useState(false);

  const attachedReport = generatedReports.find(
    (r) => r.id === consultation.reportId
  );
  const selectedSymptoms = symptomReports.filter((s) =>
    (consultation.selectedSymptomIds || []).includes(s.id)
  );

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSaveNotes(consultation.id, {
        doctorAdvice,
        followUpDate,
        prescribedChanges,
        notes,
      });
      toast.success("Consultation notes and follow-up details saved.");
      onClose();
    } catch {
      toast.error("Unable to save consultation notes.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmRealAppointment = async () => {
    setIsSaving(true);
    try {
      await onMarkConfirmed(consultation.id);
      toast.success("Recorded as user-confirmed appointment.");
      onClose();
    } catch {
      toast.error("Unable to update status.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`${consultation.doctorName} — Consultation Details`}
      description={`${consultation.specialization} • ${consultation.consultationType}`}
      maxWidth="max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div>
            {consultation.status === "Demo request saved" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSaving}
                leftIcon={<CheckCircle2 className="h-4 w-4 text-sky-600" />}
                onClick={handleConfirmRealAppointment}
              >
                I Confirmed With Clinic
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose} disabled={isSaving}>
              Close
            </Button>
            <Button
              type="submit"
              form="consultation-notes-form"
              variant="primary"
              isLoading={isSaving}
              leftIcon={<Save className="h-4 w-4" />}
            >
              Save Consultation Notes
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={STATUS_BADGE[consultation.status] || "neutral"} dot>
            {consultation.status}
          </Badge>
          <span className="text-xs text-[#64748B] inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
            {formatIsoShortDate(consultation.preferredDate)} at{" "}
            {consultation.preferredTime}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2 text-xs">
          <p className="font-bold text-[#0F172A]">Reason for Consultation</p>
          <p className="text-[#64748B]">
            {consultation.reason || "Not specified"}
          </p>

          {selectedSymptoms.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80">
              <p className="font-semibold text-[#0F172A] mb-1">
                Selected Symptoms to Discuss:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {selectedSymptoms.map((s) => (
                  <Badge key={s.id} variant="primary">
                    {s.symptomName} ({s.severity})
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {attachedReport && (
            <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <FileText className="h-3.5 w-3.5 text-[#0D9488]" />
                Attached Report: {attachedReport.title}
              </span>
              <Button
                variant="subtle"
                size="sm"
                onClick={() => {
                  onClose();
                  navigate(
                    `/reports/preview?reportId=${encodeURIComponent(
                      attachedReport.id
                    )}`,
                    { state: { reportSnapshot: attachedReport } }
                  );
                }}
              >
                View Report
              </Button>
            </div>
          )}
        </div>

        {/* Manual Follow-up & Advice Form */}
        <form
          id="consultation-notes-form"
          onSubmit={handleSave}
          className="space-y-4"
        >
          <Input
            label="Follow-up date (optional)"
            type="date"
            value={followUpDate}
            onChange={(e) => setFollowUpDate(e.target.value)}
            helperText="Saved follow-up dates appear as reminders in the simulated Notification Centre."
          />

          <div>
            <label
              htmlFor="cons-doctor-advice"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Doctor&apos;s advice (manual record)
            </label>
            <textarea
              id="cons-doctor-advice"
              rows={2}
              value={doctorAdvice}
              onChange={(e) => setDoctorAdvice(e.target.value)}
              placeholder="Record advice given by your healthcare professional..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div>
            <label
              htmlFor="cons-prescribed-changes"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Changes prescribed by your doctor (manual record)
            </label>
            <textarea
              id="cons-prescribed-changes"
              rows={2}
              value={prescribedChanges}
              onChange={(e) => setPrescribedChanges(e.target.value)}
              placeholder="Note any prescription updates advised by your clinician..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div>
            <label
              htmlFor="cons-personal-notes"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Personal notes
            </label>
            <textarea
              id="cons-personal-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional consultation notes..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
            />
          </div>
        </form>

        <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-xs text-[#64748B]">
          <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <span>
            Medication schedules are never modified automatically from consultation notes. Review and confirm any prescribed changes manually in{" "}
            <strong className="text-[#0F172A]">My Medicines</strong> or{" "}
            <strong className="text-[#0F172A]">Medication Schedule</strong>.
          </span>
        </div>
      </div>
    </Modal>
  );
}

export function ConsultationDetailsModal({
  consultation,
  isOpen,
  onClose,
  onSaveNotes,
  onMarkConfirmed,
}) {
  if (!isOpen || !consultation) return null;
  return (
    <DetailsBody
      key={consultation.id}
      consultation={consultation}
      onClose={onClose}
      onSaveNotes={onSaveNotes}
      onMarkConfirmed={onMarkConfirmed}
    />
  );
}
