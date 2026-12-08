import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Eye,
  FilePlus2,
  FileText,
  Phone,
  Share2,
  ShieldAlert,
  Video,
} from "lucide-react";
import { DoctorReportConfigModal } from "../reports/DoctorReportConfigModal";
import { ShareReportModal } from "../reports/ShareReportModal";
import { Badge, Button, Input, Modal } from "../ui";
import { useAuth } from "../../hooks/useAuth";
import { useMedication } from "../../hooks/useMedication";
import { getDateRangeBounds } from "../../services/analyticsService";
import { cn } from "../../utils/cn";
import { addDaysIso, formatIsoShortDate } from "../../utils/dateUtils";

const STEPS = [
  { id: 1, label: "Consultation Type" },
  { id: 2, label: "Preferred Date & Time" },
  { id: 3, label: "Consultation Details" },
  { id: 4, label: "Attach Report" },
  { id: 5, label: "Review Request" },
];

const CONSULTATION_OPTIONS = [
  {
    id: "In-person",
    title: "In-person consultation",
    desc: "Prepare notes for a physical clinic visit.",
    icon: Building2,
  },
  {
    id: "Video",
    title: "Video consultation",
    desc: "Prepare notes and summary for a remote video session.",
    icon: Video,
  },
  {
    id: "Phone",
    title: "Phone consultation",
    desc: "Prepare talking points for a phone check-in.",
    icon: Phone,
  },
];

