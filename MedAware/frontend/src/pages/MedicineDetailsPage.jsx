import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  Archive,
  ArrowLeft,
  Calendar,
  CalendarClock,
  Edit3,
  FileText,
  History,
  Link2,
  Pill,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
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
import {
  archiveMedicine,
  deleteMedicine,
  getMedicineById,
  restoreMedicine,
  updateMedicine,
} from "../services/medicineService";
import {
  getDrugSideEffects,
  resolveMedicineCatalog,
  searchDrugs,
  updateMedicineCatalogMapping,
} from "../services/sideEffectService";
import { formatShortDate } from "../utils/dateUtils";

function formatDateLabel(value) {
  if (!value) return "Not specified";
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return formatShortDate(parsed);
}

const STATUS_BADGE = {
  active: { label: "Active", variant: "success" },
  completed: { label: "Completed", variant: "info" },
  archived: { label: "Archived", variant: "neutral" },
};

export default function MedicineDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { refreshMedicineSummary } = useMedication();

  const [medicine, setMedicine] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // 'archive' | 'restore' | 'delete'
  const [isProcessing, setIsProcessing] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  // SIDER 4.1 catalog mapping & documented side effects state
  const [siderEffects, setSiderEffects] = useState([]);
  const [siderTotal, setSiderTotal] = useState(0);
  const [siderDrug, setSiderDrug] = useState(null);
  const [siderPage, setSiderPage] = useState(1);
  const [siderSearch, setSiderSearch] = useState("");
  const [siderLoading, setSiderLoading] = useState(false);
  const [siderError, setSiderError] = useState("");
  const [resolvingCatalog, setResolvingCatalog] = useState(false);
  const [catalogCandidates, setCatalogCandidates] = useState([]);
  const [manualCatalogQuery, setManualCatalogQuery] = useState("");

  useEffect(() => {
    if (!medicine?.catalogDrugId) {
      return undefined;
    }

    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      setSiderLoading(true);
      setSiderError("");
      getDrugSideEffects(medicine.catalogDrugId, {
        search: siderSearch,
        page: siderPage,
        limit: 6,
      })
        .then((res) => {
          if (!active) return;
          setSiderEffects(res.items || []);
          setSiderTotal(res.pagination?.total ?? 0);
          setSiderDrug(res.drug || null);
        })
        .catch((err) => {
          if (!active) return;
          setSiderError(err?.message || "Unable to load SIDER documented side effects.");
        })
        .finally(() => {
          if (active) setSiderLoading(false);
        });
    }, 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [medicine?.catalogDrugId, siderPage, siderSearch]);

  const handleResolveCatalog = async () => {
    if (!medicine?.id || resolvingCatalog) return;
    setResolvingCatalog(true);
    try {
      const result = await resolveMedicineCatalog(medicine.id);
      if (result.status === "matched" && result.matched_drug?.id) {
        const updated = await updateMedicineCatalogMapping(medicine.id, {
          catalogDrugId: result.matched_drug.id,
          mappingStatus: "confirmed",
        });
        setMedicine(updated.medicine);
        setCatalogCandidates([]);
        setSiderPage(1);
        toast.success(`Linked to SIDER 4.1: ${result.matched_drug.drug_name}`);
      } else if (Array.isArray(result.candidates) && result.candidates.length > 0) {
        setCatalogCandidates(result.candidates);
        toast("Multiple catalog candidates found. Please select one below.", {
          icon: "ℹ️",
        });
      } else {
        setCatalogCandidates([]);
        toast("No automatic SIDER match found. Try searching the catalog manually.", {
          icon: "ℹ️",
        });
      }
    } catch (err) {
      toast.error(err?.message || "Unable to resolve medicine in SIDER catalog.");
    } finally {
      setResolvingCatalog(false);
    }
  };

  const handleManualCatalogSearch = async (e) => {
    e.preventDefault();
    const q = manualCatalogQuery.trim();
    if (!q) return;
    setResolvingCatalog(true);
    try {
      const res = await searchDrugs(q, { page: 1, limit: 8 });
      setCatalogCandidates(res.items || []);
      if (!res.items?.length) {
        toast("No matching drugs found in SIDER 4.1 catalog.", { icon: "ℹ️" });
      }
    } catch (err) {
      toast.error(err?.message || "Catalog search failed.");
    } finally {
      setResolvingCatalog(false);
    }
  };

  const handleConfirmCatalogCandidate = async (drugId) => {
    if (!medicine?.id || resolvingCatalog) return;
    setResolvingCatalog(true);
    try {
      const res = await updateMedicineCatalogMapping(medicine.id, {
        catalogDrugId: drugId,
        mappingStatus: "confirmed",
      });
      setMedicine(res.medicine);
      setCatalogCandidates([]);
      setSiderPage(1);
      toast.success("SIDER 4.1 catalog mapping confirmed.");
    } catch (err) {
      toast.error(err?.message || "Failed to update catalog mapping.");
    } finally {
      setResolvingCatalog(false);
    }
  };

  useEffect(() => {
    let active = true;
    getMedicineById(id)
      .then((data) => {
        if (!active) return;
        setLoadError("");
        setMedicine(data);
      })
      .catch((err) => {
        if (!active) return;
        if (err?.status === 404 || err?.status === 400) {
          setMedicine(null);
        } else {
          setLoadError(
            err?.message || "Unable to load medicine details from the API."
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, reloadTick]);

  const handleRetry = () => {
    setIsLoading(true);
    setReloadTick((t) => t + 1);
  };

  usePageTitle(medicine ? medicine.name : "Medicine Details");

  const handleSaveEdit = async (payload) => {
    const updated = await updateMedicine(medicine.id, payload);
    setMedicine(updated);
    refreshMedicineSummary?.();
    return { medicine: updated };
  };

  const handleConfirmLifecycleAction = async () => {
    if (!medicine || !confirmAction || isProcessing) return;
    setIsProcessing(true);
    try {
      if (confirmAction === "archive") {
        const archived = await archiveMedicine(medicine.id);
        setMedicine(archived);
        toast.success(`${medicine.name} archived.`);
      } else if (confirmAction === "restore") {
        const restored = await restoreMedicine(medicine.id);
        setMedicine(restored);
        toast.success(`${medicine.name} restored to active.`);
      } else if (confirmAction === "delete") {
        await deleteMedicine(medicine.id);
        toast.success(`${medicine.name} permanently deleted.`);
        refreshMedicineSummary?.();
        navigate("/medicines", { replace: true });
        return;
      }
      refreshMedicineSummary?.();
      setConfirmAction(null);
    } catch (err) {
      toast.error(err?.message || "Unable to update medicine.");
    } finally {
      setIsProcessing(false);
    }
  };

  if (isLoading) {
    return <PageLoader message="Loading medicine details..." />;
  }

  if (loadError) {
    return (
      <Card className="p-8 space-y-4">
        <div className="flex items-start gap-3 text-[#EF4444]">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Unable to load medicine details
            </h2>
            <p className="text-sm text-[#64748B] mt-1">{loadError}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={handleRetry}
          >
            Retry
          </Button>
          <Link to="/medicines">
            <Button variant="outline" size="sm">
              Back to My Medicines
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  if (!medicine) {
    return (
      <Card className="p-8">
        <EmptyState
          icon={Pill}
          title="Medicine not found"
          description="This medication record does not exist or belongs to another account."
          action={
            <Link to="/medicines">
              <Button variant="primary">Return to My Medicines</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const normalizedStatus = String(medicine.status || "active").toLowerCase();
  const isArchived = normalizedStatus === "archived";
  const badgeCfg = STATUS_BADGE[normalizedStatus] || STATUS_BADGE.active;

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
          {!isArchived && (
            <>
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
                variant="outline"
                size="sm"
                leftIcon={<Archive className="h-4 w-4" />}
                onClick={() => setConfirmAction("archive")}
              >
                Archive
              </Button>
            </>
          )}
          {isArchived && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={() => setConfirmAction("restore")}
            >
              Restore Medicine
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={() => setConfirmAction("delete")}
          >
            Delete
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
                <Badge variant={badgeCfg.variant} dot>
                  {badgeCfg.label}
                </Badge>
                <Badge variant="primary">
                  {medicine.sourceLabel || "Manual Entry"}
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
              Recorded dosage notes and instructions stored in your Supabase profile.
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
                  <Badge variant="warning">Future Backend Phase</Badge>
                </div>
                <CardDescription>
                  Scheduled dose persistence will be connected in Phase 10.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-5 text-sm text-[#64748B]">
              Dose-by-dose adherence logs specific to{" "}
              <span className="font-semibold text-[#0F172A]">{medicine.name}</span>{" "}
              will appear here once scheduling APIs are connected.
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
                  <Activity className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>SIDER 4.1 Documented Side Effects</CardTitle>
                    {medicine.catalogMappingStatus === "confirmed" && medicine.catalogDrugId ? (
                      <Badge variant="success">Verified SIDER Match</Badge>
                    ) : medicine.catalogMappingStatus === "manual_entry" ? (
                      <Badge variant="neutral">Manual Entry</Badge>
                    ) : (
                      <Badge variant="warning">Unmapped</Badge>
                    )}
                  </div>
                  <CardDescription>
                    {siderDrug
                      ? `Linked to ${siderDrug.drug_name} (${siderDrug.stitch_flat_id || "SIDER 4.1"})`
                      : "Link this medicine to the SIDER 4.1 reference catalog to inspect documented side effects and reported frequencies."}
                  </CardDescription>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                isLoading={resolvingCatalog}
                onClick={handleResolveCatalog}
              >
                {medicine.catalogDrugId ? "Re-verify Match" : "Find SIDER Match"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {!medicine.catalogDrugId && (
              <div className="space-y-3 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4">
                <p className="text-xs text-[#64748B]">
                  Search SIDER 4.1 by active ingredient (for example, Metformin or Ibuprofen) to link documented side effects:
                </p>
                <form onSubmit={handleManualCatalogSearch} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={manualCatalogQuery}
                      onChange={(e) => setManualCatalogQuery(e.target.value)}
                      placeholder={`Search SIDER for ${medicine.genericName || medicine.name}...`}
                      className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="secondary" isLoading={resolvingCatalog}>
                    Search
                  </Button>
                </form>
              </div>
            )}

            {catalogCandidates.length > 0 && (
              <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-3 space-y-2">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Select matching SIDER 4.1 catalog entry:
                </p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {catalogCandidates.map((cand) => (
                    <div
                      key={cand.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A] truncate">
                          {cand.drug_name}
                        </p>
                        <p className="text-[11px] font-mono text-[#64748B]">
                          {cand.stitch_flat_id || "SIDER 4.1"}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        leftIcon={<Link2 className="h-3.5 w-3.5" />}
                        onClick={() => handleConfirmCatalogCandidate(cand.id)}
                      >
                        Confirm
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {medicine.catalogDrugId && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={siderSearch}
                      onChange={(e) => {
                        setSiderSearch(e.target.value);
                        setSiderPage(1);
                      }}
                      placeholder="Filter documented side effects..."
                      className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                    />
                  </div>
                  <span className="text-xs text-[#64748B]">
                    {siderTotal} documented PT concepts
                  </span>
                </div>

                {siderLoading ? (
                  <p className="py-4 text-center text-xs text-[#64748B]">
                    Loading SIDER 4.1 side effects...
                  </p>
                ) : siderError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#EF4444]">
                    {siderError}
                  </div>
                ) : siderEffects.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#64748B]">
                    No documented side effects matched your filter.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {siderEffects.map((item) => {
                      const freqs = Array.isArray(item.frequencies) ? item.frequencies : [];
                      const primaryFreq = freqs[0] || null;
                      return (
                        <div
                          key={item.side_effect_id || item.side_effect_name}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F172A]">
                              {item.side_effect_name}
                            </p>
                            {item.meddra_umls_id && (
                              <p className="text-[11px] text-[#64748B]">
                                MedDRA UMLS: {item.meddra_umls_id} · Source: SIDER 4.1
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {primaryFreq ? (
                              <Badge variant="info">
                                {primaryFreq.frequency_category || "Reported"}
                                {primaryFreq.frequency_display
                                  ? ` (${primaryFreq.frequency_display})`
                                  : ""}
                              </Badge>
                            ) : (
                              <Badge variant="neutral">Frequency not reported</Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {siderTotal > 6 && (
                  <div className="flex items-center justify-between text-xs text-[#64748B]">
                    <span>
                      Page {siderPage} of {Math.max(1, Math.ceil(siderTotal / 6))}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={siderPage <= 1}
                        onClick={() => setSiderPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={siderPage >= Math.ceil(siderTotal / 6)}
                        onClick={() => setSiderPage((p) => p + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <p className="text-xs text-[#64748B]">
                SIDER 4.1 reference data is for educational awareness only and does not confirm that a medication caused a symptom. Always consult a healthcare professional before adjusting or stopping any medicine.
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
        onSave={handleSaveEdit}
      />

      {/* Confirm Archive / Restore / Delete */}
      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmLifecycleAction}
        isLoading={isProcessing}
        title={
          confirmAction === "archive"
            ? "Archive medicine?"
            : confirmAction === "restore"
              ? "Restore medicine?"
              : "Permanently delete medicine?"
        }
        description={
          confirmAction === "archive"
            ? `Archive "${medicine.name}"? Historical records remain preserved.`
            : confirmAction === "restore"
              ? `Restore "${medicine.name}" to active status?`
              : `Permanently delete "${medicine.name}"? This is only permitted when no historical records reference it.`
        }
        confirmLabel={
          confirmAction === "archive"
            ? "Archive Medicine"
            : confirmAction === "restore"
              ? "Restore Medicine"
              : "Delete Permanently"
        }
      />
    </motion.div>
  );
}
