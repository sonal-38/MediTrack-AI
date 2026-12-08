import React, { useState } from "react";
import toast from "react-hot-toast";
import { Save } from "lucide-react";
import { CONSULTATION_TYPES } from "../../data/mockDoctors";
import { Button, Input, Modal } from "../ui";
import { useMedication } from "../../hooks/useMedication";

function EditConsultationBody({ consultation, onClose, onSave }) {
  const { generatedReports } = useMedication();

  const [form, setForm] = useState({
    consultationType: consultation.consultationType || "In-person",
    preferredDate: consultation.preferredDate || "",
    preferredTime: consultation.preferredTime || "10:00",
    alternativeDate: consultation.alternativeDate || "",
    reason: consultation.reason || "",
    reportId: consultation.reportId || "",
    status: consultation.status || "Demo request saved",
    notes: consultation.notes || "",
  });
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.reason.trim()) {
      setError("Reason for consultation is required.");
      return;
    }
    setIsSaving(true);
    try {
      await onSave(consultation.id, {
        ...form,
        reason: form.reason.trim(),
        reportId: form.reportId || null,
      });
      toast.success("Consultation plan updated.");
      onClose();
    } catch {
      toast.error("Unable to update consultation plan.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Edit Consultation Plan — ${consultation.doctorName}`}
      description="Update your preferred schedule, attached report, or manually record clinic confirmation."
      maxWidth="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="edit-consultation-form"
            variant="primary"
            isLoading={isSaving}
            leftIcon={<Save className="h-4 w-4" />}
          >
            Save Plan
          </Button>
        </>
      }
    >
      <form id="edit-consultation-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="edit-cons-type"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Consultation type
            </label>
            <select
              id="edit-cons-type"
              value={form.consultationType}
              onChange={(e) =>
                setForm((p) => ({ ...p, consultationType: e.target.value }))
              }
              className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488]"
            >
              {CONSULTATION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="edit-cons-status"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Status
            </label>
            <select
              id="edit-cons-status"
              value={form.status}
              onChange={(e) =>
                setForm((p) => ({ ...p, status: e.target.value }))
              }
              className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488]"
            >
              <option value="Draft">Draft</option>
              <option value="Demo request saved">Demo request saved</option>
              <option value="User-confirmed appointment">
                User-confirmed appointment
              </option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Preferred date"
            type="date"
            value={form.preferredDate}
            onChange={(e) =>
              setForm((p) => ({ ...p, preferredDate: e.target.value }))
            }
          />
          <Input
            label="Preferred time"
            type="time"
            value={form.preferredTime}
            onChange={(e) =>
              setForm((p) => ({ ...p, preferredTime: e.target.value }))
            }
          />
          <Input
            label="Alternative date"
            type="date"
            value={form.alternativeDate}
            onChange={(e) =>
              setForm((p) => ({ ...p, alternativeDate: e.target.value }))
            }
          />
        </div>

        <Input
          label="Reason for consultation"
          value={form.reason}
          onChange={(e) => {
            setForm((p) => ({ ...p, reason: e.target.value }));
            if (error) setError("");
          }}
          error={error}
          required
        />

        <div>
          <label
            htmlFor="edit-cons-report"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Attached health report (optional)
          </label>
          <select
            id="edit-cons-report"
            value={form.reportId}
            onChange={(e) =>
              setForm((p) => ({ ...p, reportId: e.target.value }))
            }
            className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488]"
          >
            <option value="">None attached</option>
            {generatedReports.map((rep) => (
              <option key={rep.id} value={rep.id}>
                {rep.title} ({rep.referenceId})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="edit-cons-notes"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Notes
          </label>
          <textarea
            id="edit-cons-notes"
            rows={2}
            value={form.notes}
            onChange={(e) =>
              setForm((p) => ({ ...p, notes: e.target.value }))
            }
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488]"
          />
        </div>
      </form>
    </Modal>
  );
}

export function EditConsultationModal({
  consultation,
  isOpen,
  onClose,
  onSave,
}) {
  if (!isOpen || !consultation) return null;
  return (
    <EditConsultationBody
      key={consultation.id}
      consultation={consultation}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
