import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Download,
  Eye,
  FileText,
  Lock,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { REPORT_SECTIONS_META } from "./reportConstants";
import { Badge, Button, Modal } from "../ui";
import { useMedication } from "../../hooks/useMedication";
import {
  createDoctorReportPdfFile,
  downloadDoctorReportPdf,
} from "../../services/pdfExportService";
import { formatIsoShortDate } from "../../utils/dateUtils";

const SECTION_LABEL_MAP = Object.fromEntries(
  REPORT_SECTIONS_META.map((s) => [s.id, s.label])
);

function isWebFileShareSupported() {
  if (typeof navigator === "undefined") return false;
  return (
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function"
  );
}

function ShareReportBody({
  initialReport,
  onClose,
  onOpenCustomize,
}) {
  const navigate = useNavigate();
  const { generatedReports } = useMedication();

  const availableReports = useMemo(() => {
    if (
      initialReport &&
      !generatedReports.some((r) => r.id === initialReport.id)
    ) {
      return [initialReport, ...generatedReports];
    }
    return generatedReports;
  }, [initialReport, generatedReports]);

  const [selectedReportId, setSelectedReportId] = useState(
    initialReport?.id || availableReports[0]?.id || ""
  );
  const [explicitConsent, setExplicitConsent] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const selectedReport = useMemo(
    () =>
      availableReports.find((r) => r.id === selectedReportId) ||
      initialReport ||
      null,
    [availableReports, selectedReportId, initialReport]
  );

  const canShareFilesNatively = useMemo(() => {
    if (!isWebFileShareSupported() || !selectedReport) return false;
    try {
      const dummy = new File(["test"], "test.pdf", { type: "application/pdf" });
      return navigator.canShare({ files: [dummy] });
    } catch {
      return false;
    }
  }, [selectedReport]);

  const handleDownloadPdf = () => {
    if (!selectedReport) return;
    try {
      const filename = downloadDoctorReportPdf(selectedReport);
      toast.success(`Downloaded ${filename}`);
    } catch {
      toast.error("Unable to generate PDF.");
    }
  };

  const handleNativeShare = async () => {
    if (!selectedReport || !explicitConsent) return;
    setIsSharing(true);
    try {
      const pdfFile = createDoctorReportPdfFile(selectedReport);
      if (
        isWebFileShareSupported() &&
        navigator.canShare({ files: [pdfFile] })
      ) {
        await navigator.share({
          title: selectedReport.title,
          text: "MedGuardian AI — User-exported demonstration health summary PDF.",
          files: [pdfFile],
        });
        toast.success("Shared local PDF file via your device share sheet.");
      } else {
        // Safe fallback: download locally instead of creating external URLs
        const filename = downloadDoctorReportPdf(selectedReport);
        toast.success(
          `Native file sharing is unavailable here. Downloaded ${filename} instead.`
        );
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        toast.error("Sharing could not be completed. Use Download PDF instead.");
      }
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Prepare & Share Health Report"
      description="You stay in full control of who receives your downloaded PDF summary."
      maxWidth="max-w-xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            {selectedReport && (
              <Button
                variant="outline"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={handleDownloadPdf}
              >
                Download PDF
              </Button>
            )}
            {selectedReport && canShareFilesNatively && (
              <Button
                variant="primary"
                disabled={!explicitConsent}
                isLoading={isSharing}
                leftIcon={<Share2 className="h-4 w-4" />}
                onClick={handleNativeShare}
              >
                Share PDF File
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Report Selector */}
        {availableReports.length > 0 ? (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="share-report-select"
                className="text-sm font-medium text-[#0F172A]"
              >
                Select health report
              </label>
              {onOpenCustomize && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCustomize();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Customize New Report
                </button>
              )}
            </div>
            <select
              id="share-report-select"
              value={selectedReport?.id || ""}
              onChange={(e) => setSelectedReportId(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488]"
            >
              {availableReports.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.title} ({rep.referenceId})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
            No generated report snapshots found yet. Generate a report first from Reports &amp; Analytics.
          </div>
        )}

        {/* Selected Report Content Summary */}
        {selectedReport && (
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <FileText className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-[#0F172A]">
                    {selectedReport.title}
                  </p>
                  <p className="text-[#64748B]">
                    {formatIsoShortDate(selectedReport.startDate)} –{" "}
                    {formatIsoShortDate(selectedReport.endDate)} •{" "}
                    {selectedReport.referenceId}
                  </p>
                </div>
              </div>

              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Eye className="h-3.5 w-3.5" />}
                onClick={() => {
                  onClose();
                  navigate(
                    `/reports/preview?reportId=${encodeURIComponent(
                      selectedReport.id
                    )}`,
                    { state: { reportSnapshot: selectedReport } }
                  );
                }}
              >
                Preview
              </Button>
            </div>

            <div>
              <p className="font-semibold text-[#0F172A] mb-1.5">
                Included Structured Sections:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(selectedReport.selectedSections || []).map((id) => (
                  <Badge key={id} variant="neutral" className="text-[10px]">
                    {SECTION_LABEL_MAP[id] || id}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Privacy Guarantees */}
        <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3.5 space-y-1.5 text-xs text-[#0F766E]">
          <p className="font-bold flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            Privacy &amp; Consent Safeguards
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
            <li>
              Never includes private chatbot conversations, uploaded medical bills, personal contact details, or unconfirmed symptom drafts.
            </li>
            <li>
              Generated locally as a PDF file — no public medical report URLs are created.
            </li>
            <li>
              You control who receives your downloaded PDF copy.
            </li>
          </ul>
        </div>

        {!canShareFilesNatively && selectedReport && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-[#64748B]">
            Your current browser does not support native file sharing via Web Share API. Use{" "}
            <strong className="text-[#0F172A]">Download PDF</strong> to save a local copy you can share manually.
          </div>
        )}

        {/* Explicit Consent Checkbox */}
        {selectedReport && (
          <label className="flex items-start gap-2.5 text-xs text-[#0F172A] cursor-pointer select-none rounded-xl border border-slate-200 p-3 bg-white">
            <input
              type="checkbox"
              checked={explicitConsent}
              onChange={(e) => setExplicitConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
            />
            <span className="leading-relaxed">
              <ShieldCheck className="inline h-3.5 w-3.5 text-[#0D9488] mr-1" />
              I confirm that I want to export or share this selected structured health report copy, and I understand I control who receives it.
            </span>
          </label>
        )}
      </div>
    </Modal>
  );
}

export function ShareReportModal({
  isOpen,
  onClose,
  initialReport = null,
  onOpenCustomize = null,
}) {
  if (!isOpen) return null;

  return (
    <ShareReportBody
      key={initialReport?.id || "default-share"}
      initialReport={initialReport}
      onClose={onClose}
      onOpenCustomize={onOpenCustomize}
    />
  );
}
