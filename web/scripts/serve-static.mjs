// Serves the static export (out/) with the same response headers Vercel applies from
// vercel.json, so end-to-end tests run against the production Content-Security-Policy.
// Usage: node scripts/serve-static.mjs <dir> <port>
// It answers only GET and HEAD: the app has no server code, and a test asserts that the
// page never sends anything back.

import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { compileRules, headersFor } from "./header-rules.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = resolve(root, process.argv[2] ?? "out");
const port = Number(process.argv[3] ?? 3100);
const host = "127.0.0.1";

const vercel = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
const rules = compileRules(vercel.headers ?? []);

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".gz": "application/gzip",
  ".bcmap": "application/octet-stream",
  ".pfb": "application/octet-stream",
  ".ttf": "font/ttf",
};

function resolveFile(pathname) {
  const safe = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, "");
  const full = resolve(dir, safe);
  if (full !== dir && !full.startsWith(dir + sep)) return null; // path traversal
  if (existsSync(full) && statSync(full).isDirectory()) {
    const index = join(full, "index.html");
    return existsSync(index) ? { file: index, directory: true } : null;
  }
  return existsSync(full) ? { file: full, directory: false } : null;
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://${host}:${port}`);
  const extra = headersFor(rules, url.pathname);
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD", ...extra });
    res.end();
    return;
  }
  const found = resolveFile(url.pathname);
  if (found?.directory && !url.pathname.endsWith("/")) {
    res.writeHead(308, { Location: `${url.pathname}/${url.search}`, ...extra });
    res.end();
    return;
  }
  const target = found?.file ?? join(dir, "404.html");
  const status = found ? 200 : 404;
  if (!existsSync(target)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", ...extra });
    res.end("Not found");
    return;
  }
  res.writeHead(status, {
    "Content-Type": types[extname(target)] ?? "application/octet-stream",
    "Content-Length": statSync(target).size,
    ...extra,
  });
  if (req.method === "HEAD") res.end();
  else createReadStream(target).pipe(res);
});

server.listen(port, host, () => {
  console.log(`serve-static: ${dir} on http://${host}:${port}/`);
});
