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
    <div
      className="border-t pt-4"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
          {report.errorCount > 0 ? (
            <AlertCircle className="h-3.5 w-3.5 text-rose-700" />
          ) : report.warningCount > 0 ? (
            <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
          )}
          Pre-flight Check
        </div>
        <div className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
          {report.mappedCount} mapped · {report.extraCount} extras · ~
          {report.estimatedSymlinks} links
        </div>
      </div>

      {report.issues.length > 0 && (
        <ul className="mt-2.5 divide-y" style={{ borderColor: "var(--border-hairline)" }}>
          {report.issues.map((issue) => (
            <li
              key={`${issue.code}-${issue.message}`}
              className="flex items-start gap-2 py-2 text-xs leading-snug first:pt-0 last:pb-0"
              style={{ borderColor: "var(--border-hairline)" }}
            >
              {issue.severity === "error" ? (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700" />
              ) : issue.severity === "warning" ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              ) : (
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-ink)]" />
              )}
              <div className="min-w-0">
                <p
                  className={cn(
                    issue.severity === "error" && "text-rose-800",
                    issue.severity === "warning" && "text-amber-900",
                    issue.severity === "info" && "text-[var(--ink-secondary)]"
                  )}
                >
                  {issue.message}
                </p>
                {issue.files &&
                  issue.files.length > 0 &&
                  !issue.message.includes(issue.files.join(", ")) && (
                    <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--ink-secondary)]">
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
