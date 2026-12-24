import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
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
  title: "NekoCurX — Windows to Linux XCursor Studio",
  description:
    "Convert Windows cursor themes (.ani / .cur) into Linux XCursor themes directly in the browser.",
  openGraph: {
    title: "NekoCurX — Windows to Linux XCursor Studio",
    description:
      "Convert Windows cursor themes (.ani / .cur) into Linux XCursor themes directly in the browser.",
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
      <body className="min-h-screen bg-[var(--bg-canvas)] font-sans text-[var(--ink-primary)] antialiased selection:bg-[#3b82f6]/20 selection:text-[var(--ink-primary)]">
        {children}
      </body>
    </html>
  );
}
