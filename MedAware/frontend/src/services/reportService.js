import {
  getAdherenceSummary,
  getDailyAdherence,
  getMedicineSymptomAssociations,
  getSymptomFrequency,
} from "./analyticsService.js";
import {
  addDaysIso,
  formatIsoShortDate,
  getTodayIsoDate,
  time24ToMinutes,
} from "../utils/dateUtils.js";

/**
 * In-memory doctor report snapshot builder & history store.
 * Stores ONLY fictional demonstration snapshots in memory (never in localStorage).
 * Previously generated report snapshots are immutable when current records change.
 */

export const REPORT_DISCLAIMER =
  "This report summarizes user-reported medication activity and symptoms. Possible medication associations are informational and do not establish causation. This report is not a medical diagnosis and should be reviewed by a qualified healthcare professional.";

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function generateReferenceId(startDate) {
  const ym = (startDate || getTodayIsoDate()).slice(0, 7).replace("-", "");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `MGA-${ym}-${rand}`;
}

export function buildReportSnapshot(config, dataContext = {}) {
  const {
    medicines = [],
    schedules = [],
    doseLogs = [],
    symptomReports = [],
    preferences = {},
  } = dataContext;

  const dateRange = {
    fromDate: config.startDate,
    toDate: config.endDate,
  };

  const analyticsOptions = {
    doseLogs,
    symptomReports,
    medicineId: "all",
    timezone: preferences?.timezone || "Asia/Kolkata",
    gracePeriodMinutes: preferences?.gracePeriodMinutes ?? 60,
    includeDrafts: false,
  };

  const adherenceSummary = getAdherenceSummary(dateRange, analyticsOptions);
  const dailyAdherenceChart = getDailyAdherence(dateRange, analyticsOptions);
  const symptomFrequencyChart = getSymptomFrequency(dateRange, analyticsOptions);
  const associationRows = getMedicineSymptomAssociations(dateRange, analyticsOptions);

  // Medication & schedule summary rows
  const medicationRows = medicines.map((med) => {
    const medSchedules = schedules.filter((s) => s.medicineId === med.id);
    const activeSch = medSchedules.find((s) => s.status === "active") || medSchedules[0];
    const timingsStr = activeSch
      ? activeSch.timings.map((t) => t.timeLabel).join(", ")
      : "Not scheduled";
    const daysStr = activeSch
      ? activeSch.days.length === 7
        ? "Every day"
        : activeSch.days.join(", ")
      : "—";

    return {
      id: med.id,
      name: med.name,
      genericName: med.genericName || "—",
      strength: med.strength || "—",
      prescribedDosage: med.prescribedDosage || "As prescribed",
      scheduledTimings: timingsStr,
      selectedDays: daysStr,
      status: med.status,
    };
  });

  // Missed and skipped doses within the reporting window
  const missedAndSkippedRows = doseLogs
    .filter((d) => {
      const st = d.effectiveStatus || d.status;
      if (st !== "missed" && st !== "skipped") return false;
      if (config.startDate && d.scheduledDate < config.startDate) return false;
      if (config.endDate && d.scheduledDate > config.endDate) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.scheduledDate !== b.scheduledDate) {
        return b.scheduledDate.localeCompare(a.scheduledDate);
      }
      return time24ToMinutes(b.scheduledTime24) - time24ToMinutes(a.scheduledTime24);
    })
    .map((d) => ({
      id: d.id,
      medicineName: d.medicineName,
      strength: d.strength || "",
      scheduledDate: d.scheduledDate,
      scheduledTime: d.scheduledTime,
      status: d.effectiveStatus || d.status,
      skipReason: d.skipReason || "—",
    }));

  // Confirmed symptom records in window
  const symptomRows = symptomReports
    .filter((s) => {
      if (s.confirmationStatus !== "confirmed") return false;
      if (config.startDate && s.reportedDate < config.startDate) return false;
      if (config.endDate && s.reportedDate > config.endDate) return false;
      return true;
    })
    .map((s) => ({
      id: s.id,
      symptomName: s.symptomName,
      reportedDate: s.reportedDate,
      severity: s.severity || "Not specified",
      onset: s.onset || "Not specified",
      duration: s.duration || "Not specified",
      resolutionStatus: s.resolutionStatus || "ongoing",
    }));

  const now = new Date();
  const generatedIso = now.toISOString();
  const generatedLabel = `${formatIsoShortDate(getTodayIsoDate(now))}`;

  return deepClone({
    id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    referenceId: generateReferenceId(config.startDate),
    title: config.title?.trim() || "Medication & Symptom Summary Report",
    startDate: config.startDate,
    endDate: config.endDate,
    generatedAt: generatedIso,
    generatedLabel,
    selectedSections: [...(config.selectedSections || [])],
    patientInfo: {
      patientName: config.patientName?.trim() || "Not specified",
      doctorName: config.doctorName?.trim() || "Not specified",
      timezone: preferences?.timezone || "Asia/Kolkata",
    },
    medicationRows,
    adherenceSummary,
    dailyAdherenceChart,
    missedAndSkippedRows,
    symptomRows,
    symptomFrequencyChart,
    associationRows,
    additionalNotes: config.additionalNotes?.trim() || "",
    disclaimer: REPORT_DISCLAIMER,
    isDemoData: true,
  });
}

