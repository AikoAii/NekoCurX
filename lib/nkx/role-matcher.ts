import type { LoadedCursorItem } from "./types";

export interface FuzzyRoleMatch {
  linuxName: string;
  reason: string;
}

export interface DuplicateResolution {
  /** Logical assignedRole -> winning item id */
  primaryItemIdByRole: Map<string, string>;
  /** Logical assignedRole -> all parsed non-extra item ids sharing that role (length >= 2) */
  duplicateRoleIds: Map<string, string[]>;
  /** Set of logical roles assigned to 2+ parsed non-extra items */
  duplicateRoles: Set<string>;
}

interface RoleRule {
  linuxName: string;
  /** Exact multi-word phrases matched against normalized space-separated tokens */
  phrases: string[];
  /** Exact single-token matches (whole token equality — never substring!) */
  tokens: string[];
  /** CJK / non-Latin keywords matched directly against the Unicode-normalized stem */
  cjk: string[];
}

/**
 * Ordered from most specific / compound to most general so:
 * - `left_ptr_watch` (working/background/appstarting) beats `watch` (busy) and `left_ptr` (normal)
 * - `question_arrow` (help) beats `left_ptr` (pointer)
 * - `pencil` (handwriting) beats `hand2` (hand)
 * - `up_arrow` (alt/alternate) beats `left_ptr` (normal/arrow/pointer)
 * - `hand2` (hand/link) beats `left_ptr` (pointer)
 * - Every Latin match uses whole-token equality so `remove` != `move`, `setup`/`backup` != `up`,
 *   `context` != `text`, and `normal`/`node`/`note` != `no` (`crossed_circle`).
 */
