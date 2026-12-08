import {
  DOCTOR_SPECIALIZATIONS,
  INITIAL_DEMO_DOCTORS,
} from "../data/mockDoctors.js";

/**
 * Fictional demonstration doctor directory service.
 *
 * Service Contract (ready to swap with Flask + Supabase REST endpoints):
 * - getSpecializations() -> GET /api/doctors/specializations
 * - getDoctors(filters)  -> GET /api/doctors?query=&city=&specialization=&type=
 * - getDoctorById(id)    -> GET /api/doctors/:id
 * - searchDoctors(query) -> GET /api/doctors?query=
 */
export const DOCTOR_API_ROUTES = {
  list: "/api/doctors",
  detail: (id) => `/api/doctors/${encodeURIComponent(id)}`,
  specializations: "/api/doctors/specializations",
};

function delay(ms = 180) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function matchesTextQuery(doc, q) {
  if (!q) return true;
  return (
    doc.name.toLowerCase().includes(q) ||
    doc.specialization.toLowerCase().includes(q) ||
    doc.clinicName.toLowerCase().includes(q) ||
    doc.location.toLowerCase().includes(q)
  );
}

function matchesLocationQuery(doc, locQ) {
  if (!locQ) return true;
  return (
    doc.location.toLowerCase().includes(locQ) ||
    doc.city.toLowerCase().includes(locQ) ||
    doc.locality.toLowerCase().includes(locQ)
  );
}

export async function getSpecializations() {
  return [...DOCTOR_SPECIALIZATIONS];
}

export async function getDoctors(filters = {}) {
  await delay(160);
  const {
    query = "",
    cityQuery = "",
    specialization = "all",
    consultationType = "all",
  } = filters;

  const q = String(query).trim().toLowerCase();
  const locQ = String(cityQuery).trim().toLowerCase();

  return INITIAL_DEMO_DOCTORS.filter((doc) => {
    if (
      specialization !== "all" &&
      doc.specialization.toLowerCase() !== specialization.toLowerCase()
    ) {
      return false;
    }

    if (
      consultationType !== "all" &&
      !doc.consultationTypes.includes(consultationType)
    ) {
      return false;
    }

    return matchesTextQuery(doc, q) && matchesLocationQuery(doc, locQ);
  });
}

export async function getDoctorById(id) {
  await delay(140);
  return INITIAL_DEMO_DOCTORS.find((doc) => doc.id === id) || null;
}

export async function searchDoctors(query) {
  return getDoctors({ query });
}

export function buildGoogleMapsSearchUrl({
  specialization = "General Physician",
  locality = "",
  city = "",
  facilityType = "",
  coords = null,
}) {
  const spec = String(specialization || "General Physician").trim();
  const facilitySuffix = facilityType ? ` ${facilityType}` : "";
  const locationParts = [locality, city]
    .map((s) => String(s || "").trim())
    .filter(Boolean);

  if (locationParts.length > 0) {
    const query = `${spec}${facilitySuffix} near ${locationParts.join(", ")}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  if (coords && typeof coords.lat === "number" && typeof coords.lng === "number") {
    const query = `${spec}${facilitySuffix} near me`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      query
    )}&center=${coords.lat},${coords.lng}`;
  }

  const fallbackQuery = `${spec}${facilitySuffix} near me`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    fallbackQuery
  )}`;
}
