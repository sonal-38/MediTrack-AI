import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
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
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { DocumentPreview } from "../components/medicines/DocumentPreview";
import { ExtractedMedicineCard } from "../components/medicines/ExtractedMedicineCard";
import { MedicineFormModal } from "../components/medicines/MedicineFormModal";
import { Badge, Button, Card } from "../components/ui";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { extractMedicines } from "../services/medicationService";
import { cn } from "../utils/cn";

const STEPS = [
  { id: 1, label: "Upload Document" },
  { id: 2, label: "Extract Medicines" },
  { id: 3, label: "Review and Confirm" },
  { id: 4, label: "Save Medicines" },
];

const OCR_LOADING_MESSAGES = [
  "Reading your medical document...",
  "Identifying medicine names...",
  "Preparing extracted information...",
];

const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "application/pdf"];
const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".pdf"];
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function createSampleDemoBillFile() {
  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="540" viewBox="0 0 760 540">
    <rect width="760" height="540" fill="#FFFFFF"/>
    <rect x="24" y="24" width="712" height="492" rx="16" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/>
    <rect x="48" y="48" width="664" height="68" rx="10" fill="#0D9488"/>
    <text x="72" y="82" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#FFFFFF">CITY CARE PHARMACY — SAMPLE BILL (DEMO)</text>
    <text x="72" y="104" font-family="Arial, sans-serif" font-size="13" fill="#CCFBF1">Fictional Demonstration Document for MedAware Phase 2 Preview</text>
    <text x="56" y="156" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0F172A">ITEMIZED MEDICINES</text>
    <line x1="56" y1="168" x2="704" y2="168" stroke="#E2E8F0" stroke-width="1.5"/>
    <text x="56" y="206" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#0F172A">1. Pantoprazole 40 mg Tablet</text>
    <text x="540" y="206" font-family="Arial, sans-serif" font-size="14" fill="#64748B">Qty: 30 tablets</text>
    <text x="56" y="254" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#0F172A">2. Rosuvastatin 10 mg Tablet</text>
    <text x="540" y="254" font-family="Arial, sans-serif" font-size="14" fill="#64748B">Qty: 30 tablets</text>
    <text x="56" y="302" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#0F172A">3. Guaifenesin Syrup</text>
    <text x="540" y="302" font-family="Arial, sans-serif" font-size="14" fill="#64748B">Qty: 100 ml bottle</text>
    <text x="56" y="350" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#0F172A">4. Vitamin B12 500 mcg Capsule</text>
    <text x="540" y="350" font-family="Arial, sans-serif" font-size="14" fill="#64748B">Qty: 60 capsules</text>
    <rect x="56" y="404" width="648" height="72" rx="10" fill="#F0FDFA" stroke="#99F6E4"/>
    <text x="76" y="435" font-family="Arial, sans-serif" font-size="13" fill="#0F766E">Note: Verify all medicine names and strengths against original prescription.</text>
    <text x="76" y="458" font-family="Arial, sans-serif" font-size="12" fill="#64748B">Demo bill image generated locally in browser memory.</text>
  </svg>`;
  const blob = new Blob([svgMarkup], { type: "image/svg+xml" });
  return new File([blob], "sample-pharmacy-bill-demo.svg", {
    type: "image/svg+xml",
  });
}

export default function ScanMedicalBillPage() {
  usePageTitle("Scan Medical Bill");
  const navigate = useNavigate();
  const { confirmExtractedMedicines } = useMedication();

  const fileInputRef = useRef(null);
  const [step, setStep] = useState(1);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState("");

  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [extractedItems, setExtractedItems] = useState([]);
  const [addMissingOpen, setAddMissingOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedMedicines, setSavedMedicines] = useState([]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    if (step !== 2) return undefined;
    const timer = setInterval(() => {
      setLoadingMsgIdx((prev) => (prev + 1) % OCR_LOADING_MESSAGES.length);
    }, 850);
    return () => clearInterval(timer);
  }, [step]);

  const validateAndAttachFile = (file) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const validType = ALLOWED_TYPES.includes(file.type);

    if (!validExt && !validType) {
      setFileError("Unsupported file format. Please upload a JPG, JPEG, PNG, or PDF file.");
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setFileError("File size exceeds 10 MB. Please choose a smaller document.");
      return;
    }

    setFileError("");
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(nextUrl);
  };

  const handleLoadSampleBill = () => {
    const sample = createSampleDemoBillFile();
    setFileError("");
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(sample);
    setPreviewUrl(URL.createObjectURL(sample));
    toast.success("Loaded fictional sample pharmacy bill.");
  };

  const handleRemoveFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl("");
    setFileError("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleStartExtraction = async () => {
    if (!selectedFile) {
      setFileError("Please upload a medical bill or prescription document first.");
      return;
    }

    setStep(2);
    setLoadingMsgIdx(0);
    try {
      const results = await extractMedicines(selectedFile);
      setExtractedItems(results);
      setStep(3);
    } catch {
      toast.error("Simulated extraction failed. Please try again.");
      setStep(1);
    }
  };

  const handleAcceptOne = (tempId) => {
    setExtractedItems((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, decision: "accepted" } : item
      )
    );
  };

  const handleRejectOne = (tempId) => {
    setExtractedItems((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, decision: "rejected" } : item
      )
    );
  };

  const handleUpdateOne = (tempId, updatedFields) => {
    setExtractedItems((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, ...updatedFields } : item
      )
    );
    toast.success("Extracted medicine details updated.");
  };

  const handleAcceptAll = () => {
    setExtractedItems((prev) =>
      prev.map((item) => ({ ...item, decision: "accepted" }))
    );
  };

  const handleRejectAll = () => {
    setExtractedItems((prev) =>
      prev.map((item) => ({ ...item, decision: "rejected" }))
    );
  };

  const handleAddMissingToReview = async (manualPayload) => {
    const newItem = {
      tempId: `manual-review-${Date.now()}`,
      name: manualPayload.name,
      genericName: manualPayload.genericName || "",
      strength: manualPayload.strength || "",
      quantity: "",
      form: manualPayload.form || "Tablet",
      reviewRequired: false,
      decision: "accepted",
    };
    setExtractedItems((prev) => [newItem, ...prev]);
    return newItem;
  };

  const counts = useMemo(() => {
    const accepted = extractedItems.filter((i) => i.decision === "accepted");
    const rejected = extractedItems.filter((i) => i.decision === "rejected");
    const pending = extractedItems.filter((i) => i.decision === "pending");
    return {
      acceptedCount: accepted.length,
      rejectedCount: rejected.length,
      pendingCount: pending.length,
      acceptedItems: accepted,
    };
  }, [extractedItems]);

  const handleSaveConfirmed = async () => {
    if (counts.acceptedCount === 0) {
      toast.error("Accept at least one medicine before saving.");
      return;
    }

    setIsSaving(true);
    try {
      const created = await confirmExtractedMedicines(counts.acceptedItems);
      setSavedMedicines(created);
      setStep(4);
      toast.success(
        `${created.length} confirmed medicine${created.length > 1 ? "s" : ""} saved.`
      );
    } catch {
      toast.error("Could not save confirmed medicines.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleScheduleConfirmed = () => {
    const ids = savedMedicines.map((m) => m.id);
    navigate(`/schedule?medicineIds=${encodeURIComponent(ids.join(","))}`, {
      state: { medicineIds: ids },
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {/* Top Back Link & Title */}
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
            <Badge variant="warning" dot>
              Demo Preview · Grok Vision OCR Coming Soon
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#64748B]">
            Upload a pharmacy receipt or prescription to review extracted medicine names before saving.
          </p>
        </div>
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

      {/* STEP 1: Upload Document */}
      {step === 1 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7 p-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const dropped = e.dataTransfer.files?.[0];
                validateAndAttachFile(dropped);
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
                Supported formats: JPG, JPEG, PNG, and PDF (max 10 MB)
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
                  leftIcon={<Sparkles className="h-4 w-4 text-[#0D9488]" />}
                  onClick={handleLoadSampleBill}
                >
                  Load Sample Demo Bill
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

            <div className="mt-5 rounded-xl border border-amber-200/80 bg-amber-50/60 p-4 flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-[#F59E0B] shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed text-[#64748B]">
                <strong className="text-[#0F172A]">Demonstration Simulation:</strong>{" "}
                Real OCR &amp; Flask backend processing are not connected yet. Clicking{" "}
                <strong className="text-[#0F172A]">Extract Medicines</strong> generates fictional sample results so you can test the review and confirmation workflow.
              </div>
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
                    Choose a file or load the sample demo bill to preview it here.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100">
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                disabled={!selectedFile}
                leftIcon={<FileScan className="h-4 w-4" />}
                onClick={handleStartExtraction}
              >
                Extract Medicines
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* STEP 2: Simulated OCR Loading */}
      {step === 2 && (
        <Card className="p-10 sm:p-14 text-center max-w-2xl mx-auto">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-[#0D9488]">
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
          </div>
          <Badge variant="primary" className="mb-3">
            Simulated OCR Preview
          </Badge>
          <h3 className="text-xl font-bold text-[#0F172A]">
            {OCR_LOADING_MESSAGES[loadingMsgIdx]}
          </h3>
          <p className="mt-2 text-sm text-[#64748B] max-w-md mx-auto">
            Preparing fictional demonstration items for your review. No actual OCR or external AI API call is being performed.
          </p>
          <div className="mt-6 mx-auto max-w-xs h-2 rounded-full bg-slate-100 overflow-hidden">
            <motion.div
              initial={{ width: "15%" }}
              animate={{ width: "100%" }}
              transition={{ duration: 2.3, ease: "easeInOut" }}
              className="h-full rounded-full bg-[#0D9488]"
            />
          </div>
        </Card>
      )}

      {/* STEP 3: Review and Confirm (Two-Column Layout) */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-[#F59E0B] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#0F172A]">
              <strong>Demonstration Data — Verify Before Saving:</strong>{" "}
              Always verify medicine names, strengths, and forms against your original prescription. MedAware does not infer dosage, frequency, or schedule timing from a medical bill.
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Left Column: Document Preview */}
            <Card className="lg:col-span-5 p-5 lg:sticky lg:top-24">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Uploaded Document
                </h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setStep(1)}
                >
                  Change File
                </Button>
              </div>
              <DocumentPreview file={selectedFile} previewUrl={previewUrl} />
            </Card>

            {/* Right Column: Extracted Medicine Cards */}
            <div className="lg:col-span-7 space-y-4">
              <Card padding="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Badge variant="success" dot>
                      Accepted: {counts.acceptedCount}
                    </Badge>
                    <Badge variant="error">
                      Rejected: {counts.rejectedCount}
                    </Badge>
                    {counts.pendingCount > 0 && (
                      <Badge variant="neutral">
                        Pending: {counts.pendingCount}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => setAddMissingOpen(true)}
                    >
                      Add Missing Medicine
                    </Button>
                    <Button
                      variant="subtle"
                      size="sm"
                      leftIcon={<Check className="h-3.5 w-3.5" />}
                      onClick={handleAcceptAll}
                    >
                      Accept All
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

              <div className="space-y-3">
                {extractedItems.map((item) => (
                  <ExtractedMedicineCard
                    key={item.tempId}
                    item={item}
                    onAccept={handleAcceptOne}
                    onReject={handleRejectOne}
                    onUpdate={handleUpdateOne}
                  />
                ))}
              </div>

              <Card padding="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="text-xs text-[#64748B]">
                    Only <strong className="text-[#0F172A]">{counts.acceptedCount}</strong>{" "}
                    accepted medicine(s) will be saved to My Medicines. Rejected items will be discarded.
                  </div>
                  <Button
                    variant="primary"
                    size="lg"
                    isLoading={isSaving}
                    disabled={counts.acceptedCount === 0}
                    onClick={handleSaveConfirmed}
                  >
                    Save Confirmed Medicines ({counts.acceptedCount})
                  </Button>
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Confirmation & Scheduling Handoff */}
      {step === 4 && (
        <Card className="p-6 sm:p-10 max-w-3xl mx-auto">
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <h3 className="text-2xl font-extrabold text-[#0F172A]">
              {savedMedicines.length}{" "}
              {savedMedicines.length === 1 ? "Medicine" : "Medicines"} Saved
              Successfully
            </h3>
            <p className="mt-2 text-sm text-[#64748B]">
              Confirmed medicines have been added to your collection with{" "}
              <strong className="text-[#0F172A]">Not Scheduled</strong> status. No reminders are created until you confirm a schedule.
            </p>
          </div>

          <div className="mt-6 space-y-2.5">
            {savedMedicines.map((med) => (
              <div
                key={med.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3"
              >
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {med.name}{" "}
                    {med.strength && (
                      <span className="font-medium text-[#64748B]">
                        ({med.strength})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {med.form}
                    {med.genericName ? ` • ${med.genericName}` : ""} • Source:{" "}
                    {med.source}
                  </p>
                </div>
                <Badge variant="warning">Not Scheduled</Badge>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-teal-100 bg-teal-50/50 p-3.5 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
            <p className="text-xs text-[#0F766E]">
              Ready to set daily reminder times? Click <strong>Schedule Medicines</strong> to continue to the scheduling view, or schedule them later anytime from My Medicines.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              size="lg"
              leftIcon={<CalendarClock className="h-4 w-4" />}
              onClick={handleScheduleConfirmed}
            >
              Schedule Medicines
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => navigate("/dashboard")}
            >
              Schedule Later
            </Button>
            <Button
              variant="ghost"
              size="lg"
              onClick={() => navigate("/medicines")}
            >
              Return to My Medicines
            </Button>
          </div>
        </Card>
      )}

      {/* Modal for adding missing medicine manually during OCR review */}
      <MedicineFormModal
        isOpen={addMissingOpen}
        onClose={() => setAddMissingOpen(false)}
        onSave={handleAddMissingToReview}
      />
    </motion.div>
  );
}
