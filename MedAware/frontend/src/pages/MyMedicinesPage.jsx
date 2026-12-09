import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Archive,
  ChevronLeft,
  ChevronRight,
  FileScan,
  LayoutGrid,
  List,
  Pill,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { MedicalDocumentsSection } from "../components/medicines/MedicalDocumentsSection";
import { MedicineCard } from "../components/medicines/MedicineCard";
import { MedicineFormModal } from "../components/medicines/MedicineFormModal";
import { MEDICINE_FORMS } from "../data/mockData";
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
import {
  archiveMedicine,
  createMedicine,
  deleteMedicine,
  getMedicineSummary,
  getMedicines,
  restoreMedicine,
  updateMedicine,
} from "../services/medicineService";
import { cn } from "../utils/cn";

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "archived", label: "Archived" },
];

const PAGE_SIZE = 12;

export default function MyMedicinesPage() {
  usePageTitle("My Medicines");
  const navigate = useNavigate();
  const { refreshMedicineSummary } = useMedication();

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    totalMedicines: 0,
    activeMedicines: 0,
    archivedMedicines: 0,
    manualMedicines: 0,
    ocrConfirmedMedicines: 0,
  });
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [formFilter, setFormFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [viewMode, setViewMode] = useState("grid");

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState(null);

  const [confirmAction, setConfirmAction] = useState(null); // { type: 'archive' | 'restore' | 'delete', medicine }
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Debounce search input cleanly
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    Promise.all([
      getMedicines({
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        status: statusFilter,
        medicineForm: formFilter,
        source: sourceFilter,
        sortBy,
        sortOrder,
      }),
      getMedicineSummary(),
    ])
      .then(([listResult, summaryResult]) => {
        if (!active) return;
        setLoadError("");
        setItems(listResult.items);
        setTotal(listResult.total);
        setTotalPages(listResult.totalPages);
        setSummary(summaryResult);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err?.message || "Unable to load medicines from the backend API."
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    page,
    debouncedSearch,
    statusFilter,
    formFilter,
    sourceFilter,
    sortBy,
    sortOrder,
    reloadTick,
  ]);

  const refreshAll = () => {
    setIsLoading(true);
    setReloadTick((t) => t + 1);
    refreshMedicineSummary?.();
  };

  const handleOpenAdd = () => {
    setEditingMedicine(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (medicine) => {
    setEditingMedicine(medicine);
    setFormOpen(true);
  };

  const handleSaveMedicine = async (payload) => {
    if (editingMedicine) {
      const updated = await updateMedicine(editingMedicine.id, payload);
      refreshAll();
      return { medicine: updated };
    }
    const created = await createMedicine(payload);
    refreshAll();
    return created;
  };

  const handleConfirmLifecycleAction = async () => {
    if (!confirmAction || isActionLoading) return;
    const { type, medicine } = confirmAction;
    setIsActionLoading(true);
    try {
      if (type === "archive") {
        await archiveMedicine(medicine.id);
        toast.success(`${medicine.name} archived.`);
      } else if (type === "restore") {
        await restoreMedicine(medicine.id);
        toast.success(`${medicine.name} restored to active.`);
      } else if (type === "delete") {
        await deleteMedicine(medicine.id);
        toast.success(`${medicine.name} permanently deleted.`);
      }
      setConfirmAction(null);
      refreshAll();
    } catch (err) {
      if (err?.status === 409 && type === "delete") {
        toast.error(
          err?.message ||
            "Medicine is referenced by historical records. Please archive it instead."
        );
      } else {
        toast.error(err?.message || "Unable to complete operation.");
      }
    } finally {
      setIsActionLoading(false);
    }
  };

  const summaryCards = [
    {
      label: "Total medicines",
      value: summary.totalMedicines,
      icon: Pill,
      iconStyle: "bg-teal-50 text-[#0D9488]",
    },
    {
      label: "Active medicines",
      value: summary.activeMedicines,
      icon: Sparkles,
      iconStyle: "bg-emerald-50 text-[#10B981]",
    },
    {
      label: "Archived medicines",
      value: summary.archivedMedicines,
      icon: Archive,
      iconStyle: "bg-slate-100 text-[#64748B]",
    },
    {
      label: "Manual / OCR entries",
      value: `${summary.manualMedicines} / ${summary.ocrConfirmedMedicines}`,
      icon: FileScan,
      iconStyle: "bg-sky-50 text-sky-600",
    },
  ];

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    statusFilter !== "all" ||
    formFilter !== "all" ||
    sourceFilter !== "all";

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
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
              My Medicines
            </h2>
            <Badge variant="success">Live Supabase Sync</Badge>
          </div>
          <p className="mt-1 text-sm text-[#64748B]">
            Manage and organize your authenticated medication records in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Button
            variant="outline"
            size="md"
            leftIcon={<FileScan className="h-4 w-4 text-[#0D9488]" />}
            onClick={() => navigate("/medicines/scan")}
          >
            Scan Bill (Grok Demo)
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
      <Card padding="p-4" className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by medicine or generic name..."
              aria-label="Search medicines"
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
              role="group"
              aria-label="Filter medicines by status"
            >
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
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

        {/* Secondary Filter & Sort Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-100">
          <select
            aria-label="Filter by medicine form"
            value={formFilter}
            onChange={(e) => {
              setFormFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-medium text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none"
          >
            <option value="all">All Forms</option>
            {MEDICINE_FORMS.map((formOpt) => (
              <option key={formOpt} value={formOpt}>
                {formOpt}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-medium text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none"
          >
            <option value="all">All Sources</option>
            <option value="manual">Manual Entry</option>
            <option value="ocr_confirmed">OCR Confirmed</option>
          </select>

          <select
            aria-label="Sort medicines"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [by, order] = e.target.value.split(":");
              setSortBy(by);
              setSortOrder(order);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-medium text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none"
          >
            <option value="created_at:desc">Newest Added</option>
            <option value="created_at:asc">Oldest Added</option>
            <option value="medicine_name:asc">Name (A–Z)</option>
            <option value="medicine_name:desc">Name (Z–A)</option>
            <option value="updated_at:desc">Recently Updated</option>
          </select>
        </div>
      </Card>

      {/* Error State with Retry */}
      {loadError && (
        <Card className="border-red-200 bg-red-50/70 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-[#EF4444]">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Unable to load your medicines</p>
                <p className="text-xs text-red-700 mt-0.5">{loadError}</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={refreshAll}
            >
              Retry
            </Button>
          </div>
        </Card>
      )}

      {/* Medicines Collection */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <CardSkeleton className="h-56" />
          <CardSkeleton className="h-56" />
          <CardSkeleton className="h-56" />
        </div>
      ) : items.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            icon={Search}
            title="No matching medicines found"
            description="Try adjusting your search query or clearing active filters."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedSearch("");
                  setStatusFilter("all");
                  setFormFilter("all");
                  setSourceFilter("all");
                  setPage(1);
                }}
              >
                Reset Filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Pill}
            title="No medicines added yet"
            description="Add your first medication manually to store it securely in your personal Supabase account."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button variant="outline" onClick={() => navigate("/medicines/scan")}>
                  Scan Bill (Grok Demo)
                </Button>
                <Button variant="primary" onClick={handleOpenAdd}>
                  Add Medicine
                </Button>
              </div>
            }
          />
        )
      ) : (
        <>
          <div
            className={cn(
              viewMode === "grid"
                ? "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
                : "space-y-3"
            )}
          >
            {items.map((medicine) => (
              <MedicineCard
                key={medicine.id}
                medicine={medicine}
                viewMode={viewMode}
                onViewDetails={(med) => navigate(`/medicines/${med.id}`)}
                onEdit={handleOpenEdit}
                onSchedule={(med) =>
                  navigate(`/schedule?medicineIds=${encodeURIComponent(med.id)}`, {
                    state: { medicineIds: [med.id] },
                  })
                }
                onArchive={(med) =>
                  setConfirmAction({ type: "archive", medicine: med })
                }
                onRestore={(med) =>
                  setConfirmAction({ type: "restore", medicine: med })
                }
                onDelete={(med) =>
                  setConfirmAction({ type: "delete", medicine: med })
                }
              />
            ))}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 shadow-soft">
              <p className="text-xs text-[#64748B]">
                Showing page <span className="font-semibold text-[#0F172A]">{page}</span> of{" "}
                <span className="font-semibold text-[#0F172A]">{totalPages}</span> ({total} total)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  leftIcon={<ChevronLeft className="h-4 w-4" />}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  rightIcon={<ChevronRight className="h-4 w-4" />}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Medical Documents & OCR History */}
      <MedicalDocumentsSection />

      {/* Add / Edit Medicine Modal */}
      <MedicineFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingMedicine(null);
        }}
        initialMedicine={editingMedicine}
        onSave={handleSaveMedicine}
        onSaveAndSchedule={(savedMedicine) => {
          navigate(`/schedule?medicineIds=${encodeURIComponent(savedMedicine.id)}`, {
            state: { medicineIds: [savedMedicine.id] },
          });
        }}
      />

      {/* Archive / Restore / Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmLifecycleAction}
        isLoading={isActionLoading}
        title={
          confirmAction?.type === "archive"
            ? "Archive medicine?"
            : confirmAction?.type === "restore"
              ? "Restore medicine?"
              : "Permanently delete medicine?"
        }
        description={
          confirmAction?.type === "archive"
            ? `Archive "${confirmAction.medicine.name}"? Historical dose logs, symptom records, and reports remain preserved.`
            : confirmAction?.type === "restore"
              ? `Restore "${confirmAction.medicine.name}" to active status? Past schedules will not restart automatically.`
              : confirmAction?.medicine
                ? `Permanently delete "${confirmAction.medicine.name}"? This cannot be undone and is only allowed when no protected historical records reference it.`
                : ""
        }
        confirmLabel={
          confirmAction?.type === "archive"
            ? "Archive Medicine"
            : confirmAction?.type === "restore"
              ? "Restore Medicine"
              : "Delete Permanently"
        }
      />
    </motion.div>
  );
}
