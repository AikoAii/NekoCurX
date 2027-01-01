"use client";

import { useEffect } from "react";
import { Keyboard, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export default function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const groups = [
    {
      title: t("shortcuts.groupPreview"),
      items: [
        { keys: ["Space"], label: t("shortcuts.playPause") },
        { keys: ["↑", "↓"], label: t("shortcuts.switchCursor") },
        { keys: ["[", "]"], label: t("shortcuts.frameStep") },
        { keys: ["H"], label: t("shortcuts.hotspot") },
        { keys: ["R"], label: t("shortcuts.raw") },
      ],
    },
    {
      title: t("shortcuts.groupEdit"),
      items: [
        { keys: ["Ctrl", "Z"], label: t("shortcuts.undo") },
        { keys: ["Ctrl", "Shift", "Z"], label: t("shortcuts.redo") },
      ],
    },
    {
      title: t("shortcuts.groupGeneral"),
      items: [{ keys: ["?"], label: t("shortcuts.help") }],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      data-testid="shortcuts-modal"
    >
      <div
        className="neo-panel max-h-[85vh] w-full max-w-md overflow-y-auto overscroll-contain p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border-[1.5px] bg-[var(--accent-note)] text-[#111318]"
              style={{ borderColor: "var(--border-color)" }}
            >
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="shortcuts-modal-title"
                className="text-base font-bold text-[var(--ink-primary)]"
              >
                {t("shortcuts.title")}
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                {t("shortcuts.subtitle")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("shortcuts.close")}
            className="neo-btn-sm inline-flex h-8 w-8 shrink-0 items-center justify-center bg-[var(--bg-btn-secondary)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {groups.map((group) => (
            <div key={group.title} className="space-y-1.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                {group.title}
              </h3>
              <div
                className="divide-y rounded-lg border-[1.5px] bg-[var(--bg-subtle)]"
                style={{
                  borderColor: "var(--border-color)",
                }}
              >
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    style={{ borderColor: "var(--border-hairline)" }}
                  >
                    <span className="font-medium text-[var(--ink-primary)]">
                      {item.label}
                    </span>
                    <div className="inline-flex shrink-0 items-center gap-1">
                      {item.keys.map((k, idx) => (
                        <kbd
                          key={`${k}-${idx}`}
                          className="rounded border-[1.5px] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[var(--ink-primary)] shadow-[0_1px_0_var(--shadow-color)]"
                          style={{ borderColor: "var(--border-color)" }}
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
