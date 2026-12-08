import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Download, Eye, FileText, Share2, Trash2 } from "lucide-react";
import { REPORT_SECTIONS_META } from "./reportConstants";
import { ShareReportModal } from "./ShareReportModal";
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
} from "../ui";
import { downloadDoctorReportPdf } from "../../services/pdfExportService";
import { formatIsoShortDate } from "../../utils/dateUtils";

const SECTION_LABEL_MAP = Object.fromEntries(
  REPORT_SECTIONS_META.map((s) => [s.id, s.label])
);

export function ReportHistoryList({ reports = [], onDeleteReport, onCreateNew }) {
  const navigate = useNavigate();
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [shareTarget, setShareTarget] = useState(null);

  const handleDownload = (report) => {
    try {
      const filename = downloadDoctorReportPdf(report);
      toast.success(`Downloaded ${filename}`);
    } catch {
      toast.error("Unable to download PDF.");
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    onDeleteReport(deleteTarget.id);
    toast.success(`Deleted "${deleteTarget.title}" from report history.`);
    setDeleteTarget(null);
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Generated Report History</CardTitle>
          <CardDescription>
            Immutable snapshots of previously generated doctor reports. Changes to current records do not alter past snapshots.
          </CardDescription>
        </div>
        <Badge variant="primary">{reports.length} saved</Badge>
      </CardHeader>

      <CardContent>
        {reports.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No generated reports yet"
            description="Configure and generate a doctor report to keep a downloadable snapshot here."
            action={
              <Button variant="primary" size="sm" onClick={onCreateNew}>
                Configure New Report
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {reports.map((report) => (
              <div
                key={report.id}
                className="rounded-xl border border-slate-200/90 bg-[#F8FAFC] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-[#0F172A]">
                      {report.title}
                    </h4>
                    <Badge variant="primary">{report.referenceId}</Badge>
                    <Badge variant="warning">DEMO DATA</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                    <span>
                      Period:{" "}
                      <strong className="text-[#0F172A]">
                        {formatIsoShortDate(report.startDate)} –{" "}
                        {formatIsoShortDate(report.endDate)}
                      </strong>
                    </span>
                    <span>
                      Generated:{" "}
                      <strong className="text-[#0F172A]">
                        {report.generatedLabel}
                      </strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(report.selectedSections || []).map((secId) => (
                      <Badge key={secId} variant="neutral" className="text-[10px]">
                        {SECTION_LABEL_MAP[secId] || secId}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    onClick={() =>
                      navigate(
                        `/reports/preview?reportId=${encodeURIComponent(report.id)}`,
                        { state: { reportSnapshot: report } }
                      )
                    }
                  >
                    Preview
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<Share2 className="h-3.5 w-3.5" />}
                    onClick={() => setShareTarget(report)}
                  >
                    Share
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => handleDownload(report)}
                  >
                    Download
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteTarget(report)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete generated report?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.title}" (${deleteTarget.referenceId}) from your report history?`
            : ""
        }
        confirmLabel="Delete Report"
      />

      <ShareReportModal
        isOpen={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        initialReport={shareTarget}
        onOpenCustomize={onCreateNew}
      />
    </Card>
  );
}
