import { describe, expect, it } from "vitest";
import { FAQ_ITEMS } from "@/lib/faq";
import { MIN_FRAME_DELAY_MS } from "@/lib/nkx/types";

describe("FAQ_ITEMS integrity and technical coverage", () => {
  it("contains unique IDs, non-empty questions/answers, and no duplicate questions", () => {
    expect(FAQ_ITEMS.length).toBeGreaterThanOrEqual(12);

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

  it("covers all 8 core technical topics with accurate details", () => {
    const byId = new Map(FAQ_ITEMS.map((item) => [item.id, item]));

    // 1. Native Hyprcursor support
    const hypr = byId.get("hyprland-ignore-adwaita");
    expect(hypr).toBeDefined();
    expect(hypr!.answer).toMatch(/XCursor 1\.0/i);
    expect(hypr!.answer).toMatch(/not native Hyprcursor/i);

    // 2. Unmapped files in optional extras/
    const extras = byId.get("extras-install-variants");
    expect(extras).toBeDefined();
    expect(extras!.answer).toMatch(/extras\//);
    expect(extras!.answer).toMatch(/not automatically assigned/i);
    expect(extras!.answer).toMatch(/Bash/i);
    expect(extras!.answer).not.toMatch(/POSIX/i);

    // 3. .ani animations preserved (rate, seq, min delay matches MIN_FRAME_DELAY_MS)
    const ani = byId.get("ani-animation-preserved");
    expect(ani).toBeDefined();
    expect(ani!.answer).toMatch(/\bseq\b/i);
    expect(ani!.answer).toMatch(/\brate\b/i);
    expect(ani!.answer).toContain(`${MIN_FRAME_DELAY_MS} ms`);

    // 4. Duplicate roles (first in cursors/, duplicates in extras/ with suffix)
    const dup = byId.get("duplicate-roles");
    expect(dup).toBeDefined();
    expect(dup!.answer).toMatch(/cursors\/<role>/);
    expect(dup!.answer).toMatch(/extras\//);
    expect(dup!.answer).toMatch(/_2/);
    expect(dup!.answer).toMatch(/Pre-flight Check/i);

    // 5. Offline usage without claiming Service Worker / PWA
    const offline = byId.get("offline-usage");
    expect(offline).toBeDefined();
    expect(offline!.answer).toMatch(/browser cache/i);
    expect(offline!.answer).toMatch(/without a Service Worker or PWA/i);

    // 6. Browser support for folder import with .zip fallback
    const folder = byId.get("folder-import-browsers");
    expect(folder).toBeDefined();
    expect(folder!.answer).toMatch(/webkitdirectory/);
    expect(folder!.answer).toMatch(/webkitGetAsEntry/);
    expect(folder!.answer).toMatch(/\.zip/);

    // 7. Mobile browser compatibility
    const mobile = byId.get("mobile-compatibility");
    expect(mobile).toBeDefined();
    expect(mobile!.answer).toMatch(/\.zip/);
    expect(mobile!.answer).toMatch(/Linux desktop/i);

    // 8. Niri Wayland compositor setup
    const niri = byId.get("niri-cursor-setup");
    expect(niri).toBeDefined();
    expect(niri!.answer).toMatch(/config\.kdl/);
    expect(niri!.answer).toMatch(/xcursor-theme/);
    expect(niri!.answer).toMatch(/xcursor-size/);
    expect(niri!.answer).toMatch(/niri validate/);
    expect(niri!.answer).toMatch(/xwayland-satellite/i);
  });
});
