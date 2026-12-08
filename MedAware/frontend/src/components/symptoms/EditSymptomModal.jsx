import React, { useState } from "react";
import toast from "react-hot-toast";
import { Save, Trash2 } from "lucide-react";
import { Button, Input, Modal } from "../ui";

function EditSymptomBody({ symptom, onClose, onSave, onRemove }) {
  const [form, setForm] = useState({
    symptomName: symptom.symptomName || "",
    severity: symptom.severity || "Not specified",
    onset: symptom.onset || "",
    duration: symptom.duration || "",
    confirmationStatus: symptom.confirmationStatus || "confirmed",
    resolutionStatus: symptom.resolutionStatus || "ongoing",
    notes: symptom.notes || "",
  });
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.symptomName.trim()) {
      setError("Symptom name is required.");
      return;
    }
    onSave(symptom.id, {
      ...form,
      symptomName: form.symptomName.trim(),
      onset: form.onset.trim() || null,
      duration: form.duration.trim() || null,
    });
    toast.success("Symptom record updated.");
    onClose();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Edit Symptom — ${symptom.symptomName}`}
      description="Correct extracted details, add personal notes, or update resolution status."
      maxWidth="max-w-lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Button
            type="button"
            variant="ghost"
            className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={() => {
              onRemove(symptom);
              onClose();
            }}
          >
            Remove
          </Button>

          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-symptom-form"
              variant="primary"
              leftIcon={<Save className="h-4 w-4" />}
            >
              Save Changes
            </Button>
          </div>
        </div>
      }
    >
      <form id="edit-symptom-form" onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Symptom name"
          value={form.symptomName}
          onChange={(e) => {
            setForm((p) => ({ ...p, symptomName: e.target.value }));
            if (error) setError("");
          }}
          error={error}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="edit-sym-severity"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Severity
            </label>
            <select
              id="edit-sym-severity"
              value={form.severity}
              onChange={(e) =>
                setForm((p) => ({ ...p, severity: e.target.value }))
              }
              className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
            >
              <option value="Not specified">Not specified</option>
              <option value="Mild">Mild</option>
              <option value="Moderate">Moderate</option>
              <option value="Severe">Severe</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="edit-sym-resolution"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Resolution status
            </label>
            <select
              id="edit-sym-resolution"
              value={form.resolutionStatus}
              onChange={(e) =>
                setForm((p) => ({ ...p, resolutionStatus: e.target.value }))
              }
              className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
            >
              <option value="ongoing">Ongoing</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Onset (optional)"
            placeholder="e.g., yesterday morning"
            value={form.onset}
            onChange={(e) => setForm((p) => ({ ...p, onset: e.target.value }))}
          />
          <Input
            label="Duration (optional)"
            placeholder="e.g., 2 hours"
            value={form.duration}
            onChange={(e) =>
              setForm((p) => ({ ...p, duration: e.target.value }))
            }
          />
        </div>

        <div>
          <label
            htmlFor="edit-sym-confirm"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Confirmation status
          </label>
          <select
            id="edit-sym-confirm"
            value={form.confirmationStatus}
            onChange={(e) =>
              setForm((p) => ({ ...p, confirmationStatus: e.target.value }))
            }
            className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          >
            <option value="confirmed">Confirmed</option>
            <option value="draft">Draft</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="edit-sym-notes"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Notes (optional)
          </label>
          <textarea
            id="edit-sym-notes"
            rows={3}
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Notes for your clinician visit..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          />
        </div>
      </form>
    </Modal>
  );
}

export function EditSymptomModal({ symptom, isOpen, onClose, onSave, onRemove }) {
  if (!isOpen || !symptom) return null;
  return (
    <EditSymptomBody
      key={symptom.id}
      symptom={symptom}
      onClose={onClose}
      onSave={onSave}
      onRemove={onRemove}
    />
  );
}
