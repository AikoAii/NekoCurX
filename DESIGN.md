# NekoCurX Design System — Neo-Brutalism Color Blocking

## Principles
- **Flat color blocking:** Distinct, high-contrast flat bands separate Header, Hero, Features, Install Guide, FAQ, Workspace, and Footer with crisp `2px` borders and zero gradients, zero blur/glassmorphism, and zero purple accents.
- **Anti-box-in-box:** Outer containers use crisp `2px` borders and symmetrical hard offset shadows; inner list rows use horizontal hairline dividers (`border-b`).
- **Accessible contrast:** Light and dark tokens exceed WCAG AA (`>= 4.5:1`) for all reading text, buttons, and badges.
- **Purpose-first & minimal:** Functional UI only—no decorative fluff or fake metrics.

## Layout Grid
- **`.page-container`:** `width: 100%; max-width: 70rem (1120px); margin-inline: auto; padding-inline: 1rem` (`1.5rem` at `sm+`). Applied identically to `StudioHeader`, `WorkspaceBar` + 2-column workspace, `ZigzagDivider`, `FeaturesSection`, `InstallGuideSection`, `FaqSection`, and `SiteFooter`.
- **Focused inner measure:** Hero dropzone and FAQ list use `max-w-3xl mx-auto` inside `.page-container`.

## Color Blocking Tokens (`app/globals.css`)

### Light Mode (`:root`)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--border-color` / `--shadow-color` | `#111318` | `2px` structural borders and solid `0px`-blur offset shadows |
| `--ink-primary` / `--ink-secondary` | `#111318` / `#2e3745` | Headings, primary & supporting copy |
| `--bg-header` | `#fffdf5` | Warm off-white sticky header (`border-b-2`, opaque) |
| `--bg-hero` | `#dbe9fe` | Soft sky blue hero band |
| `--bg-features` | `#fffdf5` | Off-white features band (after zigzag divider) |
| `--bg-install` | `#f3eedb` | Warm cream-sand install guide band |
| `--bg-faq` | `#e8f1fd` | Pale sky blue FAQ band |
| `--bg-workspace` | `#e6eef9` | Calm slate-sky workspace backdrop |
| `--bg-footer` / `--bg-footer-bar` | `#dde7f5` / `#cdd9ec` | Cool sky-slate footer + bottom copyright strip |
| `--bg-surface` / `--bg-subtle` | `#ffffff` / `#eef3fa` | Cards, dropzone, panels, toolbar headers |
| `--accent` / `--accent-hover` | `#2b59ff` / `#1e46db` | Primary CTA fill (white text) |
| `--accent-note` / `--accent-note-hover` | `#ffd23f` / `#f2c01f` | Brand badge, Try Demo, active tab highlights (`#111318` ink) |
| `--accent-sky` | `#74b9ff` | Non-primary sky accents (`#111318` ink) |
| `--btn-github` / `--btn-github-border` | `#1f2328` / `#000000` | Dark GitHub button (`#2d333b` hover, white icon/text) |
| `--support-bg` | `#be123c` | Trakteer Support button (`#9f1239` hover, white icon/text) |
| `--accent-warn` / `--accent-warn-ink` | `#fff3c4` / `#663c00` | Warning banner & unmapped badge (`8.53:1`) |
| `--accent-danger` | `#be123c` | Error text & badges (`5.65:1` on `#fff3c4`, `6.29:1` on `#ffffff`) |

### Dark Mode (`.dark`)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--border-color` / `--shadow-color` | `#525b6b` / `#05070b` | Crisp dark borders & deep solid shadows |
| `--ink-primary` / `--ink-secondary` | `#f3f5f8` / `#c6cfd9` | High-contrast dark-mode text |
| `--bg-header` | `#171b22` | Opaque dark header |
| `--bg-hero` | `#121c2d` | Deep sky-slate hero band |
| `--bg-features` | `#161a22` | Charcoal features band |
| `--bg-install` | `#1b1e23` | Neutral warm-dark install band |
| `--bg-faq` | `#131b2a` | Deep navy-slate FAQ band |
| `--bg-workspace` | `#111722` | Workspace backdrop |
| `--bg-footer` / `--bg-footer-bar` | `#0f131a` / `#0b0e14` | Footer + copyright strip |
| `--bg-surface` / `--bg-subtle` | `#1e2430` / `#262d3b` | Cards, dropzone, panels, toolbar headers |
| `--accent` / `--accent-hover` | `#2b59ff` / `#2b59ff` | Primary CTA fill (white text, `5.28:1`) |
| `--accent-warn` / `--accent-warn-ink` | `#2c2512` / `#ffe08a` | Warning banner & unmapped badge (`11.79:1`) |
| `--accent-danger` | `#fda4af` | Error text & badges (`8.04:1` on `#2c2512`) |
| `--accent-note` | `#ffd23f` | Brand badge, Try Demo, active tab highlights (`#111318` ink) |
| `--btn-github` / `--btn-github-border` | `#2d333b` / `#6e7681` | Dark GitHub button (`#373e47` hover, white icon/text) |

