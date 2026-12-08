import {
  INITIAL_MEDICINES,
  INITIAL_NOTIFICATIONS,
  INITIAL_SYMPTOM_REPORTS,
  INITIAL_TODAY_DOSES,
  WEEKLY_ADHERENCE_DATA,
} from "../data/mockData";

/**
 * Medication & health tracking service layer.
 * Uses fictional demonstration data now; ready to swap for Flask REST endpoints.
 */
function delay(ms = 350) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchInitialDashboardState() {
  await delay(300);
  return {
    medicines: INITIAL_MEDICINES,
    todayDoses: INITIAL_TODAY_DOSES,
    weeklyAdherence: WEEKLY_ADHERENCE_DATA,
    symptomReports: INITIAL_SYMPTOM_REPORTS,
    notifications: INITIAL_NOTIFICATIONS,
  };
}

export function createMedicineRecord(payload) {
  const id = `med-${Date.now()}`;
  const medicine = {
    id,
    name: payload.name.trim(),
    strength: payload.strength.trim(),
    form: payload.form || "Tablet",
    frequency: payload.frequency || "Once daily",
    dosageInstructions: payload.dosageInstructions.trim(),
    prescriber: payload.prescriber?.trim() || "Self-added (Demo)",
    category: payload.category || "General",
    status: "Active",
    nextTime: payload.scheduledTime || "08:00 PM",
  };

  const dose = {
    id: `dose-${Date.now()}`,
    medicineId: id,
    medicineName: medicine.name,
    strength: medicine.strength,
    scheduledTime: payload.scheduledTime || "08:00 PM",
    timeMinutes: 1200,
    dosageInstructions: medicine.dosageInstructions,
    status: "upcoming",
    takenAt: null,
  };

  return { medicine, dose };
}

export function createSymptomRecord(payload) {
  const associatedMed = payload.associatedMedicine
    ? `Possible medication association: ${payload.associatedMedicine}`
    : "No specific medicine selected — monitor patterns";

  return {
    id: `sym-${Date.now()}`,
    symptom: payload.symptom.trim(),
    date: "Just now",
    severity: payload.severity || "Mild",
    possibleAssociation: associatedMed,
    guidance:
      "This log is for informational tracking only. Consult a healthcare professional for clinical evaluation.",
  };
}
