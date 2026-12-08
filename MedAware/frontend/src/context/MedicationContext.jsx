import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MedicationContext } from "./contexts";
import { useAuth } from "../hooks/useAuth";
import { DEFAULT_REMINDER_PREFERENCES } from "../data/mockData";
import {
  createMedicine as createRealMedicineApi,
  getMedicineSummary,
} from "../services/medicineService";
import {
  addMedicine as addMedicineService,
  archiveMedicine as archiveMedicineService,
  clearNotificationsService,
  confirmExtractedMedicines as confirmExtractedService,
  createSchedule as createScheduleService,
  deleteSchedule as deleteScheduleService,
  fetchInitialDashboardState,
  markAllNotificationsReadService,
  markNotificationAsRead,
  pauseSchedule as pauseScheduleService,
  resumeSchedule as resumeScheduleService,
  syncConsultationFollowUpNotifications,
  updateDoseStatus as updateDoseStatusService,
  updateMedicine as updateMedicineService,
  updateReminderPreferences as updateReminderPreferencesService,
  updateSchedule as updateScheduleService,
} from "../services/medicationService";
import {
  addManualSymptomRecord,
  confirmSymptomDraftGroup,
  discardSymptomDraftGroup,
  getSymptoms,
  markSymptomOngoing as markSymptomOngoingService,
  markSymptomResolved as markSymptomResolvedService,
  removeSymptomRecord as removeSymptomRecordService,
  updateSymptomFromDraftEdit,
  updateSymptomRecord as updateSymptomRecordService,
  upsertSymptomsFromExtraction,
} from "../services/symptomService";
import {
  buildReportSnapshot,
  deleteGeneratedReportById,
  getGeneratedReports,
  saveGeneratedReportSnapshot,
} from "../services/reportService";
import {
  addConsultationNotes as addConsultationNotesService,
  attachReport as attachReportService,
  cancelConsultation as cancelConsultationService,
  completeConsultation as completeConsultationService,
  createConsultation as createConsultationService,
  getConsultations,
  updateConsultation as updateConsultationService,
} from "../services/consultationService";
import { getDailyAdherence } from "../services/analyticsService";
import {
  addDaysIso,
  getDayCodeFromIso,
  getTodayIsoInTimezone,
  time24ToMinutes,
} from "../utils/dateUtils";