## Status & Workspace Badge Tokens
- **`Auto`:** `--accent-link` on `--accent-soft`
- **`Suggested`:** `#115e59` on `#ccfbf1` (light) / high-contrast teal pair (dark)
- **`Manual`:** `--ink-primary` on `--bg-subtle`
- **`Primary`:** `#166534` on `#dcfce7` (light) / high-contrast green pair (dark)
- **`Fallback`:** `#3730a3` on `#e0e7ff` (light) / high-contrast indigo pair (dark)
- **`Duplicate` / `Missing`:** `#9f1239` on `#ffe4e6` (light) / high-contrast rose pair (dark)
- **`Unmapped` / Swap Hint:** `--accent-warn-ink` on `--accent-warn`
- **`Empty`:** `--ink-secondary` on `--bg-subtle`
- All badge, toast, HUD, and banner pairs are validated against WCAG AA (`>= 4.5:1`) in `tests/unit/contrast.test.ts`.

## Workspace Views & Utilities
- **List / Slot Board Toggle:** Switches the left pane between the searchable cursor list (with multi-select checkboxes and `BatchActionBar`) and the 15-role visual **Slot Board** (`SlotBoard.tsx`).
- **Desktop Simulator (`DesktopSimulator.tsx`):** Full-width interactive testing stage with independent Light/Dark wallpapers, live HUD readout bar, draggable mini window, 8 resize handles, and 15 active XCursor bindings.
- **Export Tools & Share (`ExportToolsAccordion.tsx`):** Collapsed-by-default accordion housing opt-in Auto-Fill, **Preview Sheet PNG** (`Light` / `Dark` / `Checker` surfaces), **Web Cursor Pack** ZIP, and opt-in **IndexedDB Session Recovery** controls.
- **Session Recovery Banner (`SessionRestoreBanner.tsx`):** Appears above the workspace only when a local opt-in session exists, offering one-click Restore or Discard.
- **Preview Sheet Surfaces (`lib/nkx/preview-sheet.ts`):** Exports crisp contact sheets in `Light` (`#f8fafc` / `#111318`), `Dark`, or `Checker` backdrops with consistent role and status badges.

## Button Press Physics (`neubrutalism.dev`)
- **Interactive buttons sink flush into their shadow on hover/active:**
  - `.neo-btn`: Rest `4px 4px 0`, Hover & Active `translate(4px, 4px)` with `0 0 0` shadow (`brightness(0.95)` on `:active`).
  - `.neo-btn-sm`: Rest `3px 3px 0`, Hover & Active `translate(3px, 3px)` with `0 0 0` shadow (`brightness(0.95)` on `:active`).
  - Transition: `90ms ease-out` for transform/shadow, disabled drops shadow/transform (`opacity: 0.5`).
- **Static cards & preview chips never translate on hover/active.**

## Demo Theme (`Shima Rin`)
- Loads the bundled `public/demo/demo-theme.zip` archive (author: `AikoAii`) through the standard ZIP import pipeline: **15** animated `32×32` `.ani` cursors + `install.inf` inside `ShimaRin/`.
  `Alternate.ani`, `Busy.ani`, `Diagonal1.ani`, `Diagonal2.ani`, `Handwriting.ani`, `Help.ani`, `Horizontal.ani`, `Link.ani`, `Move.ani`, `Normal.ani`, `Precision.ani`, `Text.ani`, `Unavailable.ani`, `Vertical.ani`, `Working.ani`.
- Defaults `scaleAlgorithm` to `nearest` on load for crisp pixel-art edges and preview (`image-rendering: pixelated`).
- Display Name remains **`Shima Rin`** (`index.theme` `Name=`, Preview Sheet title, `demo.html`), while Folder/Archive/CLI ID normalizes to **`Shima-Rin`**.

