import React, { useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowLeft, Download, Printer, Share2, ShieldAlert } from "lucide-react";
import { BrandLogo } from "../assets/HealthcareIllustrations";
import { ShareReportModal } from "../components/reports/ShareReportModal";
import { Badge, Button, Card } from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useMedication } from "../hooks/useMedication";
import { usePageTitle } from "../hooks/usePageTitle";
import { downloadDoctorReportPdf } from "../services/pdfExportService";
import {
  buildReportSnapshot,
  getGeneratedReportById,
} from "../services/reportService";
import { addDaysIso, formatIsoShortDate } from "../utils/dateUtils";

export default function ReportPreviewPage() {
  usePageTitle("Doctor Report Preview");
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const {
    medicines,
    schedules,
    doseLogs,
    symptomReports,
    preferences,
    todayIso,
  } = useMedication();

  const report = useMemo(() => {
    if (location.state?.reportSnapshot) {
      return location.state.reportSnapshot;
    }
    const reportId = searchParams.get("reportId");
    if (reportId) {
      const fromHistory = getGeneratedReportById(reportId);
      if (fromHistory) return fromHistory;
    }

    // Fallback default preview built cleanly from live shared records
    return buildReportSnapshot(
      {
        title: "Medication & Symptom Summary Report",
        startDate: addDaysIso(todayIso, -29),
        endDate: todayIso,
        patientName: user?.fullName || "Alex Morgan",
        doctorName: "",
        additionalNotes: "",
        selectedSections: [
          "patientInfo",
          "currentMedications",
          "medicationSchedules",
          "adherenceSummary",
          "missedAndSkipped",
          "symptomHistory",
          "medicationAssociations",
          "adherenceCharts",
          "symptomCharts",
          "additionalNotes",
        ],
      },
      { medicines, schedules, doseLogs, symptomReports, preferences }
    );
  }, [
    location.state,
    searchParams,
    todayIso,
    user,
    medicines,
    schedules,
    doseLogs,
    symptomReports,
    preferences,
  ]);

  const [isExporting, setIsExporting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const has = (sectionId) => report.selectedSections.includes(sectionId);
  const showMedTable = has("currentMedications") || has("medicationSchedules");

  const handleDownloadPdf = () => {
    setIsExporting(true);
    try {
      const filename = downloadDoctorReportPdf(report);
      toast.success(`Downloaded ${filename}`);
    } catch {
      toast.error("Unable to generate PDF in browser.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Screen-only Action Bar */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 max-w-[850px] mx-auto">
        <Link to="/reports">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Back to Reports
          </Button>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Printer className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            Print Report
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Share2 className="h-4 w-4" />}
            onClick={() => setShareOpen(true)}
          >
            Share Report
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isExporting}
            leftIcon={<Download className="h-4 w-4" />}
            onClick={handleDownloadPdf}
          >
            Download PDF
          </Button>
        </div>
      </div>

      {/* A4 Printable Medical Report Sheet */}
      <article className="relative mx-auto max-w-[850px] rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-elevated print:shadow-none print:border-0 print:p-0 overflow-hidden">
        {/* Subtle DEMO DATA Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.045]"
        >
          <span className="text-6xl sm:text-8xl font-black tracking-widest text-[#0F172A] -rotate-45">
            DEMO DATA
          </span>
        </div>

        <div className="relative z-10 space-y-7">
          {/* Header */}
          <header className="border-b-2 border-[#0D9488] pb-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <BrandLogo className="h-11 w-11 shrink-0" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                  MedGuardian AI
                </p>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                  Medication and Symptom Summary
                </h1>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {report.title}
                </p>
              </div>
            </div>

            <div className="text-xs text-[#64748B] sm:text-right space-y-1">
              <div>
                <Badge variant="warning">DEMO DATA</Badge>
              </div>
              <p>
                Report Reference:{" "}
                <strong className="text-[#0F172A]">{report.referenceId}</strong>
              </p>
              <p>
                Generated:{" "}
                <strong className="text-[#0F172A]">{report.generatedLabel}</strong>
              </p>
              <p>
                Period:{" "}
                <strong className="text-[#0F172A]">
                  {formatIsoShortDate(report.startDate)} –{" "}
                  {formatIsoShortDate(report.endDate)}
                </strong>
              </p>
            </div>
          </header>

          {/* Section 1: Patient Information */}
          {has("patientInfo") && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#0D9488]">
                1. Patient Information
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs">
                <div>
                  <p className="text-[#64748B]">Patient Name</p>
                  <p className="mt-0.5 font-bold text-[#0F172A]">
                    {report.patientInfo.patientName}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Clinician / Doctor</p>
                  <p className="mt-0.5 font-bold text-[#0F172A]">
                    {report.patientInfo.doctorName}
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Reporting Timezone</p>
                  <p className="mt-0.5 font-bold text-[#0F172A]">
                    {report.patientInfo.timezone}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Section 2: Medication Summary */}
          {showMedTable && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#0D9488]">
                2. Medication Summary
              </h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-bold">
                      <th className="px-3 py-2.5">Medicine</th>
                      <th className="px-3 py-2.5">Generic Name</th>
                      <th className="px-3 py-2.5">Strength</th>
                      <th className="px-3 py-2.5">Prescribed Dosage</th>
                      {has("medicationSchedules") && (
                        <>
                          <th className="px-3 py-2.5">Scheduled Timings</th>
                          <th className="px-3 py-2.5">Selected Days</th>
                        </>
                      )}
                      <th className="px-3 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.medicationRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-3 py-4 text-center text-[#64748B]"
                        >
                          No medications recorded.
                        </td>
                      </tr>
                    ) : (
                      report.medicationRows.map((m) => (
                        <tr key={m.id}>
                          <td className="px-3 py-2.5 font-bold text-[#0F172A]">
                            {m.name}
                          </td>
                          <td className="px-3 py-2.5 text-[#64748B]">
                            {m.genericName}
                          </td>
                          <td className="px-3 py-2.5 text-[#0F172A]">
                            {m.strength}
                          </td>
                          <td className="px-3 py-2.5 text-[#64748B]">
                            {m.prescribedDosage}
                          </td>
                          {has("medicationSchedules") && (
                            <>
                              <td className="px-3 py-2.5 text-[#0F172A]">
                                {m.scheduledTimings}
                              </td>
                              <td className="px-3 py-2.5 text-[#64748B]">
                                {m.selectedDays}
                              </td>
                            </>
                          )}
                          <td className="px-3 py-2.5 font-semibold text-[#0F172A]">
                            {m.status}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section 3: Medication Adherence Summary */}
          {has("adherenceSummary") && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#0D9488]">
                3. Medication Adherence Summary
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                  <p className="text-[#64748B]">Eligible Doses</p>
                  <p className="mt-1 text-lg font-extrabold text-[#0F172A]">
                    {report.adherenceSummary.totalScheduled}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="text-emerald-800">Taken</p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-700">
                    {report.adherenceSummary.taken}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/50 p-3">
                  <p className="text-red-800">Missed</p>
                  <p className="mt-1 text-lg font-extrabold text-[#EF4444]">
                    {report.adherenceSummary.missed}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[#64748B]">Skipped</p>
                  <p className="mt-1 text-lg font-extrabold text-[#0F172A]">
                    {report.adherenceSummary.skipped}
                  </p>
                </div>
                <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 col-span-2 sm:col-span-1">
                  <p className="text-[#0F766E]">Adherence %</p>
                  <p className="mt-1 text-lg font-extrabold text-[#0D9488]">
                    {report.adherenceSummary.adherenceLabel}
                  </p>
                </div>
              </div>

              {has("adherenceCharts") &&
                report.dailyAdherenceChart?.length > 0 && (
                  <Card padding="p-4" className="border-slate-200">
                    <p className="text-xs font-bold text-[#0F172A] mb-2">
                      Daily Adherence Trend (%)
                    </p>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={report.dailyAdherenceChart}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 10, fill: "#64748B" }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            domain={[0, 100]}
                            unit="%"
                            tick={{ fontSize: 10, fill: "#64748B" }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip />
                          <Line
                            type="monotone"
                            dataKey="adherencePercentage"
                            stroke="#0D9488"
                            strokeWidth={2}
                            dot={{ r: 2.5 }}
                            connectNulls={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                )}
            </section>
          )}

          {/* Section 4: Missed and Skipped Doses */}
          {has("missedAndSkipped") && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#0D9488]">
                4. Missed and Skipped Doses
              </h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-bold">
                      <th className="px-3 py-2.5">Medicine</th>
                      <th className="px-3 py-2.5">Scheduled Date &amp; Time</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">Skip Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.missedAndSkippedRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-4 text-center text-[#64748B]"
                        >
                          No missed or skipped doses in this reporting period.
                        </td>
                      </tr>
                    ) : (
                      report.missedAndSkippedRows.map((d) => (
                        <tr key={d.id}>
                          <td className="px-3 py-2.5 font-bold text-[#0F172A]">
                            {d.medicineName}{" "}
                            {d.strength ? `(${d.strength})` : ""}
                          </td>
                          <td className="px-3 py-2.5 text-[#0F172A]">
                            {formatIsoShortDate(d.scheduledDate)} • {d.scheduledTime}
                          </td>
                          <td className="px-3 py-2.5 capitalize font-semibold">
                            {d.status}
                          </td>
                          <td className="px-3 py-2.5 text-[#64748B]">
                            {d.skipReason}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section 5: Symptom History */}
          {has("symptomHistory") && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#0D9488]">
                5. Symptom History
              </h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-bold">
                      <th className="px-3 py-2.5">Symptom</th>
                      <th className="px-3 py-2.5">Reported Date</th>
                      <th className="px-3 py-2.5">Severity</th>
                      <th className="px-3 py-2.5">Onset</th>
                      <th className="px-3 py-2.5">Duration</th>
                      <th className="px-3 py-2.5">Resolution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.symptomRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-3 py-4 text-center text-[#64748B]"
                        >
                          No confirmed symptom episodes in this reporting period.
                        </td>
                      </tr>
                    ) : (
                      report.symptomRows.map((s) => (
                        <tr key={s.id}>
                          <td className="px-3 py-2.5 font-bold text-[#0F172A]">
                            {s.symptomName}
                          </td>
                          <td className="px-3 py-2.5 text-[#64748B]">
                            {formatIsoShortDate(s.reportedDate)}
                          </td>
                          <td className="px-3 py-2.5 text-[#0F172A]">
                            {s.severity}
                          </td>
                          <td className="px-3 py-2.5 text-[#64748B]">
                            {s.onset}
                          </td>
                          <td className="px-3 py-2.5 text-[#64748B]">
                            {s.duration}
                          </td>
                          <td className="px-3 py-2.5 capitalize font-semibold text-[#0F172A]">
                            {s.resolutionStatus}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {has("symptomCharts") &&
                report.symptomFrequencyChart?.length > 0 && (
                  <Card padding="p-4" className="border-slate-200">
                    <p className="text-xs font-bold text-[#0F172A] mb-2">
                      Symptom Frequency (Confirmed Episodes)
                    </p>
                    <div className="h-40 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={report.symptomFrequencyChart}
                          layout="vertical"
                          margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#E2E8F0"
                            horizontal={false}
                          />
                          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                          <YAxis
                            type="category"
                            dataKey="symptomName"
                            width={100}
                            tick={{ fontSize: 10 }}
                          />
                          <Tooltip />
                          <Bar
                            dataKey="episodes"
                            fill="#0D9488"
                            radius={[0, 4, 4, 0]}
                            barSize={16}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                )}
            </section>
          )}

          {/* Section 6: Possible Medication Associations */}
          {has("medicationAssociations") && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#0D9488]">
                6. Possible Medication Associations
              </h2>
              <p className="text-xs text-[#64748B]">
                These associations are informational comparisons only and are not confirmed adverse drug reactions.
              </p>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[#64748B] font-bold">
                      <th className="px-3 py-2.5">Medicine</th>
                      <th className="px-3 py-2.5">Associated Symptom</th>
                      <th className="px-3 py-2.5">Episodes</th>
                      <th className="px-3 py-2.5">Data Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.associationRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-4 text-center text-[#64748B]"
                        >
                          No matching associations recorded in the available demo dataset.
                        </td>
                      </tr>
                    ) : (
                      report.associationRows.map((a) => (
                        <tr key={a.id}>
                          <td className="px-3 py-2.5 font-bold text-[#0F172A]">
                            {a.medicineName} {a.strength ? `(${a.strength})` : ""}
                          </td>
                          <td className="px-3 py-2.5 text-[#0F172A]">
                            {a.associatedSymptom}
                          </td>
                          <td className="px-3 py-2.5 text-[#0F172A]">
                            {a.episodeCount}
                          </td>
                          <td className="px-3 py-2.5 text-[#64748B]">
                            {a.dataSource} ({a.associationStatus})
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section 7: Patient Notes */}
          {has("additionalNotes") && (
            <section className="space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#0D9488]">
                7. Patient Notes
              </h2>
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                {report.additionalNotes || "No additional patient notes provided."}
              </div>
            </section>
          )}

          {/* Footer Disclaimer */}
          <footer className="border-t border-slate-200 pt-4 flex items-start gap-2.5 text-xs text-[#64748B]">
            <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <p className="leading-relaxed">{report.disclaimer}</p>
          </footer>
        </div>
      </article>

      <ShareReportModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        initialReport={report}
      />
    </div>
  );
}
