"use client";

import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Info, X } from "lucide-react";

export interface ToastItem {
  id: number;
  message: string;
  tone?: "success" | "info";
}

interface ToastNotificationProps {
  toast: ToastItem | null;
  onDismiss: () => void;
}

export default function ToastNotification({
  toast,
  onDismiss,
}: ToastNotificationProps) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className="neo-card pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] font-semibold text-[var(--ink-primary)]"
          >
            {toast.tone === "info" ? (
              <Info className="h-4 w-4 shrink-0 text-[var(--accent-link)]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            )}
            <span className="min-w-0 flex-1 truncate">{toast.message}</span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
