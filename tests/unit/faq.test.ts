import { describe, expect, it } from "vitest";
import { FAQ_ITEMS } from "@/lib/faq";

describe("FAQ_ITEMS concise landing coverage", () => {
  it("contains 7 unique, non-empty questions and concise answers", () => {
    expect(FAQ_ITEMS).toHaveLength(7);

    const ids = new Set<string>();
    const questions = new Set<string>();

    for (const item of FAQ_ITEMS) {
      expect(item.id.trim().length).toBeGreaterThan(0);
      expect(item.question.trim().length).toBeGreaterThan(0);
      expect(item.answer.trim().length).toBeGreaterThan(0);

      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);

      const normalizedQuestion = item.question.trim().toLowerCase();
      expect(questions.has(normalizedQuestion)).toBe(false);
      questions.add(normalizedQuestion);
    }
  });

  it("keeps essential privacy, install, and offline/mobile guidance accurate", () => {
    const byId = new Map(FAQ_ITEMS.map((item) => [item.id, item]));

    expect(byId.get("supported-files")?.answer).toMatch(/\.zip/);
    expect(byId.get("supported-files")?.answer).toMatch(/\.rar/);
    expect(byId.get("privacy-uploads")?.answer).toMatch(/locally in your browser/i);
    expect(byId.get("privacy-uploads")?.answer).toMatch(/off by default/i);
    expect(byId.get("animations-preserved")?.answer).toMatch(/frame order and timing/i);
    expect(byId.get("how-to-install")?.answer).toMatch(/install\.sh/);
    expect(byId.get("how-to-install")?.answer).toMatch(/Install Guide/i);
    expect(byId.get("blurry-or-large")?.answer).toMatch(/Linux-Friendly Scaling/i);
    expect(byId.get("apps-old-cursor")?.answer).toMatch(/Install Guide/i);
    expect(byId.get("offline-and-mobile")?.answer).toMatch(/browser cache/i);
    expect(byId.get("offline-and-mobile")?.answer).toMatch(/Linux desktop/i);
  });
});
