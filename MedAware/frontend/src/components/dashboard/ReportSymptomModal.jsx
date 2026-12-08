import React, { useState } from "react";
import toast from "react-hot-toast";
import { ShieldAlert } from "lucide-react";
import { Button, Input, Modal } from "../ui";

export function ReportSymptomModal({ isOpen, onClose, medicines, onSubmit }) {
  const [symptom, setSymptom] = useState("");
  const [severity, setSeverity] = useState("Mild");
  const [associatedMedicine, setAssociatedMedicine] = useState("");
  const [error, setError] = useState("");

  const resetAndClose = () => {
    setSymptom("");
    setSeverity("Mild");
    setAssociatedMedicine("");
    setError("");
    onClose();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!symptom.trim()) {
      setError("Please describe the symptom you noticed.");
      return;
    }

    onSubmit({ symptom, severity, associatedMedicine });
    toast.success("Symptom report saved to your log.");
    resetAndClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={resetAndClose}
      title="Report a Symptom"
      description="Track symptoms alongside active medicines to review with your clinician."
      footer={
        <>
          <Button variant="outline" onClick={resetAndClose}>
            Cancel
          </Button>
          <Button type="submit" form="report-symptom-form" variant="primary">
            Save Report
          </Button>
        </>
      }
    >
      <form id="report-symptom-form" onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Symptom description"
          placeholder="e.g., Mild dizziness after morning dose"
          value={symptom}
          onChange={(e) => {
            setSymptom(e.target.value);
            if (error) setError("");
          }}
          error={error}
          required
        />

        <div>
          <label
            htmlFor="symptom-severity"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Severity
          </label>
          <select
            id="symptom-severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          >
            <option value="Mild">Mild</option>
            <option value="Moderate">Moderate</option>
            <option value="Severe">Severe</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="symptom-medicine"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Possible medication association (optional)
          </label>
          <select
            id="symptom-medicine"
            value={associatedMedicine}
            onChange={(e) => setAssociatedMedicine(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          >
            <option value="">Not sure / None selected</option>
            {medicines.map((med) => (
              <option key={med.id} value={`${med.name} ${med.strength}`}>
                {med.name} ({med.strength})
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 flex items-start gap-2.5">
          <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <p className="text-xs text-[#64748B]">
            MedAware does not diagnose conditions or confirm side effects. For severe or worsening symptoms, consult a healthcare professional immediately.
          </p>
        </div>
      </form>
    </Modal>
  );
}
