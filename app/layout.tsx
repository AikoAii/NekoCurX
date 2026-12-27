import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { FAQ_ITEMS } from "@/lib/faq";
import {
  AUTHOR_URL,
  COMPAT_SYMLINK_COUNT,
  REPO_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/site";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#dbe9fe" },
    { media: "(prefers-color-scheme: dark)", color: "#121c2d" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "xcursor",
    "ani to xcursor",
    "cur to xcursor",
    "windows cursor linux",
    "hyprland cursor",
    "niri cursor",
    "wayland cursor theme",
    "x11 cursor converter",
    "xcursor 1.0",
    "cursor hotspot editor",
    "install.inf converter",
    "zip cursor converter",
  ],
  authors: [{ name: "AikoAii", url: AUTHOR_URL }],
  creator: "AikoAii",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "NekoCurX — Windows to Linux XCursor converter",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/og-image.png"],
  },
};

const webAppJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  softwareVersion: "1.3.0",
  url: SITE_URL,
  image: `${SITE_URL}/og-image.png`,
  description: SITE_DESCRIPTION,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any (Web Browser); output for Linux (X11, Wayland, Hyprland, Niri, Flatpak, NixOS)",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  browserRequirements: "Modern browser with JavaScript",
  featureList: [
    "Binary .ani (RIFF/ACON), .cur, and .ico cursor parsing (BMP 32/24/8/4/1-bit and embedded PNG frames)",
    "Direct .zip archive, folder, and file import with size/entry guards, OS junk filtering, and clean theme/author parsing",
    `3-layer role detection (install.inf, filenames, EN/ID/JP/CN suggestions), 15-role Slot Board, atomic Batch Actions, opt-in Auto-Fill, 1-click Prefer .ani cleanup, and ${COMPAT_SYMLINK_COUNT} compatibility symlinks`,
    "Multi-size scaling (24/32/48/64/96px), Scale2x/EPX, Pad/Stretch fit, per-cursor scaling override, Auto Outline (1-2px) with backdrop contrast hint, Invert RGB, and Left-handed mirror",
    "Animation micro-editor (speed, loop, frame exclude, delay overrides, onion-skin, Auto-Trim), Raw Before/After compare, floating PiP preview (Inspect & Slot Board), collapsible accordions, CSS Playground, and 15-role Desktop Simulator (24-64px + Mirror)",
    "Pre-flight checks, Preview Sheet PNG, Web Cursor Pack ZIP, optional local IndexedDB recovery (default OFF), Project Settings JSON v3, and XCursor 1.0 ZIP export with DE-aware install.sh & uninstall.sh",
  ],
  codeRepository: REPO_URL,
  license: "https://opensource.org/licenses/MIT",
  author: {
    "@type": "Person",
    name: "AikoAii",
    url: AUTHOR_URL,
  },
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

const themeInitScript = `
(function(){
  try {
    var k = "nekocurx-theme";
    var saved = localStorage.getItem(k);
    var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var isDark = saved === "dark" || (saved !== "light" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    var color = isDark ? "#121c2d" : "#dbe9fe";
    if (metas.length > 0) {
      metas.forEach(function(m){ m.setAttribute("content", color); });
    } else {
      var m = document.createElement("meta");
      m.setAttribute("name", "theme-color");
      m.setAttribute("content", color);
      document.head.appendChild(m);
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(webAppJsonLd).replace(/</g, "\\u003c"),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body className="min-h-screen bg-[var(--bg-hero)] font-sans text-[var(--ink-primary)] antialiased selection:bg-[#ffd23f] selection:text-[#111318]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border-2 focus:border-[var(--border-color)] focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-[var(--shadow-sm)]"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
