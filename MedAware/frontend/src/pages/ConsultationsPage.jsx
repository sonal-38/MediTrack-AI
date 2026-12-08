import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  FileText,
  NotebookPen,
  Plus,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { ConsultationDetailsModal } from "../components/consultations/ConsultationDetailsModal";
import { EditConsultationModal } from "../components/consultations/EditConsultationModal";
import {
  Badge,
  Button,
  Card,
  CardSkeleton,
  ConfirmDialog,
  EmptyState,
} from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { cn } from "../utils/cn";
import { formatIsoShortDate } from "../utils/dateUtils";

const TABS = [
  { id: "upcoming", label: "Upcoming" },
  { id: "past", label: "Past" },
  { id: "all", label: "All Consultations" },
];

const STATUS_BADGE = {
  Draft: "neutral",
  "Demo request saved": "warning",
  "User-confirmed appointment": "info",
  Completed: "success",
  Cancelled: "error",
};

export default function ConsultationsPage() {
  usePageTitle("Consultations");
  const navigate = useNavigate();
  const {
    consultations,
    generatedReports,
    isLoading,
    updateConsultation,
    cancelConsultation,
    completeConsultation,
    addConsultationNotes,
  } = useMedication();

  const [activeTab, setActiveTab] = useState("upcoming");
  const [detailsTarget, setDetailsTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const summary = useMemo(() => {
    const total = consultations.length;
    const upcoming = consultations.filter(
      (c) => c.status !== "Completed" && c.status !== "Cancelled"
    ).length;
    const completed = consultations.filter(
      (c) => c.status === "Completed"
    ).length;
    const cancelled = consultations.filter(
      (c) => c.status === "Cancelled"
    ).length;
    return { total, upcoming, completed, cancelled };
  }, [consultations]);

  const filteredConsultations = useMemo(() => {
    if (activeTab === "upcoming") {
      return consultations.filter(
        (c) => c.status !== "Completed" && c.status !== "Cancelled"
      );
    }
    if (activeTab === "past") {
      return consultations.filter(
        (c) => c.status === "Completed" || c.status === "Cancelled"
      );
    }
    return consultations;
  }, [consultations, activeTab]);

  const handleMarkCompleted = async (cons) => {
    try {
      await completeConsultation(cons.id);
      toast.success(`Marked consultation with ${cons.doctorName} as completed.`);
    } catch {
      toast.error("Unable to mark consultation completed.");
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setIsCancelling(true);
    try {
      await cancelConsultation(cancelTarget.id);
      toast.success(`Cancelled consultation plan with ${cancelTarget.doctorName}.`);
      setCancelTarget(null);
    } catch {
      toast.error("Unable to cancel consultation plan.");
    } finally {
      setIsCancelling(false);
    }
  };

  const summaryCards = [
    {
      label: "Total consultation records",
      value: summary.total,
      icon: ClipboardList,
      iconClass: "bg-teal-50 text-[#0D9488]",
    },
    {
      label: "Upcoming consultation plans",
      value: summary.upcoming,
      icon: CalendarClock,
      iconClass: "bg-sky-50 text-sky-600",
    },
    {
      label: "Completed consultations",
      value: summary.completed,
      icon: CheckCircle2,
      iconClass: "bg-emerald-50 text-[#10B981]",
    },
    {
      label: "Cancelled consultations",
      value: summary.cancelled,
      icon: XCircle,
      iconClass: "bg-red-50 text-[#EF4444]",
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <CardSkeleton className="h-64" />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {/* Header */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
            Consultation History &amp; Plans
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Track demonstration consultation plans, clinic-confirmed appointments, attached health reports, and follow-up notes.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => navigate("/doctors")}
        >
          Find a Doctor
        </Button>
      </section>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} hoverable padding="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    {item.label}
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-[#0F172A]">
                    {item.value}
                  </p>
                </div>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.iconClass}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Tabs */}
      <div
        className="inline-flex rounded-xl border border-slate-200 bg-white p-1"
        role="tablist"
        aria-label="Filter consultations"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold transition-all",
              activeTab === tab.id
                ? "bg-[#0D9488] text-white shadow-soft"
                : "text-[#64748B] hover:text-[#0F172A]"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Consultations List */}
      {filteredConsultations.length === 0 ? (
        <EmptyState
          icon={Stethoscope}
          title="No consultations in this view"
          description="Browse demonstration healthcare professional profiles to prepare your next consultation plan."
          action={
            <Button variant="primary" onClick={() => navigate("/doctors")}>
              Find a Doctor
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredConsultations.map((cons) => {
            const attachedReport = generatedReports.find(
              (r) => r.id === cons.reportId
            );
            const isFinished =
              cons.status === "Completed" || cons.status === "Cancelled";

            return (
              <Card key={cons.id} hoverable padding="p-5">
                <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#0F172A]">
                        {cons.doctorName}
                      </h3>
                      <Badge variant="primary">{cons.specialization}</Badge>
                      <Badge variant="neutral">{cons.consultationType}</Badge>
                      <Badge
                        variant={STATUS_BADGE[cons.status] || "neutral"}
                        dot
                      >
                        {cons.status}
                      </Badge>
                    </div>

                    <p className="text-sm text-[#0F172A] font-medium">
                      {cons.reason}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
                        Preferred:{" "}
                        <strong className="text-[#0F172A]">
                          {formatIsoShortDate(cons.preferredDate)} at{" "}
                          {cons.preferredTime}
                        </strong>
                      </span>

                      {cons.followUpDate && (
                        <span>
                          Follow-up:{" "}
                          <strong className="text-[#0D9488]">
                            {formatIsoShortDate(cons.followUpDate)}
                          </strong>
                        </span>
                      )}

                      {attachedReport && (
                        <span className="inline-flex items-center gap-1 text-[#0F766E] font-medium">
                          <FileText className="h-3.5 w-3.5" />
                          {attachedReport.title}
                        </span>
                      )}
                    </div>

                    {cons.doctorAdvice && (
                      <p className="text-xs text-[#64748B] rounded-lg bg-[#F8FAFC] border border-slate-100 px-3 py-2">
                        <strong className="text-[#0F172A]">
                          Doctor&apos;s advice:
                        </strong>{" "}
                        {cons.doctorAdvice}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => setDetailsTarget(cons)}
                    >
                      View Details
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<NotebookPen className="h-3.5 w-3.5" />}
                      onClick={() => setDetailsTarget(cons)}
                    >
                      Add Notes
                    </Button>
                    {attachedReport && (
                      <Button
                        variant="subtle"
                        size="sm"
                        leftIcon={<FileText className="h-3.5 w-3.5" />}
                        onClick={() =>
                          navigate(
                            `/reports/preview?reportId=${encodeURIComponent(
                              attachedReport.id
                            )}`,
                            { state: { reportSnapshot: attachedReport } }
                          )
                        }
                      >
                        View Attached Report
                      </Button>
                    )}
                    {!isFinished && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                          onClick={() => setEditTarget(cons)}
                        >
                          Edit Plan
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                          onClick={() => handleMarkCompleted(cons)}
                        >
                          Mark Completed
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
                          leftIcon={<XCircle className="h-3.5 w-3.5" />}
                          onClick={() => setCancelTarget(cons)}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Details & Notes Modal */}
      <ConsultationDetailsModal
        consultation={detailsTarget}
        isOpen={Boolean(detailsTarget)}
        onClose={() => setDetailsTarget(null)}
        onSaveNotes={addConsultationNotes}
        onMarkConfirmed={(id) =>
          updateConsultation(id, { status: "User-confirmed appointment" })
        }
      />

      {/* Edit Consultation Plan Modal */}
      <EditConsultationModal
        consultation={editTarget}
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        onSave={updateConsultation}
      />

      {/* Cancel Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
        isLoading={isCancelling}
        title="Cancel consultation plan?"
        description={
          cancelTarget
            ? `Are you sure you want to cancel your consultation plan with ${cancelTarget.doctorName}?`
            : ""
        }
        confirmLabel="Cancel Consultation"
      />
    </motion.div>
  );
}
