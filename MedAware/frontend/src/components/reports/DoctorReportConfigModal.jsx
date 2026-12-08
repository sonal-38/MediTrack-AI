import React, { useState } from "react";
import toast from "react-hot-toast";
import { CheckSquare, Eye, FileText, ShieldCheck, Square } from "lucide-react";
import { Badge, Button, Input, Modal } from "../ui";
import { REPORT_SECTIONS_META } from "./reportConstants";
import { cn } from "../../utils/cn";

const ALL_SECTION_IDS = REPORT_SECTIONS_META.map((s) => s.id);

function DoctorReportConfigBody({
  initialDateRange,
  defaultPatientName,
  onClose,
  onPreviewReport,
  onGenerateReport,
}) {
  const [form, setForm] = useState({
    title: "Medication & Symptom Summary Report",
    startDate: initialDateRange.fromDate,
    endDate: initialDateRange.toDate,
    patientName: defaultPatientName || "",
    doctorName: "",
    additionalNotes: "",
    selectedSections: [...ALL_SECTION_IDS],
  });
  const [errors, setErrors] = useState({});

  const toggleSection = (sectionId) => {
    setForm((prev) => {
      const exists = prev.selectedSections.includes(sectionId);
      return {
        ...prev,
        selectedSections: exists
          ? prev.selectedSections.filter((id) => id !== sectionId)
          : [...prev.selectedSections, sectionId],
      };
    });
    if (errors.sections) setErrors((e) => ({ ...e, sections: "" }));
  };

  const handleSelectAll = () => {
    setForm((prev) => ({ ...prev, selectedSections: [...ALL_SECTION_IDS] }));
    if (errors.sections) setErrors((e) => ({ ...e, sections: "" }));
  };

  const handleClearAll = () => {
    setForm((prev) => ({ ...prev, selectedSections: [] }));
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.title.trim()) nextErrors.title = "Report title is required.";
    if (!form.startDate) nextErrors.startDate = "Start date is required.";
    if (!form.endDate) nextErrors.endDate = "End date is required.";
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      nextErrors.endDate = "End date cannot be earlier than start date.";
    }
    if (form.selectedSections.length === 0) {
      nextErrors.sections = "Select at least one report section to include.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handlePreview = () => {
    if (!validate()) return;
    onPreviewReport(form);
    onClose();
  };

  const handleGenerate = () => {
    if (!validate()) return;
    onGenerateReport(form);
    toast.success("Doctor report snapshot generated.");
    onClose();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Configure Doctor Report"
      description="Customize reporting dates, included sections, and optional consultation notes."
      maxWidth="max-w-3xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              leftIcon={<Eye className="h-4 w-4" />}
              onClick={handlePreview}
            >
              Preview Report
            </Button>
            <Button
              variant="primary"
              leftIcon={<FileText className="h-4 w-4" />}
              onClick={handleGenerate}
            >
              Generate Report
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <Input
          label="Report title"
          value={form.title}
          onChange={(e) => {
            setForm((p) => ({ ...p, title: e.target.value }));
            if (errors.title) setErrors((er) => ({ ...er, title: "" }));
          }}
          error={errors.title}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Start date"
            type="date"
            value={form.startDate}
            onChange={(e) => {
              setForm((p) => ({ ...p, startDate: e.target.value }));
              if (errors.startDate) setErrors((er) => ({ ...er, startDate: "" }));
            }}
            error={errors.startDate}
            required
          />
          <Input
            label="End date"
            type="date"
            value={form.endDate}
            onChange={(e) => {
              setForm((p) => ({ ...p, endDate: e.target.value }));
              if (errors.endDate) setErrors((er) => ({ ...er, endDate: "" }));
            }}
            error={errors.endDate}
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Patient name (optional)"
            placeholder="e.g., Alex Morgan"
            value={form.patientName}
            onChange={(e) =>
              setForm((p) => ({ ...p, patientName: e.target.value }))
            }
          />
          <Input
            label="Doctor / Clinician name (optional)"
            placeholder="e.g., Dr. Elena Vance"
            value={form.doctorName}
            onChange={(e) =>
              setForm((p) => ({ ...p, doctorName: e.target.value }))
            }
          />
        </div>

        {/* Section Selection */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#0F172A]">
                Included Report Sections ({form.selectedSections.length} of{" "}
                {ALL_SECTION_IDS.length})
              </p>
              <p className="text-xs text-[#64748B]">
                Only structured records and your approved notes are included. Private chatbot conversations are never added automatically.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="subtle"
                size="sm"
                leftIcon={<CheckSquare className="h-3.5 w-3.5" />}
                onClick={handleSelectAll}
              >
                Select All
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                leftIcon={<Square className="h-3.5 w-3.5" />}
                onClick={handleClearAll}
              >
                Clear All
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {REPORT_SECTIONS_META.map((sec) => {
              const checked = form.selectedSections.includes(sec.id);
              return (
                <label
                  key={sec.id}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium cursor-pointer transition-colors",
                    checked
                      ? "border-[#0D9488] bg-teal-50/60 text-[#0F172A]"
                      : "border-slate-200 bg-white text-[#64748B] hover:bg-slate-50"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSection(sec.id)}
                    className="h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                  />
                  <span>{sec.label}</span>
                </label>
              );
            })}
          </div>

          {errors.sections && (
            <p role="alert" className="text-xs font-semibold text-[#EF4444]">
              {errors.sections}
            </p>
          )}
        </div>

        {/* Additional Notes */}
        <div>
          <label
            htmlFor="report-additional-notes"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Additional notes for your clinician (optional)
          </label>
          <textarea
            id="report-additional-notes"
            rows={3}
            placeholder="Questions or observations you want highlighted at your appointment..."
            value={form.additionalNotes}
            onChange={(e) =>
              setForm((p) => ({ ...p, additionalNotes: e.target.value }))
            }
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          />
        </div>

        {/* Selected Sections Preview Summary */}
        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#0F172A]">
              Selected Sections Preview
            </span>
            <Badge variant="primary">DEMO DATA Watermark</Badge>
          </div>
          {form.selectedSections.length === 0 ? (
            <p className="text-xs text-[#64748B]">No sections selected yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {REPORT_SECTIONS_META.filter((s) =>
                form.selectedSections.includes(s.id)
              ).map((s) => (
                <Badge key={s.id} variant="neutral">
                  {s.label}
                </Badge>
              ))}
            </div>
          )}
          <div className="pt-1 flex items-center gap-2 text-[11px] text-[#0F766E]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>
              Includes structured medication &amp; confirmed symptom summaries only.
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function DoctorReportConfigModal({
  isOpen,
  onClose,
  initialDateRange,
  defaultPatientName,
  onPreviewReport,
  onGenerateReport,
}) {
  if (!isOpen) return null;

  return (
    <DoctorReportConfigBody
      key={`${initialDateRange.fromDate}-${initialDateRange.toDate}`}
      initialDateRange={initialDateRange}
      defaultPatientName={defaultPatientName}
      onClose={onClose}
      onPreviewReport={onPreviewReport}
      onGenerateReport={onGenerateReport}
    />
  );
}
