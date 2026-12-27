"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatDiagnosticIssueReport } from "@/lib/nkx/diagnostics";
import type { PreflightReport } from "@/lib/nkx/preflight";
import type { LoadedCursorItem } from "@/lib/nkx/types";
import { COMPAT_SYMLINK_COUNT } from "@/lib/site";
import { cn } from "@/lib/utils";

interface PreflightReportPanelProps {
  report: PreflightReport;
  failedItems?: LoadedCursorItem[];
  onCopied?: (message: string) => void;
  onPreferAni?: () => void;
  onRemoveStaticDuplicates?: () => void;
}

function formatPayloadBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PreflightReportPanel({
  report,
  failedItems = [],
  onCopied,
  onPreferAni,
  onRemoveStaticDuplicates,
}: PreflightReportPanelProps) {
  const [copiedReport, setCopiedReport] = useState(false);

  const aniDups = report.aniDuplicateRoles;
  const hasNonAniPrimaryInMixedRoles = aniDups.some(
    (entry) => !entry.currentPrimaryIsAni
  );

  const isPartial = report.failedCount > 0 && report.validCount > 0;
  const missingLeftPtr = report.missingCoreRoles.includes("left_ptr");
  const isLargePayload = report.estimatedBytes >= 20 * 1024 * 1024;

  const diagnosticReport = useMemo(
    () =>
      failedItems.length > 0 ? formatDiagnosticIssueReport(failedItems) : "",
    [failedItems]
  );

  const handleCopyDiagnostic = async () => {
    if (!diagnosticReport) return;
    try {
      await navigator.clipboard.writeText(diagnosticReport);
      setCopiedReport(true);
      onCopied?.("Diagnostic report copied");
      setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      // Clipboard may be blocked
    }
  };

  const metrics = [
    {
      label: "Valid cursors",
      value: `${report.validCount}`,
      tone:
        report.validCount === 0
          ? "text-[var(--accent-danger)]"
          : "text-[var(--ink-primary)]",
    },
    {
      label: "Failed / Skipped",
      value: `${report.failedCount}`,
      tone:
        report.failedCount > 0
          ? report.validCount === 0
            ? "text-[var(--accent-danger)]"
            : "text-[var(--accent-warn-ink)]"
          : "text-[var(--ink-primary)]",
    },
    {
      label: "Assigned roles",
      value: `${report.mappedCount}`,
      tone: "text-[var(--ink-primary)]",
    },
    {
      label: "Duplicate roles",
      value: `${report.duplicateRoles.length}`,
      tone:
        report.duplicateRoles.length > 0
          ? "text-[var(--accent-warn-ink)]"
          : "text-[var(--ink-primary)]",
    },
    {
      label: "Missing standard",
      value: `${report.missingCoreRoles.length}`,
      tone:
        missingLeftPtr && report.validCount > 0
          ? "text-[var(--accent-warn-ink)]"
          : "text-[var(--ink-primary)]",
    },
    {
      label: "Compat aliases",
      value: `${report.estimatedSymlinks}`,
      suffix: ` / ${COMPAT_SYMLINK_COUNT}`,
      tone: "text-[var(--ink-primary)]",
    },
  ];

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
        {isPartial && (
          <div className="font-mono text-[11.5px] font-medium text-[var(--ink-secondary)] tabular-nums">
            {report.validCount} valid · {report.failedCount} skipped
          </div>
        )}
      </div>

      {/* Flat 2x3 (mobile) / 3x2 (desktop) summary grid */}
      <dl
        data-testid="preflight-summary-grid"
        className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3"
      >
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="rounded-md border-[1.5px] bg-[var(--bg-subtle)] px-2.5 py-2"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            <dt className="text-[11px] font-medium leading-tight text-[var(--ink-secondary)]">
              {metric.label}
            </dt>
            <dd
              className={cn(
                "mt-0.5 font-mono text-sm font-bold leading-tight tabular-nums",
                metric.tone
              )}
            >
              {metric.value}
              {metric.suffix && (
                <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                  {metric.suffix}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {/* Estimated uncompressed XCursor payload row */}
      <div
        data-testid="preflight-size-row"
        className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border-[1.5px] bg-[var(--bg-subtle)] px-2.5 py-2 text-xs"
        style={{ borderColor: "var(--border-hairline)" }}
      >
        <span className="font-medium text-[var(--ink-secondary)]">
          Uncompressed XCursor size{" "}
          <span className="text-[11px] text-[var(--ink-muted)]">
            (ZIP is smaller)
          </span>
        </span>
        <span
          className={cn(
            "font-mono text-xs font-bold tabular-nums",
            isLargePayload
              ? "text-[var(--accent-warn-ink)]"
              : "text-[var(--ink-primary)]"
          )}
        >
          ~{formatPayloadBytes(report.estimatedBytes)}
        </span>
      </div>

      {report.issues.length > 0 && (
        <ul
          className="mt-3 divide-y"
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

      {aniDups.length > 0 && (onPreferAni || onRemoveStaticDuplicates) && (
        <div
          data-testid="preflight-ani-duplicates"
          className="mt-3 space-y-2 rounded-md border-[1.5px] bg-[var(--accent-warn)] p-2.5 text-xs"
          style={{ borderColor: "var(--border-color)" }}
        >
          <div className="font-semibold leading-snug text-[var(--accent-warn-ink)]">
            {hasNonAniPrimaryInMixedRoles
              ? `Animated .ani + static duplicates in ${aniDups.length} role${aniDups.length === 1 ? "" : "s"}`
              : `Extra static duplicates in ${aniDups.length} animated role${aniDups.length === 1 ? "" : "s"}`}
          </div>
          <p className="truncate font-mono text-[11px] text-[var(--ink-primary)]">
            {aniDups
              .slice(0, 3)
              .map(
                (entry) =>
                  `${entry.role}: ${entry.preferredAniName} vs ${entry.staticDuplicateNames.join(", ")}`
              )
              .join(" · ")}
            {aniDups.length > 3 ? ` +${aniDups.length - 3} more` : ""}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {onPreferAni && hasNonAniPrimaryInMixedRoles && (
              <button
                type="button"
                data-testid="preflight-prefer-ani-btn"
                onClick={onPreferAni}
                className="neo-btn-sm inline-flex h-7 items-center gap-1 whitespace-nowrap bg-[var(--accent)] px-2.5 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Prefer .ani (set primary)
              </button>
            )}
            {onRemoveStaticDuplicates && (
              <button
                type="button"
                data-testid="preflight-remove-static-dups-btn"
                onClick={onRemoveStaticDuplicates}
                className="neo-btn-sm inline-flex h-7 items-center gap-1 whitespace-nowrap bg-[var(--bg-btn-secondary)] px-2.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[#ffe4e6] hover:text-[#be123c] dark:hover:bg-[#3f1d24] dark:hover:text-[#fda4af]"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Remove duplicate .cur
              </button>
            )}
          </div>
        </div>
      )}

      {failedItems.length > 0 && (
        <div
          className="mt-3 rounded-md border-[1.5px] bg-[var(--bg-subtle)] p-2.5"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink-primary)]">
              Forensic decode report ({failedItems.length})
            </span>
            <button
              type="button"
              onClick={handleCopyDiagnostic}
              className="neo-btn-sm inline-flex items-center gap-1.5 bg-[var(--bg-btn-secondary)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
            >
              {copiedReport ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy report
                </>
              )}
            </button>
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer select-none text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
              View sanitized details (paths stripped)
            </summary>
            <pre
              data-testid="diagnostic-report-preview"
              className="nb-scroll mt-2 max-h-44 overflow-auto overscroll-contain rounded border bg-[var(--bg-surface)] p-2 font-mono text-[11px] leading-relaxed text-[var(--ink-primary)]"
              style={{ borderColor: "var(--border-hairline)" }}
            >
              {diagnosticReport}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}
