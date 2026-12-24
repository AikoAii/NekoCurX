import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import {
  REPO_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
});

export const viewport: Viewport = {
  themeColor: "#eef4fb",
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
    "wayland cursor theme",
    "x11 cursor converter",
    "xcursor 1.0",
    "cursor hotspot editor",
    "install.inf converter",
  ],
  authors: [{ name: "AikoAii", url: "https://github.com/aikoaii" }],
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
        alt: "NekoCurX — Browser-based Windows .ani/.cur to Linux XCursor converter",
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

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any (Web Browser); output for Linux (X11, Wayland, Hyprland)",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  browserRequirements: "Modern browser with JavaScript and Web Worker support",
  featureList: [
    "Binary .ani (RIFF/ACON), .cur, and .ico cursor parsing (BMP 32/24/8/4/1-bit and embedded PNG frames)",
    "Automatic role detection via install.inf and Windows filename alias heuristics",
    "Multi-size High-DPI scaling (32, 48, 64px) with Bilinear, Nearest, and Bicubic premultiplied-alpha filters",
    "Click-to-set hotspot editor with proportional coordinate scaling",
    "Live CSS cursor playground using safe PNG data URLs",
    "Pure TypeScript XCursor 1.0 binary encoder",
    "ZIP archive export with compatibility symlinks, index.theme, and POSIX install.sh",
    "Client-side Web Worker processing pipeline with main-thread fallback",
  ],
  codeRepository: REPO_URL,
  license: "https://opensource.org/licenses/MIT",
  author: {
    "@type": "Person",
    name: "AikoAii",
    url: "https://github.com/aikoaii",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body className="min-h-screen bg-[var(--bg-canvas)] font-sans text-[var(--ink-primary)] antialiased selection:bg-[#3b82f6]/20 selection:text-[var(--ink-primary)]">
        {children}
      </body>
    </html>
  );
}
