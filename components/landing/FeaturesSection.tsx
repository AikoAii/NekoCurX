import {
  Crosshair,
  FileArchive,
  FileCode2,
  GitBranch,
  Layers,
  Package,
} from "lucide-react";
import { COMPAT_SYMLINK_COUNT } from "@/lib/site";

const FEATURES = [
  {
    tag: "ANI / CUR",
    title: "Open Windows Cursors",
    description:
      "Convert animated .ani, static .cur, and .ico files with BMP and PNG frames.",
    icon: FileCode2,
    iconBg:
      "bg-[#dbeafe] text-[#1e46db] dark:bg-[#1e3a5f] dark:text-[#93c5fd]",
  },
  {
    tag: "ZIP / DIR",
    title: "Drop Packs Directly",
    description:
      "Import folders, loose files, or .zip archives while skipping OS junk automatically.",
    icon: FileArchive,
    iconBg:
      "bg-[#fff3c4] text-[#854d0e] dark:bg-[#3b3112] dark:text-[#ffd23f]",
  },
  {
    tag: "MAPPING",
    title: "Auto-Map Linux Roles",
    description: `Match install.inf, filenames, and keywords in the 15-role Slot Board with ${COMPAT_SYMLINK_COUNT} symlinks.`,
    icon: GitBranch,
    iconBg:
      "bg-[#dcfce7] text-[#166534] dark:bg-[#143525] dark:text-[#86efac]",
  },
  {
    tag: "SCALING",
    title: "Sharp HiDPI & Effects",
    description:
      "Generate 24–96px sizes with Scale2x/EPX, Pad/Stretch fit, Auto Outline, and Invert RGB.",
    icon: Layers,
    iconBg:
      "bg-[#ffedd5] text-[#9a3412] dark:bg-[#3b2412] dark:text-[#fdba74]",
  },
  {
    tag: "INSPECT",
    title: "Edit & Simulate Live",
    description:
      "Tune speed, loops, Auto-Trim, onion-skin, hotspots, and test all 15 roles in Desktop Simulator.",
    icon: Crosshair,
    iconBg:
      "bg-[#e0f2fe] text-[#075985] dark:bg-[#123347] dark:text-[#7dd3fc]",
  },
  {
    tag: "EXPORT",
    title: "Ready-to-Install ZIP",
    description:
      "Export XCursor 1.0 ZIPs with install/uninstall scripts, Preview Sheet PNG, and Web Cursor Pack.",
    icon: Package,
    iconBg:
      "bg-[#e2e8f0] text-[#2e3745] dark:bg-[#2a313e] dark:text-[#cbd5e1]",
  },
] as const;

export default function FeaturesSection() {
  return (
    <section
      id="features"
      className="scroll-mt-20 border-b-2 border-[var(--border-color)] bg-[var(--bg-features)]"
    >
      <div className="page-container py-12 sm:py-16">
        <h2 className="text-2xl font-bold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-3xl">
          Features
        </h2>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <article key={feat.tag} className="neo-card flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-lg border-[1.5px] ${feat.iconBg}`}
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span
                    className="rounded border-[1.5px] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-secondary)]"
                    style={{ borderColor: "var(--border-color)" }}
                  >
                    {feat.tag}
                  </span>
                </div>

                <h3 className="mt-4 text-base font-bold tracking-normal text-[var(--ink-primary)]">
                  {feat.title}
                </h3>
                <p className="mt-1.5 text-[14px] leading-[1.55] text-[var(--ink-secondary)]">
                  {feat.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
