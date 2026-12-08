import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MedicationContext } from "./contexts";
import {
  createMedicineRecord,
  createSymptomRecord,
  fetchInitialDashboardState,
} from "../services/medicationService";

export function MedicationProvider({ children }) {
  const [medicines, setMedicines] = useState([]);
  const [todayDoses, setTodayDoses] = useState([]);
  const [weeklyAdherence, setWeeklyAdherence] = useState([]);
  const [symptomReports, setSymptomReports] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setIsLoading(true);
      try {
        const data = await fetchInitialDashboardState();
        if (!active) return;
        setMedicines(data.medicines);
        setTodayDoses(data.todayDoses);
        setWeeklyAdherence(data.weeklyAdherence);
        setSymptomReports(data.symptomReports);
        setNotifications(data.notifications);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const markDoseTaken = useCallback((doseId) => {
    const nowLabel = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());

    setTodayDoses((prev) =>
      prev.map((dose) =>
        dose.id === doseId
          ? { ...dose, status: "taken", takenAt: nowLabel }
          : dose
      )
    );
  }, []);

  const skipDose = useCallback((doseId) => {
    setTodayDoses((prev) =>
      prev.map((dose) =>
        dose.id === doseId ? { ...dose, status: "skipped", takenAt: null } : dose
      )
    );
  }, []);

  const addMedicine = useCallback((payload) => {
    const { medicine, dose } = createMedicineRecord(payload);
    setMedicines((prev) => [medicine, ...prev]);
    setTodayDoses((prev) => [...prev, dose]);
    return medicine;
  }, []);

  const addSymptomReport = useCallback((payload) => {
    const report = createSymptomRecord(payload);
    setSymptomReports((prev) => [report, ...prev]);
    return report;
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((item) => ({ ...item, unread: false })));
  }, []);

  const metrics = useMemo(() => {
    const activeMedicinesCount = medicines.filter(
      (m) => m.status === "Active"
    ).length;
    const scheduledTodayCount = todayDoses.length;
    const takenTodayCount = todayDoses.filter(
      (d) => d.status === "taken"
    ).length;
    const skippedTodayCount = todayDoses.filter(
      (d) => d.status === "skipped"
    ).length;
    const completedOrSkipped = takenTodayCount + skippedTodayCount;
    const adherencePercentage =
      scheduledTodayCount > 0
        ? Math.round((takenTodayCount / scheduledTodayCount) * 100)
        : 0;

    const nextUpcomingDose =
      todayDoses.find((d) => d.status === "upcoming" || d.status === "due") ||
      null;

    const unreadNotificationsCount = notifications.filter(
      (n) => n.unread
    ).length;

    return {
      activeMedicinesCount,
      scheduledTodayCount,
      takenTodayCount,
      skippedTodayCount,
      completedOrSkipped,
      adherencePercentage,
      nextUpcomingDose,
      unreadNotificationsCount,
    };
  }, [medicines, todayDoses, notifications]);

  const value = {
    medicines,
    todayDoses,
    weeklyAdherence,
    symptomReports,
    notifications,
    isLoading,
    metrics,
    markDoseTaken,
    skipDose,
    addMedicine,
    addSymptomReport,
    markAllNotificationsRead,
  };

  return (
    <MedicationContext.Provider value={value}>
      {children}
    </MedicationContext.Provider>
  );
}