const ROLE_RULES: RoleRule[] = [
  {
    linuxName: "left_ptr_watch",
    phrases: [
      "left ptr watch",
      "working in background",
      "work in background",
      "busy in background",
      "busy background",
      "app starting",
      "half busy",
      "bg busy",
      "bekerja latar",
      "latar belakang",
      "proses latar",
    ],
    tokens: ["appstarting", "working", "background", "progress", "work"],
    cjk: [
      "バックグラウンド",
      "バックグランド",
      "作業中",
      "処理中",
      "后台运行",
      "後台運行",
      "后台",
      "後台",
    ],
  },
  {
    linuxName: "fd_double_arrow",
    phrases: [
      "fd double arrow",
      "diagonal 1",
      "diag 1",
      "dgn 1",
      "nwse resize",
      "nw se",
      "se nw",
      "size nwse",
    ],
    tokens: ["diagonal1", "diag1", "dgn1", "nwse", "fdiag"],
    cjk: ["斜め1", "斜め１", "斜め左上", "对角线1", "對角線1", "左上右下"],
  },
  {
    linuxName: "bd_double_arrow",
    phrases: [
      "bd double arrow",
      "diagonal 2",
      "diag 2",
      "dgn 2",
      "nesw resize",
      "ne sw",
      "sw ne",
      "size nesw",
    ],
    tokens: ["diagonal2", "diag2", "dgn2", "nesw", "bdiag"],
    cjk: ["斜め2", "斜め２", "斜め右上", "对角线2", "對角線2", "右上左下"],
  },
  {
    linuxName: "sb_h_double_arrow",
    phrases: [
      "sb h double arrow",
      "h double arrow",
      "horizontal resize",
      "size we",
      "ew resize",
      "col resize",
      "size hor",
      "left right",
      "geser horizontal",
    ],
    tokens: [
      "horizontal",
      "horz",
      "sizewe",
      "leftright",
      "mendatar",
      "lebar",
      "ew",
    ],
    cjk: ["水平", "左右", "横リサイズ", "横矢印", "横向", "橫向"],
  },
  {
    linuxName: "sb_v_double_arrow",
    phrases: [
      "sb v double arrow",
      "v double arrow",
      "vertical resize",
      "size ns",
      "ns resize",
      "row resize",
      "size ver",
      "up down",
      "geser vertikal",
    ],
    tokens: [
      "vertical",
      "vertikal",
      "vert",
      "sizens",
      "updown",
      "tegak",
      "tinggi",
      "ns",
    ],
    cjk: ["垂直", "上下", "縦リサイズ", "縦矢印", "纵向", "縱向"],
  },
  {
    linuxName: "question_arrow",
    phrases: [
      "question arrow",
      "help pointer",
      "help select",
      "left ptr help",
      "whats this",
    ],
    tokens: ["help", "question", "bantuan", "tanya", "tolong"],
    cjk: ["ヘルプ", "はてな", "疑問", "帮助", "幫助", "问号", "問號"],
  },
  {
    linuxName: "crossed_circle",
    phrases: [
      "crossed circle",
      "not allowed",
      "no drop",
      "tidak tersedia",
      "tidak bisa",
    ],
    tokens: [
      "unavailable",
      "unavailiable",
      "forbidden",
      "prohibited",
      "disabled",
      "blocked",
      "terlarang",
      "dilarang",
      "larang",
      "blokir",
      "no",
    ],
    cjk: ["利用不可", "使用不可", "禁止", "不可用", "不允许", "不允許"],
  },
  {
    linuxName: "pencil",
    phrases: ["tulis tangan"],
    tokens: [
      "handwriting",
      "pencil",
      "pen",
      "draft",
      "write",
      "draw",
      "pena",
      "pensil",
      "tulis",
      "coret",
    ],
    cjk: ["手書き", "鉛筆", "ペン", "手写", "手寫", "铅笔", "鉛筆", "钢笔", "鋼筆"],
  },
  {
    linuxName: "crosshair",
    phrases: ["precision select", "cross hair"],
    tokens: ["crosshair", "precision", "cross", "reticle", "presisi", "bidik"],
    cjk: ["精度", "精密", "領域選択", "十字", "精准", "精準", "精确", "精確"],
  },
  {
    linuxName: "fleur",
    phrases: ["size all", "all scroll"],
    tokens: ["fleur", "move", "sizeall", "drag", "pindah", "geser", "gerak"],
    cjk: ["移動", "ムーブ", "ドラッグ", "移动", "拖拽"],
  },
  {
    linuxName: "hand2",
    phrases: [
      "link select",
      "link pointer",
      "pointing hand",
      "pointer hand",
      "hand pointer",
    ],
    tokens: [
      "hand2",
      "hand1",
      "link",
      "hand",
      "grab",
      "grabbing",
      "openhand",
      "closedhand",
      "tautan",
    ],
    cjk: ["リンク", "链接", "連結"],
  },
  {
    linuxName: "xterm",
    phrases: ["text select", "i beam"],
    tokens: ["xterm", "ibeam", "text", "caret", "teks", "ketik"],
    cjk: ["テキスト", "アイビーム", "文字入力", "文本"],
  },
  {
    linuxName: "watch",
    phrases: [],
    tokens: ["watch", "busy", "wait", "loading", "hourglass", "tunggu", "sibuk", "memuat"],
    cjk: ["待ち", "待機", "ビジー", "読み込み", "等待", "忙碌", "加载", "加載", "忙"],
  },
  {
    linuxName: "up_arrow",
    phrases: ["up arrow", "alternate select", "alt select", "center ptr", "sb up arrow", "panah atas"],
    tokens: ["alternate", "alt", "up", "alternatif", "atas"],
    cjk: ["代替選択", "代替", "上矢印", "备选", "備選", "上箭头", "上箭頭"],
  },
  {
    linuxName: "left_ptr",
    phrases: ["left ptr", "normal select"],
    tokens: ["normal", "default", "arrow", "pointer", "standar", "panah", "utama"],
    cjk: ["通常選択", "通常", "標準", "ポインター", "正常", "默认", "默認", "常规", "常規", "指针", "指針"],
  },
];

const STANDALONE_NOISE_RE = /^(?:v\d+|\d+|\d+px|\d+x|copy|final|cur|ani|ico)$/;

/**
 * Normalizes a cursor filename stem into clean word-boundary tokens:
 * - Strips file extension
 * - Strips parenthetical qualifiers like `(Alt)` / `(v2)` when non-empty text remains
 * - Splits camelCase boundaries (`NormalSelect` -> `normal select`)
 * - Converts separators (`_`, `-`, `.`, brackets, spaces) to whitespace
 * - Removes standalone version/index noise tokens while keeping `diagonal1`/`diagonal2`/`dgn1`/`dgn2`
 */
