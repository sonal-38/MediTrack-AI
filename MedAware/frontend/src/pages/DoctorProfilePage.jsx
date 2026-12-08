import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Building2,
  CalendarPlus,
  ExternalLink,
  FileText,
  GraduationCap,
  Languages,
  MapPin,
  Phone,
  ShieldAlert,
  Stethoscope,
  Video,
} from "lucide-react";
import { ConsultationRequestModal } from "../components/doctors/ConsultationRequestModal";
import { DoctorReportConfigModal } from "../components/reports/DoctorReportConfigModal";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  PageLoader,
} from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { getDateRangeBounds } from "../services/analyticsService";
import { getDoctorById } from "../services/doctorService";

const TYPE_ICON = {
  "In-person": Building2,
  Video: Video,
  Phone: Phone,
};

export default function DoctorProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { todayIso, generateDoctorReport } = useMedication();

  const [doctor, setDoctor] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [consultOpen, setConsultOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setIsLoading(true);
      try {
        const found = await getDoctorById(id);
        if (active) setDoctor(found);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  usePageTitle(doctor ? doctor.name : "Doctor Profile");

  if (isLoading) {
    return <PageLoader message="Loading doctor profile..." />;
  }

  if (!doctor) {
    return (
      <Card className="p-8">
        <EmptyState
          icon={Stethoscope}
          title="Doctor profile not found"
          description="This demonstration profile may not exist or the link is no longer valid."
          action={
            <Link to="/doctors">
              <Button variant="primary">Back to Doctors</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const mapsQuery = encodeURIComponent(
    `${doctor.specialization} near ${doctor.location}`
  );
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;
  const defaultRange = getDateRangeBounds("this_month", todayIso);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/doctors"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#64748B] hover:text-[#0D9488] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Doctors
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<FileText className="h-4 w-4" />}
            onClick={() => setReportModalOpen(true)}
          >
            Prepare Health Report
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<CalendarPlus className="h-4 w-4" />}
            onClick={() => setConsultOpen(true)}
          >
            Request Consultation
          </Button>
        </div>
      </div>

      {/* Main Profile Header Card */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-teal-50 border border-teal-200/80 text-lg font-extrabold text-[#0D9488]">
              {doctor.avatarInitials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-2xl font-extrabold text-[#0F172A]">
                  {doctor.name}
                </h2>
                <Badge variant="primary">{doctor.specialization}</Badge>
                <Badge variant="warning" dot>
                  {doctor.demoStatus}
                </Badge>
              </div>
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-[#0F172A]">
                <GraduationCap className="h-4 w-4 text-[#0D9488]" />
                {doctor.qualifications}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {doctor.experience} clinical experience • {doctor.location}
              </p>
            </div>
          </div>

          {doctor.consultationFee && (
            <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3 text-xs shrink-0">
              <p className="text-[#64748B]">Consultation Fee</p>
              <p className="mt-0.5 text-base font-extrabold text-[#0F172A]">
                {doctor.consultationFee}
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 pt-6 border-t border-slate-100 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Professional Introduction
          </h3>
          <p className="text-sm leading-relaxed text-[#0F172A]">
            {doctor.introduction}
          </p>
        </div>

        <div className="mt-6 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5 flex items-start gap-2.5 text-xs text-[#64748B]">
          <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
          <span>
            Fictional Demonstration Profile: Displayed for consultation preparation and workflow preview only. No real appointment bookings or verified clinical credentials are represented.
          </span>
        </div>
      </Card>

      {/* Details Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Clinic &amp; Location Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#64748B]">
                Clinic / Hospital
              </p>
              <p className="font-bold text-[#0F172A] flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#0D9488] shrink-0" />
                {doctor.clinicName}
              </p>
              <p className="text-xs text-[#64748B] flex items-start gap-2">
                <MapPin className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
                <span>{doctor.clinicAddress}</span>
              </p>
            </div>

            {doctor.contactInfo && (
              <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4">
                <p className="text-xs font-semibold text-[#64748B]">
                  Contact Information
                </p>
                <p className="mt-1 text-xs font-medium text-[#0F172A]">
                  {doctor.contactInfo}
                </p>
              </div>
            )}

            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block"
            >
              <Button
                variant="outline"
                size="sm"
                leftIcon={<MapPin className="h-4 w-4 text-[#0D9488]" />}
                rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
              >
                View Clinic Location
              </Button>
            </a>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Consultation Options &amp; Languages</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#64748B]">
                Consultation Types Supported
              </p>
              <div className="flex flex-wrap gap-2">
                {doctor.consultationTypes.map((type) => {
                  const Icon = TYPE_ICON[type] || Stethoscope;
                  return (
                    <Badge key={type} variant="primary" className="px-3 py-1">
                      <Icon className="h-3.5 w-3.5" />
                      {type}
                    </Badge>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#64748B] flex items-center gap-1.5">
                <Languages className="h-4 w-4 text-[#0D9488]" />
                Languages Spoken
              </p>
              <div className="flex flex-wrap gap-2">
                {doctor.languages.map((lang) => (
                  <Badge key={lang} variant="neutral">
                    {lang}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Prepare Health Report Modal */}
      <DoctorReportConfigModal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        initialDateRange={defaultRange}
        defaultPatientName={user?.fullName || "Alex Morgan"}
        onPreviewReport={(cfg) => {
          const saved = generateDoctorReport({
            ...cfg,
            doctorName: cfg.doctorName || doctor.name,
          });
          navigate(`/reports/preview?reportId=${encodeURIComponent(saved.id)}`, {
            state: { reportSnapshot: saved },
          });
        }}
        onGenerateReport={(cfg) => {
          const saved = generateDoctorReport({
            ...cfg,
            doctorName: cfg.doctorName || doctor.name,
          });
          navigate(`/reports/preview?reportId=${encodeURIComponent(saved.id)}`, {
            state: { reportSnapshot: saved },
          });
        }}
      />
      <ConsultationRequestModal
        isOpen={consultOpen}
        onClose={() => setConsultOpen(false)}
        doctor={doctor}
      />
    </motion.div>
  );
}
