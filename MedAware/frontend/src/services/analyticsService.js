import {
  addDaysIso,
  formatIsoShortDate,
  getCurrentMinutesInTimezone,
  getTodayIsoInTimezone,
  time24ToMinutes,
} from "../utils/dateUtils.js";

/**
 * Medication & Symptom Analytics Service
 *
 * Adherence Calculation Method:
 *   adherencePercentage = Math.round((takenEligible / totalEligibleScheduled) * 100)
 *
 * Eligible scheduled doses INCLUDE:
 *   - Taken doses ("taken")
 *   - Missed doses ("missed")
 *   - Skipped doses ("skipped")
 *
 * Eligible scheduled doses EXCLUDE:
 *   1. Future doses (scheduledDate > todayInTimezone, or scheduledDate === todayInTimezone with scheduled time > nowInTimezone).
 *   2. Doses cancelled before becoming due (status === "cancelled").
 *   3. Doses still within their pending grace period that have not been recorded as taken or skipped (effectiveStatus === "pending").
 *
 * When totalEligibleScheduled === 0, adherencePercentage is `null` and adherenceLabel is "Unavailable",
 * avoiding a misleading 0% or 100%.
 */

export const ADHERENCE_METHOD_DESCRIPTION =
  "Adherence = Taken eligible doses ÷ Total eligible scheduled doses × 100. Excludes future doses, cancelled doses, and unconfirmed doses still inside their pending grace period; includes eligible missed and skipped doses.";

