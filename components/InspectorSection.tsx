"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface InspectorSectionProps {
  id: string;
  title: string;
  icon?: ReactNode;
  summary?: ReactNode;
  open: boolean;
  onToggle: () => void;
  testId?: string;
  children: ReactNode;
}

export default function InspectorSection({
  id,
  title,
  icon,
  summary,
  open,
  onToggle,
  testId,
  children,
}: InspectorSectionProps) {
  const panelId = `${id}-panel`;
  const triggerId = `${id}-trigger`;

  return (
    <section
      data-testid={testId}
      className="border-t-[1.5px] pt-3"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <button
        id={triggerId}
        type="button"
        data-testid={testId ? `${testId}-toggle` : undefined}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 rounded-md border-[1.5px] border-transparent bg-[var(--bg-subtle)]/70 px-2.5 py-2 text-left transition-colors hover:border-[var(--border-color)] hover:bg-[var(--bg-subtle)]"
      >
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
          {icon}
          <span className="truncate">{title}</span>
          {summary && (
            <span className="truncate font-mono text-[11px] font-medium text-[var(--ink-secondary)]">
              {summary}
            </span>
          )}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[var(--ink-secondary)] transition-transform duration-150",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div id={panelId} aria-labelledby={triggerId} className="pt-2.5">
          {children}
        </div>
      )}
    </section>
  );
}