function ConsultationWizardBody({
  doctor,
  initialSymptomIds = [],
  onClose,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    symptomReports,
    generatedReports,
    todayIso,
    createConsultation,
    generateDoctorReport,
  } = useMedication();

  const confirmedSymptoms = useMemo(
    () => symptomReports.filter((s) => s.confirmationStatus === "confirmed"),
    [symptomReports]
  );

  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => ({
    consultationType: doctor.consultationTypes?.[0] || "In-person",
    preferredDate: addDaysIso(todayIso, 2),
    preferredTime: "10:30",
    alternativeDate: "",
    reason: "",
    selectedSymptomIds: initialSymptomIds.filter((id) =>
      confirmedSymptoms.some((s) => s.id === id)
    ),
    notes: "",
    reportId: generatedReports[0]?.id || "",
  }));

  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [savedRecord, setSavedRecord] = useState(null);
  const [newReportOpen, setNewReportOpen] = useState(false);
  const [shareReportTarget, setShareReportTarget] = useState(null);

  const selectedReport = useMemo(
    () => generatedReports.find((r) => r.id === form.reportId) || null,
    [generatedReports, form.reportId]
  );

  const toggleSymptom = (symId) => {
    setForm((prev) => {
      const exists = prev.selectedSymptomIds.includes(symId);
      return {
        ...prev,
        selectedSymptomIds: exists
          ? prev.selectedSymptomIds.filter((id) => id !== symId)
          : [...prev.selectedSymptomIds, symId],
      };
    });
  };

  const validateStep = (s) => {
    const nextErrors = {};
    if (s === 2) {
      if (!form.preferredDate) {
        nextErrors.preferredDate = "Please select a preferred date.";
      } else if (form.preferredDate < todayIso) {
        nextErrors.preferredDate = "Preferred date cannot be in the past.";
      }
      if (!form.preferredTime) {
        nextErrors.preferredTime = "Please select a preferred time.";
      }
      if (form.alternativeDate && form.alternativeDate < todayIso) {
        nextErrors.alternativeDate = "Alternative date cannot be in the past.";
      }
    }
    if (s === 3) {
      if (!form.reason.trim()) {
        nextErrors.reason = "Please enter the reason for your consultation.";
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(5, s + 1));
  };

  const handleConfirmDemoRequest = async () => {
    setIsSaving(true);
    try {
      const created = await createConsultation({
        doctorId: doctor.id,
        doctorName: doctor.name,
        specialization: doctor.specialization,
        clinicName: doctor.clinicName,
        consultationType: form.consultationType,
        preferredDate: form.preferredDate,
        preferredTime: form.preferredTime,
        alternativeDate: form.alternativeDate,
        reason: form.reason,
        selectedSymptomIds: form.selectedSymptomIds,
        reportId: form.reportId || null,
        notes: form.notes,
        status: "Demo request saved",
      });
      setSavedRecord(created);
      toast.success("Demonstration consultation request saved.");
    } catch {
      toast.error("Unable to save demonstration request.");
    } finally {
      setIsSaving(false);
    }
  };

  const defaultRange = getDateRangeBounds("this_month", todayIso);

  return (
    <>
      <Modal
        isOpen
        onClose={onClose}
        title={
          savedRecord
            ? "Demonstration Request Saved"
            : `Prepare Consultation — ${doctor.name}`
        }
        description={
          savedRecord
            ? undefined
            : `${doctor.specialization} • ${doctor.clinicName}`
        }
        maxWidth="max-w-3xl"
        footer={
          savedRecord ? (
            <div className="flex flex-wrap items-center justify-end gap-2.5 w-full">
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  onClose();
                  navigate("/consultations");
                }}
              >
                View Consultation History
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <Button variant="outline" onClick={onClose} disabled={isSaving}>
                Cancel
              </Button>

              <div className="flex items-center gap-2.5">
                {step > 1 && (
                  <Button
                    variant="outline"
                    onClick={() => setStep((s) => s - 1)}
                    disabled={isSaving}
                  >
                    Back
                  </Button>
                )}
                {step < 5 ? (
                  <Button variant="primary" onClick={handleNext}>
                    Continue
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    isLoading={isSaving}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    onClick={handleConfirmDemoRequest}
                  >
                    Confirm Demo Request
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        {savedRecord ? (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="text-lg font-bold text-[#0F172A]">
              Your demonstration consultation request has been saved. No real appointment has been booked.
            </h3>
            <p className="text-sm text-[#64748B] max-w-lg mx-auto">
              You can review your saved consultation plan, attach or download health reports, or manually record a clinic-confirmed appointment inside{" "}
              <strong className="text-[#0F172A]">Consultations</strong>.
            </p>
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-left text-xs space-y-1 max-w-md mx-auto">
              <p>
                Doctor: <strong>{savedRecord.doctorName}</strong>
              </p>
              <p>
                Preferred Date &amp; Time:{" "}
                <strong>
                  {formatIsoShortDate(savedRecord.preferredDate)} at{" "}
                  {savedRecord.preferredTime}
                </strong>
              </p>
              <p>
                Status: <strong>{savedRecord.status}</strong>
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Stepper */}
            <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {STEPS.map((s) => {
                const isCurrent = step === s.id;
                const isDone = step > s.id;
                return (
                  <li
                    key={s.id}
                    className={cn(
                      "flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px]",
                      isCurrent
                        ? "border-[#0D9488] bg-teal-50/70 font-semibold text-[#0F172A]"
                        : isDone
                          ? "border-emerald-200 bg-emerald-50/50 text-emerald-800"
                          : "border-slate-200 bg-slate-50/60 text-[#64748B]"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                        isCurrent
                          ? "bg-[#0D9488] text-white"
                          : isDone
                            ? "bg-[#10B981] text-white"
                            : "bg-slate-200 text-[#64748B]"
                      )}
                    >
                      {isDone ? <Check className="h-3 w-3" /> : s.id}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </li>
                );
              })}
            </ol>

            {/* Step 1: Select Consultation Type */}
            {step === 1 && (
              <div className="space-y-3">
                <p className="text-sm font-bold text-[#0F172A]">
                  Select Consultation Type
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {CONSULTATION_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = form.consultationType === opt.id;
                    const supportedByDemo =
                      doctor.consultationTypes?.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({ ...p, consultationType: opt.id }))
                        }
                        className={cn(
                          "rounded-xl border p-4 text-left space-y-2 transition-all",
                          active
                            ? "border-[#0D9488] bg-teal-50/60 ring-1 ring-[#0D9488]"
                            : "border-slate-200 bg-white hover:border-teal-200"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
                            <Icon className="h-4 w-4" />
                          </div>
                          {supportedByDemo && (
                            <Badge variant="success" className="text-[10px]">
                              Offered
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm font-bold text-[#0F172A]">
                          {opt.title}
                        </p>
                        <p className="text-xs text-[#64748B]">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 2: Preferred Date & Time */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-xs text-[#64748B]">
                  <Calendar className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <span>
                    These dates and times represent your personal scheduling preferences — not live confirmed clinic availability.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Preferred date"
                    type="date"
                    min={todayIso}
                    value={form.preferredDate}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, preferredDate: e.target.value }));
                      if (errors.preferredDate)
                        setErrors((er) => ({ ...er, preferredDate: "" }));
                    }}
                    error={errors.preferredDate}
                    required
                  />
                  <Input
                    label="Preferred time"
                    type="time"
                    value={form.preferredTime}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, preferredTime: e.target.value }));
                      if (errors.preferredTime)
                        setErrors((er) => ({ ...er, preferredTime: "" }));
                    }}
                    error={errors.preferredTime}
                    required
                  />
                  <Input
                    label="Alternative date (optional)"
                    type="date"
                    min={todayIso}
                    value={form.alternativeDate}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, alternativeDate: e.target.value }));
                      if (errors.alternativeDate)
                        setErrors((er) => ({ ...er, alternativeDate: "" }));
                    }}
                    error={errors.alternativeDate}
                  />
                </div>
              </div>
            )}

            {/* Step 3: Consultation Details */}
            {step === 3 && (
              <div className="space-y-4">
                <Input
                  label="Reason for consultation"
                  placeholder="e.g., Discuss morning nausea and medication schedule"
                  value={form.reason}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, reason: e.target.value }));
                    if (errors.reason) setErrors((er) => ({ ...er, reason: "" }));
                  }}
                  error={errors.reason}
                  required
                />

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-[#0F172A]">
                    Select confirmed symptoms to discuss (optional)
                  </label>
                  {confirmedSymptoms.length === 0 ? (
                    <p className="text-xs text-[#64748B] rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                      No confirmed symptom episodes recorded yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto scrollbar-thin">
                      {confirmedSymptoms.map((sym) => {
                        const checked = form.selectedSymptomIds.includes(sym.id);
                        return (
                          <label
                            key={sym.id}
                            className={cn(
                              "flex items-start gap-2.5 rounded-xl border p-3 text-xs cursor-pointer transition-colors",
                              checked
                                ? "border-[#0D9488] bg-teal-50/60"
                                : "border-slate-200 bg-white hover:bg-slate-50"
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSymptom(sym.id)}
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                            />
                            <div>
                              <p className="font-bold text-[#0F172A]">
                                {sym.symptomName} ({sym.severity})
                              </p>
                              <p className="text-[#64748B] mt-0.5">
                                {sym.reportedLabel} • {sym.resolutionStatus}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="cons-notes"
                    className="block text-sm font-medium text-[#0F172A] mb-1.5"
                  >
                    Additional notes (optional)
                  </label>
                  <textarea
                    id="cons-notes"
                    rows={2}
                    placeholder="Questions to ask your clinician..."
                    value={form.notes}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, notes: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
                  />
                </div>
              </div>
            )}

            {/* Step 4: Attach Health Report */}
            {step === 4 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      Attach a Health Report (Optional)
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Select an existing generated report, generate a new summary, or continue without attaching one.
                    </p>
                  </div>
                  <Button
                    variant="subtle"
                    size="sm"
                    leftIcon={<FilePlus2 className="h-3.5 w-3.5" />}
                    onClick={() => setNewReportOpen(true)}
                  >
                    Generate New Report
                  </Button>
                </div>

                <div className="space-y-2.5 max-h-56 overflow-y-auto scrollbar-thin">
                  <label
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-3.5 text-xs cursor-pointer",
                      !form.reportId
                        ? "border-[#0D9488] bg-teal-50/50"
                        : "border-slate-200 bg-white"
                    )}
                  >
                    <input
                      type="radio"
                      name="attachedReport"
                      checked={!form.reportId}
                      onChange={() => setForm((p) => ({ ...p, reportId: "" }))}
                      className="h-4 w-4 text-[#0D9488] focus:ring-[#0D9488]"
                    />
                    <span className="font-semibold text-[#0F172A]">
                      Continue without attaching a report
                    </span>
                  </label>

                  {generatedReports.map((rep) => {
                    const checked = form.reportId === rep.id;
                    return (
                      <div
                        key={rep.id}
                        className={cn(
                          "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs",
                          checked
                            ? "border-[#0D9488] bg-teal-50/50"
                            : "border-slate-200 bg-white"
                        )}
                      >
                        <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                          <input
                            type="radio"
                            name="attachedReport"
                            checked={checked}
                            onChange={() =>
                              setForm((p) => ({ ...p, reportId: rep.id }))
                            }
                            className="mt-0.5 h-4 w-4 text-[#0D9488] focus:ring-[#0D9488]"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-[#0F172A] truncate">
                              {rep.title}
                            </p>
                            <p className="text-[#64748B]">
                              {rep.referenceId} • {formatIsoShortDate(rep.startDate)} –{" "}
                              {formatIsoShortDate(rep.endDate)}
                            </p>
                          </div>
                        </label>

                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() =>
                              window.open(
                                `/reports/preview?reportId=${encodeURIComponent(rep.id)}`,
                                "_blank",
                                "noopener,noreferrer"
                              )
                            }
                          >
                            Preview
                          </Button>
                          <Button
                            variant="subtle"
                            size="sm"
                            leftIcon={<Share2 className="h-3.5 w-3.5" />}
                            onClick={() => setShareReportTarget(rep)}
                          >
                            Share / PDF
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 5: Review Request */}
            {step === 5 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div>
                      <p className="text-[#64748B]">Selected Healthcare Professional</p>
                      <p className="text-base font-bold text-[#0F172A]">
                        {doctor.name} ({doctor.specialization})
                      </p>
                    </div>
                    <Badge variant="warning">Demo Request</Badge>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg bg-white border border-slate-200/80 p-3">
                      <p className="text-[#64748B]">Consultation Type</p>
                      <p className="font-bold text-[#0F172A] mt-0.5">
                        {form.consultationType}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white border border-slate-200/80 p-3">
                      <p className="text-[#64748B]">Preferred Date &amp; Time</p>
                      <p className="font-bold text-[#0F172A] mt-0.5">
                        {formatIsoShortDate(form.preferredDate)} at {form.preferredTime}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg bg-white border border-slate-200/80 p-3">
                    <p className="text-[#64748B]">Reason for Consultation</p>
                    <p className="font-semibold text-[#0F172A] mt-0.5">
                      {form.reason}
                    </p>
                  </div>

                  <div className="rounded-lg bg-white border border-slate-200/80 p-3">
                    <p className="text-[#64748B]">Attached Health Report</p>
                    <p className="font-semibold text-[#0F172A] mt-0.5 flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-[#0D9488]" />
                      {selectedReport
                        ? `${selectedReport.title} (${selectedReport.referenceId})`
                        : "None attached"}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-xs text-[#64748B]">
                  <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <span>
                    Confirming saves a local demonstration consultation plan only. No emails, WhatsApp messages, or real appointments are sent to healthcare professionals.
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <DoctorReportConfigModal
        isOpen={newReportOpen}
        onClose={() => setNewReportOpen(false)}
        initialDateRange={defaultRange}
        defaultPatientName={user?.fullName || "Alex Morgan"}
        onPreviewReport={(cfg) => {
          const saved = generateDoctorReport({
            ...cfg,
            doctorName: cfg.doctorName || doctor.name,
          });
          setForm((p) => ({ ...p, reportId: saved.id }));
          toast.success("Generated and attached new report.");
        }}
        onGenerateReport={(cfg) => {
          const saved = generateDoctorReport({
            ...cfg,
            doctorName: cfg.doctorName || doctor.name,
          });
          setForm((p) => ({ ...p, reportId: saved.id }));
        }}
      />

      <ShareReportModal
        isOpen={Boolean(shareReportTarget)}
        onClose={() => setShareReportTarget(null)}
        initialReport={shareReportTarget}
      />
    </>
  );
}

export function ConsultationRequestModal({
  isOpen,
  onClose,
  doctor,
  initialSymptomIds = [],
}) {
  if (!isOpen || !doctor) return null;

  return (
    <ConsultationWizardBody
      key={doctor.id}
      doctor={doctor}
      initialSymptomIds={initialSymptomIds}
      onClose={onClose}
    />
  );
}
