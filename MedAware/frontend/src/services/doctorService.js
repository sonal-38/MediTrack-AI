import {
  DOCTOR_SPECIALIZATIONS,
  INITIAL_DEMO_DOCTORS,
} from "../data/mockDoctors.js";

/**
 * Fictional demonstration doctor directory service.
 * Ready to swap for Flask REST API endpoints in backend integration phases.
 */

function delay(ms = 180) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

    if (q) {
      const matchesQuery =
        doc.name.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        doc.clinicName.toLowerCase().includes(q) ||
        doc.location.toLowerCase().includes(q);
      if (!matchesQuery) return false;
    }

    if (locQ) {
      const matchesLoc =
        doc.location.toLowerCase().includes(locQ) ||
        doc.city.toLowerCase().includes(locQ) ||
        doc.locality.toLowerCase().includes(locQ);
      if (!matchesLoc) return false;
    }

    return true;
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
