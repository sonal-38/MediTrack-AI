import {
  DEMO_BRAND_TO_GENERIC,
  DEMO_SIDER_DATASET,
} from "../data/mockSideEffects.js";
import { apiClient } from "../lib/apiClient";
import { mapApiMedicineToUi } from "./medicineService";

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
 * Legacy Phase 4 synchronous mock matcher preserved for symptomService/chatbotService.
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

/**
 * Search the SIDER 4.1 drug reference catalog and verified aliases.
 */
export async function searchDrugs(query = "", { page = 1, limit = 10 } = {}) {
  const response = await apiClient.get("/api/v1/drugs/search", {
    params: { q: query, page, limit },
  });
  const data = response.data?.data || {};
  return {
    items: Array.isArray(data.items) ? data.items : [],
    pagination: data.pagination || { page, limit, total: 0 },
  };
}

/**
 * Retrieve a single SIDER drug catalog entry by UUID.
 */
export async function getDrugById(drugId) {
  const response = await apiClient.get(`/api/v1/drugs/${drugId}`);
  const data = response.data?.data || {};
  return data.drug || null;
}

/**
 * Retrieve paginated documented SIDER side effects and non-placebo frequencies for a catalog drug.
 */
export async function getDrugSideEffects(
  drugId,
  { search = "", page = 1, limit = 15 } = {}
) {
  const params = { page, limit };
  if (search && String(search).trim()) {
    params.search = String(search).trim();
  }
  const response = await apiClient.get(`/api/v1/drugs/${drugId}/side-effects`, {
    params,
  });
  return response.data?.data || { items: [], pagination: { page, limit, total: 0 } };
}

/**
 * Search SIDER MedDRA side-effect concepts and aliases.
 */
export async function searchSideEffects(query = "", { page = 1, limit = 15 } = {}) {
  const response = await apiClient.get("/api/v1/side-effects/search", {
    params: { q: query, page, limit },
  });
  const data = response.data?.data || {};
  return {
    items: Array.isArray(data.items) ? data.items : [],
    pagination: data.pagination || { page, limit, total: 0 },
  };
}

/**
 * Resolve an owned medicine record against SIDER drug_catalog candidates.
 */
export async function resolveMedicineCatalog(medicineId) {
  const response = await apiClient.post(`/api/v1/medicines/${medicineId}/resolve`);
  return response.data?.data || {};
}

/**
 * Confirm or update a medicine's SIDER catalog mapping.
 */
export async function updateMedicineCatalogMapping(
  medicineId,
  { catalogDrugId = null, mappingStatus = "confirmed" } = {}
) {
  const response = await apiClient.patch(
    `/api/v1/medicines/${medicineId}/catalog-mapping`,
    {
      catalog_drug_id: catalogDrugId,
      mapping_status: mappingStatus,
    }
  );
  const data = response.data?.data || {};
  return {
    medicine: mapApiMedicineToUi(data.medicine || data),
  };
}

/**
 * Match patient-reported symptoms against the user's active medicines using SIDER 4.1.
 */
export async function matchSideEffects(symptoms = []) {
  const response = await apiClient.post("/api/v1/side-effects/match", {
    symptoms,
  });
  return response.data?.data || {};
}

/**
 * Retrieve active SIDER dataset version, import status, and attribution metadata.
 */
export async function getSiderDatasetInfo() {
  const response = await apiClient.get("/api/v1/side-effects/dataset-info");
  return response.data?.data || {};
}