// Seed one fictional historical snapshot so Report History is immediately demonstrable
const todayIso = getTodayIsoDate();
let generatedReportsStore = [
  {
    id: "rep-demo-seed-1",
    referenceId: `MGA-${todayIso.slice(0, 7).replace("-", "")}-1042`,
    title: "Monthly Check-in Summary (Demo)",
    startDate: addDaysIso(todayIso, -14),
    endDate: todayIso,
    generatedAt: `${todayIso}T09:00:00.000Z`,
    generatedLabel: formatIsoShortDate(todayIso),
    selectedSections: [
      "patientInfo",
      "currentMedications",
      "medicationSchedules",
      "adherenceSummary",
      "missedAndSkipped",
      "symptomHistory",
      "medicationAssociations",
      "additionalNotes",
    ],
    patientInfo: {
      patientName: "Alex Morgan",
      doctorName: "Dr. Elena Vance (Demo)",
      timezone: "Asia/Kolkata",
    },
    medicationRows: [
      {
        id: "med-1",
        name: "Metformin",
        genericName: "Metformin hydrochloride",
        strength: "500 mg",
        prescribedDosage: "1 tablet twice daily",
        scheduledTimings: "08:30 AM, 08:00 PM",
        selectedDays: "Every day",
        status: "Active",
      },
      {
        id: "med-2",
        name: "Lisinopril",
        genericName: "Lisinopril",
        strength: "10 mg",
        prescribedDosage: "1 tablet once daily",
        scheduledTimings: "08:00 AM",
        selectedDays: "Every day",
        status: "Active",
      },
    ],
    adherenceSummary: {
      totalScheduled: 24,
      taken: 22,
      missed: 1,
      skipped: 1,
      adherencePercentage: 92,
      adherenceLabel: "92%",
    },
    dailyAdherenceChart: [],
    missedAndSkippedRows: [
      {
        id: "dose-seed-missed-1",
        medicineName: "Atorvastatin",
        strength: "20 mg",
        scheduledDate: addDaysIso(todayIso, -2),
        scheduledTime: "09:45 PM",
        status: "missed",
        skipReason: "—",
      },
    ],
    symptomRows: [
      {
        id: "sym-demo-1",
        symptomName: "Nausea",
        reportedDate: todayIso,
        severity: "Mild",
        onset: "this morning",
        duration: "1 hour",
        resolutionStatus: "ongoing",
      },
    ],
    symptomFrequencyChart: [{ symptomName: "Nausea", episodes: 1 }],
    associationRows: [
      {
        id: "med-1::Nausea",
        medicineId: "med-1",
        medicineName: "Metformin",
        strength: "500 mg",
        genericName: "Metformin hydrochloride",
        associatedSymptom: "Nausea",
        episodeCount: 1,
        firstReportedDate: todayIso,
        mostRecentReportedDate: todayIso,
        dataSource: "Demo dataset",
        associationStatus: "Possible association (not confirmed)",
      },
    ],
    additionalNotes:
      "Snapshot generated for routine review with primary care clinician.",
    disclaimer: REPORT_DISCLAIMER,
    isDemoData: true,
  },
];

export function getGeneratedReports() {
  return deepClone(
    [...generatedReportsStore].sort((a, b) =>
      (b.generatedAt || "").localeCompare(a.generatedAt || "")
    )
  );
}

export function getGeneratedReportById(id) {
  const found = generatedReportsStore.find((r) => r.id === id);
  return found ? deepClone(found) : null;
}

export function saveGeneratedReportSnapshot(snapshot) {
  const immutableCopy = deepClone(snapshot);
  generatedReportsStore = [immutableCopy, ...generatedReportsStore];
  return deepClone(immutableCopy);
}

export function deleteGeneratedReportById(id) {
  generatedReportsStore = generatedReportsStore.filter((r) => r.id !== id);
  return getGeneratedReports();
}
