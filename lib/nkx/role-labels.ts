export interface RoleLabelInfo {
  label: string;
  description: string;
}

/**
 * Human-friendly labels and short descriptions for all 15 XCursor roles
 * defined in assets/compat_aliases.json.
 */
export const ROLE_LABELS: Record<string, RoleLabelInfo> = {
  left_ptr: {
    label: "Normal Pointer",
    description: "Default arrow cursor for pointing and clicking.",
  },
  watch: {
    label: "Loading",
    description: "Busy cursor shown while an app is waiting.",
  },
  left_ptr_watch: {
    label: "Working in Background",
    description: "Pointer with busy indicator while tasks run.",
  },
  xterm: {
    label: "Text Selection",
    description: "I-beam cursor used over editable or selectable text.",
  },
  question_arrow: {
    label: "Help Pointer",
    description: "Pointer indicating contextual help or tooltips.",
  },
  crosshair: {
    label: "Crosshair",
    description: "Precision reticle for selecting regions or drawing.",
  },
  fleur: {
    label: "Move",
    description: "Four-way arrows for dragging windows or elements.",
  },
  sb_h_double_arrow: {
    label: "Horizontal Resize",
    description: "Left-right arrows for resizing width or columns.",
  },
  sb_v_double_arrow: {
    label: "Vertical Resize",
    description: "Up-down arrows for resizing height or rows.",
  },
  fd_double_arrow: {
    label: "Diagonal Resize (↘↖)",
    description: "Top-left to bottom-right corner resize cursor.",
  },
  bd_double_arrow: {
    label: "Diagonal Resize (↙↗)",
    description: "Top-right to bottom-left corner resize cursor.",
  },
  hand2: {
    label: "Link Pointer",
    description: "Pointing hand shown over clickable links and buttons.",
  },
  crossed_circle: {
    label: "Unavailable",
    description: "Prohibited sign when an action or drop is blocked.",
  },
  pencil: {
    label: "Handwriting",
    description: "Pen or drafting cursor for drawing and annotations.",
  },
  up_arrow: {
    label: "Alternate Select",
    description: "Upward arrow used for alternate selection modes.",
  },
};

export function getRoleLabel(role: string): string {
  if (!role || role === "extras") return "Extra (unmapped)";
  return ROLE_LABELS[role]?.label ?? role;
}

export function getRoleDescription(role: string): string {
  if (!role || role === "extras") {
    return "Saved in extras/ inside the ZIP instead of cursors/.";
  }
  return ROLE_LABELS[role]?.description ?? "Custom XCursor role.";
}

export function formatRoleOptionLabel(role: string): string {
  const info = ROLE_LABELS[role];
  if (!info) return role;
  return `${info.label} — ${role}`;
}

export function matchesRoleQuery(role: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  if (role.toLowerCase().includes(q)) return true;
  const info = ROLE_LABELS[role];
  if (!info) return false;
  return (
    info.label.toLowerCase().includes(q) ||
    info.description.toLowerCase().includes(q)
  );
}
