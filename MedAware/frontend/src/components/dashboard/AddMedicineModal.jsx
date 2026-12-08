import React, { useState } from "react";
import toast from "react-hot-toast";
import { Button, Input, Modal } from "../ui";

export function AddMedicineModal({ isOpen, onClose, onAdd }) {
  const [form, setForm] = useState({
    name: "",
    strength: "",
    scheduledTime: "08:00 PM",
    dosageInstructions: "",
    form: "Tablet",
  });
  const [errors, setErrors] = useState({});

  const resetAndClose = () => {
    setForm({
      name: "",
      strength: "",
      scheduledTime: "08:00 PM",
      dosageInstructions: "",
      form: "Tablet",
    });
    setErrors({});
    onClose();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.name.trim()) nextErrors.name = "Medicine name is required.";
    if (!form.strength.trim()) nextErrors.strength = "Strength is required (e.g. 500 mg).";
    if (!form.dosageInstructions.trim()) {
      nextErrors.dosageInstructions = "Please enter dosage instructions.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onAdd(form);
    toast.success(`${form.name.trim()} added to today's schedule.`);
    resetAndClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={resetAndClose}
      title="Add Medicine"
      description="Add a medication or supplement to your demonstration schedule."
      footer={
        <>
          <Button variant="outline" onClick={resetAndClose}>
            Cancel
          </Button>
          <Button type="submit" form="add-medicine-form" variant="primary">
            Save Medicine
          </Button>
        </>
      }
    >
      <form id="add-medicine-form" onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Medicine name"
          placeholder="e.g., Amoxicillin"
          value={form.name}
          onChange={(e) => {
            setForm((p) => ({ ...p, name: e.target.value }));
            if (errors.name) setErrors((p) => ({ ...p, name: "" }));
          }}
          error={errors.name}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Strength"
            placeholder="e.g., 500 mg"
            value={form.strength}
            onChange={(e) => {
              setForm((p) => ({ ...p, strength: e.target.value }));
              if (errors.strength) setErrors((p) => ({ ...p, strength: "" }));
            }}
            error={errors.strength}
            required
          />

          <Input
            label="Scheduled time"
            placeholder="e.g., 08:00 PM"
            value={form.scheduledTime}
            onChange={(e) =>
              setForm((p) => ({ ...p, scheduledTime: e.target.value }))
            }
          />
        </div>

        <Input
          label="Dosage instructions"
          placeholder="e.g., 1 tablet after dinner"
          value={form.dosageInstructions}
          onChange={(e) => {
            setForm((p) => ({ ...p, dosageInstructions: e.target.value }));
            if (errors.dosageInstructions) {
              setErrors((p) => ({ ...p, dosageInstructions: "" }));
            }
          }}
          error={errors.dosageInstructions}
          required
        />
      </form>
    </Modal>
  );
}
