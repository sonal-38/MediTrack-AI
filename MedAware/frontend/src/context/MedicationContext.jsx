import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MedicationContext } from "./contexts";
import { useAuth } from "../hooks/useAuth";
import { supabase } from "../lib/supabase";
import { DEFAULT_REMINDER_PREFERENCES } from "../data/mockData";
import {
  createMedicine as createRealMedicineApi,
  getMedicines as getRealMedicinesApi,
  getMedicineSummary,
} from "../services/medicineService";
import {
  cancelSchedule as cancelRealScheduleApi,
  createSchedule as createRealScheduleApi,
  getSchedules as getRealSchedulesApi,
  pauseSchedule as pauseRealScheduleApi,
  resumeSchedule as resumeRealScheduleApi,
  updateSchedule as updateRealScheduleApi,
} from "../services/scheduleService";
import {
  correctDoseStatus as correctRealDoseApi,
  getDoseHistory as getRealDoseHistoryApi,
  getTodayDoses as getRealTodayDosesApi,
  getUpcomingDoses as getRealUpcomingDosesApi,
  markDoseSkipped as markRealDoseSkippedApi,
  markDoseTaken as markRealDoseTakenApi,
} from "../services/doseService";
import {
  getAdherenceSummary as getRealAdherenceSummaryApi,
  getDailyAdherence as getRealDailyAdherenceApi,
} from "../services/adherenceService";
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
  getNotifications as getRealNotificationsApi,
  markAllNotificationsAsReadApi,
  markNotificationAsReadApi,
} from "../services/notificationService";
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

  const [realTodayDoses, setRealTodayDoses] = useState([]);
  const [realUpcomingDoses, setRealUpcomingDoses] = useState([]);
  const [realAdherenceSummary, setRealAdherenceSummary] = useState(null);
  const [realWeeklyAdherence, setRealWeeklyAdherence] = useState([]);
  const [schedulingError, setSchedulingError] = useState("");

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

  const todayIso = useMemo(
    () => getTodayIsoInTimezone(preferences?.timezone || "Asia/Kolkata"),
    [preferences?.timezone]
  );

  const userTimezone = preferences?.timezone || "Asia/Kolkata";

  const refreshRealSchedulingAndDoses = useCallback(async () => {
    if (!isAuthenticated || !user?.id) return;
    const weekStartIso = addDaysIso(todayIso, -6);
    const [medsRes, schedRes, todayRes, upcomingRes, histRes, adhSumRes, dailyAdhRes] =
      await Promise.all([
        getRealMedicinesApi({ limit: 100 }),
        getRealSchedulesApi({ limit: 100 }),
        getRealTodayDosesApi(userTimezone),
        getRealUpcomingDosesApi({ timezone: userTimezone, limit: 50 }),
        getRealDoseHistoryApi({ timezone: userTimezone, limit: 100 }),
        getRealAdherenceSummaryApi({ timezone: userTimezone }),
        getRealDailyAdherenceApi({
          startDate: weekStartIso,
          endDate: todayIso,
          timezone: userTimezone,
        }),
      ]);

    const medList = medsRes?.items || [];
    const medMap = new Map(medList.map((m) => [m.id, m]));
    const activeMedScheduleIds = new Set(
      (schedRes?.items || [])
        .filter((s) => s.status === "active" || s.status === "paused")
        .map((s) => s.medicineId)
    );

    const enrichedMedicines = medList.map((m) => ({
      ...m,
      status: m.statusLabel || (m.status === "archived" ? "Archived" : "Active"),
      isScheduled: activeMedScheduleIds.has(m.id),
    }));

    const enrichedSchedules = (schedRes?.items || []).map((s) => {
      const med = medMap.get(s.medicineId);
      return {
        ...s,
        medicineName: s.medicineName || med?.name || "Medicine",
        strength: s.strength || med?.strength || "",
        form: s.form || med?.form || "Tablet",
      };
    });

    setMedicines(enrichedMedicines);
    setSchedules(enrichedSchedules);
    setRealTodayDoses(todayRes?.items || []);
    setRealUpcomingDoses(upcomingRes?.items || []);
    setDoseLogs(histRes?.items || []);
    setRealAdherenceSummary(adhSumRes || null);
    setRealWeeklyAdherence(
      (dailyAdhRes?.items || []).map((row) => ({
        day: row.day_label || getDayCodeFromIso(row.date),
        date: row.date,
        taken: row.taken_doses ?? 0,
        missed: row.missed_doses ?? 0,
        skipped: row.skipped_doses ?? 0,
        adherencePercentage: row.adherence_percentage ?? null,
      }))
    );
    setSchedulingError("");
  }, [isAuthenticated, user?.id, todayIso, userTimezone]);

  useEffect(() => {
    let active = true;
    async function load() {
      setIsLoading(true);
      try {
        if (isAuthenticated && user?.id) {
          await refreshRealSchedulingAndDoses();
          const initialConsultations = await getConsultations();
          const initialSymptoms = await getSymptoms().catch(() => []);
          const realNotifs = await getRealNotificationsApi({ page: 1, limit: 30 }).catch(() => null);
          const syncedNotifs = realNotifs
            ? realNotifs.items
            : syncConsultationFollowUpNotifications(initialConsultations, todayIso);
          if (!active) return;
          setSymptomReports(initialSymptoms);
          setGeneratedReports(getGeneratedReports());
          setConsultations(initialConsultations);
          setNotifications(syncedNotifs);
        } else {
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
          setSymptomReports([]);
          setGeneratedReports(getGeneratedReports());
          setConsultations(initialConsultations);
          setNotifications(syncedNotifs);
        }
      } catch (err) {
        if (active && isAuthenticated) {
          setSchedulingError(
            err?.message || "Unable to load live schedules and doses."
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, refreshRealSchedulingAndDoses, todayIso]);

  // Supabase Realtime synchronization for dose_records & notifications + 60s foreground fallback
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return undefined;

    const refreshNotificationsQuietly = () => {
      getRealNotificationsApi({ page: 1, limit: 30 })
        .then((res) => {
          if (res?.items) setNotifications(res.items);
        })
        .catch(() => {});
    };

    let channel = null;
    if (supabase) {
      channel = supabase
        .channel(`medaware-user-${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "dose_records",
            filter: `user_id=eq.${user.id}`,
          },
          () => {
            refreshRealSchedulingAndDoses().catch(() => {});
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${user.id}`,
          },
          () => {
            refreshNotificationsQuietly();
          }
        )
        .subscribe();
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshRealSchedulingAndDoses().catch(() => {});
        refreshNotificationsQuietly();
      }
    }, 60000);

    return () => {
      window.clearInterval(timer);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [isAuthenticated, user?.id, refreshRealSchedulingAndDoses]);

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

  // Schedules CRUD
  const createSchedule = useCallback(
    async (payload) => {
      if (isAuthenticated && user?.id) {
        const res = await createRealScheduleApi(payload);
        await refreshRealSchedulingAndDoses();
        return res.schedule;
      }
      const res = await createScheduleService(payload);
      setSchedules(res.schedules);
      setMedicines(res.medicines);
      setDoseLogs(res.doseLogs);
      setNotifications(res.notifications);
      return res.schedule;
    },
    [isAuthenticated, user?.id, refreshRealSchedulingAndDoses]
  );

  const updateSchedule = useCallback(
    async (id, payload) => {
      if (isAuthenticated && user?.id) {
        const res = await updateRealScheduleApi(id, payload);
        await refreshRealSchedulingAndDoses();
        return res.schedule;
      }
      const res = await updateScheduleService(id, payload);
      setSchedules(res.schedules);
      setMedicines(res.medicines);
      setDoseLogs(res.doseLogs);
      setNotifications(res.notifications);
      return res.schedule;
    },
    [isAuthenticated, user?.id, refreshRealSchedulingAndDoses]
  );

  const pauseSchedule = useCallback(
    async (id) => {
      if (isAuthenticated && user?.id) {
        const res = await pauseRealScheduleApi(id);
        await refreshRealSchedulingAndDoses();
        return res.schedule;
      }
      const res = await pauseScheduleService(id);
      setSchedules(res.schedules);
      setMedicines(res.medicines);
      setDoseLogs(res.doseLogs);
      return res.schedule;
    },
    [isAuthenticated, user?.id, refreshRealSchedulingAndDoses]
  );

  const resumeSchedule = useCallback(
    async (id) => {
      if (isAuthenticated && user?.id) {
        const res = await resumeRealScheduleApi(id);
        await refreshRealSchedulingAndDoses();
        return res.schedule;
      }
      const res = await resumeScheduleService(id);
      setSchedules(res.schedules);
      setMedicines(res.medicines);
      setDoseLogs(res.doseLogs);
      return res.schedule;
    },
    [isAuthenticated, user?.id, refreshRealSchedulingAndDoses]
  );

  const deleteSchedule = useCallback(
    async (id) => {
      if (isAuthenticated && user?.id) {
        await cancelRealScheduleApi(id);
        await refreshRealSchedulingAndDoses();
        return id;
      }
      const res = await deleteScheduleService(id);
      setSchedules(res.schedules);
      setMedicines(res.medicines);
      setDoseLogs(res.doseLogs);
      return res.deletedId;
    },
    [isAuthenticated, user?.id, refreshRealSchedulingAndDoses]
  );

  // Dose Tracking Actions
  const updateDoseStatus = useCallback(
    async (doseId, statusUpdate) => {
      if (isAuthenticated && user?.id) {
        const existingDose =
          realTodayDoses.find((d) => d.id === doseId) ||
          doseLogs.find((d) => d.id === doseId);
        let updatedDose;
        if (
          statusUpdate?.status === "taken" &&
          existingDose &&
          ["upcoming", "pending", "missed", "skipped"].includes(
            existingDose.effectiveStatus || existingDose.status
          ) &&
          !statusUpdate?.correctionReason
        ) {
          if (
            existingDose.effectiveStatus === "upcoming" ||
            existingDose.effectiveStatus === "pending"
          ) {
            updatedDose = await markRealDoseTakenApi(doseId, {
              actualTakenAt: statusUpdate.actualTakenAt,
              notes: statusUpdate.notes,
              timezone: userTimezone,
            });
          } else {
            updatedDose = await correctRealDoseApi(doseId, {
              status: "taken",
              actualTakenAt: statusUpdate.actualTakenAt,
              notes: statusUpdate.notes,
              correctionReason: "Corrected from UI",
              timezone: userTimezone,
            });
          }
        } else if (
          statusUpdate?.status === "skipped" &&
          existingDose &&
          (existingDose.effectiveStatus === "upcoming" ||
            existingDose.effectiveStatus === "pending") &&
          !statusUpdate?.correctionReason
        ) {
          updatedDose = await markRealDoseSkippedApi(doseId, {
            skipReason: statusUpdate.skipReason,
            notes: statusUpdate.notes,
            timezone: userTimezone,
          });
        } else {
          updatedDose = await correctRealDoseApi(doseId, {
            status: statusUpdate.status,
            actualTakenAt: statusUpdate.actualTakenAt,
            skipReason: statusUpdate.skipReason,
            notes: statusUpdate.notes,
            correctionReason:
              statusUpdate.correctionReason || "Manual status correction",
            timezone: userTimezone,
          });
        }
        await refreshRealSchedulingAndDoses();
        return updatedDose;
      }
      const res = await updateDoseStatusService(doseId, statusUpdate);
      setDoseLogs(res.doseLogs);
      return res.dose;
    },
    [
      isAuthenticated,
      user?.id,
      realTodayDoses,
      doseLogs,
      userTimezone,
      refreshRealSchedulingAndDoses,
    ]
  );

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

  const markNotificationRead = useCallback(
    async (id) => {
      if (isAuthenticated && user?.id) {
        await markNotificationAsReadApi(id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read: true } : n))
        );
        return;
      }
      const next = await markNotificationAsRead(id);
      setNotifications(next);
    },
    [isAuthenticated, user?.id]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (isAuthenticated && user?.id) {
      await markAllNotificationsAsReadApi();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      return;
    }
    const next = await markAllNotificationsReadService();
    setNotifications(next);
  }, [isAuthenticated, user?.id]);

  const clearNotifications = useCallback(async () => {
    const next = await clearNotificationsService();
    setNotifications(next);
  }, []);

  const refreshSymptoms = useCallback(async () => {
    const nextList = await getSymptoms();
    setSymptomReports(nextList);
    return nextList;
  }, []);

  const addSymptomReport = useCallback(async (payload) => {
    const created = await addManualSymptomRecord(payload);
    await refreshSymptoms();
    return created;
  }, [refreshSymptoms]);

  const syncExtractedSymptoms = useCallback(async () => {
    return refreshSymptoms();
  }, [refreshSymptoms]);

  const confirmExtractedSymptomGroup = useCallback(async (symptomIds) => {
    await confirmSymptomDraftGroup(symptomIds);
    return refreshSymptoms();
  }, [refreshSymptoms]);

  const discardExtractedSymptomGroup = useCallback(async (symptomIds) => {
    await discardSymptomDraftGroup(symptomIds);
    return refreshSymptoms();
  }, [refreshSymptoms]);

  const updateExtractedSymptomDraft = useCallback(
    async (symptomId, _symptomKey, updatedFields) => {
      await updateSymptomFromDraftEdit(symptomId, updatedFields);
      return refreshSymptoms();
    },
    [refreshSymptoms]
  );

  const updateSymptomRecord = useCallback(async (id, updates) => {
    await updateSymptomRecordService(id, updates);
    return refreshSymptoms();
  }, [refreshSymptoms]);

  const removeSymptomRecord = useCallback(async (id) => {
    await removeSymptomRecordService(id);
    return refreshSymptoms();
  }, [refreshSymptoms]);

  const markSymptomOngoing = useCallback(async (id) => {
    await markSymptomOngoingService(id);
    return refreshSymptoms();
  }, [refreshSymptoms]);

  const markSymptomResolved = useCallback(async (id) => {
    await markSymptomResolvedService(id);
    return refreshSymptoms();
  }, [refreshSymptoms]);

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
    if (isAuthenticated && user?.id) {
      return [...realTodayDoses].sort(
        (a, b) => time24ToMinutes(a.scheduledTime24) - time24ToMinutes(b.scheduledTime24)
      );
    }
    return doseLogs
      .filter((d) => d.scheduledDate === todayIso && d.effectiveStatus !== "cancelled")
      .sort((a, b) => time24ToMinutes(a.scheduledTime24) - time24ToMinutes(b.scheduledTime24));
  }, [isAuthenticated, user?.id, realTodayDoses, doseLogs, todayIso]);

  // Derived weekly adherence data
  const weeklyAdherence = useMemo(() => {
    if (isAuthenticated && user?.id) {
      return realWeeklyAdherence;
    }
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
  }, [isAuthenticated, user?.id, realWeeklyAdherence, doseLogs, todayIso, preferences]);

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

    const upcomingDosesTotalCount =
      isAuthenticated && user?.id
        ? realUpcomingDoses.length
        : doseLogs.filter(
            (d) =>
              d.scheduledDate >= todayIso &&
              (d.effectiveStatus === "upcoming" || d.effectiveStatus === "pending")
          ).length;

    const adherencePercentage =
      isAuthenticated && user?.id && realAdherenceSummary
        ? realAdherenceSummary.adherence_percentage
        : scheduledTodayCount > 0
          ? Math.round((takenTodayCount / scheduledTodayCount) * 100)
          : 0;

    // Next upcoming or pending dose today or in future
    const nextUpcomingDose =
      isAuthenticated && user?.id
        ? realUpcomingDoses[0] || null
        : doseLogs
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
      adherenceDisplay:
        isAuthenticated && user?.id && realAdherenceSummary
          ? realAdherenceSummary.adherence_display || "N/A"
          : `${adherencePercentage ?? 0}%`,
      nextUpcomingDose,
      unreadNotificationsCount,
      ongoingSymptomsCount,
    };
  }, [
    isAuthenticated,
    user?.id,
    medicines,
    schedules,
    todayDoses,
    realUpcomingDoses,
    realAdherenceSummary,
    doseLogs,
    notifications,
    symptomReports,
    todayIso,
  ]);

  const value = {
    medicines,
    realMedicineSummary: effectiveMedicineSummary,
    medicineSummaryLoading,
    medicineSummaryError,
    refreshMedicineSummary,
    createRealMedicine,
    schedulingError,
    refreshRealSchedulingAndDoses,
    adherenceSummary: realAdherenceSummary,
    upcomingDoses: realUpcomingDoses,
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
