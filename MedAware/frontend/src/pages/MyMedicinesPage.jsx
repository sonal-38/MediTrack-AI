import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  CalendarCheck2,
  CalendarX2,
  FileScan,
  LayoutGrid,
  List,
  Pill,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { MedicineCard } from "../components/medicines/MedicineCard";
import { MedicineFormModal } from "../components/medicines/MedicineFormModal";
import {
  Button,
  Card,
  CardSkeleton,
  ConfirmDialog,
  EmptyState,
} from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { cn } from "../utils/cn";

const FILTER_TABS = [
  { id: "Active", label: "Active" },
  { id: "Completed", label: "Completed" },
  { id: "All", label: "All" },
];

export default function MyMedicinesPage() {
  usePageTitle("My Medicines");
  const navigate = useNavigate();
  const {
    medicines,
    metrics,
    isLoading,
    addMedicine,
    updateMedicine,
    archiveMedicine,
  } = useMedication();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [viewMode, setViewMode] = useState("grid");

  const [formOpen, setFormOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState(null);
  const [medicineToArchive, setMedicineToArchive] = useState(null);
  const [isArchiving, setIsArchiving] = useState(false);

  const filteredMedicines = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return medicines.filter((med) => {
      if (statusFilter !== "All" && med.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        med.name.toLowerCase().includes(query) ||
        (med.genericName || "").toLowerCase().includes(query) ||
        (med.strength || "").toLowerCase().includes(query) ||
        (med.purpose || "").toLowerCase().includes(query) ||
        (med.prescribedBy || "").toLowerCase().includes(query)
      );
    });
  }, [medicines, searchQuery, statusFilter]);

  const handleOpenAdd = () => {
    setEditingMedicine(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (medicine) => {
    setEditingMedicine(medicine);
    setFormOpen(true);
  };

  const handleScheduleMedicine = (medicine) => {
    navigate(`/schedule?medicineIds=${encodeURIComponent(medicine.id)}`, {
      state: { medicineIds: [medicine.id] },
    });
  };

  const handleConfirmArchive = async () => {
    if (!medicineToArchive) return;
    setIsArchiving(true);
    try {
      await archiveMedicine(medicineToArchive.id);
      toast.success(`${medicineToArchive.name} removed from your medicines.`);
      setMedicineToArchive(null);
    } catch {
      toast.error("Unable to remove medicine. Please try again.");
    } finally {
      setIsArchiving(false);
    }
  };

  const summaryCards = [
    {
      label: "Total medicines",
      value: metrics.totalMedicinesCount,
      icon: Pill,
      iconStyle: "bg-teal-50 text-[#0D9488]",
    },
    {
      label: "Active medicines",
      value: metrics.activeMedicinesCount,
      icon: Sparkles,
      iconStyle: "bg-emerald-50 text-[#10B981]",
    },
    {
      label: "Scheduled medicines",
      value: metrics.scheduledMedicinesCount,
      icon: CalendarCheck2,
      iconStyle: "bg-sky-50 text-sky-600",
    },
    {
      label: "Medicines without schedules",
      value: metrics.unscheduledMedicinesCount,
      icon: CalendarX2,
      iconStyle: "bg-amber-50 text-[#F59E0B]",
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <CardSkeleton className="h-56" />
          <CardSkeleton className="h-56" />
          <CardSkeleton className="h-56" />
        </div>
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
      {/* Header Section */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
            My Medicines
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Manage and organize your medications in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Button
            variant="outline"
            size="md"
            leftIcon={<FileScan className="h-4 w-4 text-[#0D9488]" />}
            onClick={() => navigate("/medicines/scan")}
          >
            Scan Medical Bill
          </Button>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={handleOpenAdd}
          >
            Add Medicine
          </Button>
        </div>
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
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.iconStyle}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Controls Bar: Search, Filters, View Switch */}
      <Card padding="p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, generic name, strength, or purpose..."
              aria-label="Search medicines"
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
            {/* Status Filter Pills */}
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
              role="group"
              aria-label="Filter medicines by status"
            >
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={cn(
                    "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
                    statusFilter === tab.id
                      ? "bg-white text-[#0D9488] shadow-soft"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Grid / List View Toggle */}
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
              role="group"
              aria-label="Select layout view"
            >
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all",
                  viewMode === "grid"
                    ? "bg-white text-[#0D9488] shadow-soft"
                    : "text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                <LayoutGrid className="h-4 w-4" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all",
                  viewMode === "list"
                    ? "bg-white text-[#0D9488] shadow-soft"
                    : "text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                <List className="h-4 w-4" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Medicines Collection */}
      {medicines.length === 0 ? (
        <EmptyState
          icon={Pill}
          title="No medicines added yet"
          description="Add your first medication manually or upload a medical bill to organize your prescriptions."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button variant="outline" onClick={() => navigate("/medicines/scan")}>
                Scan Medical Bill
              </Button>
              <Button variant="primary" onClick={handleOpenAdd}>
                Add Medicine
              </Button>
            </div>
          }
        />
      ) : filteredMedicines.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching medicines found"
          description="Try adjusting your search query or switching between Active, Completed, and All filters."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("All");
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div
          className={cn(
            viewMode === "grid"
              ? "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
              : "space-y-3"
          )}
        >
          {filteredMedicines.map((medicine) => (
            <MedicineCard
              key={medicine.id}
              medicine={medicine}
              viewMode={viewMode}
              onViewDetails={(med) => navigate(`/medicines/${med.id}`)}
              onEdit={handleOpenEdit}
              onSchedule={handleScheduleMedicine}
              onArchive={(med) => setMedicineToArchive(med)}
            />
          ))}
        </div>
      )}

      {/* Add / Edit Medicine Modal */}
      <MedicineFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingMedicine(null);
        }}
        initialMedicine={editingMedicine}
        onSave={(payload) =>
          editingMedicine
            ? updateMedicine(editingMedicine.id, payload)
            : addMedicine({ ...payload, source: "Manual Entry" })
        }
        onSaveAndSchedule={(savedMedicine) => {
          navigate(`/schedule?medicineIds=${encodeURIComponent(savedMedicine.id)}`, {
            state: { medicineIds: [savedMedicine.id] },
          });
        }}
      />

      {/* Archive / Remove Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(medicineToArchive)}
        onClose={() => setMedicineToArchive(null)}
        onConfirm={handleConfirmArchive}
        isLoading={isArchiving}
        title="Archive or remove medicine?"
        description={
          medicineToArchive
            ? `Are you sure you want to remove "${medicineToArchive.name}" from your active demonstration collection? This will also remove any preview doses linked to it.`
            : ""
        }
        confirmLabel="Remove Medicine"
      />
    </motion.div>
  );
}
