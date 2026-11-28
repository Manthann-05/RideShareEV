import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

export interface ExportTablePayload {
  title: string;
  subtitle?: string;
  financialPeriod: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  totalsRow?: Array<string | number>;
  formulaNotes?: string[];
  filenameBase: string;
}

export function formatPdfINR(value: number): string {
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `INR ${formatted}`;
}

export function downloadReportPDF(payload: ExportTablePayload): void {
  const doc = new jsPDF({
    orientation: payload.headers.length > 6 ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
  });

  // Branded Header Bar
  doc.setFillColor(16, 24, 39); // #101827
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont("helvetica", "bold");
  doc.text("RideShareEV", 32, 26);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(203, 213, 225);
  doc.text("Powering Smarter Mobility Through Financial Intelligence", 32, 41);

  const generatedAt = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  doc.text(
    `Period: ${payload.financialPeriod}  |  Generated: ${generatedAt}`,
    doc.internal.pageSize.getWidth() - 32,
    34,
    { align: "right" }
  );

  // Report Title
  doc.setTextColor(23, 32, 51);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text(payload.title, 32, 82);

  let startY = 94;
  if (payload.subtitle) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.text(payload.subtitle, 32, 97);
    startY = 110;
  }

  const bodyRows = payload.rows.map((r) => r.map((c) => String(c)));
  if (payload.totalsRow) {
    bodyRows.push(payload.totalsRow.map((c) => String(c)));
  }

  autoTable(doc, {
    startY,
    head: [payload.headers],
    body: bodyRows,
    theme: "grid",
    styles: {
      fontSize: 8,
      cellPadding: 5,
      textColor: [23, 32, 51],
      lineColor: [226, 232, 240],
    },
    headStyles: {
      fillColor: [16, 24, 39],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    didParseCell: (data) => {
      if (
        payload.totalsRow &&
        data.section === "body" &&
        data.row.index === bodyRows.length - 1
      ) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = [241, 245, 249];
      }
    },
  });

  if (payload.formulaNotes && payload.formulaNotes.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 500;
    let y = finalY + 20;
    if (y > doc.internal.pageSize.getHeight() - 80) {
      doc.addPage();
      y = 40;
    }
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(16, 24, 39);
    doc.text("Accounting Formulas & Notes:", 32, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    payload.formulaNotes.forEach((note, i) => {
      doc.text(`• ${note}`, 36, y + 14 + i * 12, {
        maxWidth: doc.internal.pageSize.getWidth() - 72,
      });
    });
  }

  doc.save(`${payload.filenameBase}.pdf`);
}

export function downloadReportExcel(payload: ExportTablePayload): void {
  const sheetData: Array<Array<string | number>> = [
    ["RideShareEV — Financial Intelligence Platform"],
    [payload.title],
    [`Financial Period: ${payload.financialPeriod}`, `Generated: ${new Date().toLocaleDateString("en-IN")}`],
    [],
    payload.headers,
    ...payload.rows,
  ];

  if (payload.totalsRow) {
    sheetData.push(payload.totalsRow);
  }
  if (payload.formulaNotes && payload.formulaNotes.length > 0) {
    sheetData.push([]);
    sheetData.push(["Formula Notes:"]);
    for (const note of payload.formulaNotes) {
      sheetData.push([note]);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Report");
  XLSX.writeFile(wb, `${payload.filenameBase}.xlsx`);
}
