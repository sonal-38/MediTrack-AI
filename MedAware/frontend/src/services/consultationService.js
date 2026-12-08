import { addDaysIso, getTodayIsoDate } from "../utils/dateUtils.js";

/**
 * Fictional demonstration consultation request & follow-up service.
 * Persists ONLY fictional demonstration records in localStorage.
 * Ready to swap for Flask REST APIs in backend integration phases.
 */

const STORAGE_KEY = "medaware_demo_consultations_v1";

function delay(ms = 180) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildInitialDemoConsultations() {
  const today = getTodayIsoDate();
  return [
    {
      id: "cons-demo-1",
      doctorId: "doc-1",
      doctorName: "Dr. Elena Vance",
      specialization: "General Physician",
      clinicName: "Harborview Primary Care Clinic (Demo)",
      consultationType: "In-person",
      preferredDate: addDaysIso(today, 3),
      preferredTime: "10:30",
      alternativeDate: addDaysIso(today, 4),
      reason: "Routine medication review and morning nausea discussion",
      selectedSymptomIds: ["sym-demo-1"],
      reportId: "rep-demo-seed-1",
      status: "Demo request saved",
      notes: "Bringing monthly adherence summary for review.",
      doctorAdvice: "",
      prescribedChanges: "",
      followUpDate: "",
      createdAt: `${today}T09:15:00.000Z`,
      updatedAt: `${today}T09:15:00.000Z`,
    },
    {
      id: "cons-demo-2",
      doctorId: "doc-2",
      doctorName: "Dr. Marcus Reed",
      specialization: "Cardiologist",
      clinicName: "Metro Heart & Vascular Centre (Demo)",
      consultationType: "Video",
      preferredDate: addDaysIso(today, -7),
      preferredTime: "16:00",
      alternativeDate: "",
      reason: "Blood pressure check-in and Lisinopril review",
      selectedSymptomIds: ["sym-demo-2"],
      reportId: null,
      status: "Completed",
      notes: "Reviewed morning lightheadedness logs.",
      doctorAdvice:
        "Monitor seated and standing blood pressure readings for two weeks and stay hydrated (Demo note).",
      prescribedChanges:
        "No medication changes made during this review (Demo note).",
      followUpDate: addDaysIso(today, 7),
      createdAt: `${addDaysIso(today, -10)}T11:00:00.000Z`,
      updatedAt: `${addDaysIso(today, -7)}T16:45:00.000Z`,
    },
  ];
}

function readStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildInitialDemoConsultations();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : buildInitialDemoConsultations();
  } catch {
    return buildInitialDemoConsultations();
  }
}

function writeStore(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getConsultations(filters = {}) {
  await delay(140);
  const all = readStore();
  const today = getTodayIsoDate();

  return all
    .filter((item) => {
      if (filters.status && filters.status !== "all" && item.status !== filters.status) {
        return false;
      }
      if (filters.scope === "upcoming") {
        return (
          item.status !== "Completed" &&
          item.status !== "Cancelled" &&
          (item.preferredDate >= today || item.status === "Draft" || item.status === "Demo request saved" || item.status === "User-confirmed appointment")
        );
      }
      if (filters.scope === "past") {
        return item.status === "Completed" || item.status === "Cancelled";
      }
      return true;
    })
    .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""));
}

export async function getConsultationById(id) {
  await delay(120);
  return readStore().find((c) => c.id === id) || null;
}

export async function createConsultation(data) {
  await delay(220);
  const current = readStore();
  const nowIso = new Date().toISOString();

  // Never automatically mark a demo request as a confirmed real appointment
  const allowedInitialStatus =
    data.status === "Draft" ? "Draft" : "Demo request saved";

  const record = {
    id: `cons-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    doctorId: data.doctorId,
    doctorName: data.doctorName || "Healthcare Professional (Demo)",
    specialization: data.specialization || "General Physician",
    clinicName: data.clinicName || "",
    consultationType: data.consultationType || "In-person",
    preferredDate: data.preferredDate,
    preferredTime: data.preferredTime || "10:00",
    alternativeDate: data.alternativeDate || "",
    reason: String(data.reason || "").trim(),
    selectedSymptomIds: [...(data.selectedSymptomIds || [])],
    reportId: data.reportId || null,
    status: allowedInitialStatus,
    notes: String(data.notes || "").trim(),
    doctorAdvice: "",
    prescribedChanges: "",
    followUpDate: "",
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const next = [record, ...current];
  writeStore(next);
  return record;
}

export async function updateConsultation(id, data) {
  await delay(180);
  const current = readStore();
  const nowIso = new Date().toISOString();
  let updatedItem = null;

  const next = current.map((item) => {
    if (item.id !== id) return item;
    updatedItem = {
      ...item,
      ...data,
      updatedAt: nowIso,
    };
    return updatedItem;
  });

  if (!updatedItem) throw new Error("Consultation record not found");
  writeStore(next);
  return updatedItem;
}

export async function cancelConsultation(id) {
  return updateConsultation(id, { status: "Cancelled" });
}

export async function completeConsultation(id) {
  return updateConsultation(id, { status: "Completed" });
}

export async function attachReport(consultationId, reportId) {
  return updateConsultation(consultationId, { reportId });
}

export async function addConsultationNotes(id, noteFields = {}) {
  const payload =
    typeof noteFields === "string"
      ? { notes: noteFields }
      : {
          notes: noteFields.notes,
          doctorAdvice: noteFields.doctorAdvice,
          prescribedChanges: noteFields.prescribedChanges,
          followUpDate: noteFields.followUpDate,
        };
  return updateConsultation(id, payload);
}
