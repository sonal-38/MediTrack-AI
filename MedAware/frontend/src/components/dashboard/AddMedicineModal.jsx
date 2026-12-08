import React from "react";
import { useNavigate } from "react-router-dom";
import { MedicineFormModal } from "../medicines/MedicineFormModal";

export function AddMedicineModal({ isOpen, onClose, onAdd }) {
  const navigate = useNavigate();

  return (
    <MedicineFormModal
      isOpen={isOpen}
      onClose={onClose}
      onSave={onAdd}
      onSaveAndSchedule={(savedMedicine) => {
        navigate(`/schedule?medicineIds=${encodeURIComponent(savedMedicine.id)}`, {
          state: { medicineIds: [savedMedicine.id] },
        });
      }}
    />
  );
}
