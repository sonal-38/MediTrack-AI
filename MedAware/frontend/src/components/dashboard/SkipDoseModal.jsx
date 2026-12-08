import React, { useState } from "react";
import toast from "react-hot-toast";
import { ShieldAlert, SkipForward } from "lucide-react";
import { SKIP_REASONS } from "../../data/mockData";
import { Button, Modal } from "../ui";

export function SkipDoseModal({ dose, isOpen, onClose, onConfirmSkip }) {
  const [reason, setReason] = useState("Forgot");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen || !dose) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onConfirmSkip(dose.id, reason, notes);
      toast(`${dose.medicineName} (${dose.scheduledTime}) marked as skipped.`, {
        icon: "⏭️",
      });
      setReason("Forgot");
      setNotes("");
      onClose();
    } catch {
      toast.error("Could not update dose status.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Skip Dose — ${dose.medicineName}`}
      description={`Scheduled for ${dose.scheduledTime}. Add an optional reason for your medication log.`}
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="skip-dose-form"
            variant="primary"
            isLoading={isSaving}
            leftIcon={<SkipForward className="h-4 w-4" />}
          >
            Confirm Skip
          </Button>
        </>
      }
    >
      <form id="skip-dose-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="skip-reason-select"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Reason for skipping (optional)
          </label>
          <select
            id="skip-reason-select"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          >
            {SKIP_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="skip-notes"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Notes (optional)
          </label>
          <textarea
            id="skip-notes"
            rows={2}
            placeholder="Optional context for your medication history..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-xs text-[#64748B]">
          <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <span>
            Never double your next dose to make up for a skipped dose. Consult a healthcare professional if you are unsure what to do.
          </span>
        </div>
      </form>
    </Modal>
  );
}
