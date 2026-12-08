import { useContext } from "react";
import { MedicationContext } from "../context/contexts";

export function useMedication() {
  const ctx = useContext(MedicationContext);
  if (!ctx) {
    throw new Error("useMedication must be used within a MedicationProvider");
  }
  return ctx;
}
