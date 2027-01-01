import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.resolve(ROOT, "out");
const VERCEL_JSON_PATH = path.resolve(ROOT, "vercel.json");
const CSP_META_PATH = path.join(OUT_DIR, "_csp.json");
const CHECK_ONLY = process.argv.includes("--check");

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

function verifyCoverage(perFile, cspString, label) {
  const allowedHashes = new Set(
    [...cspString.matchAll(/'(sha256-[^']+)'/g)].map((m) => m[1])
  );
  const missing = [];
  for (const [rel, fileHashes] of Object.entries(perFile)) {
    for (const hash of fileHashes) {
      if (!allowedHashes.has(hash)) {
        missing.push(`${rel}: ${hash}`);
      }
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `CSP coverage check failed for ${label} — ${missing.length} uncovered inline script hash(es):\n  - ${missing.join("\n  - ")}`
    );
  }
}

if (!fs.existsSync(OUT_DIR)) {
  console.error(`Static export directory not found: ${OUT_DIR}. Run "next build" first.`);
  process.exit(1);
}

const htmlFiles = walkHtmlFiles(OUT_DIR);
if (htmlFiles.length === 0) {
  console.error(`No HTML files found in ${OUT_DIR}.`);
  process.exit(1);
}

const { hashes, perFile } = collectScriptHashes(htmlFiles);

if (CHECK_ONLY) {
  if (!fs.existsSync(VERCEL_JSON_PATH)) {
    console.error(`Missing ${VERCEL_JSON_PATH}. Run "npm run build" first.`);
    process.exit(1);
  }
  const vercelCfg = JSON.parse(fs.readFileSync(VERCEL_JSON_PATH, "utf8"));
  const globalRule = vercelCfg?.headers?.find((h) => h.source === "/(.*)");
  const cspHeader = globalRule?.headers?.find(
    (h) => h.key === "Content-Security-Policy"
  )?.value;
  if (typeof cspHeader !== "string" || cspHeader.length === 0) {
    console.error(`Missing Content-Security-Policy header in ${VERCEL_JSON_PATH}.`);
    process.exit(1);
  }
  verifyCoverage(perFile, cspHeader, "vercel.json");
  console.log(
    `CSP check passed: all ${hashes.length} unique inline script hash(es) across ${htmlFiles.length} HTML file(s) are covered by vercel.json.`
  );
  process.exit(0);
}

const csp = buildCsp(hashes);
verifyCoverage(perFile, csp, "generated CSP");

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
