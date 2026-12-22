// Checks a deployed copy of the app (a Vercel preview or production URL) for the things the
// Privacy page promises: the security headers on every page, no cookies, and no script, style
// or font loaded from another site (for example an injected Vercel toolbar or analytics).
// Usage: node scripts/check-deploy.mjs https://your-preview.vercel.app

const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) {
  console.error("Usage: node scripts/check-deploy.mjs <https://deployment-url>");
  process.exit(2);
}

const PAGES = ["/", "/check/", "/plan/", "/plan/hearing/", "/examples/", "/about/", "/privacy/"];
const FILES = ["/vendor/manifest.json"];
const FORBIDDEN = /vercel\.live|vercel-scripts|_vercel\/(insights|speed-insights)|googletagmanager|google-analytics|plausible|segment\.|sentry|hotjar|clarity\.ms/i;
const problems = [];
const note = (path, message) => problems.push(`${path}: ${message}`);

async function check(path, html) {
  let response;
  try {
    response = await fetch(base + path, { redirect: "manual", headers: { "user-agent": "noticeguard-deploy-check" } });
  } catch (error) {
    note(path, `request failed (${error.message})`);
    return;
  }
  if (response.status !== 200) note(path, `status ${response.status}`);
  const h = response.headers;
  const csp = h.get("content-security-policy") ?? "";
  if (!csp.includes("connect-src 'self'")) note(path, "Content-Security-Policy is missing connect-src 'self'");
  if (!csp.includes("form-action 'none'")) note(path, "Content-Security-Policy is missing form-action 'none'");
  if (h.get("referrer-policy") !== "no-referrer") note(path, `Referrer-Policy is ${h.get("referrer-policy")}`);
  if (h.get("x-content-type-options") !== "nosniff") note(path, "X-Content-Type-Options is not nosniff");
  if (h.get("set-cookie")) note(path, "the response sets a cookie");
  if (!html) return;
  const body = await response.text();
  if (FORBIDDEN.test(body)) note(path, `the page mentions a third-party script (${body.match(FORBIDDEN)[0]})`);
  for (const m of body.matchAll(/<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)="([^"]+)"/gi)) {
    const url = m[1];
    if (/^(https?:)?\/\//i.test(url) && !url.startsWith(base)) note(path, `loads ${url} from another site`);
  }
}

for (const path of PAGES) await check(path, true);
for (const path of FILES) await check(path, false);

// The service worker must be re-checked on every visit, or people could be stuck on an old version.
try {
  const sw = await fetch(`${base}/sw.js`);
  if (sw.status !== 200) note("/sw.js", `status ${sw.status}`);
  else if (!/no-cache/.test(sw.headers.get("cache-control") ?? "")) note("/sw.js", `Cache-Control is ${sw.headers.get("cache-control")}, not no-cache`);
} catch (error) {
  note("/sw.js", `request failed (${error.message})`);
}

if (problems.length) {
  console.error(`check-deploy: ${problems.length} problem(s) at ${base}`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`check-deploy: ${base} passes: headers on ${PAGES.length + FILES.length} paths, no cookies, no third-party scripts.`);