export function normalizeCursorStem(fileName: string): {
  rawStemLower: string;
  tokens: string[];
  joined: string;
} {
  const trimmed = fileName.trim();
  const dotIdx = trimmed.lastIndexOf(".");
  const withoutExt = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed;
  const rawStemLower = withoutExt.toLowerCase();

  // Strip parenthetical annotations such as "Link (Alt)" -> "Link",
  // while keeping pure parenthetical names like "(Alt)" intact.
  const withoutParens = withoutExt
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\{[^}]*\}/g, " ")
    .trim();
  const source = withoutParens.length > 0 ? withoutParens : withoutExt;

  const separated = source
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[_\-./\\()[\]{}:;,+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const rawTokens = separated ? separated.split(" ") : [];
  const filteredTokens = rawTokens.filter((t) => !STANDALONE_NOISE_RE.test(t));
  const tokens = filteredTokens.length > 0 ? filteredTokens : rawTokens;

  return {
    rawStemLower,
    tokens,
    joined: ` ${tokens.join(" ")} `,
  };
}

/**
 * Layer-3 fuzzy / token role matcher covering EN, ID, JP, and basic CN keywords.
 * Returns null when no safe word-boundary or CJK keyword matches so unknown files
 * remain unmapped (`extras/`).
 */
export function matchCursorRoleByTokens(
  fileName: string
): FuzzyRoleMatch | null {
  const { rawStemLower, tokens, joined } = normalizeCursorStem(fileName);
  if (!rawStemLower) return null;

  const tokenSet = new Set(tokens);

  for (const rule of ROLE_RULES) {
    // 1. Check multi-word Latin phrases on token boundaries
    for (const phrase of rule.phrases) {
      if (joined.includes(` ${phrase} `)) {
        return {
          linuxName: rule.linuxName,
          reason: `Matched phrase "${phrase}"`,
        };
      }
    }

    // 2. Check exact whole tokens (never substring inside another word)
    for (const token of rule.tokens) {
      if (tokenSet.has(token)) {
        return {
          linuxName: rule.linuxName,
          reason: `Matched token "${token}"`,
        };
      }
    }

    // 3. Check CJK keywords directly (Japanese/Chinese names rarely use spaces)
    for (const kw of rule.cjk) {
      if (rawStemLower.includes(kw.toLowerCase())) {
        return {
          linuxName: rule.linuxName,
          reason: `Matched keyword "${kw}"`,
        };
      }
    }
  }

  return null;
}

/**
 * Shared deterministic duplicate-role resolver used by preflight.ts, theme-builder.ts,
 * and CursorListPane.tsx. Always operates on the **logical** `assignedRole` (pre-mirror).
 */
export function resolvePrimaryItemsByRole(
  items: LoadedCursorItem[],
  primaryByRole?: Record<string, string>
): DuplicateResolution {
  const roleGroups = new Map<string, string[]>();

  for (const item of items) {
    if (
      item.status !== "parsed" ||
      item.isExtra ||
      !item.assignedRole ||
      item.assignedRole === "extras"
    ) {
      continue;
    }
    const list = roleGroups.get(item.assignedRole);
    if (list) {
      list.push(item.id);
    } else {
      roleGroups.set(item.assignedRole, [item.id]);
    }
  }

  const primaryItemIdByRole = new Map<string, string>();
  const duplicateRoleIds = new Map<string, string[]>();
  const duplicateRoles = new Set<string>();

  for (const [role, ids] of roleGroups.entries()) {
    const preferredId = primaryByRole?.[role];
    const winnerId =
      preferredId && ids.includes(preferredId) ? preferredId : ids[0];
    primaryItemIdByRole.set(role, winnerId);
    if (ids.length > 1) {
      duplicateRoles.add(role);
      duplicateRoleIds.set(role, ids);
    }
  }

  return {
    primaryItemIdByRole,
    duplicateRoleIds,
    duplicateRoles,
  };
}
