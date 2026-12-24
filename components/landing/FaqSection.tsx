"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { FAQ_ITEMS } from "@/lib/faq";
import { cn } from "@/lib/utils";

export default function FaqSection() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  return (
    <section id="faq" className="scroll-mt-20 bg-[var(--bg-faq)]">
      <div className="page-container py-12 pb-16 sm:py-16 sm:pb-20">
        <div className="mx-auto max-w-3xl">
        <h2 className="text-center text-2xl font-bold tracking-[-0.01em] text-[var(--ink-primary)] sm:text-3xl">
          FAQ
        </h2>

        <div className="mt-6 space-y-3.5">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id} className="neo-card overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`faq-answer-${item.id}`}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-4 px-4 py-4 text-left transition-colors duration-120 sm:px-5",
                    isOpen
                      ? "bg-[var(--bg-subtle)]/75"
                      : "hover:bg-[var(--bg-subtle)]/60"
                  )}
                >
                  <span className="text-[15px] font-semibold leading-snug text-[var(--ink-primary)]">
                    {item.question}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "h-4 w-4 shrink-0 text-[var(--ink-primary)] transition-transform duration-150 ease-out",
                      isOpen && "rotate-180"
                    )}
                  />
                </button>
                {isOpen && (
                  <div
                    id={`faq-answer-${item.id}`}
                    className="border-t-[1.5px] px-4 py-4 text-[14.5px] leading-[1.65] text-[var(--ink-secondary)] sm:px-5 sm:text-[15px]"
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    <p>{item.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        </div>
      </div>
    </section>
  );
}
