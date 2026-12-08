import React, { useState } from "react";
import toast from "react-hot-toast";
import { ShieldAlert } from "lucide-react";
import { SKIP_REASONS } from "../../data/mockData";
import { Button, Input, Modal } from "../ui";

function CorrectStatusBody({ dose, onClose, onSave }) {
  const [status, setStatus] = useState(dose.effectiveStatus || dose.status || "taken");
  const [takenTime, setTakenTime] = useState(dose.actualTakenTime || dose.scheduledTime || "");
  const [skipReason, setSkipReason] = useState(dose.skipReason || "Forgot");
  const [notes, setNotes] = useState(dose.statusNotes || "");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSave(dose.id, {
        status,
        actualTakenDate: status === "taken" ? dose.scheduledDate : null,
        actualTakenTime: status === "taken" ? takenTime.trim() || dose.scheduledTime : null,
        skipReason: status === "skipped" ? skipReason : null,
        notes,
      });
      toast.success(`Updated status for ${dose.medicineName} (${dose.scheduledTime}).`);
      onClose();
    } catch {
      toast.error("Unable to correct dose status.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Correct Status — ${dose.medicineName}`}
      description={`Scheduled on ${dose.scheduledDate} at ${dose.scheduledTime}.`}
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="correct-status-form"
            variant="primary"
            isLoading={isSaving}
          >
            Save Status
          </Button>
        </>
      }
    >
      <form id="correct-status-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="correct-dose-status"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Recorded status
          </label>
          <select
            id="correct-dose-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          >
            <option value="taken">Taken</option>
            <option value="skipped">Skipped</option>
            <option value="missed">Missed</option>
            <option value="pending">Pending</option>
            <option value="upcoming">Upcoming</option>
          </select>
        </div>

        {status === "taken" && (
          <Input
            label="Actual taken time"
            placeholder="e.g., 08:15 AM"
            value={takenTime}
            onChange={(e) => setTakenTime(e.target.value)}
          />
        )}

        {status === "skipped" && (
          <div>
            <label
              htmlFor="correct-skip-reason"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Skip reason
            </label>
            <select
              id="correct-skip-reason"
              value={skipReason}
              onChange={(e) => setSkipReason(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
            >
              {SKIP_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor="correct-status-notes"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Notes (optional)
          </label>
          <textarea
            id="correct-status-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note for your medication history..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-xs text-[#64748B]">
          <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <span>
            Never double a missed dose or alter your prescribed schedule without consulting a healthcare professional.
          </span>
        </div>
      </form>
    </Modal>
  );
}

export function CorrectStatusModal({ dose, isOpen, onClose, onSave }) {
  if (!isOpen || !dose) return null;
  return (
    <CorrectStatusBody
      key={dose.id}
      dose={dose}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
