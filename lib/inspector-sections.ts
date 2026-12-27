export type InspectorSectionKey =
  | "scaling"
  | "effects"
  | "animation"
  | "cssPlayground"
  | "binarySpec"
  | "aliases";

export type InspectorSectionsState = Record<InspectorSectionKey, boolean>;

export const INSPECTOR_SECTIONS_STORAGE_KEY = "nekocurx-inspector-sections";

export const DEFAULT_INSPECTOR_SECTIONS: InspectorSectionsState = {
  scaling: true,
  effects: true,
  animation: true,
  cssPlayground: true,
  binarySpec: false,
  aliases: false,
};

export function readStoredInspectorSections(): InspectorSectionsState {
  if (typeof window === "undefined") {
    return { ...DEFAULT_INSPECTOR_SECTIONS };
  }
  try {
    const raw = window.localStorage.getItem(INSPECTOR_SECTIONS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_INSPECTOR_SECTIONS };
    const parsed = JSON.parse(raw) as Partial<Record<string, unknown>>;
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_INSPECTOR_SECTIONS };
    }
    return {
      scaling:
        typeof parsed.scaling === "boolean"
          ? parsed.scaling
          : DEFAULT_INSPECTOR_SECTIONS.scaling,
      effects:
        typeof parsed.effects === "boolean"
          ? parsed.effects
          : DEFAULT_INSPECTOR_SECTIONS.effects,
      animation:
        typeof parsed.animation === "boolean"
          ? parsed.animation
          : DEFAULT_INSPECTOR_SECTIONS.animation,
      cssPlayground:
        typeof parsed.cssPlayground === "boolean"
          ? parsed.cssPlayground
          : DEFAULT_INSPECTOR_SECTIONS.cssPlayground,
      binarySpec:
        typeof parsed.binarySpec === "boolean"
          ? parsed.binarySpec
          : DEFAULT_INSPECTOR_SECTIONS.binarySpec,
      aliases:
        typeof parsed.aliases === "boolean"
          ? parsed.aliases
          : DEFAULT_INSPECTOR_SECTIONS.aliases,
    };
  } catch {
    return { ...DEFAULT_INSPECTOR_SECTIONS };
  }
}

export function writeStoredInspectorSections(
  state: InspectorSectionsState
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      INSPECTOR_SECTIONS_STORAGE_KEY,
      JSON.stringify(state)
    );
  } catch {
    // Ignore private-browsing / quota errors
  }
}