export function getDateRangeBounds(preset, todayIso, customRange = {}) {
  if (preset === "custom" && customRange.fromDate && customRange.toDate) {
    return { fromDate: customRange.fromDate, toDate: customRange.toDate };
  }

  const [y, m] = todayIso.split("-").map(Number);

  if (preset === "this_week") {
    return { fromDate: addDaysIso(todayIso, -6), toDate: todayIso };
  }
  if (preset === "this_month") {
    return {
      fromDate: `${String(y)}-${String(m).padStart(2, "0")}-01`,
      toDate: todayIso,
    };
  }
  if (preset === "last_month") {
    const firstPrev = new Date(y, m - 2, 1);
    const lastPrev = new Date(y, m - 1, 0);
    const fmt = (dt) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
        dt.getDate()
      ).padStart(2, "0")}`;
    return { fromDate: fmt(firstPrev), toDate: fmt(lastPrev) };
  }
  if (preset === "last_3_months") {
    return { fromDate: addDaysIso(todayIso, -89), toDate: todayIso };
  }
  return { fromDate: addDaysIso(todayIso, -29), toDate: todayIso };
}

function resolveStatusForAnalytics(dose, timezone, gracePeriodMinutes) {
  const rawStatus = dose.effectiveStatus || dose.status;
  if (
    rawStatus === "taken" ||
    rawStatus === "missed" ||
    rawStatus === "skipped" ||
    rawStatus === "cancelled"
  ) {
    return rawStatus;
  }

  const todayIso = getTodayIsoInTimezone(timezone);
  const nowMinutes = getCurrentMinutesInTimezone(timezone);

  if (dose.scheduledDate > todayIso) return "upcoming";
  if (dose.scheduledDate < todayIso) return "missed";

  const schedMins = time24ToMinutes(dose.scheduledTime24);
  if (nowMinutes < schedMins) return "upcoming";
  if (nowMinutes <= schedMins + Number(gracePeriodMinutes ?? 60)) {
    return "pending";
  }
  return "missed";
}

function filterDosesInWindow(dateRange = {}, options = {}) {
  const {
    doseLogs = [],
    medicineId = "all",
    timezone = "Asia/Kolkata",
    gracePeriodMinutes = 60,
  } = options;
  const todayIso = getTodayIsoInTimezone(timezone);

  return doseLogs
    .map((d) => ({
      ...d,
      analyticsStatus: resolveStatusForAnalytics(d, timezone, gracePeriodMinutes),
    }))
    .filter((d) => {
      if (d.analyticsStatus === "cancelled" || d.analyticsStatus === "upcoming") {
        return false;
      }
      if (d.scheduledDate > todayIso) return false;
      if (dateRange.fromDate && d.scheduledDate < dateRange.fromDate) return false;
      if (dateRange.toDate && d.scheduledDate > dateRange.toDate) return false;
      if (medicineId !== "all" && d.medicineId !== medicineId) return false;
      return true;
    });
}

function filterEligibleDoses(dateRange = {}, options = {}) {
  return filterDosesInWindow(dateRange, options).filter(
    (d) =>
      d.analyticsStatus === "taken" ||
      d.analyticsStatus === "missed" ||
      d.analyticsStatus === "skipped"
  );
}

function filterSymptomsInWindow(dateRange = {}, options = {}) {
  const {
    symptomReports = [],
    medicineId = "all",
    includeDrafts = false,
  } = options;

  // Deduplicate by unique episode id
  const seenIds = new Set();

  return symptomReports.filter((s) => {
    if (seenIds.has(s.id)) return false;
    seenIds.add(s.id);

    if (!includeDrafts && s.confirmationStatus !== "confirmed") return false;
    if (dateRange.fromDate && s.reportedDate < dateRange.fromDate) return false;
    if (dateRange.toDate && s.reportedDate > dateRange.toDate) return false;
    if (
      medicineId !== "all" &&
      !(s.associatedMedicineIds || []).includes(medicineId)
    ) {
      return false;
    }
    return true;
  });
}

export function getAdherenceSummary(dateRange = {}, options = {}) {
  const eligible = filterEligibleDoses(dateRange, options);
  const inWindow = filterDosesInWindow(dateRange, options);

  const taken = eligible.filter((d) => d.analyticsStatus === "taken").length;
  const missed = eligible.filter((d) => d.analyticsStatus === "missed").length;
  const skipped = eligible.filter((d) => d.analyticsStatus === "skipped").length;
  const pending = inWindow.filter((d) => d.analyticsStatus === "pending").length;
  const totalScheduled = eligible.length;

  const adherencePercentage =
    totalScheduled > 0 ? Math.round((taken / totalScheduled) * 100) : null;

  const confirmedSymptoms = filterSymptomsInWindow(dateRange, {
    ...options,
    includeDrafts: false,
  });
  const allFilteredSymptoms = filterSymptomsInWindow(dateRange, {
    ...options,
    includeDrafts: Boolean(options.includeDrafts),
  });
  const ongoingSymptoms = allFilteredSymptoms.filter(
    (s) => s.resolutionStatus === "ongoing"
  ).length;

  return {
    adherencePercentage,
    adherenceLabel:
      adherencePercentage !== null ? `${adherencePercentage}%` : "Unavailable",
    totalScheduled,
    taken,
    missed,
    skipped,
    pending,
    confirmedSymptomsCount: confirmedSymptoms.length,
    ongoingSymptomsCount: ongoingSymptoms,
    resolvedSymptomsCount: allFilteredSymptoms.filter(
      (s) => s.resolutionStatus === "resolved"
    ).length,
    calculationNote: ADHERENCE_METHOD_DESCRIPTION,
  };
}

export function getDailyAdherence(dateRange = {}, options = {}) {
  const eligible = filterEligibleDoses(dateRange, options);
  const timezone = options.timezone || "Asia/Kolkata";
  const todayIso = getTodayIsoInTimezone(timezone);

  const from = dateRange.fromDate || addDaysIso(todayIso, -13);
  const to =
    dateRange.toDate && dateRange.toDate <= todayIso ? dateRange.toDate : todayIso;

  const byDate = {};
  eligible.forEach((d) => {
    if (!byDate[d.scheduledDate]) {
      byDate[d.scheduledDate] = { taken: 0, missed: 0, skipped: 0 };
    }
    byDate[d.scheduledDate][d.analyticsStatus] += 1;
  });

  const rows = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 120) {
    guard += 1;
    const counts = byDate[cursor] || { taken: 0, missed: 0, skipped: 0 };
    const totalEligible = counts.taken + counts.missed + counts.skipped;
    const adherencePercentage =
      totalEligible > 0 ? Math.round((counts.taken / totalEligible) * 100) : null;

    rows.push({
      date: cursor,
      label: formatIsoShortDate(cursor).replace(/,\s*\d{4}$/, ""),
      taken: counts.taken,
      missed: counts.missed,
      skipped: counts.skipped,
      totalEligible,
      adherencePercentage,
    });
    cursor = addDaysIso(cursor, 1);
  }

  return rows;
}

export function getWeeklyAdherence(dateRange = {}, options = {}) {
  const daily = getDailyAdherence(dateRange, options);
  const weeks = new Map();

  daily.forEach((row) => {
    const [y, m, d] = row.date.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const mondayOffset = (dt.getDay() + 6) % 7;
    const weekStartIso = addDaysIso(row.date, -mondayOffset);

    if (!weeks.has(weekStartIso)) {
      weeks.set(weekStartIso, {
        weekStart: weekStartIso,
        label: `Wk ${formatIsoShortDate(weekStartIso).replace(/,\s*\d{4}$/, "")}`,
        taken: 0,
        missed: 0,
        skipped: 0,
        totalEligible: 0,
      });
    }
    const bucket = weeks.get(weekStartIso);
    bucket.taken += row.taken;
    bucket.missed += row.missed;
    bucket.skipped += row.skipped;
    bucket.totalEligible += row.totalEligible;
  });

  return Array.from(weeks.values()).map((w) => ({
    ...w,
    adherencePercentage:
      w.totalEligible > 0 ? Math.round((w.taken / w.totalEligible) * 100) : null,
  }));
}

export function getMonthlyAdherence(dateRange = {}, options = {}) {
  const daily = getDailyAdherence(dateRange, options);
  const months = new Map();

  daily.forEach((row) => {
    const monthKey = row.date.slice(0, 7);
    if (!months.has(monthKey)) {
      const [y, m] = monthKey.split("-").map(Number);
      const label = new Intl.DateTimeFormat("en-US", {
        month: "short",
        year: "numeric",
      }).format(new Date(y, m - 1, 1));
      months.set(monthKey, {
        monthKey,
        label,
        taken: 0,
        missed: 0,
        skipped: 0,
        totalEligible: 0,
      });
    }
    const bucket = months.get(monthKey);
    bucket.taken += row.taken;
    bucket.missed += row.missed;
    bucket.skipped += row.skipped;
    bucket.totalEligible += row.totalEligible;
  });

  return Array.from(months.values()).map((m) => ({
    ...m,
    adherencePercentage:
      m.totalEligible > 0 ? Math.round((m.taken / m.totalEligible) * 100) : null,
  }));
}

export function getDoseStatusDistribution(dateRange = {}, options = {}) {
  const inWindow = filterDosesInWindow(dateRange, options);
  const taken = inWindow.filter((d) => d.analyticsStatus === "taken").length;
  const missed = inWindow.filter((d) => d.analyticsStatus === "missed").length;
  const skipped = inWindow.filter((d) => d.analyticsStatus === "skipped").length;
  const pending = inWindow.filter((d) => d.analyticsStatus === "pending").length;

  const slices = [
    { name: "Taken", key: "taken", value: taken, color: "#10B981" },
    { name: "Missed", key: "missed", value: missed, color: "#EF4444" },
    { name: "Skipped", key: "skipped", value: skipped, color: "#64748B" },
  ];
  if (pending > 0) {
    slices.push({ name: "Pending", key: "pending", value: pending, color: "#F59E0B" });
  }

  return {
    slices: slices.filter((s) => s.value > 0),
    allSlices: slices,
    total: taken + missed + skipped + pending,
  };
}

export function getMedicineWiseAdherence(dateRange = {}, options = {}) {
  const eligible = filterEligibleDoses(dateRange, options);
  const byMed = new Map();

  eligible.forEach((d) => {
    if (!byMed.has(d.medicineId)) {
      byMed.set(d.medicineId, {
        medicineId: d.medicineId,
        medicineName: d.medicineName,
        strength: d.strength || "",
        taken: 0,
        missed: 0,
        skipped: 0,
        totalEligible: 0,
      });
    }
    const item = byMed.get(d.medicineId);
    item[d.analyticsStatus] += 1;
    item.totalEligible += 1;
  });

  return Array.from(byMed.values())
    .map((m) => {
      const pct =
        m.totalEligible > 0 ? Math.round((m.taken / m.totalEligible) * 100) : null;
      return {
        ...m,
        displayName: m.strength ? `${m.medicineName} (${m.strength})` : m.medicineName,
        adherencePercentage: pct,
        adherenceLabel: pct !== null ? `${pct}%` : "Unavailable",
      };
    })
    .sort((a, b) => (b.adherencePercentage ?? -1) - (a.adherencePercentage ?? -1));
}

export function getSymptomFrequency(dateRange = {}, options = {}) {
  const records = filterSymptomsInWindow(dateRange, options);
  const counts = new Map();

  records.forEach((rec) => {
    const name = rec.symptomName || "Unspecified";
    counts.set(name, (counts.get(name) || 0) + 1);
  });

  return Array.from(counts.entries())
    .map(([symptomName, episodes]) => ({ symptomName, episodes }))
    .sort((a, b) => b.episodes - a.episodes);
}

export function getSymptomSeverityDistribution(dateRange = {}, options = {}) {
  const records = filterSymptomsInWindow(dateRange, options);
  const categories = [
    { name: "Mild", color: "#0EA5E9", value: 0 },
    { name: "Moderate", color: "#F59E0B", value: 0 },
    { name: "Severe", color: "#EF4444", value: 0 },
    { name: "Not specified", color: "#94A3B8", value: 0 },
  ];

  records.forEach((rec) => {
    const sev = rec.severity || "Not specified";
    const found = categories.find((c) => c.name === sev) || categories[3];
    found.value += 1;
  });

  return {
    slices: categories.filter((c) => c.value > 0),
    allCategories: categories,
    total: records.length,
  };
}

export function getSymptomTrend(dateRange = {}, options = {}) {
  const records = filterSymptomsInWindow(dateRange, options);
  const timezone = options.timezone || "Asia/Kolkata";
  const todayIso = getTodayIsoInTimezone(timezone);

  const from = dateRange.fromDate || addDaysIso(todayIso, -13);
  const to =
    dateRange.toDate && dateRange.toDate <= todayIso ? dateRange.toDate : todayIso;

  const byDate = {};
  records.forEach((rec) => {
    const dt = rec.reportedDate || todayIso;
    byDate[dt] = (byDate[dt] || 0) + 1;
  });

  const rows = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 120) {
    guard += 1;
    rows.push({
      date: cursor,
      label: formatIsoShortDate(cursor).replace(/,\s*\d{4}$/, ""),
      episodes: byDate[cursor] || 0,
    });
    cursor = addDaysIso(cursor, 1);
  }

  return rows;
}

export function getMedicineSymptomAssociations(dateRange = {}, options = {}) {
  const records = filterSymptomsInWindow(dateRange, options);
  const medicineFilter = options.medicineId || "all";
  const grouped = new Map();

  records.forEach((rec) => {
    const symName = rec.symptomName || "Symptom";
    const repDate = rec.reportedDate || "";
    (rec.associations || []).forEach((assoc) => {
      if (medicineFilter !== "all" && assoc.medicineId !== medicineFilter) {
        return;
      }
      const key = `${assoc.medicineId || assoc.medicineName}::${symName}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          id: key,
          medicineId: assoc.medicineId,
          medicineName: assoc.medicineName,
          strength: assoc.strength || "",
          genericName: assoc.genericName || "",
          associatedSymptom: symName,
          episodeIds: new Set([rec.id]),
          firstReportedDate: repDate,
          mostRecentReportedDate: repDate,
          dataSource: assoc.dataSource || "Demo dataset",
          associationStatus: "Possible association (not confirmed)",
        });
      } else {
        const entry = grouped.get(key);
        entry.episodeIds.add(rec.id);
        if (repDate && (!entry.firstReportedDate || repDate < entry.firstReportedDate)) {
          entry.firstReportedDate = repDate;
        }
        if (
          repDate &&
          (!entry.mostRecentReportedDate || repDate > entry.mostRecentReportedDate)
        ) {
          entry.mostRecentReportedDate = repDate;
        }
      }
    });
  });

  return Array.from(grouped.values())
    .map((item) => ({
      id: item.id,
      medicineId: item.medicineId,
      medicineName: item.medicineName,
      strength: item.strength,
      genericName: item.genericName,
      associatedSymptom: item.associatedSymptom,
      episodeCount: item.episodeIds.size,
      firstReportedDate: item.firstReportedDate,
      mostRecentReportedDate: item.mostRecentReportedDate,
      dataSource: item.dataSource,
      associationStatus: item.associationStatus,
    }))
    .sort((a, b) => b.episodeCount - a.episodeCount);
}
