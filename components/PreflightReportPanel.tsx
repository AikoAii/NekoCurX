"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { PreflightReport } from "@/lib/nkx/preflight";
import { cn } from "@/lib/utils";

interface PreflightReportPanelProps {
  report: PreflightReport;
}

export default function PreflightReportPanel({
  report,
}: PreflightReportPanelProps) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0b1226]">
          {report.errorCount > 0 ? (
            <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
          ) : report.warningCount > 0 ? (
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          )}
          Pre-flight Check
        </div>
        <div className="font-mono text-[10px] text-slate-500">
          {report.mappedCount} mapped · {report.extraCount} extras · ~
          {report.estimatedSymlinks} links
        </div>
      </div>

      {report.issues.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {report.issues.map((issue) => (
            <li
              key={`${issue.code}-${issue.message}`}
              className={cn(
                "flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug",
                issue.severity === "error" &&
                  "border-rose-200 bg-rose-50/80 text-rose-800",
                issue.severity === "warning" &&
                  "border-amber-200 bg-amber-50/80 text-amber-800",
                issue.severity === "info" &&
                  "border-slate-200 bg-white text-slate-600"
              )}
            >
              {issue.severity === "error" ? (
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
              ) : issue.severity === "warning" ? (
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              ) : (
                <Info className="mt-0.5 h-3 w-3 shrink-0 text-[#1677ff]" />
              )}
              <div className="min-w-0">
                <p>{issue.message}</p>
                {issue.files && issue.files.length > 0 && (
                  <p className="mt-0.5 truncate font-mono text-[10px] opacity-75">
                    {issue.files.join(", ")}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
