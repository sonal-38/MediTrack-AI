import {
  DEMO_BRAND_TO_GENERIC,
  DEMO_SIDER_DATASET,
} from "../data/mockSideEffects.js";

export const NO_ASSOCIATION_MESSAGE =
  "No matching association was found in the available dataset. This does not rule out a medication-related side effect.";

export function normalizeMedicineName(medicine) {
  const candidates = [medicine?.genericName, medicine?.name]
    .filter(Boolean)
    .map((s) => String(s).trim().toLowerCase());

  for (const raw of candidates) {
    if (DEMO_BRAND_TO_GENERIC[raw]) {
      return DEMO_BRAND_TO_GENERIC[raw];
    }
    const firstWord = raw.split(/\s+/)[0];
    if (DEMO_BRAND_TO_GENERIC[firstWord]) {
      return DEMO_BRAND_TO_GENERIC[firstWord];
    }
  }
  return candidates[0] || "";
}

/**
 * Compares reported symptoms against the user's active medicines using the
 * fictional demonstration dataset.
 * Never returns confidence percentages or causal likelihood rankings.
 */
export function matchMedicationSideEffects(activeMedicines = [], symptoms = []) {
  const activeOnly = activeMedicines.filter((m) => m.status === "Active");
  if (!symptoms.length) {
    return {
      associations: [],
      noAssociationFound: false,
      message: null,
    };
  }

  const associations = [];

  activeOnly.forEach((med) => {
    const normalizedKey = normalizeMedicineName(med);
    const datasetEntry = DEMO_SIDER_DATASET[normalizedKey];
    if (!datasetEntry) return;

    const matchingSymptoms = symptoms.filter((sym) =>
      datasetEntry.sideEffects.includes(sym.key)
    );

    if (matchingSymptoms.length > 0) {
      associations.push({
        medicineId: med.id,
        medicineName: med.name,
        strength: med.strength || "",
        genericName: med.genericName || datasetEntry.canonicalGeneric,
        matchingSymptoms: matchingSymptoms.map((s) => s.name),
        matchingKeys: matchingSymptoms.map((s) => s.key),
        dataSource: "Demo dataset",
        associationStatus: "Possible medication association",
      });
    }
  });

  return {
    associations,
    noAssociationFound: associations.length === 0,
    message: associations.length === 0 ? NO_ASSOCIATION_MESSAGE : null,
  };
}
