import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatIsoShortDate } from "../utils/dateUtils.js";

const PAGE_WIDTH = 210; // A4 width in mm
const PAGE_HEIGHT = 297; // A4 height in mm
const MARGIN_X = 14;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const BOTTOM_LIMIT = PAGE_HEIGHT - 22;

function getLastTableY(doc, fallbackY) {
  return doc.lastAutoTable && typeof doc.lastAutoTable.finalY === "number"
    ? doc.lastAutoTable.finalY + 8
    : fallbackY;
}

function ensureSpace(doc, currentY, neededMm) {
  if (currentY + neededMm > BOTTOM_LIMIT) {
    doc.addPage();
    return 18;
  }
  return currentY;
}

function drawSectionHeading(doc, currentY, title) {
  let y = ensureSpace(doc, currentY, 16);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(13, 148, 136); // #0D9488
  doc.text(title, MARGIN_X, y);
  doc.setDrawColor(204, 251, 241);
  doc.setLineWidth(0.4);
  doc.line(MARGIN_X, y + 1.8, PAGE_WIDTH - MARGIN_X, y + 1.8);
  return y + 7;
}

function drawAdherenceVectorChart(doc, startY, dailyAdherence = []) {
  const validRows = dailyAdherence.slice(-14);
  if (validRows.length === 0) return startY;

  let y = ensureSpace(doc, startY, 52);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text("Daily Adherence Trend (%) — Recent Window", MARGIN_X, y);
  y += 4;

  const boxX = MARGIN_X;
  const boxY = y;
  const boxW = CONTENT_WIDTH;
  const boxH = 38;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(boxX, boxY, boxW, boxH, 2, 2, "FD");

  const plotX = boxX + 10;
  const plotY = boxY + 5;
  const plotW = boxW - 14;
  const plotH = 24;

  // Baseline 0% & 100% guides
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(plotX, plotY, plotX + plotW, plotY);
  doc.line(plotX, plotY + plotH, plotX + plotW, plotY + plotH);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text("100%", boxX + 2, plotY + 2);
  doc.text("0%", boxX + 4, plotY + plotH);

  const barStep = plotW / validRows.length;
  const barW = Math.min(7, barStep * 0.62);

  validRows.forEach((row, idx) => {
    const cx = plotX + idx * barStep + (barStep - barW) / 2;
    if (row.adherencePercentage !== null && row.adherencePercentage !== undefined) {
      const h = (row.adherencePercentage / 100) * plotH;
      doc.setFillColor(13, 148, 136);
      doc.rect(cx, plotY + (plotH - h), barW, Math.max(0.8, h), "F");
    } else {
      doc.setFillColor(203, 213, 225);
      doc.rect(cx, plotY + plotH - 1.5, barW, 1.5, "F");
    }

    if (idx % Math.ceil(validRows.length / 7) === 0 || idx === validRows.length - 1) {
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(String(row.label || "").slice(0, 6), cx, boxY + boxH - 2.5);
    }
  });

  return boxY + boxH + 7;
}

function drawSymptomFrequencyVectorChart(doc, startY, frequencyRows = []) {
  const rows = frequencyRows.slice(0, 6);
  if (rows.length === 0) return startY;

  const needed = 16 + rows.length * 7;
  let y = ensureSpace(doc, startY, needed);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text("Symptom Frequency (Confirmed Episodes)", MARGIN_X, y);
  y += 5;

  const maxEpisodes = Math.max(1, ...rows.map((r) => r.episodes || 0));
  const labelW = 44;
  const barMaxW = CONTENT_WIDTH - labelW - 18;

  rows.forEach((row) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(row.symptomName).slice(0, 24), MARGIN_X, y + 3.5);

    const w = ((row.episodes || 0) / maxEpisodes) * barMaxW;
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(MARGIN_X + labelW, y, barMaxW, 4.5, 1, 1, "F");
    doc.setFillColor(13, 148, 136);
    doc.roundedRect(MARGIN_X + labelW, y, Math.max(2, w), 4.5, 1, 1, "F");

    doc.setFont("helvetica", "bold");
    doc.setTextColor(100, 116, 139);
    doc.text(String(row.episodes), MARGIN_X + labelW + barMaxW + 4, y + 3.5);
    y += 7;
  });

  return y + 4;
}

export function buildPdfFilename(report) {
  const ym = (report.endDate || report.generatedAt || new Date().toISOString()).slice(0, 7);
  return `MedGuardian_Health_Report_${ym}.pdf`;
}

