import { matchMedicationSideEffects } from "./sideEffectService.js";
import { addDaysIso, formatIsoShortDate, getTodayIsoDate } from "../utils/dateUtils.js";

/**
 * Shared in-memory symptom record service.
 * Uses fictional demonstration records only and does NOT persist medical
 * conversations or sensitive health data in localStorage.
 */

const today = getTodayIsoDate();
const yesterday = addDaysIso(today, -1);
const threeDaysAgo = addDaysIso(today, -3);

function formatTimeLabel(date = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function buildAiSummary({ symptomName, severity, onset, duration }) {
  const parts = [`Reported ${symptomName.toLowerCase()}`];
  if (severity && severity !== "Not specified") {
    parts.push(`(${severity.toLowerCase()} severity)`);
  }
  if (onset) parts.push(`starting ${onset}`);
  if (duration) parts.push(`lasting ${duration}`);
  return `${parts.join(" ")}.`;
}

let symptomRecordsStore = [
  {
    id: "sym-demo-1",
    conversationId: "conv-demo-today",
    sourceMessageId: "msg-seed-1",
    draftGroupId: null,
    symptomKey: "nausea",
    symptomName: "Nausea",
    originalDescription: "Mild stomach fullness and nausea after morning meal.",
    aiSummary: "Reported mild nausea after morning meal.",
    reportedAt: `${today}T09:30:00.000Z`,
    reportedDate: today,
    reportedLabel: "Today, 09:30 AM",
    onset: "this morning",
    duration: "1 hour",
    severity: "Mild",
    associatedMedicineIds: ["med-1"],
    associations: [
      {
        medicineId: "med-1",
        medicineName: "Metformin",
        strength: "500 mg",
        genericName: "Metformin hydrochloride",
        matchingSymptoms: ["Nausea"],
        dataSource: "Demo dataset",
      },
    ],
    confirmationStatus: "confirmed",
    resolutionStatus: "ongoing",
    resolvedAt: null,
    notes: "Noted after breakfast dose; planning to mention at next check-in.",
  },
  {
    id: "sym-demo-2",
    conversationId: "conv-demo-yesterday",
    sourceMessageId: "msg-seed-3",
    draftGroupId: null,
    symptomKey: "dizziness",
    symptomName: "Dizziness",
    originalDescription: "Brief lightheadedness when standing up yesterday morning.",
    aiSummary: "Reported moderate dizziness starting yesterday morning.",
    reportedAt: `${yesterday}T10:15:00.000Z`,
    reportedDate: yesterday,
    reportedLabel: `${formatIsoShortDate(yesterday)}, 10:15 AM`,
    onset: "yesterday morning",
    duration: "15 minutes",
    severity: "Moderate",
    associatedMedicineIds: ["med-2"],
    associations: [
      {
        medicineId: "med-2",
        medicineName: "Lisinopril",
        strength: "10 mg",
        genericName: "Lisinopril",
        matchingSymptoms: ["Dizziness"],
        dataSource: "Demo dataset",
      },
    ],
    confirmationStatus: "confirmed",
    resolutionStatus: "ongoing",
    resolvedAt: null,
    notes: "Rose slowly from seated position.",
  },
  {
    id: "sym-demo-3",
    conversationId: null,
    sourceMessageId: null,
    draftGroupId: null,
    symptomKey: "fatigue",
    symptomName: "Fatigue",
    originalDescription: "Mild afternoon tiredness earlier this week.",
    aiSummary: "Reported mild fatigue 3 days ago.",
    reportedAt: `${threeDaysAgo}T16:45:00.000Z`,
    reportedDate: threeDaysAgo,
    reportedLabel: `${formatIsoShortDate(threeDaysAgo)}, 04:45 PM`,
    onset: "3 days ago",
    duration: "1 day",
    severity: "Mild",
    associatedMedicineIds: ["med-4"],
    associations: [
      {
        medicineId: "med-4",
        medicineName: "Atorvastatin",
        strength: "20 mg",
        genericName: "Atorvastatin calcium",
        matchingSymptoms: ["Fatigue"],
        dataSource: "Demo dataset",
      },
    ],
    confirmationStatus: "confirmed",
    resolutionStatus: "resolved",
    resolvedAt: `${yesterday}T08:00:00.000Z`,
    notes: "Improved after a full night of sleep.",
  },
];

function snapshotAssociationsForSymptom(associations = [], symptomKey, symptomName) {
  return associations
    .filter(
      (a) =>
        a.matchingKeys?.includes(symptomKey) ||
        a.matchingSymptoms?.includes(symptomName)
    )
    .map((a) => ({
      medicineId: a.medicineId,
      medicineName: a.medicineName,
      strength: a.strength || "",
      genericName: a.genericName || "",
      matchingSymptoms: [symptomName],
      dataSource: a.dataSource || "Demo dataset",
    }));
}

export function getSymptoms(filters = {}) {
  return symptomRecordsStore
    .filter((rec) => {
      if (filters.fromDate && rec.reportedDate < filters.fromDate) return false;
      if (filters.toDate && rec.reportedDate > filters.toDate) return false;
      if (
        filters.severity &&
        filters.severity !== "all" &&
        rec.severity !== filters.severity
      ) {
        return false;
      }
      if (
        filters.resolutionStatus &&
        filters.resolutionStatus !== "all" &&
        rec.resolutionStatus !== filters.resolutionStatus
      ) {
        return false;
      }
      if (
        filters.confirmationStatus &&
        filters.confirmationStatus !== "all" &&
        rec.confirmationStatus !== filters.confirmationStatus
      ) {
        return false;
      }
      if (
        filters.medicineId &&
        filters.medicineId !== "all" &&
        !rec.associatedMedicineIds.includes(filters.medicineId)
      ) {
        return false;
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        const match =
          rec.symptomName.toLowerCase().includes(q) ||
          (rec.originalDescription || "").toLowerCase().includes(q) ||
          (rec.notes || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    })
    .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
}

export function getSymptomById(id) {
  return symptomRecordsStore.find((r) => r.id === id) || null;
}

/**
 * Automatically creates or updates symptom records from chatbot extraction.
 * Prevents duplicating repeated mentions of the same ongoing symptom episode.
 */
export function upsertSymptomsFromExtraction({
  conversationId,
  sourceMessageId,
  draftGroupId,
  originalDescription,
  symptoms = [],
  associations = [],
}) {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayDate = getTodayIsoDate(now);
  const nowLabel = `Today, ${formatTimeLabel(now)}`;

  symptoms.forEach((sym) => {
    const symKey = sym.key || sym.name.toLowerCase().replace(/\s+/g, "_");
    const relevantAssociations = snapshotAssociationsForSymptom(
      associations,
      symKey,
      sym.name
    );
    const associatedMedicineIds = relevantAssociations.map((a) => a.medicineId);

    // Check for an existing ongoing episode for this symptom (same conversation or active ongoing episode)
    const existingIdx = symptomRecordsStore.findIndex(
      (r) =>
        (r.draftGroupId && r.draftGroupId === draftGroupId && r.symptomKey === symKey) ||
        (r.symptomKey === symKey && r.resolutionStatus === "ongoing")
    );

    if (existingIdx !== -1) {
      const existing = symptomRecordsStore[existingIdx];
      const nextSeverity = sym.severity || existing.severity || "Not specified";
      const nextOnset = sym.onset || existing.onset || null;
      const nextDuration = sym.duration || existing.duration || null;

      symptomRecordsStore[existingIdx] = {
        ...existing,
        conversationId: conversationId || existing.conversationId,
        sourceMessageId: sourceMessageId || existing.sourceMessageId,
        draftGroupId: draftGroupId || existing.draftGroupId,
        severity: nextSeverity,
        onset: nextOnset,
        duration: nextDuration,
        aiSummary: buildAiSummary({
          symptomName: existing.symptomName,
          severity: nextSeverity,
          onset: nextOnset,
          duration: nextDuration,
        }),
        associatedMedicineIds:
          associatedMedicineIds.length > 0
            ? Array.from(
                new Set([...existing.associatedMedicineIds, ...associatedMedicineIds])
              )
            : existing.associatedMedicineIds,
        associations:
          relevantAssociations.length > 0
            ? relevantAssociations
            : existing.associations,
      };
    } else {
      const severityValue = sym.severity || "Not specified";
      const record = {
        id: `sym-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        conversationId: conversationId || null,
        sourceMessageId: sourceMessageId || null,
        draftGroupId: draftGroupId || null,
        symptomKey: symKey,
        symptomName: sym.name,
        originalDescription: originalDescription || sym.name,
        aiSummary: buildAiSummary({
          symptomName: sym.name,
          severity: severityValue,
          onset: sym.onset,
          duration: sym.duration,
        }),
        reportedAt: nowIso,
        reportedDate: todayDate,
        reportedLabel: nowLabel,
        onset: sym.onset || null,
        duration: sym.duration || null,
        severity: severityValue,
        associatedMedicineIds,
        associations: relevantAssociations,
        confirmationStatus: "draft",
        resolutionStatus: "ongoing",
        resolvedAt: null,
        notes: "",
      };
      symptomRecordsStore = [record, ...symptomRecordsStore];
    }
  });

  return getSymptoms();
}

export function confirmSymptomDraftGroup(draftGroupId) {
  symptomRecordsStore = symptomRecordsStore.map((rec) =>
    rec.draftGroupId === draftGroupId
      ? { ...rec, confirmationStatus: "confirmed" }
      : rec
  );
  return getSymptoms();
}

export function discardSymptomDraftGroup(draftGroupId) {
  symptomRecordsStore = symptomRecordsStore.filter(
    (rec) => !(rec.draftGroupId === draftGroupId && rec.confirmationStatus === "draft")
  );
  return getSymptoms();
}

export function updateSymptomFromDraftEdit(draftGroupId, symptomKey, updatedFields) {
  symptomRecordsStore = symptomRecordsStore.map((rec) => {
    if (rec.draftGroupId !== draftGroupId) return rec;
    if (rec.symptomKey !== symptomKey && rec.symptomName !== updatedFields.name) {
      return rec;
    }
    const nextName = updatedFields.name || rec.symptomName;
    const nextSeverity = updatedFields.severity || "Not specified";
    const nextOnset = updatedFields.onset !== undefined ? updatedFields.onset : rec.onset;
    const nextDuration =
      updatedFields.duration !== undefined ? updatedFields.duration : rec.duration;

    return {
      ...rec,
      symptomName: nextName,
      severity: nextSeverity,
      onset: nextOnset,
      duration: nextDuration,
      aiSummary: buildAiSummary({
        symptomName: nextName,
        severity: nextSeverity,
        onset: nextOnset,
        duration: nextDuration,
      }),
    };
  });
  return getSymptoms();
}

export function addManualSymptomRecord(payload, medicines = []) {
  const now = new Date();
  const symName = String(payload.symptom || "").trim();
  const symKey = symName.toLowerCase().replace(/\s+/g, "_");

  const matchResult = matchMedicationSideEffects(medicines, [
    { key: symKey, name: symName },
  ]);

  let associations = snapshotAssociationsForSymptom(
    matchResult.associations,
    symKey,
    symName
  );

  if (payload.associatedMedicine && associations.length === 0) {
    const matchedMed = medicines.find(
      (m) => `${m.name} ${m.strength}`.trim() === payload.associatedMedicine.trim()
    );
    if (matchedMed) {
      associations = [
        {
          medicineId: matchedMed.id,
          medicineName: matchedMed.name,
          strength: matchedMed.strength || "",
          genericName: matchedMed.genericName || "",
          matchingSymptoms: [symName],
          dataSource: "User-noted context",
        },
      ];
    }
  }

  const severity = payload.severity || "Mild";
  const record = {
    id: `sym-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    conversationId: null,
    sourceMessageId: null,
    draftGroupId: null,
    symptomKey: symKey,
    symptomName: symName,
    originalDescription: symName,
    aiSummary: buildAiSummary({ symptomName: symName, severity }),
    reportedAt: now.toISOString(),
    reportedDate: getTodayIsoDate(now),
    reportedLabel: `Today, ${formatTimeLabel(now)}`,
    onset: "today",
    duration: null,
    severity,
    associatedMedicineIds: associations.map((a) => a.medicineId),
    associations,
    confirmationStatus: "confirmed",
    resolutionStatus: "ongoing",
    resolvedAt: null,
    notes: payload.notes || "",
  };

  symptomRecordsStore = [record, ...symptomRecordsStore];
  return getSymptoms();
}

export function updateSymptomRecord(id, updates) {
  symptomRecordsStore = symptomRecordsStore.map((rec) => {
    if (rec.id !== id) return rec;
    const nextName =
      updates.symptomName !== undefined ? updates.symptomName.trim() : rec.symptomName;
    const nextSeverity =
      updates.severity !== undefined ? updates.severity : rec.severity;
    const nextOnset = updates.onset !== undefined ? updates.onset : rec.onset;
    const nextDuration =
      updates.duration !== undefined ? updates.duration : rec.duration;
    const nextResolution =
      updates.resolutionStatus !== undefined
        ? updates.resolutionStatus
        : rec.resolutionStatus;

    return {
      ...rec,
      symptomName: nextName,
      severity: nextSeverity,
      onset: nextOnset,
      duration: nextDuration,
      notes: updates.notes !== undefined ? updates.notes : rec.notes,
      confirmationStatus:
        updates.confirmationStatus !== undefined
          ? updates.confirmationStatus
          : rec.confirmationStatus,
      resolutionStatus: nextResolution,
      resolvedAt:
        nextResolution === "resolved"
          ? rec.resolvedAt || new Date().toISOString()
          : null,
      aiSummary: buildAiSummary({
        symptomName: nextName,
        severity: nextSeverity,
        onset: nextOnset,
        duration: nextDuration,
      }),
    };
  });
  return getSymptoms();
}

export function removeSymptomRecord(id) {
  symptomRecordsStore = symptomRecordsStore.filter((rec) => rec.id !== id);
  return getSymptoms();
}

export function markSymptomOngoing(id) {
  return updateSymptomRecord(id, { resolutionStatus: "ongoing" });
}

export function markSymptomResolved(id) {
  return updateSymptomRecord(id, { resolutionStatus: "resolved" });
}
