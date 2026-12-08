import {
  buildInitialDoseLogs,
  buildInitialSchedules,
  DEFAULT_REMINDER_PREFERENCES,
  DEMO_OCR_EXTRACTED_MEDICINES,
  INITIAL_MEDICINES,
  INITIAL_NOTIFICATIONS,
  INITIAL_SYMPTOM_REPORTS,
} from "../data/mockData";
import {
  addDaysIso,
  formatTime24To12,
  getCurrentMinutesInTimezone,
  getDayCodeFromIso,
  getPeriodFromTime24,
  getTodayIsoInTimezone,
  time24ToMinutes,
} from "../utils/dateUtils";

/**
 * Medication, Scheduling, History, Preferences, and Notification mock service layer.
 * Uses fictional demonstration data stored under demo-only localStorage keys.
 * Ready to swap for Flask + Supabase REST API endpoints in later phases.
 */

const STORAGE_KEYS = {
  medicines: "medaware_demo_medicines_v3",
  schedules: "medaware_demo_schedules_v3",
  doses: "medaware_demo_doses_v3",
  preferences: "medaware_demo_prefs_v3",
  notifications: "medaware_demo_notifs_v3",
  syncedFollowUps: "medaware_synced_followup_notifs_v1",
};

function delay(ms = 220) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readJson(key, fallbackFactory) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const initial = typeof fallbackFactory === "function" ? fallbackFactory() : fallbackFactory;
      localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
  } catch {
    return typeof fallbackFactory === "function" ? fallbackFactory() : fallbackFactory;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

function ensureStoreInitialized() {
  const medicines = readJson(STORAGE_KEYS.medicines, () => [...INITIAL_MEDICINES]);
  const schedules = readJson(STORAGE_KEYS.schedules, () => buildInitialSchedules());
  const doses = readJson(STORAGE_KEYS.doses, () => buildInitialDoseLogs(schedules));
  const preferences = readJson(STORAGE_KEYS.preferences, () => ({
    ...DEFAULT_REMINDER_PREFERENCES,
  }));
  const notifications = readJson(STORAGE_KEYS.notifications, () => [
    ...INITIAL_NOTIFICATIONS,
  ]);

  return { medicines, schedules, doses, preferences, notifications };
}

export function resolveEffectiveDoseStatus(dose, preferences, todayIso, nowMinutes) {
  if (
    dose.status === "taken" ||
    dose.status === "skipped" ||
    dose.status === "missed" ||
    dose.status === "cancelled"
  ) {
    return dose.status;
  }

  // Future doses are always upcoming and never marked missed
  if (dose.scheduledDate > todayIso) {
    return "upcoming";
  }

  // Past unconfirmed doses are missed
  if (dose.scheduledDate < todayIso) {
    return "missed";
  }

  // Today's dose evaluated against configurable grace period
  const schedMins = time24ToMinutes(dose.scheduledTime24);
  const grace = Number(preferences?.gracePeriodMinutes ?? 60);

  if (nowMinutes < schedMins) {
    return "upcoming";
  }
  if (nowMinutes <= schedMins + grace) {
    return "pending";
  }
  return "missed";
}

function enrichDose(dose, preferences) {
  const tz = preferences?.timezone || "Asia/Kolkata";
  const todayIso = getTodayIsoInTimezone(tz);
  const nowMinutes = getCurrentMinutesInTimezone(tz);
  const effectiveStatus = resolveEffectiveDoseStatus(
    dose,
    preferences,
    todayIso,
    nowMinutes
  );

  return {
    ...dose,
    effectiveStatus,
    period: getPeriodFromTime24(dose.scheduledTime24),
  };
}

function generateFutureDosesForSchedule(schedule, existingDoses, fromIso) {
  if (schedule.status === "paused" || schedule.status === "completed") {
    return existingDoses;
  }

  const endWindow = addDaysIso(fromIso, 14);
  const effectiveEnd =
    schedule.endDate && schedule.endDate < endWindow ? schedule.endDate : endWindow;
  const effectiveStart =
    schedule.startDate > fromIso ? schedule.startDate : fromIso;

  const existingIds = new Set(existingDoses.map((d) => d.id));
  const nextDoses = [...existingDoses];

  let cursor = effectiveStart;
  let guard = 0;
  while (cursor <= effectiveEnd && guard < 45) {
    guard += 1;
    const dayCode = getDayCodeFromIso(cursor);
    if (schedule.days.includes(dayCode)) {
      schedule.timings.forEach((timing) => {
        const doseId = `dose-${schedule.id}-${cursor}-${timing.id}`;
        if (!existingIds.has(doseId)) {
          existingIds.add(doseId);
          nextDoses.push({
            id: doseId,
            scheduleId: schedule.id,
            timingId: timing.id,
            medicineId: schedule.medicineId,
            medicineName: schedule.medicineName,
            strength: schedule.strength,
            form: schedule.form,
            scheduledDate: cursor,
            scheduledTime24: timing.time24,
            scheduledTime: timing.timeLabel || formatTime24To12(timing.time24),
            prescribedDosage: timing.dosage || "",
            foodInstruction: timing.foodInstruction || "Anytime",
            notes: schedule.notes || "",
            status: "upcoming",
            actualTakenDate: null,
            actualTakenTime: null,
            skipReason: null,
            statusNotes: "",
          });
        }
      });
    }
    cursor = addDaysIso(cursor, 1);
  }

  return nextDoses;
}

function syncMedicineScheduleFlags(medicines, schedules) {
  const scheduledMedIds = new Set(
    schedules
      .filter((s) => s.status === "active" || s.status === "upcoming" || s.status === "paused")
      .map((s) => s.medicineId)
  );
  return medicines.map((m) => ({
    ...m,
    isScheduled: scheduledMedIds.has(m.id),
  }));
}

function pushNotification(item) {
  const current = readJson(STORAGE_KEYS.notifications, () => [...INITIAL_NOTIFICATIONS]);
  const next = [
    {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      unread: true,
      time: "Just now",
      ...item,
    },
    ...current,
  ].slice(0, 20);
  writeJson(STORAGE_KEYS.notifications, next);
  return next;
}

export async function fetchInitialDashboardState() {
  await delay(220);
  const store = ensureStoreInitialized();
  const enrichedDoses = store.doses.map((d) => enrichDose(d, store.preferences));
  return {
    medicines: store.medicines,
    schedules: store.schedules,
    doseLogs: enrichedDoses,
    preferences: store.preferences,
    symptomReports: INITIAL_SYMPTOM_REPORTS,
    notifications: store.notifications,
  };
}

// ==========================================
// Medicine & OCR Services (Phase 2)
// ==========================================

export async function getMedicines() {
  await delay(150);
  return ensureStoreInitialized().medicines;
}

export async function getMedicineById(id) {
  await delay(140);
  return ensureStoreInitialized().medicines.find((m) => m.id === id) || null;
}

export async function addMedicine(data) {
  await delay(200);
  const store = ensureStoreInitialized();
  const today = getTodayIsoInTimezone(store.preferences.timezone);

  const newMedicine = {
    id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: String(data.name || "").trim(),
    genericName: String(data.genericName || "").trim(),
    strength: String(data.strength || "").trim(),
    form: data.form || "Tablet",
    prescribedDosage: String(data.prescribedDosage || "").trim(),
    prescribedBy: String(data.prescribedBy || "").trim(),
    purpose: String(data.purpose || "").trim(),
    startDate: data.startDate || today,
    endDate: data.endDate || "",
    instructions: String(data.instructions || "").trim(),
    quantity: String(data.quantity || "").trim(),
    dateAdded: today,
    status: data.status || "Active",
    isScheduled: false,
    source: data.source || "Manual Entry",
  };

  const updated = [newMedicine, ...store.medicines];
  writeJson(STORAGE_KEYS.medicines, updated);
  return newMedicine;
}

export async function updateMedicine(id, data) {
  await delay(180);
  const store = ensureStoreInitialized();
  let updatedItem = null;

  const nextMedicines = store.medicines.map((item) => {
    if (item.id !== id) return item;
    updatedItem = {
      ...item,
      name: data.name !== undefined ? String(data.name).trim() : item.name,
      genericName:
        data.genericName !== undefined
          ? String(data.genericName).trim()
          : item.genericName,
      strength:
        data.strength !== undefined ? String(data.strength).trim() : item.strength,
      form: data.form !== undefined ? data.form : item.form,
      prescribedDosage:
        data.prescribedDosage !== undefined
          ? String(data.prescribedDosage).trim()
          : item.prescribedDosage,
      prescribedBy:
        data.prescribedBy !== undefined
          ? String(data.prescribedBy).trim()
          : item.prescribedBy,
      purpose: data.purpose !== undefined ? String(data.purpose).trim() : item.purpose,
      startDate: data.startDate !== undefined ? data.startDate : item.startDate,
      endDate: data.endDate !== undefined ? data.endDate : item.endDate,
      instructions:
        data.instructions !== undefined
          ? String(data.instructions).trim()
          : item.instructions,
      status: data.status !== undefined ? data.status : item.status,
    };
    return updatedItem;
  });

  if (!updatedItem) throw new Error("Medicine not found");
  writeJson(STORAGE_KEYS.medicines, nextMedicines);
  return updatedItem;
}

export async function archiveMedicine(id) {
  await delay(180);
  const store = ensureStoreInitialized();
  const today = getTodayIsoInTimezone(store.preferences.timezone);

  // Preserve historical dose records while cancelling future unlogged doses
  const nextMedicines = store.medicines.filter((item) => item.id !== id);
  const nextSchedules = store.schedules.filter((s) => s.medicineId !== id);
  const nextDoses = store.doses.filter((d) => {
    if (d.medicineId !== id) return true;
    // Keep past/taken/skipped/missed historical records intact
    if (d.scheduledDate < today || d.status === "taken" || d.status === "skipped" || d.status === "missed") {
      return true;
    }
    return false;
  });

  writeJson(STORAGE_KEYS.medicines, nextMedicines);
  writeJson(STORAGE_KEYS.schedules, nextSchedules);
  writeJson(STORAGE_KEYS.doses, nextDoses);

  return { archivedId: id, medicines: nextMedicines, schedules: nextSchedules, doseLogs: nextDoses };
}

export async function extractMedicines(file) {
  if (!file) throw new Error("No document selected for extraction.");
  await delay(2200);
  return DEMO_OCR_EXTRACTED_MEDICINES.map((item) => ({
    ...item,
    tempId: `${item.tempId}-${Date.now()}`,
  }));
}

export async function confirmExtractedMedicines(acceptedItems = []) {
  await delay(240);
  const store = ensureStoreInitialized();
  const today = getTodayIsoInTimezone(store.preferences.timezone);

  const createdRecords = acceptedItems
    .filter((item) => item && String(item.name || "").trim())
    .map((item, index) => ({
      id: `med-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 5)}`,
      name: String(item.name).trim(),
      genericName: String(item.genericName || "").trim(),
      strength: String(item.strength || "").trim(),
      form: item.form || "Tablet",
      prescribedDosage: "",
      prescribedBy: "",
      purpose: "",
      startDate: today,
      endDate: "",
      instructions: item.quantity
        ? `Extracted from uploaded document (Qty listed: ${String(item.quantity).trim()}). Verify against original prescription.`
        : "Extracted from uploaded document. Verify against original prescription.",
      quantity: String(item.quantity || "").trim(),
      dateAdded: today,
      status: "Active",
      isScheduled: false,
      source: "Uploaded Document",
    }));

  const updated = [...createdRecords, ...store.medicines];
  writeJson(STORAGE_KEYS.medicines, updated);
  return createdRecords;
}

// ==========================================
// Phase 3 Schedule, Dose, History & Preference Services
// ==========================================

export async function getSchedules() {
  await delay(160);
  return ensureStoreInitialized().schedules;
}

export async function getScheduleById(id) {
  await delay(140);
  return ensureStoreInitialized().schedules.find((s) => s.id === id) || null;
}

export async function createSchedule(data) {
  await delay(240);
  const store = ensureStoreInitialized();
  const today = getTodayIsoInTimezone(store.preferences.timezone);
  const med = store.medicines.find((m) => m.id === data.medicineId);
  if (!med) throw new Error("Selected medicine not found.");

  const status = data.startDate > today ? "upcoming" : "active";
  const normalizedTimings = (data.timings || []).map((t, idx) => ({
    id: t.id || `tm-${Date.now()}-${idx}`,
    time24: t.time24,
    timeLabel: formatTime24To12(t.time24),
    dosage: String(t.dosage || "").trim(),
    foodInstruction: t.foodInstruction || "Anytime",
  }));

  const newSchedule = {
    id: `sch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    medicineId: med.id,
    medicineName: med.name,
    strength: med.strength,
    form: med.form,
    timings: normalizedTimings,
    dayPreset: data.dayPreset || "everyday",
    days: [...(data.days || [])],
    startDate: data.startDate,
    endDate: data.endDate || "",
    durationDays: data.durationDays || "",
    notes: String(data.notes || "").trim(),
    reminderChannels: data.reminderChannels || "website",
    leadTimeMinutes: Number(data.leadTimeMinutes ?? store.preferences.defaultLeadTimeMinutes),
    whatsappConsent: Boolean(data.whatsappConsent),
    status,
    createdAt: today,
  };

  const nextSchedules = [newSchedule, ...store.schedules];
  const nextDoses = generateFutureDosesForSchedule(newSchedule, store.doses, today);
  const nextMedicines = syncMedicineScheduleFlags(store.medicines, nextSchedules);

  writeJson(STORAGE_KEYS.schedules, nextSchedules);
  writeJson(STORAGE_KEYS.doses, nextDoses);
  writeJson(STORAGE_KEYS.medicines, nextMedicines);

  const nextNotifications = pushNotification({
    category: "schedule",
    title: `Schedule Activated: ${med.name}`,
    description: `${normalizedTimings.length} daily timing(s) starting ${data.startDate} (${
      data.reminderChannels === "none"
        ? "No reminders"
        : `${data.reminderChannels} simulated reminders`
    }).`,
  });

  return {
    schedule: newSchedule,
    schedules: nextSchedules,
    medicines: nextMedicines,
    doseLogs: nextDoses.map((d) => enrichDose(d, store.preferences)),
    notifications: nextNotifications,
  };
}

export async function updateSchedule(id, data) {
  await delay(240);
  const store = ensureStoreInitialized();
  const today = getTodayIsoInTimezone(store.preferences.timezone);
  const nowMinutes = getCurrentMinutesInTimezone(store.preferences.timezone);

  const existing = store.schedules.find((s) => s.id === id);
  if (!existing) throw new Error("Schedule not found");

  const normalizedTimings = (data.timings || existing.timings).map((t, idx) => ({
    id: t.id || `tm-${Date.now()}-${idx}`,
    time24: t.time24,
    timeLabel: formatTime24To12(t.time24),
    dosage: String(t.dosage || "").trim(),
    foodInstruction: t.foodInstruction || "Anytime",
  }));

  const nextStatus =
    existing.status === "paused"
      ? "paused"
      : (data.startDate || existing.startDate) > today
        ? "upcoming"
        : "active";

  const updatedSchedule = {
    ...existing,
    timings: normalizedTimings,
    dayPreset: data.dayPreset || existing.dayPreset,
    days: data.days ? [...data.days] : existing.days,
    startDate: data.startDate || existing.startDate,
    endDate: data.endDate !== undefined ? data.endDate : existing.endDate,
    durationDays: data.durationDays !== undefined ? data.durationDays : existing.durationDays,
    notes: data.notes !== undefined ? String(data.notes).trim() : existing.notes,
    reminderChannels: data.reminderChannels || existing.reminderChannels,
    leadTimeMinutes:
      data.leadTimeMinutes !== undefined
        ? Number(data.leadTimeMinutes)
        : existing.leadTimeMinutes,
    whatsappConsent:
      data.whatsappConsent !== undefined
        ? Boolean(data.whatsappConsent)
        : existing.whatsappConsent,
    status: nextStatus,
    updatedAt: today,
  };

  const nextSchedules = store.schedules.map((s) => (s.id === id ? updatedSchedule : s));

  // Preserve ALL historical dose records (< today OR already taken/skipped/missed).
  // Replace only future unconfirmed doses for this schedule.
  const preservedDoses = store.doses.filter((d) => {
    if (d.scheduleId !== id) return true;
    const isHistoricalOrLogged =
      d.scheduledDate < today ||
      d.status === "taken" ||
      d.status === "skipped" ||
      d.status === "missed" ||
      (d.scheduledDate === today && time24ToMinutes(d.scheduledTime24) <= nowMinutes);
    return isHistoricalOrLogged;
  });

  const nextDoses = generateFutureDosesForSchedule(updatedSchedule, preservedDoses, today);
  const nextMedicines = syncMedicineScheduleFlags(store.medicines, nextSchedules);

  writeJson(STORAGE_KEYS.schedules, nextSchedules);
  writeJson(STORAGE_KEYS.doses, nextDoses);
  writeJson(STORAGE_KEYS.medicines, nextMedicines);

  const nextNotifications = pushNotification({
    category: "schedule",
    title: `Schedule Updated: ${updatedSchedule.medicineName}`,
    description: "Future doses updated while preserving past medication history.",
  });

  return {
    schedule: updatedSchedule,
    schedules: nextSchedules,
    medicines: nextMedicines,
    doseLogs: nextDoses.map((d) => enrichDose(d, store.preferences)),
    notifications: nextNotifications,
  };
}

export async function pauseSchedule(id) {
  await delay(180);
  const store = ensureStoreInitialized();
  const today = getTodayIsoInTimezone(store.preferences.timezone);
  const nowMinutes = getCurrentMinutesInTimezone(store.preferences.timezone);

  let target = null;
  const nextSchedules = store.schedules.map((s) => {
    if (s.id !== id) return s;
    target = { ...s, status: "paused" };
    return target;
  });
  if (!target) throw new Error("Schedule not found");

  // Preserve past & logged doses; remove only future unlogged doses
  const nextDoses = store.doses.filter((d) => {
    if (d.scheduleId !== id) return true;
    return (
      d.scheduledDate < today ||
      d.status === "taken" ||
      d.status === "skipped" ||
      d.status === "missed" ||
      (d.scheduledDate === today && time24ToMinutes(d.scheduledTime24) <= nowMinutes)
    );
  });

  const nextMedicines = syncMedicineScheduleFlags(store.medicines, nextSchedules);
  writeJson(STORAGE_KEYS.schedules, nextSchedules);
  writeJson(STORAGE_KEYS.doses, nextDoses);
  writeJson(STORAGE_KEYS.medicines, nextMedicines);

  return {
    schedule: target,
    schedules: nextSchedules,
    medicines: nextMedicines,
    doseLogs: nextDoses.map((d) => enrichDose(d, store.preferences)),
  };
}

export async function resumeSchedule(id) {
  await delay(180);
  const store = ensureStoreInitialized();
  const today = getTodayIsoInTimezone(store.preferences.timezone);

  let target = null;
  const nextSchedules = store.schedules.map((s) => {
    if (s.id !== id) return s;
    const status = s.startDate > today ? "upcoming" : "active";
    target = { ...s, status };
    return target;
  });
  if (!target) throw new Error("Schedule not found");

  const nextDoses = generateFutureDosesForSchedule(target, store.doses, today);
  const nextMedicines = syncMedicineScheduleFlags(store.medicines, nextSchedules);
  writeJson(STORAGE_KEYS.schedules, nextSchedules);
  writeJson(STORAGE_KEYS.doses, nextDoses);
  writeJson(STORAGE_KEYS.medicines, nextMedicines);

  return {
    schedule: target,
    schedules: nextSchedules,
    medicines: nextMedicines,
    doseLogs: nextDoses.map((d) => enrichDose(d, store.preferences)),
  };
}

export async function deleteSchedule(id) {
  await delay(200);
  const store = ensureStoreInitialized();
  const today = getTodayIsoInTimezone(store.preferences.timezone);
  const nowMinutes = getCurrentMinutesInTimezone(store.preferences.timezone);

  const nextSchedules = store.schedules.filter((s) => s.id !== id);

  // Preserve historical records; cancel/drop only future unlogged doses
  const nextDoses = store.doses.filter((d) => {
    if (d.scheduleId !== id) return true;
    return (
      d.scheduledDate < today ||
      d.status === "taken" ||
      d.status === "skipped" ||
      d.status === "missed" ||
      (d.scheduledDate === today && time24ToMinutes(d.scheduledTime24) <= nowMinutes)
    );
  });

  const nextMedicines = syncMedicineScheduleFlags(store.medicines, nextSchedules);
  writeJson(STORAGE_KEYS.schedules, nextSchedules);
  writeJson(STORAGE_KEYS.doses, nextDoses);
  writeJson(STORAGE_KEYS.medicines, nextMedicines);

  return {
    deletedId: id,
    schedules: nextSchedules,
    medicines: nextMedicines,
    doseLogs: nextDoses.map((d) => enrichDose(d, store.preferences)),
  };
}

export async function getDailyDoses(dateIso) {
  await delay(140);
  const store = ensureStoreInitialized();
  const targetDate = dateIso || getTodayIsoInTimezone(store.preferences.timezone);
  return store.doses
    .filter((d) => d.scheduledDate === targetDate && d.status !== "cancelled")
    .map((d) => enrichDose(d, store.preferences))
    .sort((a, b) => time24ToMinutes(a.scheduledTime24) - time24ToMinutes(b.scheduledTime24));
}

export async function updateDoseStatus(id, statusUpdate) {
  await delay(160);
  const store = ensureStoreInitialized();
  const payload =
    typeof statusUpdate === "string" ? { status: statusUpdate } : statusUpdate;

  const now = new Date();
  const nowDate = getTodayIsoInTimezone(store.preferences.timezone);
  const nowTime = new Intl.DateTimeFormat("en-US", {
    timeZone: store.preferences.timezone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);

  let updatedDose = null;
  const nextDoses = store.doses.map((d) => {
    if (d.id !== id) return d;
    const nextStatus = payload.status;
    updatedDose = {
      ...d,
      status: nextStatus,
      actualTakenDate:
        nextStatus === "taken" ? payload.actualTakenDate || nowDate : null,
      actualTakenTime:
        nextStatus === "taken" ? payload.actualTakenTime || nowTime : null,
      skipReason: nextStatus === "skipped" ? payload.skipReason || "Other" : null,
      statusNotes:
        payload.notes !== undefined ? String(payload.notes).trim() : d.statusNotes,
    };
    return updatedDose;
  });

  if (!updatedDose) throw new Error("Dose record not found");
  writeJson(STORAGE_KEYS.doses, nextDoses);

  return {
    dose: enrichDose(updatedDose, store.preferences),
    doseLogs: nextDoses.map((d) => enrichDose(d, store.preferences)),
  };
}

export async function getMedicationHistory(filters = {}) {
  await delay(160);
  const store = ensureStoreInitialized();
  const tz = store.preferences.timezone || "Asia/Kolkata";
  const todayIso = getTodayIsoInTimezone(tz);

  return store.doses
    .map((d) => enrichDose(d, store.preferences))
    .filter((d) => {
      if (d.effectiveStatus === "cancelled") return false;
      if (filters.includeFuture !== true && d.scheduledDate > todayIso) return false;
      if (filters.fromDate && d.scheduledDate < filters.fromDate) return false;
      if (filters.toDate && d.scheduledDate > filters.toDate) return false;
      if (filters.medicineId && filters.medicineId !== "all" && d.medicineId !== filters.medicineId) {
        return false;
      }
      if (filters.status && filters.status !== "all" && d.effectiveStatus !== filters.status) {
        return false;
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        const match =
          d.medicineName.toLowerCase().includes(q) ||
          (d.skipReason || "").toLowerCase().includes(q) ||
          (d.statusNotes || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.scheduledDate !== b.scheduledDate) {
        return b.scheduledDate.localeCompare(a.scheduledDate);
      }
      return time24ToMinutes(b.scheduledTime24) - time24ToMinutes(a.scheduledTime24);
    });
}

export async function getAdherenceStats(dateRange = {}) {
  await delay(120);
  const store = ensureStoreInitialized();
  const tz = store.preferences.timezone || "Asia/Kolkata";
  const todayIso = getTodayIsoInTimezone(tz);
  const nowMinutes = getCurrentMinutesInTimezone(tz);

  const eligible = store.doses
    .map((d) => enrichDose(d, store.preferences))
    .filter((d) => {
      if (d.effectiveStatus === "cancelled") return false;
      if (dateRange.fromDate && d.scheduledDate < dateRange.fromDate) return false;
      if (dateRange.toDate && d.scheduledDate > dateRange.toDate) return false;
      if (d.scheduledDate > todayIso) return false;
      // Exclude today's future upcoming slots from adherence denominator until due
      if (
        d.scheduledDate === todayIso &&
        d.effectiveStatus === "upcoming" &&
        time24ToMinutes(d.scheduledTime24) > nowMinutes
      ) {
        return false;
      }
      return true;
    });

  const taken = eligible.filter((d) => d.effectiveStatus === "taken").length;
  const missed = eligible.filter((d) => d.effectiveStatus === "missed").length;
  const skipped = eligible.filter((d) => d.effectiveStatus === "skipped").length;
  const pending = eligible.filter((d) => d.effectiveStatus === "pending").length;
  const totalScheduled = eligible.length;
  const adherencePercentage =
    totalScheduled > 0 ? Math.round((taken / totalScheduled) * 100) : 0;

  return {
    totalScheduled,
    taken,
    missed,
    skipped,
    pending,
    adherencePercentage,
  };
}

export async function getUpcomingDose() {
  await delay(120);
  const store = ensureStoreInitialized();
  const tz = store.preferences.timezone || "Asia/Kolkata";
  const todayIso = getTodayIsoInTimezone(tz);

  const candidates = store.doses
    .map((d) => enrichDose(d, store.preferences))
    .filter(
      (d) =>
        d.scheduledDate >= todayIso &&
        (d.effectiveStatus === "pending" || d.effectiveStatus === "upcoming")
    )
    .sort((a, b) => {
      if (a.scheduledDate !== b.scheduledDate) {
        return a.scheduledDate.localeCompare(b.scheduledDate);
      }
      return time24ToMinutes(a.scheduledTime24) - time24ToMinutes(b.scheduledTime24);
    });

  return candidates[0] || null;
}

export async function getReminderPreferences() {
  await delay(140);
  return ensureStoreInitialized().preferences;
}

export async function updateReminderPreferences(data) {
  await delay(220);
  const store = ensureStoreInitialized();
  const nextPrefs = {
    ...store.preferences,
    ...data,
    defaultLeadTimeMinutes: Number(
      data.defaultLeadTimeMinutes ?? store.preferences.defaultLeadTimeMinutes
    ),
    gracePeriodMinutes: Number(
      data.gracePeriodMinutes ?? store.preferences.gracePeriodMinutes
    ),
  };

  writeJson(STORAGE_KEYS.preferences, nextPrefs);
  const nextNotifications = pushNotification({
    category: "preferences",
    title: "Reminder Preferences Updated",
    description: `Timezone: ${nextPrefs.timezone} • Grace period: ${nextPrefs.gracePeriodMinutes} mins (Simulated).`,
  });

  return {
    preferences: nextPrefs,
    doseLogs: store.doses.map((d) => enrichDose(d, nextPrefs)),
    notifications: nextNotifications,
  };
}

export async function getNotifications() {
  await delay(120);
  return ensureStoreInitialized().notifications;
}

export async function markNotificationAsRead(id) {
  await delay(100);
  const store = ensureStoreInitialized();
  const next = store.notifications.map((n) =>
    n.id === id ? { ...n, unread: false } : n
  );
  writeJson(STORAGE_KEYS.notifications, next);
  return next;
}

export async function markAllNotificationsReadService() {
  await delay(100);
  const store = ensureStoreInitialized();
  const next = store.notifications.map((n) => ({ ...n, unread: false }));
  writeJson(STORAGE_KEYS.notifications, next);
  return next;
}

export async function clearNotificationsService() {
  await delay(100);
  writeJson(STORAGE_KEYS.notifications, []);
  return [];
}

export function syncConsultationFollowUpNotifications(consultations = [], todayIso) {
  if (!Array.isArray(consultations) || consultations.length === 0) {
    return readJson(STORAGE_KEYS.notifications, () => [...INITIAL_NOTIFICATIONS]);
  }
  const refDate = todayIso || getTodayIsoInTimezone("Asia/Kolkata");
  const seenKeys = readJson(STORAGE_KEYS.syncedFollowUps, () => []);
  const seenSet = new Set(Array.isArray(seenKeys) ? seenKeys : []);
  let notifications = readJson(STORAGE_KEYS.notifications, () => [...INITIAL_NOTIFICATIONS]);
  let changed = false;

  consultations.forEach((c) => {
    if (
      !c ||
      String(c.status || "").toLowerCase() === "cancelled" ||
      !c.followUpDate ||
      c.followUpDate < refDate
    ) {
      return;
    }
    const syncKey = `${c.id}:${c.followUpDate}`;
    if (seenSet.has(syncKey)) return;

    seenSet.add(syncKey);
    changed = true;
    notifications = [
      {
        id: `notif-followup-${c.id}-${Date.now()}`,
        unread: true,
        time: "Upcoming Follow-Up",
        category: "consultation",
        title: `Follow-up planned with ${c.doctorName}`,
        description: `Simulated reminder for ${c.followUpDate}${c.specialization ? ` (${c.specialization})` : ""}.`,
      },
      ...notifications,
    ].slice(0, 20);
  });

  if (changed) {
    writeJson(STORAGE_KEYS.syncedFollowUps, [...seenSet]);
    writeJson(STORAGE_KEYS.notifications, notifications);
  }
  return notifications;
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
