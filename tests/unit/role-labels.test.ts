import { describe, expect, it } from "vitest";
import compatAliases from "@/assets/compat_aliases.json";
import {
  ROLE_LABELS,
  formatRoleOptionLabel,
  getRoleDescription,
  getRoleLabel,
  matchesRoleQuery,
} from "@/lib/nkx/role-labels";

describe("role-labels", () => {
  const actualRoles = Object.keys(compatAliases);

  it("maps all 15 roles from assets/compat_aliases.json to human labels and descriptions", () => {
    expect(actualRoles).toHaveLength(15);
    expect(Object.keys(ROLE_LABELS).sort()).toEqual([...actualRoles].sort());

    for (const role of actualRoles) {
      const info = ROLE_LABELS[role];
      expect(info.label.trim().length).toBeGreaterThan(0);
      expect(info.description.trim().length).toBeGreaterThan(0);
      expect(formatRoleOptionLabel(role)).toBe(`${info.label} — ${role}`);
    }
  });

  it("returns friendly labels for known roles and safe fallbacks for extras/unknown", () => {
    expect(getRoleLabel("left_ptr")).toBe("Normal Pointer");
    expect(getRoleLabel("hand2")).toBe("Link Pointer");
    expect(getRoleLabel("xterm")).toBe("Text Selection");
    expect(getRoleLabel("fd_double_arrow")).toBe("Diagonal Resize (↘↖)");
    expect(getRoleLabel("bd_double_arrow")).toBe("Diagonal Resize (↙↗)");
    expect(getRoleLabel("extras")).toBe("Extra (unmapped)");
    expect(getRoleLabel("custom_role")).toBe("custom_role");

    expect(getRoleDescription("extras")).toMatch(/extras\//);
    expect(formatRoleOptionLabel("custom_role")).toBe("custom_role");
  });

  it("matches queries against raw role token, human label, and description", () => {
    expect(matchesRoleQuery("hand2", "link pointer")).toBe(true);
    expect(matchesRoleQuery("hand2", "HAND2")).toBe(true);
    expect(matchesRoleQuery("xterm", "i-beam")).toBe(true);
    expect(matchesRoleQuery("left_ptr_watch", "background")).toBe(true);
    expect(matchesRoleQuery("left_ptr", "diagonal")).toBe(false);
    expect(matchesRoleQuery("left_ptr", "   ")).toBe(true);
  });
});
