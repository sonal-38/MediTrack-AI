import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  FilePlus2,
  FileScan,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { DocumentPreview } from "../components/medicines/DocumentPreview";
import { ExtractedMedicineCard } from "../components/medicines/ExtractedMedicineCard";
import { MedicineFormModal } from "../components/medicines/MedicineFormModal";
import { Badge, Button, Card, ConfirmDialog } from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  confirmMedicines,
  extractMedicines,
  getDocumentPreview,
  getExtraction,
  retryExtraction,
  saveExtractionReview,
  uploadDocument,
} from "../services/ocrService";
import { createMedicine } from "../services/medicineService";
import { cn } from "../utils/cn";

const STEPS = [
  { id: 1, label: "Upload Document" },
  { id: 2, label: "Extract Medicines" },
  { id: 3, label: "Review and Confirm" },
  { id: 4, label: "Save Medicines" },
];

const OCR_LOADING_MESSAGES = [
  "Uploading document to private storage...",
  "Preparing image/PDF pages...",
  "Extracting medicine details with Grok Vision...",
  "Validating structured extraction...",
];

const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "application/pdf"];
const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".pdf"];
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export default function ScanMedicalBillPage() {
  usePageTitle("Scan Medical Bill or Prescription");
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { refreshMedicineSummary, refreshRealSchedulingAndDoses } = useMedication();

  const fileInputRef = useRef(null);
  const [step, setStep] = useState(1);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [remotePreviewMeta, setRemotePreviewMeta] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);

  const [uploadProgress, setUploadProgress] = useState(0);
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [processError, setProcessError] = useState("");

  const [uploadedDocument, setUploadedDocument] = useState(null);
  const [extraction, setExtraction] = useState(null);
  const [extractedItems, setExtractedItems] = useState([]);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState(null);

  const resumeExtractionId =
    searchParams.get("extractionId") || location.state?.extractionId || "";

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!resumeExtractionId) return undefined;
    let active = true;
    getExtraction(resumeExtractionId)
      .then(async (ext) => {
        if (!active || !ext) return;
        setExtraction(ext);
        setExtractedItems(ext.items || []);
        if (ext.documentId) {
          try {
            const prev = await getDocumentPreview(ext.documentId);
            if (active && prev?.previewUrl) {
              setRemotePreviewMeta(prev);
            }
          } catch {
            // Preview URL is optional if document was deleted
          }
        }
        if (ext.errorCode) {
          setProcessError(`Previous extraction failed (${ext.errorCode}). You can retry below.`);
          setStep(1);
        } else {
          setStep(3);
        }
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err?.message || "Unable to load saved OCR extraction.");
      });
    return () => {
      active = false;
    };
  }, [resumeExtractionId]);

  useEffect(() => {
    if (step !== 2) return undefined;
    const timer = setInterval(() => {
      setLoadingMsgIdx((prev) => (prev + 1) % OCR_LOADING_MESSAGES.length);
    }, 1100);
    return () => clearInterval(timer);
  }, [step]);

  const validateAndAttachFile = (file) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const validType = ALLOWED_TYPES.includes(file.type);

    if (!validExt && !validType) {
      setFileError(
        "Unsupported file format. Please upload a JPG, JPEG, PNG, or PDF file."
      );
      return;
    }

    if (file.size === 0) {
      setFileError("Selected file is empty.");
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setFileError("File size exceeds 10 MB. Please choose a smaller document.");
      return;
    }

    setFileError("");
    setProcessError("");
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setUploadedDocument(null);
    setExtraction(null);
    setRemotePreviewMeta(null);
  };

  const handleRemoveFile = () => {
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl("");
    setFileError("");
    setProcessError("");
    setUploadedDocument(null);
    setExtraction(null);
    setRemotePreviewMeta(null);
    setUploadProgress(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleStartExtraction = async () => {
    if (!selectedFile && !uploadedDocument) {
      setFileError("Please upload a medical bill or prescription document first.");
      return;
    }
    if (!consentChecked) {
      setFileError(
        "Please confirm consent for external AI OCR processing before continuing."
      );
      return;
    }

    setFileError("");
    setProcessError("");
    setStep(2);
    setLoadingMsgIdx(0);
    setUploadProgress(0);

    try {
      let doc = uploadedDocument;
      if (!doc) {
        const uploaded = await uploadDocument(selectedFile, {
          onUploadProgress: (pct) => setUploadProgress(pct),
        });
        doc = uploaded.document;
        setUploadedDocument(doc);
      }

      const ocrResult = await extractMedicines(doc.id, {
        consentGiven: true,
      });
      setUploadedDocument(ocrResult.document || doc);
      setExtraction(ocrResult.extraction);
      setExtractedItems(ocrResult.extraction?.items || []);
      setStep(3);
    } catch (err) {
      setProcessError(
        err?.message ||
          "OCR extraction could not be completed. Please retry or enter medicines manually."
      );
      setStep(1);
    }
  };

  const handleRetryExtraction = async () => {
    setProcessError("");
    if (extraction?.id) {
      setStep(2);
      try {
        const res = await retryExtraction(extraction.id);
        setUploadedDocument(res.document || uploadedDocument);
        setExtraction(res.extraction);
        setExtractedItems(res.extraction?.items || []);
        setStep(3);
      } catch (err) {
        setProcessError(err?.message || "Retry failed. Please try again.");
        setStep(1);
      }
      return;
    }
    await handleStartExtraction();
  };

  const handleAcceptOne = (itemId) => {
    setExtractedItems((prev) =>
      prev.map((item) =>
        item.itemId === itemId ? { ...item, decision: "accepted" } : item
      )
    );
  };

  const handleRejectOne = (itemId) => {
    setExtractedItems((prev) =>
      prev.map((item) =>
        item.itemId === itemId ? { ...item, decision: "rejected" } : item
      )
    );
  };

  const handleUpdateOne = async (itemId, updatedFields) => {
    const nextItems = extractedItems.map((item) =>
      item.itemId === itemId ? { ...item, ...updatedFields } : item
    );
    setExtractedItems(nextItems);
    if (extraction?.id) {
      try {
        const updatedExt = await saveExtractionReview(extraction.id, nextItems);
        setExtraction(updatedExt);
        setExtractedItems(updatedExt.items || nextItems);
      } catch {
        // Keep local edits if network review auto-save fails; confirm sends full items too
      }
    }
    toast.success("Extracted medicine details updated.");
  };

  const handleAcceptAllValid = () => {
    let skippedInvalid = 0;
    setExtractedItems((prev) =>
      prev.map((item) => {
        if (!item.medicineName?.trim()) {
          skippedInvalid += 1;
          return item;
        }
        return { ...item, decision: "accepted" };
      })
    );
    if (skippedInvalid > 0) {
      toast(
        `${skippedInvalid} item(s) still require a medicine name before acceptance.`
      );
    }
  };

  const handleRejectAll = () => {
    setExtractedItems((prev) =>
      prev.map((item) => ({ ...item, decision: "rejected" }))
    );
  };

  const handleManualEntrySave = async (manualPayload) => {
    const res = await createMedicine(manualPayload);
    refreshMedicineSummary();
    await refreshRealSchedulingAndDoses();
    toast.success("Medicine saved via manual entry.");
    return res.medicine;
  };

  const counts = useMemo(() => {
    const accepted = extractedItems.filter((i) => i.decision === "accepted");
    const rejected = extractedItems.filter((i) => i.decision === "rejected");
    const pending = extractedItems.filter((i) => i.decision === "pending");
    return {
      totalCount: extractedItems.length,
      acceptedCount: accepted.length,
      rejectedCount: rejected.length,
      pendingCount: pending.length,
      acceptedItems: accepted,
      rejectedItems: rejected,
    };
  }, [extractedItems]);

  const handleConfirmSave = async () => {
    if (!extraction?.id) return;
    if (counts.acceptedCount === 0) {
      toast.error("Accept at least one valid medicine before confirming.");
      return;
    }

    setIsSaving(true);
    try {
      const result = await confirmMedicines(extraction.id, {
        acceptedItemIds: counts.acceptedItems.map((i) => i.itemId),
        rejectedItemIds: counts.rejectedItems.map((i) => i.itemId),
        items: extractedItems,
      });
      setConfirmationResult(result);
      setConfirmDialogOpen(false);
      setStep(4);
      refreshMedicineSummary();
      await refreshRealSchedulingAndDoses();
      toast.success(
        `${result.createdMedicineIds.length} medicine(s) saved to your collection.`
      );
    } catch (err) {
      toast.error(err?.message || "Could not save confirmed medicines.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleScheduleConfirmed = () => {
    const ids = [
      ...(confirmationResult?.createdMedicineIds || []),
      ...(confirmationResult?.alreadyConfirmedMedicineIds || []),
    ];
    navigate(`/schedule?medicineIds=${encodeURIComponent(ids.join(","))}`, {
      state: { medicineIds: ids },
    });
  };

  const handleResetWizard = () => {
    handleRemoveFile();
    setConsentChecked(false);
    setExtractedItems([]);
    setConfirmationResult(null);
    setStep(1);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/medicines"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#64748B] hover:text-[#0D9488] transition-colors mb-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to My Medicines
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-extrabold text-[#0F172A]">
              Scan Medical Bill or Prescription
            </h2>
            <Badge variant="primary" dot>
              xAI Grok Vision OCR
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#64748B]">
            Upload a prescription or pharmacy bill, review extracted medicines, and save only what you confirm.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setManualModalOpen(true)}
        >
          Enter Manually Instead
        </Button>
      </div>

      {/* 4-Step Progress Indicator */}
      <Card padding="p-4 sm:p-5">
        <ol className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {STEPS.map((s) => {
            const isDone = step > s.id;
            const isCurrent = step === s.id;
            return (
              <li
                key={s.id}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                  isCurrent
                    ? "border-[#0D9488] bg-teal-50/70"
                    : isDone
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-slate-200/80 bg-[#F8FAFC]"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    isCurrent
                      ? "bg-[#0D9488] text-white"
                      : isDone
                        ? "bg-[#10B981] text-white"
                        : "bg-slate-200 text-[#64748B]"
                  )}
                >
                  {isDone ? <Check className="h-4 w-4" /> : s.id}
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Step {s.id}
                  </p>
                  <p
                    className={cn(
                      "text-xs sm:text-sm font-semibold truncate",
                      isCurrent || isDone ? "text-[#0F172A]" : "text-[#64748B]"
                    )}
                  >
                    {s.label}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      {/* STEP 1: Upload & Consent */}
      {step === 1 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7 p-6 space-y-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                validateAndAttachFile(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "rounded-2xl border-2 border-dashed p-8 text-center transition-all",
                dragActive
                  ? "border-[#0D9488] bg-teal-50/70"
                  : "border-slate-300 bg-[#F8FAFC] hover:border-teal-300"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                className="hidden"
                onChange={(e) => validateAndAttachFile(e.target.files?.[0])}
              />

              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-[#0D9488]">
                <UploadCloud className="h-7 w-7" aria-hidden="true" />
              </div>

              <h3 className="text-base font-bold text-[#0F172A]">
                Drag and drop your medical bill or prescription
              </h3>
              <p className="mt-1.5 text-sm text-[#64748B]">
                Supported formats: JPG, JPEG, PNG, and PDF (max 10 MB, max 5 PDF pages)
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={<FilePlus2 className="h-4 w-4" />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Browse Files
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  onClick={() => setManualModalOpen(true)}
                >
                  Enter Medicines Manually
                </Button>
              </div>

              {fileError && (
                <p
                  role="alert"
                  className="mt-4 text-xs font-semibold text-[#EF4444]"
                >
                  {fileError}
                </p>
              )}
            </div>

            {processError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-xs text-red-800">
                  <AlertCircle className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
                  <span>{processError}</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={handleRetryExtraction}
                >
                  Retry
                </Button>
              </div>
            )}

            {/* Privacy & AI Processing Consent */}
            <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-[#0F766E]">
                <ShieldAlert className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Privacy Advisory:</strong> Before uploading, crop or mask unrelated personal details (addresses, phone numbers, IDs). Documents are stored in private storage and sent to xAI Grok Vision solely for extraction. AI OCR is not guaranteed 100% accurate—always verify against your original prescription.
                </p>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                />
                <span>
                  I consent to external AI processing of this document via xAI Grok Vision and understand I must review and confirm every extracted medicine.
                </span>
              </label>
            </div>
          </Card>

          <Card className="lg:col-span-5 p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Uploaded Document Preview
                </h3>
                {selectedFile && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Replace
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={handleRemoveFile}
                    >
                      Remove
                    </Button>
                  </div>
                )}
              </div>

              {selectedFile ? (
                <DocumentPreview
                  file={selectedFile}
                  previewUrl={previewUrl}
                  compact
                />
              ) : (
                <div className="h-64 rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
                  <FileScan className="h-10 w-10 text-slate-300 mb-3" />
                  <p className="text-sm font-semibold text-[#0F172A]">
                    No document selected
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Select a prescription or pharmacy bill to preview it here.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100">
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                disabled={(!selectedFile && !uploadedDocument) || !consentChecked}
                leftIcon={<FileScan className="h-4 w-4" />}
                onClick={handleStartExtraction}
              >
                Extract Medicines with Grok Vision
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* STEP 2: Real Upload & Grok Vision Processing */}
      {step === 2 && (
        <Card className="p-10 sm:p-14 text-center max-w-2xl mx-auto">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-[#0D9488]">
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          </div>
          <Badge variant="primary" className="mb-3">
            Processing Document
          </Badge>
          <h3 className="text-xl font-bold text-[#0F172A]">
            {OCR_LOADING_MESSAGES[loadingMsgIdx]}
          </h3>
          <p className="mt-2 text-sm text-[#64748B] max-w-md mx-auto">
            Your document is encrypted in transit, stored privately, and analyzed via xAI Grok Vision.
          </p>
          <div className="mt-6 mx-auto max-w-xs space-y-1.5">
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0D9488] transition-all duration-300"
                style={{ width: `${Math.max(20, uploadProgress)}%` }}
              />
            </div>
            <p className="text-[11px] font-medium text-[#64748B]">
              {uploadProgress > 0 && uploadProgress < 100
                ? `Uploading: ${uploadProgress}%`
                : "Analyzing pages..."}
            </p>
          </div>
        </Card>
      )}

      {/* STEP 3: Review and Confirm */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-[#F59E0B] shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed text-[#64748B]">
              <strong className="text-[#0F172A]">Verification Reminder:</strong>{" "}
              Review every medicine name, strength, and instruction against your original document. Only accepted medicines are saved to Supabase.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column: Document Preview */}
            <Card className="lg:col-span-5 p-5 lg:sticky lg:top-20 self-start">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Source Document ({extraction?.documentType || "unknown"})
                </h3>
                <Badge variant="neutral">{extractedItems.length} item(s)</Badge>
              </div>

              {selectedFile && previewUrl ? (
                <DocumentPreview file={selectedFile} previewUrl={previewUrl} />
              ) : remotePreviewMeta?.previewUrl ? (
                <div className="rounded-xl border border-slate-200 overflow-hidden bg-[#F8FAFC]">
                  {remotePreviewMeta.mimeType === "application/pdf" ? (
                    <iframe
                      title="Medical Document Preview"
                      src={remotePreviewMeta.previewUrl}
                      className="w-full h-96"
                    />
                  ) : (
                    <img
                      src={remotePreviewMeta.previewUrl}
                      alt={remotePreviewMeta.originalFilename || "Uploaded document"}
                      className="w-full max-h-96 object-contain"
                    />
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#64748B] py-8 text-center">
                  Document preview unavailable.
                </p>
              )}
            </Card>

            {/* Right Column: Extracted Medicine Cards */}
            <div className="lg:col-span-7 space-y-4">
              <Card padding="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="neutral">Total: {counts.totalCount}</Badge>
                    <Badge variant="success">
                      Accepted: {counts.acceptedCount}
                    </Badge>
                    <Badge variant="error">
                      Rejected: {counts.rejectedCount}
                    </Badge>
                    <Badge variant="warning">
                      Pending: {counts.pendingCount}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Check className="h-3.5 w-3.5" />}
                      onClick={handleAcceptAllValid}
                    >
                      Accept All Valid
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
                      leftIcon={<X className="h-3.5 w-3.5" />}
                      onClick={handleRejectAll}
                    >
                      Reject All
                    </Button>
                  </div>
                </div>
              </Card>

              {extractedItems.length === 0 ? (
                <Card className="p-8 text-center">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    No medicine entries were detected in this document.
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    You can add your medicines manually or upload a clearer photo.
                  </p>
                </Card>
              ) : (
                <div className="space-y-3">
                  {extractedItems.map((item) => (
                    <ExtractedMedicineCard
                      key={item.itemId}
                      item={item}
                      onAccept={handleAcceptOne}
                      onReject={handleRejectOne}
                      onUpdate={handleUpdateOne}
                    />
                  ))}
                </div>
              )}

              <Card padding="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="text-xs text-[#64748B]">
                    Only <strong className="text-[#0F172A]">{counts.acceptedCount}</strong>{" "}
                    accepted medicine(s) will be saved to Supabase. Rejected or pending items will not be saved.
                  </div>
                  <Button
                    variant="primary"
                    size="lg"
                    disabled={counts.acceptedCount === 0}
                    onClick={() => setConfirmDialogOpen(true)}
                  >
                    Confirm &amp; Save ({counts.acceptedCount})
                  </Button>
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Confirmation & Scheduling Handoff */}
      {step === 4 && confirmationResult && (
        <Card className="p-6 sm:p-10 max-w-3xl mx-auto">
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <h3 className="text-2xl font-extrabold text-[#0F172A]">
              {confirmationResult.acceptedCount} Accepted Medicine(s) Confirmed
            </h3>
            <p className="mt-2 text-sm text-[#64748B]">
              Saved {confirmationResult.createdMedicineIds.length} new medicine(s) with{" "}
              <strong className="text-[#0F172A]">OCR Confirmed</strong> source. Rejected:{" "}
              {confirmationResult.rejectedCount}. No schedules or reminders were created automatically.
            </p>
          </div>

          <div className="mt-6 space-y-2.5">
            {counts.acceptedItems.map((med) => (
              <div
                key={med.itemId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3"
              >
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {med.medicineName}{" "}
                    {med.strength && (
                      <span className="font-medium text-[#64748B]">
                        ({med.strength})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {[
                      med.medicineForm,
                      med.prescribedDosage,
                      med.frequencyText,
                      med.durationText,
                    ]
                      .filter(Boolean)
                      .join(" • ") || "Saved from OCR review"}
                  </p>
                </div>
                <Badge variant="primary">OCR Confirmed</Badge>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-teal-100 bg-teal-50/50 p-3.5 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
            <p className="text-xs text-[#0F766E]">
              Want to set daily timings? Click <strong>Create Medication Schedule</strong> to preselect these medicines and confirm dates, days, and times explicitly.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              size="lg"
              leftIcon={<CalendarClock className="h-4 w-4" />}
              onClick={handleScheduleConfirmed}
            >
              Create Medication Schedule
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => navigate("/medicines")}
            >
              View Medicines
            </Button>
            <Button variant="ghost" size="lg" onClick={handleResetWizard}>
              Upload Another Document
            </Button>
          </div>
        </Card>
      )}

      {/* Final Confirmation Dialog */}
      <ConfirmDialog
        isOpen={confirmDialogOpen}
        onClose={() => setConfirmDialogOpen(false)}
        onConfirm={handleConfirmSave}
        isLoading={isSaving}
        variant="primary"
        title="Confirm and save accepted medicines?"
        description={`Save ${counts.acceptedCount} accepted medicine(s) to your Supabase medicine collection? Rejected (${counts.rejectedCount}) and pending (${counts.pendingCount}) items will not be saved.`}
        confirmLabel="Save Confirmed Medicines"
      />

      {/* Manual Medicine Entry Modal */}
      <MedicineFormModal
        isOpen={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        onSave={handleManualEntrySave}
      />
    </motion.div>
  );
}
