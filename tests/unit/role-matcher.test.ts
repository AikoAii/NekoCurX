import { describe, expect, it } from "vitest";
import { detectCursorRole, parseInfContent } from "@/lib/nkx/detector";
import {
  matchCursorRoleByTokens,
  normalizeCursorStem,
  resolvePrimaryItemsByRole,
} from "@/lib/nkx/role-matcher";
import type { LoadedCursorItem } from "@/lib/nkx/types";

function makeParsedItem(
  id: string,
  fileName: string,
  assignedRole: string,
  isExtra = false
): LoadedCursorItem {
  return {
    id,
    fileName,
    relativePath: fileName,
    fileSize: 64,
    status: "parsed",
    assignedRole,
    matchSource: "filename",
    isExtra,
  };
}

describe("role-matcher (Layer 3 fuzzy/token detection + primary duplicate resolver)", () => {
  it("keeps 3-layer precedence: inf -> filename -> suggested -> unmapped", () => {
    const infMap = parseInfContent('[Strings]\nlink = "Normal.cur"\n');

    const layer1 = detectCursorRole("Normal.cur", infMap);
    expect(layer1.linuxName).toBe("hand2");
    expect(layer1.matchSource).toBe("inf");
    expect(layer1.matchReason).toBeUndefined();

    const layer2 = detectCursorRole("Normal.cur", new Map());
    expect(layer2.linuxName).toBe("left_ptr");
    expect(layer2.matchSource).toBe("filename");
    expect(layer2.matchReason).toBeUndefined();

    const layer3 = detectCursorRole("01_normal_select.cur", new Map());
    expect(layer3.linuxName).toBe("left_ptr");
    expect(layer3.matchSource).toBe("suggested");
    expect(layer3.matchReason).toBeTruthy();

    const unmapped = detectCursorRole("sparkle_extra.cur", new Map());
    expect(unmapped.linuxName).toBeUndefined();
    expect(unmapped.matchSource).toBe("unmapped");
    expect(unmapped.matchReason).toBeUndefined();
  });

  it("normalizes prefixes, suffixes, versions, camelCase, and parenthetical qualifiers", () => {
    expect(normalizeCursorStem("01_normal_select.cur").tokens).toEqual([
      "normal",
      "select",
    ]);
    expect(normalizeCursorStem("Rin_Busy_v2.cur").tokens).toEqual([
      "rin",
      "busy",
    ]);
    expect(normalizeCursorStem("Link (Alt).cur").tokens).toEqual(["link"]);
    expect(normalizeCursorStem("diagonal1.cur").tokens).toEqual(["diagonal1"]);

    expect(matchCursorRoleByTokens("01_normal_select.cur")?.linuxName).toBe(
      "left_ptr"
    );
    expect(matchCursorRoleByTokens("Rin_Busy_v2.cur")?.linuxName).toBe("watch");
    expect(matchCursorRoleByTokens("Link (Alt).cur")?.linuxName).toBe("hand2");
    expect(matchCursorRoleByTokens("hand_pointer_03.cur")?.linuxName).toBe(
      "hand2"
    );
  });

  it("prioritizes specific/compound rules over general rules", () => {
    expect(matchCursorRoleByTokens("WorkingInBackground.ani")?.linuxName).toBe(
      "left_ptr_watch"
    );
    expect(matchCursorRoleByTokens("busy_in_background.ani")?.linuxName).toBe(
      "left_ptr_watch"
    );
    expect(matchCursorRoleByTokens("appstarting_v2.ani")?.linuxName).toBe(
      "left_ptr_watch"
    );
    expect(matchCursorRoleByTokens("Alt.cur")?.linuxName).toBe("up_arrow");
    expect(matchCursorRoleByTokens("Alternate.cur")?.linuxName).toBe(
      "up_arrow"
    );
    expect(matchCursorRoleByTokens("diagonal1.cur")?.linuxName).toBe(
      "fd_double_arrow"
    );
    expect(matchCursorRoleByTokens("diagonal2.cur")?.linuxName).toBe(
      "bd_double_arrow"
    );
    expect(matchCursorRoleByTokens("help_pointer.cur")?.linuxName).toBe(
      "question_arrow"
    );
  });

  it("supports ID, JP, and basic CN keywords", () => {
    // Indonesian
    expect(matchCursorRoleByTokens("tautan.cur")?.linuxName).toBe("hand2");
    expect(matchCursorRoleByTokens("tunggu.ani")?.linuxName).toBe("watch");
    expect(matchCursorRoleByTokens("terlarang.cur")?.linuxName).toBe(
      "crossed_circle"
    );
    // Japanese
    expect(matchCursorRoleByTokens("通常.cur")?.linuxName).toBe("left_ptr");
    expect(matchCursorRoleByTokens("リンク.cur")?.linuxName).toBe("hand2");
    expect(matchCursorRoleByTokens("待ち.ani")?.linuxName).toBe("watch");
    expect(matchCursorRoleByTokens("バックグラウンド.ani")?.linuxName).toBe(
      "left_ptr_watch"
    );
    expect(matchCursorRoleByTokens("利用不可.cur")?.linuxName).toBe(
      "crossed_circle"
    );
    expect(matchCursorRoleByTokens("手書き.cur")?.linuxName).toBe("pencil");
    expect(matchCursorRoleByTokens("水平.cur")?.linuxName).toBe(
      "sb_h_double_arrow"
    );
    expect(matchCursorRoleByTokens("垂直.cur")?.linuxName).toBe(
      "sb_v_double_arrow"
    );
    // Chinese
    expect(matchCursorRoleByTokens("链接.cur")?.linuxName).toBe("hand2");
    expect(matchCursorRoleByTokens("等待.ani")?.linuxName).toBe("watch");
    expect(matchCursorRoleByTokens("后台.ani")?.linuxName).toBe(
      "left_ptr_watch"
    );
    expect(matchCursorRoleByTokens("不可用.cur")?.linuxName).toBe(
      "crossed_circle"
    );
    expect(matchCursorRoleByTokens("手写.cur")?.linuxName).toBe("pencil");
    expect(matchCursorRoleByTokens("十字.cur")?.linuxName).toBe("crosshair");
  });

  it("avoids false positives on tricky substrings and unrelated names", () => {
    // Must NOT match crossed_circle (`no`)
    expect(matchCursorRoleByTokens("normal.cur")?.linuxName).toBe("left_ptr");
    expect(matchCursorRoleByTokens("node.cur")).toBeNull();
    expect(matchCursorRoleByTokens("note.cur")).toBeNull();
    expect(matchCursorRoleByTokens("arrow_01.cur")?.linuxName).toBe("left_ptr");

    // Must NOT match move (`fleur`), up (`up_arrow`), text (`xterm`)
    expect(matchCursorRoleByTokens("remove.cur")).toBeNull();
    expect(matchCursorRoleByTokens("setup.cur")).toBeNull();
    expect(matchCursorRoleByTokens("backup.cur")).toBeNull();
    expect(matchCursorRoleByTokens("context.cur")).toBeNull();

    // Unrelated random names stay unmapped
    expect(matchCursorRoleByTokens("cat_01.cur")).toBeNull();
    expect(matchCursorRoleByTokens("sparkle_extra.cur")).toBeNull();
    expect(matchCursorRoleByTokens("foo_bar.cur")).toBeNull();
  });

  it("resolves duplicate primary items deterministically with safe fallback", () => {
    const items: LoadedCursorItem[] = [
      makeParsedItem("a", "NormalA.cur", "left_ptr"),
      makeParsedItem("b", "NormalB.cur", "left_ptr"),
      makeParsedItem("e", "Extra.cur", "extras", true),
    ];

    // Default winner is first item
    const def = resolvePrimaryItemsByRole(items);
    expect(def.duplicateRoles.has("left_ptr")).toBe(true);
    expect(def.primaryItemIdByRole.get("left_ptr")).toBe("a");
    expect(def.duplicateRoleIds.get("left_ptr")).toEqual(["a", "b"]);

    // Preferred winner overrides first item
    const custom = resolvePrimaryItemsByRole(items, { left_ptr: "b" });
    expect(custom.primaryItemIdByRole.get("left_ptr")).toBe("b");

    // Missing or extra id safely falls back to first item in group
    const stale = resolvePrimaryItemsByRole(items, { left_ptr: "missing" });
    expect(stale.primaryItemIdByRole.get("left_ptr")).toBe("a");
    const extraRef = resolvePrimaryItemsByRole(items, { left_ptr: "e" });
    expect(extraRef.primaryItemIdByRole.get("left_ptr")).toBe("a");
  });
});
