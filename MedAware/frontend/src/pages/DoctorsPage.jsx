import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LayoutGrid,
  List,
  MapPin,
  RotateCcw,
  Search,
  ShieldAlert,
  Stethoscope,
} from "lucide-react";
import { ConsultationRequestModal } from "../components/doctors/ConsultationRequestModal";
import { DoctorCard } from "../components/doctors/DoctorCard";
import { NearbyDiscoveryPanel } from "../components/doctors/NearbyDiscoveryPanel";
import { Badge, Button, Card, CardSkeleton, EmptyState } from "../components/ui";
import {
  CONSULTATION_TYPES,
  DOCTOR_SPECIALIZATIONS,
} from "../data/mockDoctors";
import { usePageTitle } from "../hooks/usePageTitle";
import { getDoctors } from "../services/doctorService";
import { cn } from "../utils/cn";

export default function DoctorsPage() {
  usePageTitle("Find a Healthcare Professional");
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const initialSymptomIds = Array.isArray(location.state?.symptomIds)
    ? location.state.symptomIds
    : [];

  const [query, setQuery] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const [specialization, setSpecialization] = useState(
    () => searchParams.get("specialization") || "all"
  );
  const [consultationType, setConsultationType] = useState("all");
  const [viewMode, setViewMode] = useState("grid");
  const [nearbyOpen, setNearbyOpen] = useState(
    () => searchParams.get("nearby") === "1"
  );
  const [consultDoctorTarget, setConsultDoctorTarget] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadDoctors() {
      setIsLoading(true);
      try {
        const list = await getDoctors({
          query,
          cityQuery,
          specialization,
          consultationType,
        });
        if (active) setDoctors(list);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadDoctors();
    return () => {
      active = false;
    };
  }, [query, cityQuery, specialization, consultationType]);

  const handleClearFilters = () => {
    setQuery("");
    setCityQuery("");
    setSpecialization("all");
    setConsultationType("all");
  };

  const hasActiveFilters =
    Boolean(query.trim()) ||
    Boolean(cityQuery.trim()) ||
    specialization !== "all" ||
    consultationType !== "all";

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
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge variant="warning" dot>
              Fictional Demo Profiles Only
            </Badge>
          </div>
          <h2 className="text-2xl font-extrabold text-[#0F172A] tracking-tight">
            Find a Healthcare Professional
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Connect with healthcare professionals and prepare for informed consultations.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          leftIcon={<MapPin className="h-4 w-4" />}
          onClick={() => setNearbyOpen((p) => !p)}
        >
          {nearbyOpen ? "Hide Nearby Discovery" : "Find Nearby Doctors"}
        </Button>
      </section>

      <NearbyDiscoveryPanel
        isOpen={nearbyOpen}
        onClose={() => setNearbyOpen(false)}
        initialSpecialization={specialization}
      />

      {/* Demo Transparency Notice */}
      <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 px-4 py-3 flex items-start gap-2.5 text-xs text-[#64748B]">
        <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <span>
          All doctor profiles listed below are{" "}
          <strong className="text-[#0F172A]">fictional demonstration profiles</strong>{" "}
          for consultation preparation. No real verified credentials, live availability, or real clinic bookings are represented here.
        </span>
      </div>

      {/* Search & Filter Bar */}
      <Card padding="p-4" className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12 items-end">
          <div className="xl:col-span-4">
            <label
              htmlFor="doc-search-query"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Doctor name or specialization
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
              <input
                id="doc-search-query"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search doctor, specialization, clinic..."
                className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] pl-9 pr-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
              />
            </div>
          </div>

          <div className="xl:col-span-3">
            <label
              htmlFor="doc-city-query"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              City or locality
            </label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
              <input
                id="doc-city-query"
                type="search"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="e.g., Mumbai, Chembur..."
                className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] pl-9 pr-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100"
              />
            </div>
          </div>

          <div className="xl:col-span-3">
            <label
              htmlFor="doc-spec-select"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Specialization
            </label>
            <select
              id="doc-spec-select"
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none"
            >
              <option value="all">All Specializations</option>
              {DOCTOR_SPECIALIZATIONS.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-2">
            <label
              htmlFor="doc-type-select"
              className="block text-xs font-medium text-[#64748B] mb-1"
            >
              Consultation type
            </label>
            <select
              id="doc-type-select"
              value={consultationType}
              onChange={(e) => setConsultationType(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0D9488] focus:outline-none"
            >
              <option value="all">All Types</option>
              {CONSULTATION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Specialization Quick Chips & View Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSpecialization("all")}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-all",
                specialization === "all"
                  ? "border-[#0D9488] bg-[#0D9488] text-white"
                  : "border-slate-200 bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              All
            </button>
            {DOCTOR_SPECIALIZATIONS.map((spec) => (
              <button
                key={spec}
                type="button"
                onClick={() => setSpecialization(spec)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition-all",
                  specialization === spec
                    ? "border-[#0D9488] bg-teal-50 text-[#0D9488]"
                    : "border-slate-200 bg-white text-[#64748B] hover:border-teal-200"
                )}
              >
                {spec}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end lg:self-auto">
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={handleClearFilters}
              >
                Clear Filters
              </Button>
            )}

            <div
              className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
              role="group"
              aria-label="Doctor layout view"
            >
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all",
                  viewMode === "grid"
                    ? "bg-white text-[#0D9488] shadow-soft"
                    : "text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                <LayoutGrid className="h-4 w-4" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all",
                  viewMode === "list"
                    ? "bg-white text-[#0D9488] shadow-soft"
                    : "text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                <List className="h-4 w-4" />
                List
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Results */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <CardSkeleton className="h-60" />
          <CardSkeleton className="h-60" />
          <CardSkeleton className="h-60" />
        </div>
      ) : doctors.length === 0 ? (
        <EmptyState
          icon={Stethoscope}
          title="No matching demo doctor profiles found"
          description="Try clearing your filters or searching a different city, locality, or specialization."
          action={
            <Button variant="outline" onClick={handleClearFilters}>
              Clear Filters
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
          {doctors.map((doctor) => (
            <DoctorCard
              key={doctor.id}
              doctor={doctor}
              viewMode={viewMode}
              onViewProfile={(doc) => navigate(`/doctors/${doc.id}`)}
              onRequestConsultation={(doc) => setConsultDoctorTarget(doc)}
            />
          ))}
        </div>
      )}

      <ConsultationRequestModal
        isOpen={Boolean(consultDoctorTarget)}
        onClose={() => setConsultDoctorTarget(null)}
        doctor={consultDoctorTarget}
        initialSymptomIds={initialSymptomIds}
      />
    </motion.div>
  );
}
