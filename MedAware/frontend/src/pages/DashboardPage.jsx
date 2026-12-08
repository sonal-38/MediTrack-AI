import React, { useState } from "react";
import { motion } from "framer-motion";
import { Calendar, FileScan, Plus } from "lucide-react";
import { AdherenceChart } from "../components/dashboard/AdherenceChart";
import { AddMedicineModal } from "../components/dashboard/AddMedicineModal";
import { AssistantShortcutCard } from "../components/dashboard/AssistantShortcutCard";
import { MedicationTimeline } from "../components/dashboard/MedicationTimeline";
import { QuickActionsCard } from "../components/dashboard/QuickActionsCard";
import { RecentSymptomsCard } from "../components/dashboard/RecentSymptomsCard";
import { ReportSymptomModal } from "../components/dashboard/ReportSymptomModal";
import { SummaryCards } from "../components/dashboard/SummaryCards";
import { UpcomingMedicationCard } from "../components/dashboard/UpcomingMedicationCard";
import { Badge, Button, CardSkeleton, Modal } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { getTodayDisplayDate } from "../utils/dateUtils";

export default function DashboardPage() {
  usePageTitle("Overview");
  const { user } = useAuth();
  const {
    medicines,
    todayDoses,
    weeklyAdherence,
    symptomReports,
    isLoading,
    metrics,
    markDoseTaken,
    skipDose,
    addMedicine,
    addSymptomReport,
  } = useMedication();

  const [addMedicineOpen, setAddMedicineOpen] = useState(false);
  const [reportSymptomOpen, setReportSymptomOpen] = useState(false);
  const [scanBillOpen, setScanBillOpen] = useState(false);

  const firstName = user?.firstName || "Alex";
  const currentDate = getTodayDisplayDate();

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
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
              <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
              {currentDate}
            </span>
            <Badge variant="primary">Demo Preview Data</Badge>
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
      <SummaryCards metrics={metrics} />

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Primary Column */}
        <div className="lg:col-span-8 space-y-6">
          <MedicationTimeline
            doses={todayDoses}
            onMarkTaken={markDoseTaken}
            onSkipDose={skipDose}
            onAddClick={() => setAddMedicineOpen(true)}
          />

          <AdherenceChart data={weeklyAdherence} />
        </div>

        {/* Right Secondary Column */}
        <div className="lg:col-span-4 space-y-6">
          <UpcomingMedicationCard
            nextDose={metrics.nextUpcomingDose}
            onMarkTaken={markDoseTaken}
          />

          <QuickActionsCard
            onAddMedicine={() => setAddMedicineOpen(true)}
            onReportSymptom={() => setReportSymptomOpen(true)}
            onScanBill={() => setScanBillOpen(true)}
          />

          <AssistantShortcutCard
            onReportSymptom={() => setReportSymptomOpen(true)}
          />

          <RecentSymptomsCard
            reports={symptomReports}
            onReportClick={() => setReportSymptomOpen(true)}
          />
        </div>
      </div>

      {/* Modals */}
      <AddMedicineModal
        isOpen={addMedicineOpen}
        onClose={() => setAddMedicineOpen(false)}
        onAdd={addMedicine}
      />

      <ReportSymptomModal
        isOpen={reportSymptomOpen}
        onClose={() => setReportSymptomOpen(false)}
        medicines={medicines}
        onSubmit={addSymptomReport}
      />

      <Modal
        isOpen={scanBillOpen}
        onClose={() => setScanBillOpen(false)}
        title="Scan Medical Bill (Coming in Phase 2)"
        description="Automated bill & prescription extraction will connect to the Flask + AI pipeline."
        footer={
          <>
            <Button variant="outline" onClick={() => setScanBillOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setScanBillOpen(false);
                setAddMedicineOpen(true);
              }}
            >
              Add Manually Instead
            </Button>
          </>
        }
      >
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-[#0D9488]">
            <FileScan className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-[#0F172A]">
            Placeholder Feature Preview
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
            In the next phase, uploading a pharmacy bill will extract medicine names, strengths, and quantities for your review before saving.
          </p>
        </div>
      </Modal>
    </motion.div>
  );
}
