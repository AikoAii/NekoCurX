# NekoCurX Design System — Soft Neo-Brutalism

## Principles
- **Purpose-first & minimal:** Only elements with functional value. No decorative clouds, sparkles, eyebrow hype pills, fake previews, or repeated marketing slogans.
- **Anti-box-in-box:** Outer containers use crisp `2px` borders and symmetrical hard offset shadows; inner list rows use simple horizontal dividers (`border-b`).
- **Accessible contrast:** Light and dark tokens exceed WCAG AA (`>= 4.5:1`) and target `>= 7:1` for primary and secondary reading text.
- **Zero bloat:** Pure CSS + minimal inline SVG divider. Zero gradients, zero glassmorphism/backdrop blur, zero purple/violet accents.

## Layout Grid
- **`.page-container`:** `width: 100%; max-width: 70rem (1120px); margin-inline: auto; padding-inline: 1rem` (`1.5rem` at `sm+`). Applied identically to `StudioHeader`, `WorkspaceBar` + 2-column workspace, `ZigzagDivider`, `FeaturesSection`, `InstallGuideSection`, `FaqSection`, and `SiteFooter`.
- **Focused inner measure:** Hero dropzone and FAQ list use `max-w-3xl mx-auto` inside `.page-container` for comfortable reading length.

## Color Tokens (`app/globals.css`)

### Light Mode (`:root`)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#f6f7f4` | Page canvas |
| `--bg-surface` | `#ffffff` | Solid opaque header, cards, dropzone, panels, FAQ items |
| `--bg-btn-secondary` | `#ffffff` | Secondary tactile buttons |
| `--bg-subtle` | `#eceee9` | Segmented controls, toolbar headers, hover fills |
| `--ink-primary` | `#14171c` | Headings, primary copy, borders |
| `--ink-secondary` | `#334155` | Supporting copy, descriptions, answers, metadata |
| `--ink-muted` | `#475569` | Subtle captions & dividers |
| `--border-color` | `#14171c` | `2px` panels/cards/buttons; `1.5px` internal inputs/tags |
| `--shadow-color` | `#14171c` | Solid `0px`-blur offset shadows |
| `--accent` | `#2563eb` | Primary cobalt CTA fill (hover `#1d4ed8`, white text) |
| `--accent-note` | `#fde047` | Brand badge, Try Demo, active tab highlights (`#14171c` ink) |
| `--accent-warn` | `#fef9c3` | Note callout / `extras/` background (`#854d0e` ink) |
| `--github-bg` | `#3d444d` | GitHub button slate fill (hover `#4b5563`, white icon/text) |
| `--support-bg` | `#be123c` | Trakteer Support button (hover `#9f1239`, white icon/text) |
| `--code-bg` | `#0f172a` | Terminal block (`#94a3b8` comments) |

### Dark Mode (`.dark`)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#121419` | Matte charcoal canvas |
| `--bg-surface` | `#1b1f27` | Solid opaque header, cards, dropzone, panels |
| `--bg-btn-secondary` | `#222732` | Secondary tactile buttons |
| `--bg-subtle` | `#252b36` | Segmented controls, toolbar headers, hover fills |
| `--ink-primary` | `#f3f4f6` | Headings, primary copy |
| `--ink-secondary` | `#cbd5e1` | Supporting copy, descriptions, answers, metadata |
| `--ink-muted` | `#a3b1c6` | Subtle captions |
| `--border-color` | `#4b5563` | Crisp dark borders |
| `--shadow-color` | `#07080b` | Solid `0px`-blur dark offset shadows |
| `--accent` | `#3b82f6` | Primary focus & accents |
| `--accent-link` | `#93c5fd` | Text links & active mono accents |
| `--accent-note` | `#facc15` | Brand badge, Try Demo, active tab highlights (`#14171c` ink) |
| `--accent-warn` | `#2b2615` | Note callout / warning bg (`#fde68a` ink) |
| `--github-bg` | `#484f58` | GitHub button slate fill (hover `#57606a`, white icon/text) |
| `--support-bg` | `#be123c` | Trakteer Support button (hover `#9f1239`, white icon/text) |

## Borders, Shadows & Tactile Physics
- **Borders:** `--border-w: 2px` on panels, cards, FAQ items, header bottom, and buttons; `--border-w-sm: 1.5px` strictly for micro-elements (inputs, `<select>`, tags, non-click badges, callouts).
- **Symmetrical Shadows (`X === Y`, zero blur):**
  - `.neo-panel` → `4px 4px 0 var(--shadow-color)` (Dropzone, `WorkspaceBar`, `CursorListPane`, `Inspect/Export` panel, `Install Guide` card).
  - `.neo-card` → `3px 3px 0 var(--shadow-color)` (`Features` cards, `FAQ` items, toast).
  - `.neo-btn` → `3px 3px 0 var(--shadow-color)` (standard interactive buttons).
  - `.neo-btn-sm` → `2px 2px 0 var(--shadow-color)` (compact/icon buttons & active pills).
- **Button Press Physics (interactive buttons only):**
  - `.neo-btn`: hover `translate(-1px, -1px)` (`4px 4px 0`); active `translate(3px, 3px)` (`0 0 0`).
  - `.neo-btn-sm`: hover `translate(-1px, -1px)` (`3px 3px 0`); active `translate(2px, 2px)` (`0 0 0`).
  - Fast `80ms ease` mechanical switch transition; disabled drops shadow/transform (`opacity: 0.5`).
  - Static cards never translate on hover/active.
- **Typography:** `Inter` (`400–800`) and `JetBrains Mono` (`400–600`, `tabular-nums`, no faux-bold).
- **Reduced motion:** Full `prefers-reduced-motion: reduce` support disables transitions and smooth scrolling.