export function MedicationProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [medicines, setMedicines] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [doseLogs, setDoseLogs] = useState([]);
  const [preferences, setPreferences] = useState(DEFAULT_REMINDER_PREFERENCES);
  const [symptomReports, setSymptomReports] = useState([]);
  const [generatedReports, setGeneratedReports] = useState([]);
  const [consultations, setConsultations] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [realMedicineSummary, setRealMedicineSummary] = useState({
    ownerUserId: null,
    totalMedicines: 0,
    activeMedicines: 0,
    archivedMedicines: 0,
    completedMedicines: 0,
    manualMedicines: 0,
    ocrConfirmedMedicines: 0,
    recentMedicines: [],
  });
  const [medicineSummaryLoading, setMedicineSummaryLoading] = useState(false);
  const [medicineSummaryError, setMedicineSummaryError] = useState("");
  const [medicineSummaryTick, setMedicineSummaryTick] = useState(0);

  const refreshMedicineSummary = useCallback(() => {
    setMedicineSummaryTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      return undefined;
    }

    let active = true;
    getMedicineSummary()
      .then((summary) => {
        if (!active) return;
        setMedicineSummaryError("");
        setRealMedicineSummary({
          ownerUserId: user.id,
          ...summary,
        });
      })
      .catch((err) => {
        if (!active) return;
        setMedicineSummaryError(
          err?.message || "Unable to load live medicine summary."
        );
      })
      .finally(() => {
        if (active) setMedicineSummaryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, medicineSummaryTick]);

  const effectiveMedicineSummary = useMemo(() => {
    if (!isAuthenticated || !user?.id || realMedicineSummary.ownerUserId !== user.id) {
      return {
        totalMedicines: 0,
        activeMedicines: 0,
        archivedMedicines: 0,
        completedMedicines: 0,
        manualMedicines: 0,
        ocrConfirmedMedicines: 0,
        recentMedicines: [],
      };
    }
    return realMedicineSummary;
  }, [isAuthenticated, user?.id, realMedicineSummary]);

  const createRealMedicine = useCallback(
    async (payload) => {
      const result = await createRealMedicineApi(payload);
      refreshMedicineSummary();
      return result;
    },
    [refreshMedicineSummary]
  );

  useEffect(() => {
    let active = true;
    async function load() {
      setIsLoading(true);
      try {
        const data = await fetchInitialDashboardState();
        const initialConsultations = await getConsultations();
        const initialTodayIso = getTodayIsoInTimezone(
          data.preferences?.timezone || "Asia/Kolkata"
        );
        const syncedNotifs = syncConsultationFollowUpNotifications(
          initialConsultations,
          initialTodayIso
        );
        if (!active) return;
        setMedicines(data.medicines);
        setSchedules(data.schedules);
        setDoseLogs(data.doseLogs);
        setPreferences(data.preferences);
        setSymptomReports(getSymptoms());
        setGeneratedReports(getGeneratedReports());
        setConsultations(initialConsultations);
        setNotifications(syncedNotifs);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const todayIso = useMemo(
    () => getTodayIsoInTimezone(preferences?.timezone || "Asia/Kolkata"),
    [preferences?.timezone]
  );

  // Medicines CRUD (Phase 2)
  const addMedicine = useCallback(async (payload) => {
    const created = await addMedicineService(payload);
    setMedicines((prev) => [created, ...prev]);
    return created;
  }, []);

  const updateMedicine = useCallback(async (id, payload) => {
    const updated = await updateMedicineService(id, payload);
    setMedicines((prev) =>
      prev.map((item) => (item.id === id ? updated : item))
    );
    setSchedules((prev) =>
      prev.map((sch) =>
        sch.medicineId === id
          ? { ...sch, medicineName: updated.name, strength: updated.strength }
          : sch
      )
    );
    setDoseLogs((prev) =>
      prev.map((dose) =>
        dose.medicineId === id
          ? {
              ...dose,
              medicineName: updated.name,
              strength: updated.strength || dose.strength,
            }
          : dose
      )
    );
    return updated;
  }, []);

  const archiveMedicine = useCallback(async (id) => {
    const result = await archiveMedicineService(id);
    setMedicines(result.medicines);
    setSchedules(result.schedules);
    setDoseLogs((prev) =>
      prev.filter((d) => {
        if (d.medicineId !== id) return true;
        return (
          d.scheduledDate < todayIso ||
          d.effectiveStatus === "taken" ||
          d.effectiveStatus === "skipped" ||
          d.effectiveStatus === "missed"
        );
      })
    );
    return id;
  }, [todayIso]);

  const confirmExtractedMedicines = useCallback(async (acceptedItems) => {
    const createdRecords = await confirmExtractedService(acceptedItems);
    setMedicines((prev) => [...createdRecords, ...prev]);
    return createdRecords;
  }, []);

  const getMedicineFromState = useCallback(
    (id) => medicines.find((item) => item.id === id) || null,
    [medicines]
  );

  // Schedules CRUD (Phase 3)
  const createSchedule = useCallback(async (payload) => {
    const res = await createScheduleService(payload);
    setSchedules(res.schedules);
    setMedicines(res.medicines);
    setDoseLogs(res.doseLogs);
    setNotifications(res.notifications);
    return res.schedule;
  }, []);

  const updateSchedule = useCallback(async (id, payload) => {
    const res = await updateScheduleService(id, payload);
    setSchedules(res.schedules);
    setMedicines(res.medicines);
    setDoseLogs(res.doseLogs);
    setNotifications(res.notifications);
    return res.schedule;
  }, []);

  const pauseSchedule = useCallback(async (id) => {
    const res = await pauseScheduleService(id);
    setSchedules(res.schedules);
    setMedicines(res.medicines);
    setDoseLogs(res.doseLogs);
    return res.schedule;
  }, []);

  const resumeSchedule = useCallback(async (id) => {
    const res = await resumeScheduleService(id);
    setSchedules(res.schedules);
    setMedicines(res.medicines);
    setDoseLogs(res.doseLogs);
    return res.schedule;
  }, []);

  const deleteSchedule = useCallback(async (id) => {
    const res = await deleteScheduleService(id);
    setSchedules(res.schedules);
    setMedicines(res.medicines);
    setDoseLogs(res.doseLogs);
    return res.deletedId;
  }, []);

  // Dose Tracking Actions (Phase 3)
  const updateDoseStatus = useCallback(async (doseId, statusUpdate) => {
    const res = await updateDoseStatusService(doseId, statusUpdate);
    setDoseLogs(res.doseLogs);
    return res.dose;
  }, []);

  const markDoseTaken = useCallback(
    (doseId) => updateDoseStatus(doseId, { status: "taken" }),
    [updateDoseStatus]
  );

  const skipDose = useCallback(
    (doseId, skipReason = "Other", notes = "") =>
      updateDoseStatus(doseId, { status: "skipped", skipReason, notes }),
    [updateDoseStatus]
  );

  // Preferences & Notifications (Phase 3)
  const updateReminderPreferences = useCallback(async (payload) => {
    const res = await updateReminderPreferencesService(payload);
    setPreferences(res.preferences);
    setDoseLogs(res.doseLogs);
    setNotifications(res.notifications);
    return res.preferences;
  }, []);

  const markNotificationRead = useCallback(async (id) => {
    const next = await markNotificationAsRead(id);
    setNotifications(next);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const next = await markAllNotificationsReadService();
    setNotifications(next);
  }, []);

  const clearNotifications = useCallback(async () => {
    const next = await clearNotificationsService();
    setNotifications(next);
  }, []);

  const addSymptomReport = useCallback(
    (payload) => {
      const updatedList = addManualSymptomRecord(payload, medicines);
      setSymptomReports(updatedList);
      return updatedList[0];
    },
    [medicines]
  );

  const syncExtractedSymptoms = useCallback((extractionPayload) => {
    const updatedList = upsertSymptomsFromExtraction(extractionPayload);
    setSymptomReports(updatedList);
    return updatedList;
  }, []);

  const confirmExtractedSymptomGroup = useCallback((draftGroupId) => {
    const updatedList = confirmSymptomDraftGroup(draftGroupId);
    setSymptomReports(updatedList);
    return updatedList;
  }, []);

  const discardExtractedSymptomGroup = useCallback((draftGroupId) => {
    const updatedList = discardSymptomDraftGroup(draftGroupId);
    setSymptomReports(updatedList);
    return updatedList;
  }, []);

  const updateExtractedSymptomDraft = useCallback(
    (draftGroupId, symptomKey, updatedFields) => {
      const updatedList = updateSymptomFromDraftEdit(
        draftGroupId,
        symptomKey,
        updatedFields
      );
      setSymptomReports(updatedList);
      return updatedList;
    },
    []
  );

  const updateSymptomRecord = useCallback((id, updates) => {
    const updatedList = updateSymptomRecordService(id, updates);
    setSymptomReports(updatedList);
    return updatedList;
  }, []);

  const removeSymptomRecord = useCallback((id) => {
    const updatedList = removeSymptomRecordService(id);
    setSymptomReports(updatedList);
    return updatedList;
  }, []);

  const markSymptomOngoing = useCallback((id) => {
    const updatedList = markSymptomOngoingService(id);
    setSymptomReports(updatedList);
    return updatedList;
  }, []);

  const markSymptomResolved = useCallback((id) => {
    const updatedList = markSymptomResolvedService(id);
    setSymptomReports(updatedList);
    return updatedList;
  }, []);

  const generateDoctorReport = useCallback(
    (config) => {
      const snapshot = buildReportSnapshot(config, {
        medicines,
        schedules,
        doseLogs,
        symptomReports,
        preferences,
      });
      const saved = saveGeneratedReportSnapshot(snapshot);
      setGeneratedReports(getGeneratedReports());
      return saved;
    },
    [medicines, schedules, doseLogs, symptomReports, preferences]
  );

  const deleteDoctorReport = useCallback((id) => {
    const next = deleteGeneratedReportById(id);
    setGeneratedReports(next);
    return next;
  }, []);

  const createConsultation = useCallback(
    async (payload) => {
      const created = await createConsultationService(payload);
      const nextList = await getConsultations();
      setConsultations(nextList);
      setNotifications(syncConsultationFollowUpNotifications(nextList, todayIso));
      return created;
    },
    [todayIso]
  );

  const updateConsultation = useCallback(
    async (id, payload) => {
      const updated = await updateConsultationService(id, payload);
      const nextList = await getConsultations();
      setConsultations(nextList);
      setNotifications(syncConsultationFollowUpNotifications(nextList, todayIso));
      return updated;
    },
    [todayIso]
  );

  const cancelConsultation = useCallback(async (id) => {
    const updated = await cancelConsultationService(id);
    setConsultations(await getConsultations());
    return updated;
  }, []);

  const completeConsultation = useCallback(async (id) => {
    const updated = await completeConsultationService(id);
    setConsultations(await getConsultations());
    return updated;
  }, []);

  const attachReportToConsultation = useCallback(async (consultationId, reportId) => {
    const updated = await attachReportService(consultationId, reportId);
    setConsultations(await getConsultations());
    return updated;
  }, []);

  const addConsultationNotes = useCallback(
    async (id, noteFields) => {
      const updated = await addConsultationNotesService(id, noteFields);
      const nextList = await getConsultations();
      setConsultations(nextList);
      setNotifications(syncConsultationFollowUpNotifications(nextList, todayIso));
      return updated;
    },
    [todayIso]
  );

  // Derived today's doses sorted chronologically
  const todayDoses = useMemo(() => {
    return doseLogs
      .filter((d) => d.scheduledDate === todayIso && d.effectiveStatus !== "cancelled")
      .sort((a, b) => time24ToMinutes(a.scheduledTime24) - time24ToMinutes(b.scheduledTime24));
  }, [doseLogs, todayIso]);

  // Derived weekly adherence data via shared analyticsService (no duplicated math)
  const weeklyAdherence = useMemo(() => {
    const daily = getDailyAdherence(
      { fromDate: addDaysIso(todayIso, -6), toDate: todayIso },
      {
        doseLogs,
        medicineId: "all",
        timezone: preferences?.timezone || "Asia/Kolkata",
        gracePeriodMinutes: preferences?.gracePeriodMinutes ?? 60,
      }
    );
    return daily.map((row) => ({
      day: getDayCodeFromIso(row.date),
      date: row.date,
      taken: row.taken,
      missed: row.missed,
      skipped: row.skipped,
    }));
  }, [doseLogs, todayIso, preferences]);

  const metrics = useMemo(() => {
    const totalMedicinesCount = medicines.length;
    const activeMedicinesCount = medicines.filter((m) => m.status === "Active").length;
    const completedMedicinesCount = medicines.filter((m) => m.status === "Completed").length;
    const scheduledMedicinesCount = medicines.filter((m) => m.isScheduled).length;
    const unscheduledMedicinesCount = medicines.filter((m) => !m.isScheduled).length;

    const activeSchedulesCount = schedules.filter((s) => s.status === "active").length;
    const upcomingSchedulesCount = schedules.filter((s) => s.status === "upcoming").length;

    const scheduledTodayCount = todayDoses.length;
    const takenTodayCount = todayDoses.filter((d) => d.effectiveStatus === "taken").length;
    const skippedTodayCount = todayDoses.filter((d) => d.effectiveStatus === "skipped").length;
    const missedTodayCount = todayDoses.filter((d) => d.effectiveStatus === "missed").length;
    const pendingTodayCount = todayDoses.filter((d) => d.effectiveStatus === "pending").length;
    const upcomingTodayCount = todayDoses.filter((d) => d.effectiveStatus === "upcoming").length;

    const upcomingDosesTotalCount = doseLogs.filter(
      (d) =>
        d.scheduledDate >= todayIso &&
        (d.effectiveStatus === "upcoming" || d.effectiveStatus === "pending")
    ).length;

    const adherencePercentage =
      scheduledTodayCount > 0
        ? Math.round((takenTodayCount / scheduledTodayCount) * 100)
        : 0;

    // Next upcoming or pending dose today or in future
    const nextUpcomingDose =
      doseLogs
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
        })[0] || null;

    const unreadNotificationsCount = notifications.filter((n) => n.unread).length;
    const ongoingSymptomsCount = symptomReports.filter(
      (s) => s.resolutionStatus === "ongoing"
    ).length;

    return {
      totalMedicinesCount,
      activeMedicinesCount,
      completedMedicinesCount,
      scheduledMedicinesCount,
      unscheduledMedicinesCount,
      activeSchedulesCount,
      upcomingSchedulesCount,
      scheduledTodayCount,
      takenTodayCount,
      skippedTodayCount,
      missedTodayCount,
      pendingTodayCount,
      upcomingTodayCount,
      upcomingDosesTotalCount,
      adherencePercentage,
      nextUpcomingDose,
      unreadNotificationsCount,
      ongoingSymptomsCount,
    };
  }, [medicines, schedules, todayDoses, doseLogs, notifications, symptomReports, todayIso]);

  const value = {
    medicines,
    realMedicineSummary: effectiveMedicineSummary,
    medicineSummaryLoading,
    medicineSummaryError,
    refreshMedicineSummary,
    createRealMedicine,
    schedules,
    doseLogs,
    todayDoses,
    weeklyAdherence,
    preferences,
    symptomReports,
    generatedReports,
    consultations,
    notifications,
    todayIso,
    isLoading,
    metrics,
    markDoseTaken,
    skipDose,
    updateDoseStatus,
    addMedicine,
    updateMedicine,
    archiveMedicine,
    confirmExtractedMedicines,
    getMedicineFromState,
    createSchedule,
    updateSchedule,
    pauseSchedule,
    resumeSchedule,
    deleteSchedule,
    updateReminderPreferences,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    addSymptomReport,
    syncExtractedSymptoms,
    confirmExtractedSymptomGroup,
    discardExtractedSymptomGroup,
    updateExtractedSymptomDraft,
    updateSymptomRecord,
    removeSymptomRecord,
    markSymptomOngoing,
    markSymptomResolved,
    generateDoctorReport,
    deleteDoctorReport,
    createConsultation,
    updateConsultation,
    cancelConsultation,
    completeConsultation,
    attachReportToConsultation,
    addConsultationNotes,
  };

  return (
    <MedicationContext.Provider value={value}>
      {children}
    </MedicationContext.Provider>
  );
}
