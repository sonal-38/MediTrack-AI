import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Calendar, Plus } from "lucide-react";
import { AdherenceChart } from "../components/dashboard/AdherenceChart";
import { AddMedicineModal } from "../components/dashboard/AddMedicineModal";
import { AssistantShortcutCard } from "../components/dashboard/AssistantShortcutCard";
import { CorrectStatusModal } from "../components/dashboard/CorrectStatusModal";
import { DailyProgressCard } from "../components/dashboard/DailyProgressCard";
import { DashboardConsultationsCard } from "../components/dashboard/DashboardConsultationsCard";
import { DashboardMedicinesWidget } from "../components/dashboard/DashboardMedicinesWidget";
import { DashboardReportsWidget } from "../components/dashboard/DashboardReportsWidget";
import { MedicationTimeline } from "../components/dashboard/MedicationTimeline";
import { QuickActionsCard } from "../components/dashboard/QuickActionsCard";
import { RecentSymptomsCard } from "../components/dashboard/RecentSymptomsCard";
import { ReportSymptomModal } from "../components/dashboard/ReportSymptomModal";
import { SkipDoseModal } from "../components/dashboard/SkipDoseModal";
import { SummaryCards } from "../components/dashboard/SummaryCards";
import { UpcomingMedicationCard } from "../components/dashboard/UpcomingMedicationCard";
import { DoctorReportConfigModal } from "../components/reports/DoctorReportConfigModal";
import { Badge, Button, CardSkeleton } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { getDateRangeBounds } from "../services/analyticsService";
import { buildReportSnapshot } from "../services/reportService";
import { getTodayDisplayDate } from "../utils/dateUtils";

export default function DashboardPage() {
  usePageTitle("Overview");
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    medicines,
    realMedicineSummary,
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
    todayIso,
    isLoading,
    schedulingError,
    metrics,
    markDoseTaken,
    skipDose,
    updateDoseStatus,
    addSymptomReport,
    generateDoctorReport,
  } = useMedication();

  const [addMedicineOpen, setAddMedicineOpen] = useState(false);
  const [reportSymptomOpen, setReportSymptomOpen] = useState(false);
  const [reportConfigOpen, setReportConfigOpen] = useState(false);
  const [skipDoseTarget, setSkipDoseTarget] = useState(null);
  const [correctDoseTarget, setCorrectDoseTarget] = useState(null);

  const firstName = user?.firstName || "there";
  const currentDate = getTodayDisplayDate();
  const defaultReportRange = getDateRangeBounds("this_month", todayIso);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <CardSkeleton className="h-80" />
          </div>
          <div className="lg:col-span-4">
            <CardSkeleton className="h-80" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      {schedulingError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {schedulingError}
        </div>
      )}

      {/* Welcome Banner */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
              <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
              {currentDate}
            </span>
            <Badge variant="success">Authenticated Session</Badge>
            <Badge variant="warning">Medication Modules: Demo Preview</Badge>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
            Good morning, {firstName}!
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Let&apos;s stay on track with your health today.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setAddMedicineOpen(true)}
          >
            Add Medicine
          </Button>
        </div>
      </section>

      {/* Summary Cards */}
      <SummaryCards metrics={metrics} medicineSummary={realMedicineSummary} />

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Primary Column */}
        <div className="lg:col-span-8 space-y-6">
          <MedicationTimeline
            doses={todayDoses}
            onMarkTaken={markDoseTaken}
            onOpenSkip={(dose) => setSkipDoseTarget(dose)}
            onOpenCorrect={(dose) => setCorrectDoseTarget(dose)}
            onAddClick={() => setAddMedicineOpen(true)}
          />

          <AdherenceChart
            data={weeklyAdherence}
            doseLogs={doseLogs}
            preferences={preferences}
            todayIso={todayIso}
          />
        </div>

        {/* Right Secondary Column */}
        <div className="lg:col-span-4 space-y-6">
          <DailyProgressCard metrics={metrics} />

          <DashboardMedicinesWidget
            summary={realMedicineSummary}
            isLoading={medicineSummaryLoading}
            error={medicineSummaryError}
            onRetry={refreshMedicineSummary}
            onAddMedicine={() => setAddMedicineOpen(true)}
          />

          <UpcomingMedicationCard
            nextDose={metrics.nextUpcomingDose}
            todayIso={todayIso}
            onMarkTaken={markDoseTaken}
          />

          <QuickActionsCard
            onAddMedicine={() => setAddMedicineOpen(true)}
            onReportSymptom={() => setReportSymptomOpen(true)}
            onScanBill={() => navigate("/medicines/scan")}
          />

          <DashboardReportsWidget
            latestReport={generatedReports[0] || null}
            onOpenReportConfig={() => setReportConfigOpen(true)}
          />

          <DashboardConsultationsCard
            consultations={consultations}
            todayIso={todayIso}
            onOpenReportConfig={() => setReportConfigOpen(true)}
          />

          <AssistantShortcutCard
            ongoingSymptomsCount={metrics.ongoingSymptomsCount}
            onReportSymptom={() => setReportSymptomOpen(true)}
          />

          <RecentSymptomsCard
            reports={symptomReports}
            ongoingCount={metrics.ongoingSymptomsCount}
            onReportClick={() => setReportSymptomOpen(true)}
          />
        </div>
      </div>

      {/* Modals */}
      <AddMedicineModal
        isOpen={addMedicineOpen}
        onClose={() => setAddMedicineOpen(false)}
        onAdd={createRealMedicine}
      />

      <ReportSymptomModal
        isOpen={reportSymptomOpen}
        onClose={() => setReportSymptomOpen(false)}
        medicines={medicines}
        onSubmit={addSymptomReport}
      />

      <SkipDoseModal
        dose={skipDoseTarget}
        isOpen={Boolean(skipDoseTarget)}
        onClose={() => setSkipDoseTarget(null)}
        onConfirmSkip={skipDose}
      />

      <CorrectStatusModal
        dose={correctDoseTarget}
        isOpen={Boolean(correctDoseTarget)}
        onClose={() => setCorrectDoseTarget(null)}
        onSave={updateDoseStatus}
      />

      <DoctorReportConfigModal
        isOpen={reportConfigOpen}
        onClose={() => setReportConfigOpen(false)}
        initialDateRange={defaultReportRange}
        defaultPatientName={user?.fullName || "Patient"}
        onPreviewReport={(cfg) => {
          const snapshot = buildReportSnapshot(cfg, {
            medicines,
            schedules,
            doseLogs,
            symptomReports,
            preferences,
          });
          navigate("/reports/preview", { state: { reportSnapshot: snapshot } });
        }}
        onGenerateReport={(cfg) => {
          const saved = generateDoctorReport(cfg);
          navigate(`/reports/preview?reportId=${encodeURIComponent(saved.id)}`, {
            state: { reportSnapshot: saved },
          });
        }}
      />
    </motion.div>
  );
}
