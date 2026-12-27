import { describe, expect, it } from "vitest";
import compatAliases from "@/assets/compat_aliases.json";
import { CORE_SLOT_ROLES, buildSlotBoardEntries } from "@/lib/nkx/slot-board";
import type { LoadedCursorItem } from "@/lib/nkx/types";

function makeItem(
  id: string,
  fileName: string,
  assignedRole: string,
  matchSource: LoadedCursorItem["matchSource"] = "filename",
  extras: Partial<LoadedCursorItem> = {}
): LoadedCursorItem {
  return {
    id,
    fileName,
    relativePath: fileName,
    fileSize: 128,
    status: "parsed",
    rawSizes: [32],
    assignedRole,
    matchSource,
    isExtra: assignedRole === "extras",
    animation: {
      sourceFormat: "CUR",
      sizes: [
        {
          nominalSize: 32,
          frames: [
            {
              width: 32,
              height: 32,
              hotspotX: 2,
              hotspotY: 3,
              delayMs: 100,
              rgbaPixels: new Uint8ClampedArray(32 * 32 * 4),
            },
          ],
        },
      ],
    },
    ...extras,
  };
}

describe("slot-board", () => {
  it("sources exact 15 core roles directly from assets/compat_aliases.json", () => {
    const aliasKeys = Object.keys(compatAliases);
    expect(CORE_SLOT_ROLES).toEqual(aliasKeys);
    expect(CORE_SLOT_ROLES).toHaveLength(15);
  });

  it("reports empty, auto, suggested, manual, fallback, and duplicate conflict statuses", () => {
    const items: LoadedCursorItem[] = [
      makeItem("a", "Normal.cur", "left_ptr", "inf"),
      makeItem("b", "LinkHint.cur", "hand2", "suggested"),
      makeItem("c", "ManualText.cur", "xterm", "manual"),
      makeItem("d", "FallbackHelp.cur", "question_arrow", "fallback", {
        isGeneratedFallback: true,
      }),
      makeItem("e1", "Wait1.ani", "watch", "filename"),
      makeItem("e2", "Wait2.ani", "watch", "manual"),
      makeItem("x", "Unmapped.cur", "extras", "unmapped"),
    ];

    const entries = buildSlotBoardEntries(items, { watch: "e2" }, false);
    expect(entries).toHaveLength(15);

    const byRole = new Map(entries.map((e) => [e.role, e]));
    expect(byRole.get("left_ptr")?.status).toBe("auto");
    expect(byRole.get("hand2")?.status).toBe("suggested");
    expect(byRole.get("xterm")?.status).toBe("manual");
    expect(byRole.get("question_arrow")?.status).toBe("fallback");
    expect(byRole.get("pencil")?.status).toBe("empty");
    expect(byRole.get("pencil")?.primaryItem).toBeNull();

    const watch = byRole.get("watch");
    expect(watch?.hasConflict).toBe(true);
    expect(watch?.candidates).toHaveLength(2);
    expect(watch?.primaryItem?.id).toBe("e2");
    expect(watch?.status).toBe("manual");
  });

  it("shows diagonal swap hints when mirrorLeftHanded is active", () => {
    const items = [
      makeItem("fd", "Diag1.cur", "fd_double_arrow", "filename"),
      makeItem("bd", "Diag2.cur", "bd_double_arrow", "filename"),
    ];

    const normal = new Map(
      buildSlotBoardEntries(items, undefined, false).map((e) => [e.role, e])
    );
    expect(normal.get("fd_double_arrow")?.swapHint).toBeNull();
    expect(normal.get("bd_double_arrow")?.swapHint).toBeNull();

    const mirrored = new Map(
      buildSlotBoardEntries(items, undefined, true).map((e) => [e.role, e])
    );
    expect(mirrored.get("fd_double_arrow")?.swapHint).toBe(
      "exports as bd_double_arrow"
    );
    expect(mirrored.get("bd_double_arrow")?.swapHint).toBe(
      "exports as fd_double_arrow"
    );
    expect(mirrored.get("left_ptr")?.swapHint).toBeNull();
  });
});
