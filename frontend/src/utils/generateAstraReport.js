import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { getActiveOperator } from "./operatorAuth";

function getRiskPalette(riskLevel = "") {
  const r = String(riskLevel).toUpperCase();
  if (
    r.includes("CRITICAL") ||
    r.includes("HIGH") ||
    r.includes("SEVERE") ||
    r.includes("UNHEALTHY") ||
    r.includes("ANOMALY") ||
    r.includes("DEGRADED")
  ) {
    return { fill: [220, 38, 38], text: [255, 255, 255] }; // RED
  }
  if (
    r.includes("MODERATE") ||
    r.includes("WARNING") ||
    r.includes("ELEVATED") ||
    r.includes("CAUTION")
  ) {
    return { fill: [217, 119, 6], text: [255, 255, 255] }; // AMBER
  }
  return { fill: [22, 163, 74], text: [255, 255, 255] }; // GREEN
}

function ensureSpace(doc, cursorY, neededMm) {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (cursorY + neededMm > pageHeight - 20) {
    doc.addPage();
    return 18;
  }
  return cursorY;
}

export function generateAstraReport({
  moduleName,
  reportTitle,
  statusLabel = "LIVE TELEMETRY",
  location = "Global / Regional",
  coordinates = "—",
  polygonSummary = "",
  providers = [],
  kpis = [],
  tables = [],
  recommendations = [],
  advisoryTitle = "Plain-Language Advisory",
  advisoryText = "",
  filenamePrefix = "astra-report",
}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // 1. Branded Top Banner (#0F172A)
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("ASTRA AI — EXECUTIVE INTELLIGENCE BRIEFING", margin, 11.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`${moduleName}${reportTitle ? `  •  ${reportTitle}` : ""}`, margin, 18.5);

  const activeOp = getActiveOperator();
  if (activeOp) {
    doc.setFontSize(8);
    doc.setTextColor(167, 243, 208);
    doc.text(`Prepared for: ${activeOp.name} (${activeOp.email})`, margin, 24.5);
  }

  // Right-aligned Status / Risk Pill with safe dynamic width
  const pillText = String(statusLabel || "ACTIVE").toUpperCase().slice(0, 26);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  const pillWidth = Math.min(64, Math.max(24, doc.getTextWidth(pillText) + 9));
  const pillX = pageWidth - margin - pillWidth;
  const palette = getRiskPalette(pillText);
  doc.setFillColor(...palette.fill);
  doc.roundedRect(pillX, 8, pillWidth, 8, 2.5, 2.5, "F");
  doc.setTextColor(...palette.text);
  doc.text(pillText, pillX + pillWidth / 2, 13.3, { align: "center" });

  let y = 34;

  // 2. Mission Metadata Grid (2-Column Bordered Box)
  const now = new Date();
  const utcStr = now.toISOString().replace("T", " ").slice(0, 19) + " UTC";
  const localStr = now.toLocaleString();
  const providerList = providers.length > 0 ? providers.join(", ") : "Live Telemetry";

  const metaRows = [
    { label: "Location & Coordinates", val: `${location} (${coordinates})` },
    { label: "Generated Timestamp", val: `${utcStr} | Local: ${localStr}` },
    { label: "Drawn Boundary / Area", val: polygonSummary || "Default / Regional Scope" },
    { label: "Active Live Data Providers", val: providerList },
  ];

  const colW = contentWidth / 2;
  const rowH = 13;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentWidth, rowH * 2, 2, 2, "FD");
  doc.line(margin + colW, y, margin + colW, y + rowH * 2);
  doc.line(margin, y + rowH, margin + contentWidth, y + rowH);

  metaRows.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cellX = margin + col * colW + 3;
    const cellY = y + row * rowH + 4.5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(item.label.toUpperCase(), cellX, cellY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(String(item.val), colW - 6);
    doc.text(wrapped[0] || "—", cellX, cellY + 4.8);
  });

  y += rowH * 2 + 6;

  // 3. 4-Card KPI Summary Strip
  if (kpis.length > 0) {
    const cards = kpis.slice(0, 4);
    const gap = 3;
    const cardW = (contentWidth - gap * (cards.length - 1)) / cards.length;
    const cardH = 19;
    y = ensureSpace(doc, y, cardH + 4);

    cards.forEach((k, i) => {
      const cx = margin + i * (cardW + gap);
      doc.setDrawColor(203, 213, 225);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(cx, y, cardW, cardH, 2, 2, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      const lblLines = doc.splitTextToSize(String(k.label).toUpperCase(), cardW - 5);
      doc.text(lblLines[0] || "", cx + 2.5, y + 5);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      const valLines = doc.splitTextToSize(String(k.value), cardW - 5);
      doc.text(valLines[0] || "—", cx + 2.5, y + 11.5);

      if (k.sub) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.8);
        doc.setTextColor(71, 85, 105);
        const subLines = doc.splitTextToSize(String(k.sub), cardW - 5);
        doc.text(subLines[0] || "", cx + 2.5, y + 16.5);
      }
    });

    y += cardH + 7;
  }

  // 4. Structured Data Tables (autoTable)
  tables.forEach((tbl) => {
    if (!tbl.body || tbl.body.length === 0) return;
    y = ensureSpace(doc, y, 24);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(tbl.title, margin, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [tbl.head],
      body: tbl.body,
      margin: { left: margin, right: margin, bottom: 18 },
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 7.8,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
    });

    y = (doc.lastAutoTable?.finalY || y) + 7;
  });

  // 5. Operational Action Plan & Plain-Language Advisory
  if (recommendations.length > 0) {
    y = ensureSpace(doc, y, 22);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text("Operational Action Plan", margin, y);
    y += 5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(30, 41, 59);
    recommendations.forEach((rec, idx) => {
      const lines = doc.splitTextToSize(`${idx + 1}. ${rec}`, contentWidth - 4);
      y = ensureSpace(doc, y, lines.length * 4.5 + 3);
      doc.text(lines, margin + 2, y);
      y += lines.length * 4.4 + 1.5;
    });
    y += 3;
  }

  if (advisoryText && advisoryText.trim()) {
    const advLines = doc.splitTextToSize(advisoryText.trim(), contentWidth - 8);
    const boxH = advLines.length * 4.4 + 10;
    y = ensureSpace(doc, y, boxH + 4);

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, contentWidth, boxH, 2, 2, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(advisoryTitle, margin + 4, y + 5.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.3);
    doc.setTextColor(51, 65, 85);
    doc.text(advLines, margin + 4, y + 10.5);
    y += boxH + 4;
  }

  // 6. Consistent Footer on Every Page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const ph = doc.internal.pageSize.getHeight();
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, ph - 12, pageWidth - margin, ph - 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("ASTRA AI Orbital Intelligence • Live Telemetry Provenance", margin, ph - 7);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, ph - 7, { align: "right" });
  }

  const safePrefix = String(filenamePrefix).toLowerCase().replace(/[^a-z0-9-_]+/g, "-");
  doc.save(`${safePrefix}-${now.toISOString().slice(0, 10)}.pdf`);
}
