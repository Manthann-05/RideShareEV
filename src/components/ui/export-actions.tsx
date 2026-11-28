"use client";

import { Download, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import {
  downloadReportExcel,
  downloadReportPDF,
  type ExportTablePayload,
} from "@/lib/utils/exports";
import { Button } from "@/components/ui/primitives";

export function ExportActions({ reports }: { reports: ExportTablePayload[] }) {
  const download = async (report: ExportTablePayload, format: "pdf" | "xlsx") => {
    try {
      if (format === "pdf") {
        downloadReportPDF(report);
      } else {
        await downloadReportExcel(report);
      }
      toast.success(`${report.title} downloaded as ${format.toUpperCase()}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed");
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {reports.map((report) => (
        <div key={report.filenameBase} className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            title={`Export ${report.title} as PDF`}
            aria-label={`Export ${report.title} as PDF`}
            onClick={() => void download(report, "pdf")}
          >
            <Download className="h-3.5 w-3.5" />
            PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            title={`Export ${report.title} as Excel`}
            aria-label={`Export ${report.title} as Excel`}
            onClick={() => void download(report, "xlsx")}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" />
            Excel
          </Button>
        </div>
      ))}
    </div>
  );
}
