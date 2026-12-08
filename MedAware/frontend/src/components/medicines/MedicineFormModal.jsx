import React, { useState } from "react";
import toast from "react-hot-toast";
import { CalendarClock, ShieldCheck } from "lucide-react";
import { MEDICINE_FORMS } from "../../data/mockData";
import { Button, Input, Modal } from "../ui";

const EMPTY_FORM = {
  name: "",
  genericName: "",
  strength: "",
  form: "Tablet",
  prescribedDosage: "",
  prescribedBy: "",
  purpose: "",
  startDate: "",
  endDate: "",
  instructions: "",
  status: "Active",
};

function buildInitialState(initialMedicine) {
  if (!initialMedicine) return { ...EMPTY_FORM };
  return {
    name: initialMedicine.name || "",
    genericName: initialMedicine.genericName || "",
    strength: initialMedicine.strength || "",
    form: initialMedicine.form || "Tablet",
    prescribedDosage: initialMedicine.prescribedDosage || "",
    prescribedBy: initialMedicine.prescribedBy || "",
    purpose: initialMedicine.purpose || "",
    startDate: initialMedicine.startDate || "",
    endDate: initialMedicine.endDate || "",
    instructions: initialMedicine.instructions || "",
    status: initialMedicine.status || "Active",
  };
}

function MedicineFormBody({
  initialMedicine,
  onClose,
  onSave,
  onSaveAndSchedule,
}) {
  const isEdit = Boolean(initialMedicine);
  const [form, setForm] = useState(() => buildInitialState(initialMedicine));
  const [errors, setErrors] = useState({});
  const [submittingMode, setSubmittingMode] = useState(null);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.name.trim()) {
      nextErrors.name = "Medicine name is required.";
    }
    if (
      form.startDate &&
      form.endDate &&
      form.endDate < form.startDate
    ) {
      nextErrors.endDate = "End date cannot be earlier than start date.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleAction = async (scheduleAfter = false) => {
    if (!validate()) return;
    setSubmittingMode(scheduleAfter ? "schedule" : "save");
    try {
      const saved = await onSave(form);
      if (isEdit) {
        toast.success(`${saved.name} updated.`);
        onClose();
      } else if (scheduleAfter && onSaveAndSchedule) {
        toast.success(`${saved.name} saved. Continue to confirm schedule.`);
        onClose();
        onSaveAndSchedule(saved);
      } else {
        toast.success(`${saved.name} added to My Medicines.`);
        onClose();
      }
    } catch {
      toast.error("Could not save medicine. Please try again.");
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isEdit ? `Edit ${initialMedicine.name}` : "Add Medicine Manually"}
      description={
        isEdit
          ? "Update medication details below. Changes apply immediately to your collection."
          : "Enter your medicine details. Only the medicine name is required."
      }
      maxWidth="max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2.5 w-full">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={Boolean(submittingMode)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={isEdit ? "primary" : "outline"}
            isLoading={submittingMode === "save"}
            disabled={submittingMode === "schedule"}
            onClick={() => handleAction(false)}
          >
            {isEdit ? "Save Changes" : "Save Medicine"}
          </Button>
          {!isEdit && onSaveAndSchedule && (
            <Button
              type="button"
              variant="primary"
              isLoading={submittingMode === "schedule"}
              disabled={submittingMode === "save"}
              leftIcon={<CalendarClock className="h-4 w-4" />}
              onClick={() => handleAction(true)}
            >
              Save and Schedule
            </Button>
          )}
        </div>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAction(false);
        }}
        noValidate
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Medicine name"
            placeholder="e.g., Metformin"
            value={form.name}
            onChange={(e) => updateField("name", e.target.value)}
            error={errors.name}
            required
          />
          <Input
            label="Generic name (optional)"
            placeholder="e.g., Metformin hydrochloride"
            value={form.genericName}
            onChange={(e) => updateField("genericName", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Strength (optional)"
            placeholder="e.g., 500 mg"
            value={form.strength}
            onChange={(e) => updateField("strength", e.target.value)}
          />

          <div>
            <label
              htmlFor="medicine-form-select"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Medicine form (optional)
            </label>
            <select
              id="medicine-form-select"
              value={form.form}
              onChange={(e) => updateField("form", e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
            >
              {MEDICINE_FORMS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Prescribed dosage (optional)"
            placeholder="e.g., 1 tablet as prescribed"
            value={form.prescribedDosage}
            onChange={(e) => updateField("prescribedDosage", e.target.value)}
          />
          <Input
            label="Prescribed by (optional)"
            placeholder="e.g., Dr. Elena Vance"
            value={form.prescribedBy}
            onChange={(e) => updateField("prescribedBy", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-1">
            <Input
              label="Purpose (optional)"
              placeholder="e.g., Blood pressure"
              value={form.purpose}
              onChange={(e) => updateField("purpose", e.target.value)}
            />
          </div>
          <Input
            label="Start date (optional)"
            type="date"
            value={form.startDate}
            onChange={(e) => updateField("startDate", e.target.value)}
          />
          <Input
            label="End date (optional)"
            type="date"
            value={form.endDate}
            onChange={(e) => updateField("endDate", e.target.value)}
            error={errors.endDate}
          />
        </div>

        {isEdit && (
          <div>
            <label
              htmlFor="medicine-status-select"
              className="block text-sm font-medium text-[#0F172A] mb-1.5"
            >
              Course status
            </label>
            <select
              id="medicine-status-select"
              value={form.status}
              onChange={(e) => updateField("status", e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
            >
              <option value="Active">Active</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor="medicine-instructions"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Additional instructions (optional)
          </label>
          <textarea
            id="medicine-instructions"
            rows={3}
            placeholder="e.g., Take with food or water as directed by your prescriber."
            value={form.instructions}
            onChange={(e) => updateField("instructions", e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-3 flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed text-[#0F766E]">
            Saving a medicine records it in your collection without creating automatic reminders. Always confirm scheduling details against your prescription.
          </p>
        </div>
      </form>
    </Modal>
  );
}

export function MedicineFormModal({
  isOpen,
  onClose,
  initialMedicine = null,
  onSave,
  onSaveAndSchedule,
}) {
  if (!isOpen) return null;

  return (
    <MedicineFormBody
      key={initialMedicine?.id || "new-medicine"}
      initialMedicine={initialMedicine}
      onClose={onClose}
      onSave={onSave}
      onSaveAndSchedule={onSaveAndSchedule}
    />
  );
}
