import React from "react";
import { FileText, Image as ImageIcon, ShieldCheck } from "lucide-react";
import { formatFileSize } from "../../utils/dateUtils";

export function DocumentPreview({ file, previewUrl, compact = false }) {
  if (!file) return null;

  const isPdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
            {isPdf ? (
              <FileText className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F172A] truncate">
              {file.name}
            </p>
            <p className="text-[11px] text-[#64748B]">
              {formatFileSize(file.size)} • {isPdf ? "PDF Document" : "Image File"}
            </p>
          </div>
        </div>
      </div>

      <div
        className={`overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-center ${
          compact ? "h-64 sm:h-80" : "h-72 sm:h-96"
        }`}
      >
        {isPdf ? (
          previewUrl ? (
            <object
              data={previewUrl}
              type="application/pdf"
              className="h-full w-full"
              aria-label={`Preview of ${file.name}`}
            >
              <div className="flex flex-col items-center justify-center p-6 text-center">
                <FileText className="h-12 w-12 text-[#0D9488] mb-3" />
                <p className="text-sm font-semibold text-[#0F172A]">
                  {file.name}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  PDF preview is ready for simulated extraction ({formatFileSize(file.size)}).
                </p>
              </div>
            </object>
          ) : null
        ) : (
          previewUrl && (
            <img
              src={previewUrl}
              alt={`Uploaded document preview: ${file.name}`}
              className="h-full w-full object-contain bg-white"
            />
          )
        )}
      </div>

      <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3 flex items-start gap-2.5">
        <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
        <p className="text-xs text-[#0F766E]">
          Uploaded documents stay in browser memory for this demonstration preview only and are not stored in browser storage.
        </p>
      </div>
    </div>
  );
}
