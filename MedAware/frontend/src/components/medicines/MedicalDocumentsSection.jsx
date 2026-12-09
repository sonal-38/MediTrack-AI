import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ClipboardCheck,
  Eye,
  FileText,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardSkeleton,
  ConfirmDialog,
  EmptyState,
  Modal,
} from "../ui";
import {
  deleteDocument,
  extractMedicines,
  getDocumentPreview,
  getDocuments,
  retryExtraction,
} from "../../services/ocrService";

const PROCESSING_BADGE = {
  uploaded: { label: "Uploaded", variant: "neutral" },
  processing: { label: "Processing", variant: "info" },
  completed: { label: "Completed", variant: "success" },
  failed: { label: "Failed", variant: "error" },
};

const REVIEW_BADGE = {
  pending_review: { label: "Pending Review", variant: "warning" },
  partially_confirmed: { label: "Partially Confirmed", variant: "info" },
  confirmed: { label: "Confirmed", variant: "success" },
  rejected: { label: "Rejected", variant: "error" },
};

export function MedicalDocumentsSection() {
  const navigate = useNavigate();
  const [documents, setDocuments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [previewData, setPreviewData] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    let active = true;
    getDocuments({ page: 1, limit: 10 })
      .then((res) => {
        if (!active) return;
        setDocuments(res.items || []);
        setLoadError("");
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || "Unable to load medical documents.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleViewDocument = async (doc) => {
    setBusyId(doc.id);
    try {
      const preview = await getDocumentPreview(doc.id, { expiresIn: 300 });
      setPreviewData(preview);
    } catch (err) {
      toast.error(err?.message || "Unable to generate authorized document preview.");
    } finally {
      setBusyId("");
    }
  };

  const handleRetry = async (doc) => {
    setBusyId(doc.id);
    try {
      const res = doc.extractionId
        ? await retryExtraction(doc.extractionId)
        : await extractMedicines(doc.id, { consentGiven: true });
      toast.success("Extraction completed. Opening review...");
      setReloadTick((t) => t + 1);
      if (res.extraction?.id) {
        navigate(`/medicines/scan?extractionId=${encodeURIComponent(res.extraction.id)}`);
      }
    } catch (err) {
      toast.error(err?.message || "Retry failed. Please try again.");
      setReloadTick((t) => t + 1);
    } finally {
      setBusyId("");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteDocument(deleteTarget.id);
      toast.success("Document deleted. Confirmed medicines remain preserved.");
      setDeleteTarget(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      toast.error(err?.message || "Unable to delete document.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-[#0F172A]">
            Medical Documents &amp; Extraction History
          </h3>
          <p className="text-xs text-[#64748B]">
            Stored privately in Supabase Storage. Previews use short-lived authorized URLs and are never cached in browser storage.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => setReloadTick((t) => t + 1)}
        >
          Refresh
        </Button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center gap-2 text-xs text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {isLoading ? (
        <CardSkeleton className="h-44" />
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No uploaded medical documents yet"
          description="Upload a prescription or pharmacy bill using Scan Medical Bill to extract and review medicines."
          action={
            <Button variant="primary" onClick={() => navigate("/medicines/scan")}>
              Scan Medical Bill
            </Button>
          }
        />
      ) : (
        <Card padding="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Uploaded</th>
                  <th className="px-4 py-3">Processing</th>
                  <th className="px-4 py-3">Review Status</th>
                  <th className="px-4 py-3">Extracted / Confirmed</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {documents.map((doc) => {
                  const procMeta =
                    PROCESSING_BADGE[doc.processingStatus] ||
                    PROCESSING_BADGE.uploaded;
                  const revMeta = doc.reviewStatus
                    ? REVIEW_BADGE[doc.reviewStatus]
                    : null;
                  const isBusy = busyId === doc.id;
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-[#0F172A] max-w-[220px] truncate">
                        {doc.originalFilename}
                      </td>
                      <td className="px-4 py-3 capitalize text-[#64748B]">
                        {String(doc.documentType || "unknown").replace("_", " ")}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[#64748B]">
                        {doc.createdAt ? String(doc.createdAt).slice(0, 10) : "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge variant={procMeta.variant} dot>
                          {procMeta.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {revMeta ? (
                          <Badge variant={revMeta.variant}>{revMeta.label}</Badge>
                        ) : (
                          <span className="text-[#64748B]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-[#0F172A]">
                        {doc.extractedCount} / {doc.confirmedCount}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() => handleViewDocument(doc)}
                          >
                            View
                          </Button>
                          {doc.extractionId && doc.processingStatus === "completed" && (
                            <Button
                              variant="outline"
                              size="sm"
                              leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
                              onClick={() =>
                                navigate(
                                  `/medicines/scan?extractionId=${encodeURIComponent(doc.extractionId)}`
                                )
                              }
                            >
                              Review
                            </Button>
                          )}
                          {doc.processingStatus === "failed" && (
                            <Button
                              variant="outline"
                              size="sm"
                              isLoading={isBusy}
                              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                              onClick={() => handleRetry(doc)}
                            >
                              Retry
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
                            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                            onClick={() => setDeleteTarget(doc)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Short-Lived Signed URL Document Preview Modal */}
      <Modal
        isOpen={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={previewData?.originalFilename || "Document Preview"}
        description={`Authorized short-lived preview (expires in ${previewData?.expiresInSeconds || 300}s).`}
        maxWidth="max-w-3xl"
      >
        {previewData?.previewUrl && (
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-[#F8FAFC]">
            {previewData.mimeType === "application/pdf" ? (
              <iframe
                title="Authorized PDF Preview"
                src={previewData.previewUrl}
                className="w-full h-[500px]"
              />
            ) : (
              <img
                src={previewData.previewUrl}
                alt={previewData.originalFilename || "Medical document"}
                className="w-full max-h-[500px] object-contain"
              />
            )}
          </div>
        )}
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={Boolean(deleteTarget && busyId === deleteTarget.id)}
        title="Delete uploaded medical document?"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.originalFilename}" from private storage? Previously confirmed medicines and medication history will remain preserved.`
            : ""
        }
        confirmLabel="Delete Document"
      />
    </section>
  );
}