export function generateDoctorReportPdf(report) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const has = (id) => (report.selectedSections || []).includes(id);

  // Header Banner
  doc.setFillColor(13, 148, 136);
  doc.rect(0, 0, PAGE_WIDTH, 28, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text("MedGuardian AI", MARGIN_X, 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Medication and Symptom Summary", MARGIN_X, 17);

  doc.setFontSize(8.5);
  doc.text(String(report.title || ""), MARGIN_X, 23);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text(`Ref: ${report.referenceId}`, PAGE_WIDTH - MARGIN_X, 11, {
    align: "right",
  });
  doc.setFont("helvetica", "normal");
  doc.text(`Generated: ${report.generatedLabel}`, PAGE_WIDTH - MARGIN_X, 16.5, {
    align: "right",
  });
  doc.text(
    `Period: ${formatIsoShortDate(report.startDate)} - ${formatIsoShortDate(report.endDate)}`,
    PAGE_WIDTH - MARGIN_X,
    22,
    { align: "right" }
  );

  let y = 37;

  // 1. Patient Information
  if (has("patientInfo")) {
    y = drawSectionHeading(doc, y, "1. Patient Information");
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: "grid",
      styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [15, 23, 42] },
      headStyles: { fillColor: [248, 250, 252], textColor: [100, 116, 139], fontStyle: "bold" },
      head: [["Patient Name", "Clinician / Doctor", "Timezone"]],
      body: [
        [
          report.patientInfo?.patientName || "Not specified",
          report.patientInfo?.doctorName || "Not specified",
          report.patientInfo?.timezone || "Asia/Kolkata",
        ],
      ],
    });
    y = getLastTableY(doc, y + 18);
  }

  // 2. Medication Summary
  if (has("currentMedications") || has("medicationSchedules")) {
    y = drawSectionHeading(doc, y, "2. Medication Summary");
    const includeSchedules = has("medicationSchedules");
    const head = includeSchedules
      ? [["Medicine", "Generic", "Strength", "Dosage", "Timings", "Days", "Status"]]
      : [["Medicine", "Generic", "Strength", "Dosage", "Status"]];

    const body =
      report.medicationRows?.length > 0
        ? report.medicationRows.map((m) =>
            includeSchedules
              ? [
                  m.name,
                  m.genericName || "—",
                  m.strength || "—",
                  m.prescribedDosage || "As prescribed",
                  m.scheduledTimings || "Not scheduled",
                  m.selectedDays || "—",
                  m.status,
                ]
              : [
                  m.name,
                  m.genericName || "—",
                  m.strength || "—",
                  m.prescribedDosage || "As prescribed",
                  m.status,
                ]
          )
        : [[includeSchedules ? "No medications recorded." : "No medications recorded."]];

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: "striped",
      showHead: "everyPage",
      styles: { fontSize: 8, cellPadding: 2.2, overflow: "linebreak", textColor: [15, 23, 42] },
      headStyles: { fillColor: [13, 148, 136], textColor: [255, 255, 255], fontStyle: "bold" },
      head,
      body,
    });
    y = getLastTableY(doc, y + 24);
  }

  // 3. Adherence Summary
  if (has("adherenceSummary")) {
    y = drawSectionHeading(doc, y, "3. Medication Adherence Summary");
    const s = report.adherenceSummary || {};
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: "grid",
      styles: { fontSize: 8.5, cellPadding: 2.5, halign: "center", textColor: [15, 23, 42] },
      headStyles: { fillColor: [248, 250, 252], textColor: [100, 116, 139], fontStyle: "bold" },
      head: [["Eligible Doses", "Taken", "Missed", "Skipped", "Adherence %"]],
      body: [
        [
          String(s.totalScheduled ?? 0),
          String(s.taken ?? 0),
          String(s.missed ?? 0),
          String(s.skipped ?? 0),
          s.adherenceLabel || "Unavailable",
        ],
      ],
    });
    y = getLastTableY(doc, y + 18);

    if (has("adherenceCharts")) {
      y = drawAdherenceVectorChart(doc, y, report.dailyAdherenceChart);
    }
  }

  // 4. Missed and Skipped Doses
  if (has("missedAndSkipped")) {
    y = drawSectionHeading(doc, y, "4. Missed and Skipped Doses");
    const rows =
      report.missedAndSkippedRows?.length > 0
        ? report.missedAndSkippedRows.map((d) => [
            `${d.medicineName}${d.strength ? ` (${d.strength})` : ""}`,
            `${formatIsoShortDate(d.scheduledDate)} • ${d.scheduledTime}`,
            String(d.status).toUpperCase(),
            d.skipReason || "—",
          ])
        : [["No missed or skipped doses recorded in this period.", "", "", ""]];

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: "striped",
      showHead: "everyPage",
      styles: { fontSize: 8, cellPadding: 2.2, overflow: "linebreak", textColor: [15, 23, 42] },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: "bold" },
      head: [["Medicine", "Scheduled Date & Time", "Status", "Skip Reason"]],
      body: rows,
    });
    y = getLastTableY(doc, y + 20);
  }

  // 5. Symptom History
  if (has("symptomHistory")) {
    y = drawSectionHeading(doc, y, "5. Symptom History");
    const rows =
      report.symptomRows?.length > 0
        ? report.symptomRows.map((s) => [
            s.symptomName,
            formatIsoShortDate(s.reportedDate),
            s.severity || "Not specified",
            s.onset || "Not specified",
            s.duration || "Not specified",
            s.resolutionStatus || "ongoing",
          ])
        : [["No confirmed symptom episodes in this period.", "", "", "", "", ""]];

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: "striped",
      showHead: "everyPage",
      styles: { fontSize: 8, cellPadding: 2.2, overflow: "linebreak", textColor: [15, 23, 42] },
      headStyles: { fillColor: [13, 148, 136], textColor: [255, 255, 255], fontStyle: "bold" },
      head: [["Symptom", "Reported Date", "Severity", "Onset", "Duration", "Resolution"]],
      body: rows,
    });
    y = getLastTableY(doc, y + 22);

    if (has("symptomCharts")) {
      y = drawSymptomFrequencyVectorChart(doc, y, report.symptomFrequencyChart);
    }
  }

  // 6. Possible Medication Associations
  if (has("medicationAssociations")) {
    y = drawSectionHeading(doc, y, "6. Possible Medication Associations");
    const rows =
      report.associationRows?.length > 0
        ? report.associationRows.map((a) => [
            `${a.medicineName}${a.strength ? ` (${a.strength})` : ""}`,
            a.associatedSymptom,
            String(a.episodeCount),
            `${a.dataSource} (${a.associationStatus})`,
          ])
        : [["No matching associations recorded in the available demo dataset.", "", "", ""]];

    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X },
      theme: "striped",
      showHead: "everyPage",
      styles: { fontSize: 8, cellPadding: 2.2, overflow: "linebreak", textColor: [15, 23, 42] },
      headStyles: { fillColor: [100, 116, 139], textColor: [255, 255, 255], fontStyle: "bold" },
      head: [["Medicine", "Associated Symptom", "Episodes", "Data Source & Status"]],
      body: rows,
    });
    y = getLastTableY(doc, y + 20);
  }

  // 7. Patient Notes
  if (has("additionalNotes")) {
    y = drawSectionHeading(doc, y, "7. Patient Notes");
    const noteText = report.additionalNotes || "No additional patient notes provided.";
    const wrapped = doc.splitTextToSize(noteText, CONTENT_WIDTH - 6);
    const boxH = Math.max(12, wrapped.length * 4.5 + 6);
    y = ensureSpace(doc, y, boxH + 4);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, boxH, 2, 2, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(wrapped, MARGIN_X + 3, y + 5.5);
    y += boxH + 8;
  }

  // Disclaimer Box
  const disclaimerLines = doc.splitTextToSize(
    report.disclaimer || "",
    CONTENT_WIDTH - 6
  );
  const discH = disclaimerLines.length * 4 + 6;
  y = ensureSpace(doc, y, discH + 4);
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(253, 230, 138);
  doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, discH, 2, 2, "FD");
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(disclaimerLines, MARGIN_X + 3, y + 5);

  // Add DEMO DATA watermark & page numbers across ALL pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);

    // Subtle DEMO DATA watermark
    doc.saveGraphicsState();
    doc.setTextColor(232, 236, 242);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(34);
    doc.text("DEMO DATA", PAGE_WIDTH / 2, PAGE_HEIGHT / 2 + 10, {
      align: "center",
      angle: 35,
    });
    doc.restoreGraphicsState();

    // Footer page number
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `MedGuardian AI • ${report.referenceId} • DEMO DATA`,
      MARGIN_X,
      PAGE_HEIGHT - 10
    );
    doc.text(`Page ${p} of ${totalPages}`, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 10, {
      align: "right",
    });
  }

  return doc;
}

export function downloadDoctorReportPdf(report) {
  const doc = generateDoctorReportPdf(report);
  const filename = buildPdfFilename(report);
  doc.save(filename);
  return filename;
}

export function createDoctorReportPdfFile(report) {
  const doc = generateDoctorReportPdf(report);
  const filename = buildPdfFilename(report);
  const blob = doc.output("blob");
  return new File([blob], filename, { type: "application/pdf" });
}
