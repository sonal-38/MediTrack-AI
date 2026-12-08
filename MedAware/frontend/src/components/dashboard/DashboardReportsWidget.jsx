import React from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowUpRight, Download, Eye, FileText } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui";
import { downloadDoctorReportPdf } from "../../services/pdfExportService";
import { formatIsoShortDate } from "../../utils/dateUtils";

export function DashboardReportsWidget({ latestReport, onOpenReportConfig }) {
  const navigate = useNavigate();

  const handleDownloadLatest = () => {
    if (!latestReport) return;
    try {
      const filename = downloadDoctorReportPdf(latestReport);
      toast.success(`Downloaded ${filename}`);
    } catch {
      toast.error("Unable to export PDF.");
    }
  };

  return (
    <Card>
      <CardHeader className="mb-3">
        <div>
          <CardTitle>Doctor Reports &amp; Analytics</CardTitle>
          <CardDescription>
            Prepare structured summaries or inspect deeper trends.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Button
            variant="primary"
            size="sm"
            leftIcon={<FileText className="h-3.5 w-3.5" />}
            onClick={onOpenReportConfig}
          >
            Generate Doctor Report
          </Button>
          <Button
            variant="outline"
            size="sm"
            rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
            onClick={() => navigate("/reports")}
          >
            View Detailed Analytics
          </Button>
        </div>

        {latestReport && (
          <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0D9488]">
                  Recently Generated Report
                </p>
                <p className="text-xs font-bold text-[#0F172A] truncate mt-0.5">
                  {latestReport.title}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {formatIsoShortDate(latestReport.startDate)} –{" "}
                  {formatIsoShortDate(latestReport.endDate)} •{" "}
                  {latestReport.referenceId}
                </p>
              </div>
              <Badge variant="warning" className="text-[10px]">
                DEMO
              </Badge>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                leftIcon={<Eye className="h-3.5 w-3.5" />}
                onClick={() =>
                  navigate(
                    `/reports/preview?reportId=${encodeURIComponent(
                      latestReport.id
                    )}`,
                    { state: { reportSnapshot: latestReport } }
                  )
                }
              >
                Preview
              </Button>
              <Button
                variant="subtle"
                size="sm"
                className="flex-1"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={handleDownloadLatest}
              >
                Download PDF
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
