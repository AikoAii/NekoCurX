import compatAliases from "@/assets/compat_aliases.json";
import { getRoleDescription, getRoleLabel } from "./role-labels";
import { resolvePrimaryItemsByRole } from "./role-matcher";
import { mapRoleForHandedness } from "./transforms";
import type { LoadedCursorItem } from "./types";

/** Exact 15 core Linux XCursor roles sourced directly from assets/compat_aliases.json */
export const CORE_SLOT_ROLES: readonly string[] = Object.keys(compatAliases);

export type SlotBoardStatus =
  | "empty"
  | "auto"
  | "suggested"
  | "manual"
  | "fallback";

export interface SlotBoardEntry {
  role: string;
  label: string;
  description: string;
  exportedRole: string;
  /** Non-null when left-handed mirroring swaps this slot's exported role name */
  swapHint: string | null;
  primaryItem: LoadedCursorItem | null;
  candidates: LoadedCursorItem[];
  hasConflict: boolean;
  status: SlotBoardStatus;
}

function getSlotStatus(item: LoadedCursorItem | null): SlotBoardStatus {
  if (!item) return "empty";
  if (item.matchSource === "fallback" || item.isGeneratedFallback) {
    return "fallback";
  }
  if (item.matchSource === "manual") return "manual";
  if (item.matchSource === "suggested") return "suggested";
  return "auto";
}

/**
 * Projects current workspace items into the 15-slot core role matrix while
 * respecting explicit `primaryByRole` winners and left-handed diagonal swaps.
 */
export function buildSlotBoardEntries(
  items: LoadedCursorItem[],
  primaryByRole: Record<string, string> | undefined,
  mirrorLeftHanded: boolean
): SlotBoardEntry[] {
  const validItems = items.filter(
    (item) =>
      item.status === "parsed" &&
      Boolean(item.animation) &&
      !item.isExtra &&
      item.assignedRole !== "extras"
  );
  const resolution = resolvePrimaryItemsByRole(validItems, primaryByRole);
  const byId = new Map<string, LoadedCursorItem>();
  const byRole = new Map<string, LoadedCursorItem[]>();

  for (const item of validItems) {
    byId.set(item.id, item);
    const list = byRole.get(item.assignedRole) ?? [];
    list.push(item);
    byRole.set(item.assignedRole, list);
  }

  return CORE_SLOT_ROLES.map((role) => {
    const candidates = byRole.get(role) ?? [];
    const primaryId = resolution.primaryItemIdByRole.get(role);
    const primaryItem =
      (primaryId ? byId.get(primaryId) : undefined) ?? candidates[0] ?? null;
    const exportedRole = mapRoleForHandedness(role, mirrorLeftHanded);
    const swapHint =
      exportedRole !== role ? `exports as ${exportedRole}` : null;

    return {
      role,
      label: getRoleLabel(role),
      description: getRoleDescription(role),
      exportedRole,
      swapHint,
      primaryItem,
      candidates,
      hasConflict: candidates.length >= 2,
      status: getSlotStatus(primaryItem),
    };
  });
}
