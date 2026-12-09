import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  Activity,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FileBarChart2,
  ListTree,
  MessageSquare,
  Plus,
  Search,
  Stethoscope,
  Table2,
} from "lucide-react";
import { EditSymptomModal } from "../components/symptoms/EditSymptomModal";
import { SiderSideEffectCheckCard } from "../components/symptoms/SiderSideEffectCheckCard";
import { SymptomDetailsModal } from "../components/symptoms/SymptomDetailsModal";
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
import { addDaysIso, formatIsoShortDate } from "../utils/dateUtils";

const SEVERITY_BADGE = {
  Mild: "info",
  Moderate: "warning",
  Severe: "error",
  "Not specified": "neutral",
};

export default function SymptomHistoryPage() {
  usePageTitle("Symptom History");
  const navigate = useNavigate();
  const {
    medicines,
    symptomReports,
    todayIso,
    isLoading,
    updateSymptomRecord,
    removeSymptomRecord,
    markSymptomOngoing,
    markSymptomResolved,
  } = useMedication();

  const [fromDate, setFromDate] = useState(() => addDaysIso(todayIso, -30));
  const [toDate, setToDate] = useState(() => todayIso);
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [medicineFilter, setMedicineFilter] = useState("all");
  const [resolutionFilter, setResolutionFilter] = useState("all");
  const [confirmationFilter, setConfirmationFilter] = useState("all");
  const [viewMode, setViewMode] = useState("timeline"); // timeline | table

  const [detailsTarget, setDetailsTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [removeTarget, setRemoveTarget] = useState(null);

  // Include both current medicines and any preserved historical associations in filter options
  const medicineOptions = useMemo(() => {
    const map = new Map();
    medicines.forEach((m) => map.set(m.id, `${m.name}${m.strength ? ` (${m.strength})` : ""}`));
    symptomReports.forEach((s) => {
      (s.associations || []).forEach((a) => {
        if (a.medicineId && !map.has(a.medicineId)) {
          map.set(a.medicineId, `${a.medicineName} (Archived)`);
        }
      });
    });
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [medicines, symptomReports]);

  const filteredSymptoms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return symptomReports.filter((rec) => {
      if (fromDate && rec.reportedDate < fromDate) return false;
      if (toDate && rec.reportedDate > toDate) return false;
      if (severityFilter !== "all" && rec.severity !== severityFilter) {
        return false;
      }
      if (
        resolutionFilter !== "all" &&
        rec.resolutionStatus !== resolutionFilter
      ) {
        return false;
      }
      if (
        confirmationFilter !== "all" &&
        rec.confirmationStatus !== confirmationFilter
      ) {
        return false;
      }
      if (
        medicineFilter !== "all" &&
        !(rec.associatedMedicineIds || []).includes(medicineFilter)
      ) {
        return false;
      }
      if (q) {
        const match =
          rec.symptomName.toLowerCase().includes(q) ||
          (rec.originalDescription || "").toLowerCase().includes(q) ||
          (rec.notes || "").toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    symptomReports,
    fromDate,
    toDate,
    severityFilter,
    resolutionFilter,
    confirmationFilter,
    medicineFilter,
    searchQuery,
  ]);

  const groupedByDate = useMemo(() => {
    const groups = {};
    filteredSymptoms.forEach((rec) => {
      const dateKey = rec.reportedDate || todayIso;
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(rec);
    });
    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredSymptoms, todayIso]);

  const summaryStats = useMemo(() => {
    const currentMonthPrefix = todayIso.slice(0, 7);
    const total = symptomReports.length;
    const thisMonth = symptomReports.filter((s) =>
      (s.reportedDate || "").startsWith(currentMonthPrefix)
    ).length;
    const ongoing = symptomReports.filter(
      (s) => s.resolutionStatus === "ongoing"
    ).length;
    const resolved = symptomReports.filter(
      (s) => s.resolutionStatus === "resolved"
    ).length;

    return { total, thisMonth, ongoing, resolved };
  }, [symptomReports, todayIso]);

  const handleToggleResolution = (symptom) => {
    if (symptom.resolutionStatus === "resolved") {
      markSymptomOngoing(symptom.id);
      toast.success(`${symptom.symptomName} marked as ongoing.`);
      setDetailsTarget((prev) =>
        prev?.id === symptom.id ? { ...prev, resolutionStatus: "ongoing", resolvedAt: null } : prev
      );
    } else {
      markSymptomResolved(symptom.id);
      toast.success(`${symptom.symptomName} marked as resolved.`);
      setDetailsTarget((prev) =>
        prev?.id === symptom.id
          ? { ...prev, resolutionStatus: "resolved", resolvedAt: new Date().toISOString() }
          : prev
      );
    }
  };

  const handleConfirmRemove = () => {
    if (!removeTarget) return;
    removeSymptomRecord(removeTarget.id);
    setSelectedIds((prev) => prev.filter((item) => item !== removeTarget.id));
    toast.success(`Removed "${removeTarget.symptomName}" from symptom history.`);
    setRemoveTarget(null);
  };

  const toggleSelectSymptom = (symptomId) => {
    setSelectedIds((prev) =>
      prev.includes(symptomId)
        ? prev.filter((id) => id !== symptomId)
        : [...prev, symptomId]
    );
  };

  const handlePrepareConsultation = () => {
    navigate("/doctors", {
      state: { symptomIds: selectedIds },
    });
  };

  const resetFilters = () => {
    setFromDate(addDaysIso(todayIso, -30));
    setToDate(todayIso);
    setSearchQuery("");
    setSeverityFilter("all");
    setMedicineFilter("all");
    setResolutionFilter("all");
    setConfirmationFilter("all");
  };

  const summaryCards = [
    {
      label: "Total reported symptom episodes",
      value: summaryStats.total,
      icon: Activity,
      iconClass: "bg-teal-50 text-[#0D9488]",
    },
    {
      label: "Symptoms reported this month",
      value: summaryStats.thisMonth,
      icon: Calendar,
      iconClass: "bg-sky-50 text-sky-600",
    },
    {
      label: "Ongoing symptoms",
      value: summaryStats.ongoing,
      icon: Clock,
      iconClass: "bg-amber-50 text-[#F59E0B]",
    },
    {
      label: "Resolved symptoms",
      value: summaryStats.resolved,
      icon: CheckCircle2,
      iconClass: "bg-emerald-50 text-[#10B981]",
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
        <CardSkeleton className="h-72" />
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
            Symptom History
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Understand your reported symptoms and review possible medication associations over time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            leftIcon={<FileBarChart2 className="h-4 w-4" />}
            onClick={() => navigate("/reports")}
          >
            Generate Health Report
          </Button>
          <Button
            variant="outline"
            size="md"
            leftIcon={<Stethoscope className="h-4 w-4" />}
            onClick={() =>
              navigate("/doctors", {
                state: selectedIds.length > 0 ? { symptomIds: selectedIds } : undefined,
              })
            }
          >
            Find a Healthcare Professional
          </Button>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => navigate("/assistant")}
          >
            Report New Symptom
          </Button>
        </div>
      </section>

      <SiderSideEffectCheckCard />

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

      {/* Filters & View Switcher */}
      <Card padding="p-4" className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12 items-end">
          <div className="xl:col-span-3">
            <label
              htmlFor="sym-search"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Symptom name or notes
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
              <input
                id="sym-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search symptom..."
                className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] pl-9 pr-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
              />
            </div>
          </div>

          <div className="xl:col-span-2">
            <label
              htmlFor="sym-from"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              From date
            </label>
            <input
              id="sym-from"
              type="date"
              value={fromDate}
              max={toDate || todayIso}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none"
            />
          </div>

          <div className="xl:col-span-2">
            <label
              htmlFor="sym-to"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              To date
            </label>
            <input
              id="sym-to"
              type="date"
              value={toDate}
              min={fromDate}
              max={todayIso}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none"
            />
          </div>

          <div className="xl:col-span-2">
            <label
              htmlFor="sym-severity-filter"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Severity
            </label>
            <select
              id="sym-severity-filter"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none"
            >
              <option value="all">All Severities</option>
              <option value="Mild">Mild</option>
              <option value="Moderate">Moderate</option>
              <option value="Severe">Severe</option>
              <option value="Not specified">Not specified</option>
            </select>
          </div>

          <div className="xl:col-span-3">
            <label
              htmlFor="sym-med-filter"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Associated medicine
            </label>
            <select
              id="sym-med-filter"
              value={medicineFilter}
              onChange={(e) => setMedicineFilter(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none"
            >
              <option value="all">All Medicines</option>
              {medicineOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
              role="group"
              aria-label="Filter by ongoing or resolved"
            >
              {[
                { id: "all", label: "All" },
                { id: "ongoing", label: "Ongoing" },
                { id: "resolved", label: "Resolved" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setResolutionFilter(tab.id)}
                  className={cn(
                    "rounded-lg px-3 py-1 text-xs font-semibold transition-all",
                    resolutionFilter === tab.id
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
              aria-label="Filter by confirmed or draft"
            >
              {[
                { id: "all", label: "All Status" },
                { id: "confirmed", label: "Confirmed" },
                { id: "draft", label: "Draft" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setConfirmationFilter(tab.id)}
                  className={cn(
                    "rounded-lg px-3 py-1 text-xs font-semibold transition-all",
                    confirmationFilter === tab.id
                      ? "bg-white text-[#0D9488] shadow-soft"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div
            className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
            role="group"
            aria-label="Select symptom view mode"
          >
            <button
              type="button"
              onClick={() => setViewMode("timeline")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                viewMode === "timeline"
                  ? "bg-white text-[#0D9488] shadow-soft"
                  : "text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              <ListTree className="h-4 w-4" />
              Timeline View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                viewMode === "table"
                  ? "bg-white text-[#0D9488] shadow-soft"
                  : "text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              <Table2 className="h-4 w-4" />
              Table View
            </button>
          </div>
        </div>
      </Card>

      {/* Consultation Selection Banner */}
      {selectedIds.length > 0 && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0F172A]">
              {selectedIds.length} symptom{selectedIds.length === 1 ? "" : "s"} selected for consultation
            </p>
            <p className="text-xs text-[#64748B]">
              Pre-attach these selected episodes when starting a demonstration consultation request.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds([])}
            >
              Clear Selection
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<FileBarChart2 className="h-3.5 w-3.5" />}
              onClick={() => navigate("/reports")}
            >
              Generate Health Report
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Stethoscope className="h-3.5 w-3.5" />}
              onClick={handlePrepareConsultation}
            >
              Prepare for Consultation
            </Button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {symptomReports.length === 0 ? (
        <EmptyState
          icon={Bot}
          title="No symptom episodes recorded yet"
          description="Describe how you are feeling in the AI Health Assistant to create structured symptom records."
          action={
            <Button variant="primary" onClick={() => navigate("/assistant")}>
              Report New Symptom
            </Button>
          }
        />
      ) : filteredSymptoms.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching symptom records"
          description="Try widening your date range or clearing active filters."
          action={
            <Button variant="outline" onClick={resetFilters}>
              Reset Filters
            </Button>
          }
        />
      ) : viewMode === "timeline" ? (
        <div className="space-y-6">
          {groupedByDate.map(([dateIso, items]) => (
            <div key={dateIso} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0D9488]" />
                <h3 className="text-sm font-bold text-[#0F172A]">
                  {dateIso === todayIso ? `Today (${formatIsoShortDate(dateIso)})` : formatIsoShortDate(dateIso)}
                </h3>
                <span className="text-xs text-[#64748B]">
                  • {items.length} episode(s)
                </span>
              </div>

              <div className="space-y-3 pl-3 border-l-2 border-teal-100">
                {items.map((rec) => {
                  const isResolved = rec.resolutionStatus === "resolved";
                  const isSelected = selectedIds.includes(rec.id);
                  return (
                    <Card
                      key={rec.id}
                      hoverable
                      padding="p-5"
                      className={isSelected ? "border-[#0D9488] ring-2 ring-teal-100" : ""}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectSymptom(rec.id)}
                                aria-label={`Select ${rec.symptomName} for consultation`}
                                className="h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                              />
                            </label>
                            <h4 className="text-base font-bold text-[#0F172A]">
                              {rec.symptomName}
                            </h4>
                            <Badge variant={SEVERITY_BADGE[rec.severity] || "neutral"}>
                              {rec.severity || "Not specified"}
                            </Badge>
                            <Badge variant={isResolved ? "success" : "warning"} dot>
                              {isResolved ? "Resolved" : "Ongoing"}
                            </Badge>
                            <Badge
                              variant={
                                rec.confirmationStatus === "confirmed"
                                  ? "primary"
                                  : "neutral"
                              }
                            >
                              {rec.confirmationStatus === "confirmed"
                                ? "Confirmed"
                                : "Draft"}
                            </Badge>
                          </div>

                          <p className="text-sm text-[#64748B]">
                            {rec.aiSummary || rec.originalDescription}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                            <span>Reported: {rec.reportedLabel}</span>
                            {rec.duration && (
                              <span>Duration: {rec.duration}</span>
                            )}
                            {rec.onset && <span>Onset: {rec.onset}</span>}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                            <span className="font-semibold text-[#0F172A]">
                              Possible medication associations:
                            </span>
                            {rec.associations && rec.associations.length > 0 ? (
                              rec.associations.map((a) => (
                                <Badge key={a.medicineId || a.medicineName} variant="primary">
                                  {a.medicineName}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-[#64748B]">
                                None matched in demo dataset
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() => setDetailsTarget(rec)}
                          >
                            View Details
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                            onClick={() => setEditTarget(rec)}
                          >
                            Edit
                          </Button>
                          {rec.conversationId && (
                            <Button
                              variant="subtle"
                              size="sm"
                              leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
                              onClick={() =>
                                navigate(
                                  `/assistant?conversationId=${encodeURIComponent(
                                    rec.conversationId
                                  )}`,
                                  { state: { conversationId: rec.conversationId } }
                                )
                              }
                            >
                              View Original Conversation
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Card padding="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="px-4 py-3.5 w-10">Select</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Symptom</th>
                  <th className="px-4 py-3.5">Severity</th>
                  <th className="px-4 py-3.5">Duration</th>
                  <th className="px-4 py-3.5">Associated Medicines</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredSymptoms.map((rec) => {
                  const isResolved = rec.resolutionStatus === "resolved";
                  const isSelected = selectedIds.includes(rec.id);
                  return (
                    <tr
                      key={rec.id}
                      className={cn(
                        "hover:bg-slate-50/70 transition-colors",
                        isSelected && "bg-teal-50/40"
                      )}
                    >
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectSymptom(rec.id)}
                          aria-label={`Select ${rec.symptomName} for consultation`}
                          className="h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                        />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[#0F172A]">
                        {formatIsoShortDate(rec.reportedDate)}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#0F172A]">
                          {rec.symptomName}
                        </p>
                        <p className="text-xs text-[#64748B] truncate max-w-xs">
                          {rec.aiSummary}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Badge variant={SEVERITY_BADGE[rec.severity] || "neutral"}>
                          {rec.severity || "Not specified"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[#64748B]">
                        {rec.duration || "Not specified"}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {rec.associations && rec.associations.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {rec.associations.map((a) => (
                              <Badge key={a.medicineId || a.medicineName} variant="primary">
                                {a.medicineName}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[#64748B]">None matched</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Badge variant={isResolved ? "success" : "warning"} dot>
                          {isResolved ? "Resolved" : "Ongoing"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right space-x-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailsTarget(rec)}
                        >
                          Details
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditTarget(rec)}
                        >
                          Edit
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modals */}
      <SymptomDetailsModal
        symptom={detailsTarget}
        isOpen={Boolean(detailsTarget)}
        onClose={() => setDetailsTarget(null)}
        onToggleResolution={handleToggleResolution}
        onOpenEdit={(item) => setEditTarget(item)}
      />

      <EditSymptomModal
        symptom={editTarget}
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        onSave={updateSymptomRecord}
        onRemove={(item) => setRemoveTarget(item)}
      />

      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleConfirmRemove}
        title="Remove symptom record?"
        description={
          removeTarget
            ? `Are you sure you want to remove "${removeTarget.symptomName}" from your symptom history?`
            : ""
        }
        confirmLabel="Remove Symptom"
      />
    </motion.div>
  );
}
