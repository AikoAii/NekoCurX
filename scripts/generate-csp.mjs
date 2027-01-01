import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.resolve(ROOT, "out");
const VERCEL_JSON_PATH = path.resolve(ROOT, "vercel.json");
const CSP_META_PATH = path.join(OUT_DIR, "_csp.json");

function walkHtmlFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkHtmlFiles(full));
    } else if (entry.name.endsWith(".html")) {
      results.push(full);
    }
  }
  return results.sort();
}

function collectScriptHashes(htmlFiles) {
  const uniqueHashes = new Set();
  const perFile = {};

  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, "utf8");
    const rel = path.relative(OUT_DIR, file).replace(/\\/g, "/");

    const inlineHandlers = [...html.matchAll(/\son[a-z]+=/gi)];
    if (inlineHandlers.length > 0) {
      throw new Error(
        `Unexpected inline event handler(s) found in ${rel}: ${inlineHandlers
          .slice(0, 3)
          .map((m) => m[0].trim())
          .join(", ")}`
      );
    }

    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    const fileHashes = [];

    for (const match of scripts) {
      const attrs = match[1];
      const body = match[2];
      const hasSrc = /\bsrc=/i.test(attrs);
      const isJsonLd = /type=["']application\/ld\+json["']/i.test(attrs);
      if (hasSrc || isJsonLd) continue;

      const hash = `sha256-${crypto
        .createHash("sha256")
        .update(body, "utf8")
        .digest("base64")}`;
      fileHashes.push(hash);
      uniqueHashes.add(hash);
    }

    perFile[rel] = [...new Set(fileHashes)];
  }

  return {
    hashes: [...uniqueHashes].sort(),
    perFile,
  };
}

function buildCsp(hashes) {
  const scriptSrc = ["'self'", ...hashes.map((h) => `'${h}'`)].join(" ");
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    "connect-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

if (!fs.existsSync(OUT_DIR)) {
  console.error(`Static export directory not found: ${OUT_DIR}. Run "next build" first.`);
  process.exit(1);
}

const htmlFiles = walkHtmlFiles(OUT_DIR);
const { hashes, perFile } = collectScriptHashes(htmlFiles);
const csp = buildCsp(hashes);

const vercelConfig = {
  headers: [
    {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
        },
      ],
    },
  ],
};

fs.writeFileSync(
  CSP_META_PATH,
  JSON.stringify(
    {
      generatedFrom: Object.keys(perFile),
      uniqueHashCount: hashes.length,
      cspByteLength: Buffer.byteLength(csp, "utf8"),
      csp,
      perFile,
    },
    null,
    2
  ) + "\n",
  "utf8"
);

fs.writeFileSync(VERCEL_JSON_PATH, JSON.stringify(vercelConfig, null, 2) + "\n", "utf8");

console.log(
  `Generated hash-based CSP (${hashes.length} unique script hashes, ${Buffer.byteLength(csp, "utf8")} bytes) from ${htmlFiles.length} HTML file(s).`
);
