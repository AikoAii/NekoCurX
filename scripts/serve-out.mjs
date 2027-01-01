import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = Number(process.env.PORT || 3000);
const OUT_DIR = path.resolve(process.cwd(), "out");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

function resolveFilePath(urlPath) {
  const cleanPath = decodeURIComponent(urlPath.split("?")[0].split("#")[0]);
  const safePath = path.normalize(cleanPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const candidate = path.join(OUT_DIR, safePath);

  if (candidate !== OUT_DIR && !candidate.startsWith(OUT_DIR + path.sep)) {
    return null;
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  const indexHtml = path.join(candidate, "index.html");
  if (fs.existsSync(indexHtml) && fs.statSync(indexHtml).isFile()) {
    return indexHtml;
  }
  const htmlFile = candidate + ".html";
  if (fs.existsSync(htmlFile) && fs.statSync(htmlFile).isFile()) {
    return htmlFile;
  }
  return null;
}

function loadSecurityHeaders() {
  const cspMetaPath = path.join(OUT_DIR, "_csp.json");
  const vercelJsonPath = path.resolve(process.cwd(), "vercel.json");
  const baseHeaders = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  };
  if (fs.existsSync(cspMetaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(cspMetaPath, "utf8"));
      if (typeof meta.csp === "string" && meta.csp.length > 0) {
        return { "Content-Security-Policy": meta.csp, ...baseHeaders };
      }
    } catch {
      // Fall through to vercel.json fallback
    }
  }
  if (fs.existsSync(vercelJsonPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(vercelJsonPath, "utf8"));
      const globalRule = cfg?.headers?.find((h) => h.source === "/(.*)");
      if (globalRule?.headers?.length) {
        return Object.fromEntries(globalRule.headers.map((h) => [h.key, h.value]));
      }
    } catch {
      // Keep strict default
    }
  }
  return {
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    ...baseHeaders,
  };
}

const SECURITY_HEADERS = loadSecurityHeaders();

if (!fs.existsSync(OUT_DIR)) {
  console.error(`Static export directory not found: ${OUT_DIR}. Run "npm run build" first.`);
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const filePath = resolveFilePath(req.url || "/");
  if (!filePath) {
    res.writeHead(404, {
      "Content-Type": "text/plain; charset=utf-8",
      ...SECURITY_HEADERS,
    });
    res.end("Not found");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
    ...SECURITY_HEADERS,
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Serving static export from ${OUT_DIR} at http://127.0.0.1:${PORT}`);
});
