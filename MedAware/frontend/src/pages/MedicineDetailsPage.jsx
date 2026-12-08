import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  Calendar,
  CalendarClock,
  Edit3,
  FileText,
  History,
  Pill,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { MedicineFormModal } from "../components/medicines/MedicineFormModal";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  PageLoader,
} from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { getMedicineById } from "../services/medicationService";
import { formatShortDate } from "../utils/dateUtils";

function formatDateLabel(value) {
  if (!value) return "Not specified";
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return formatShortDate(parsed);
}

export default function MedicineDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    getMedicineFromState,
    updateMedicine,
    archiveMedicine,
    isLoading: contextLoading,
  } = useMedication();

  const stateMedicine = getMedicineFromState(id);
  const [fetchedMedicine, setFetchedMedicine] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  useEffect(() => {
    if (stateMedicine || contextLoading) return;
    let active = true;
    async function loadOne() {
      setFetching(true);
      try {
        const result = await getMedicineById(id);
        if (active) setFetchedMedicine(result);
      } finally {
        if (active) setFetching(false);
      }
    }
    loadOne();
    return () => {
      active = false;
    };
  }, [id, stateMedicine, contextLoading]);

  const medicine = stateMedicine || fetchedMedicine;
  usePageTitle(medicine ? medicine.name : "Medicine Details");

  const handleConfirmRemove = async () => {
    if (!medicine) return;
    setIsRemoving(true);
    try {
      await archiveMedicine(medicine.id);
      toast.success(`${medicine.name} removed from My Medicines.`);
      navigate("/medicines", { replace: true });
    } catch {
      toast.error("Unable to remove medicine.");
    } finally {
      setIsRemoving(false);
    }
  };

  if (contextLoading || fetching) {
    return <PageLoader message="Loading medicine details..." />;
  }

  if (!medicine) {
    return (
      <Card className="p-8">
        <EmptyState
          icon={Pill}
          title="Medicine not found"
          description="This medication record may have been archived or the link is no longer valid."
          action={
            <Link to="/medicines">
              <Button variant="primary">Return to My Medicines</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const isCompleted = medicine.status === "Completed";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {/* Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/medicines"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#64748B] hover:text-[#0D9488] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Medicines
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Edit3 className="h-4 w-4" />}
            onClick={() => setEditOpen(true)}
          >
            Edit Medicine
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<CalendarClock className="h-4 w-4" />}
            onClick={() =>
              navigate(`/schedule?medicineIds=${encodeURIComponent(medicine.id)}`, {
                state: { medicineIds: [medicine.id] },
              })
            }
          >
            Schedule Medicine
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={() => setConfirmOpen(true)}
          >
            Remove
          </Button>
        </div>
      </div>

      {/* Main Summary Header */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-[#0D9488]">
              <Pill className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-2xl font-extrabold text-[#0F172A]">
                  {medicine.name}
                </h2>
                <Badge variant={isCompleted ? "neutral" : "success"} dot>
                  {medicine.status}
                </Badge>
                <Badge variant={medicine.isScheduled ? "primary" : "warning"}>
                  {medicine.isScheduled ? "Scheduled" : "Not Scheduled"}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-[#64748B]">
                {medicine.genericName
                  ? `Generic name: ${medicine.genericName}`
                  : "Generic name not specified"}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-[#0F172A]">
                  Strength: {medicine.strength || "Not specified"}
                </span>
                <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-[#64748B]">
                  Form: {medicine.form || "Tablet"}
                </span>
                <span className="rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1 font-medium text-[#0F766E]">
                  Source: {medicine.source || "Manual Entry"}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3 text-xs space-y-1 shrink-0">
            <p className="text-[#64748B]">Date added</p>
            <p className="text-sm font-bold text-[#0F172A]">
              {formatDateLabel(medicine.dateAdded)}
            </p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-100 pt-6">
          <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100">
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
              <Stethoscope className="h-3.5 w-3.5 text-[#0D9488]" />
              Prescribed by
            </div>
            <p className="mt-1.5 text-sm font-semibold text-[#0F172A]">
              {medicine.prescribedBy || "Not specified"}
            </p>
          </div>

          <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100">
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
              <FileText className="h-3.5 w-3.5 text-[#0D9488]" />
              Purpose
            </div>
            <p className="mt-1.5 text-sm font-semibold text-[#0F172A]">
              {medicine.purpose || "Not specified"}
            </p>
          </div>

          <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100">
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
              <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
              Start date
            </div>
            <p className="mt-1.5 text-sm font-semibold text-[#0F172A]">
              {formatDateLabel(medicine.startDate)}
            </p>
          </div>

          <div className="rounded-xl bg-[#F8FAFC] p-4 border border-slate-100">
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
              <Calendar className="h-3.5 w-3.5 text-[#0D9488]" />
              End date
            </div>
            <p className="mt-1.5 text-sm font-semibold text-[#0F172A]">
              {medicine.endDate ? formatDateLabel(medicine.endDate) : "Ongoing / Not set"}
            </p>
          </div>
        </div>
      </Card>

      {/* Prescribed Instructions */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Prescribed Instructions</CardTitle>
            <CardDescription>
              Recorded dosage notes and instructions provided by you or extracted from your bill.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4">
              <p className="text-xs font-medium text-[#64748B]">
                Prescribed dosage
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                {medicine.prescribedDosage ||
                  "Not specified — verify against your original prescription."}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4">
              <p className="text-xs font-medium text-[#64748B]">
                Additional instructions
              </p>
              <p className="mt-1 text-sm text-[#0F172A]">
                {medicine.instructions || "No additional instructions recorded."}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3.5 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed text-[#0F766E]">
              Always verify medicine strength, dosage, and timing against your original prescription label or pharmacist guidance.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Future Phase Placeholders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#64748B]">
                <History className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>Medication Adherence History</CardTitle>
                  <Badge variant="warning">Not Implemented Yet</Badge>
                </div>
                <CardDescription>
                  Planned for Phase 3 &amp; 4 with Flask + Supabase persistence.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-5 text-sm text-[#64748B]">
              Dose-by-dose adherence logs, taken timestamps, and streak trends specific to{" "}
              <span className="font-semibold text-[#0F172A]">{medicine.name}</span>{" "}
              will appear here once scheduling and history tracking are connected.
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[#F59E0B]">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>Possible Side-Effect Associations</CardTitle>
                  <Badge variant="warning">Not Implemented Yet</Badge>
                </div>
                <CardDescription>
                  Planned for Phase 3 AI symptom &amp; medication correlation.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-5 text-sm text-[#64748B]">
              Logged symptoms that overlap with{" "}
              <span className="font-semibold text-[#0F172A]">{medicine.name}</span>{" "}
              will be summarized here as informational observations for clinician review.
            </div>
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <p className="text-xs text-[#64748B]">
                MedAware never diagnoses conditions or confirms side effects. Always consult a healthcare professional before adjusting or stopping any medicine.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Edit Modal */}
      <MedicineFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        initialMedicine={medicine}
        onSave={(payload) => updateMedicine(medicine.id, payload)}
      />

      {/* Confirm Archive/Remove */}
      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmRemove}
        isLoading={isRemoving}
        title="Remove medicine?"
        description={`Are you sure you want to remove "${medicine.name}" from your medicine collection?`}
        confirmLabel="Remove Medicine"
      />
    </motion.div>
  );
}
