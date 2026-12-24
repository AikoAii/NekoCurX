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
  const isPartial = report.failedCount > 0 && report.validCount > 0;

  return (
    <div
      className="border-t-[1.5px] pt-4"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--ink-primary)]">
          {report.errorCount > 0 ? (
            <AlertCircle className="h-3.5 w-3.5 text-[var(--accent-danger)]" />
          ) : report.warningCount > 0 ? (
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--accent-warn-ink)]" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
          )}
          <span>Pre-flight Check</span>
          {isPartial && (
            <span
              className="rounded border-[1.5px] bg-[var(--accent-warn)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-warn-ink)]"
              style={{ borderColor: "var(--border-color)" }}
            >
              Partial export
            </span>
          )}
        </div>
        <div className="font-mono text-[12px] font-medium text-[var(--ink-secondary)] tabular-nums">
          {isPartial ? (
            <>
              {report.validCount} valid · {report.failedCount} skipped · ~
              {report.estimatedSymlinks} links
            </>
          ) : (
            <>
              {report.mappedCount} mapped · {report.extraCount} extras · ~
              {report.estimatedSymlinks} links
            </>
          )}
        </div>
      </div>

      {report.issues.length > 0 && (
        <ul
          className="mt-2.5 divide-y"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          {report.issues.map((issue) => (
            <li
              key={`${issue.code}-${issue.message}`}
              className="flex items-start gap-2 py-2 text-xs leading-snug first:pt-0 last:pb-0"
              style={{ borderColor: "var(--border-hairline)" }}
            >
              {issue.severity === "error" ? (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-danger)]" />
              ) : issue.severity === "warning" ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-warn-ink)]" />
              ) : (
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-link)]" />
              )}
              <div className="min-w-0">
                <p
                  className={cn(
                    issue.severity === "error" && "text-[var(--accent-danger)]",
                    issue.severity === "warning" && "text-[var(--accent-warn-ink)]",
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
