"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

const STORAGE_KEY = "nekocurx-theme";

function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  const color = dark ? "#121c2d" : "#dbe9fe";
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length > 0) {
    metas.forEach((m) => m.setAttribute("content", color));
  } else {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("content", color);
    document.head.appendChild(meta);
  }
}

export default function ThemeToggle({
  compact = false,
  className,
}: ThemeToggleProps) {
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains("dark"));

    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  const handleToggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    applyTheme(next);
    setIsDark(next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Storage may be blocked in private contexts
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(
        "neo-btn-sm inline-flex shrink-0 items-center justify-center gap-1.5 bg-[var(--bg-btn-secondary)] text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]",
        compact ? "h-8 px-2.5" : "h-9 w-9",
        className
      )}
    >
      {mounted && isDark ? (
        <Sun className="h-4 w-4 fill-[#facc15]/25 text-[#facc15]" />
      ) : (
        <Moon className="h-4 w-4 fill-[#facc15] text-[#ca8a04]" />
      )}
      {compact && (
        <span className="whitespace-nowrap">
          {mounted && isDark ? "Light" : "Dark"}
        </span>
      )}
    </button>
  );
}
