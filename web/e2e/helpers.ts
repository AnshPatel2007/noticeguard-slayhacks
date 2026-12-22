import { expect, type Download, type Page, type Request } from "@playwright/test";
import { readFile } from "node:fs/promises";

/** Every test runs on the same day, so countdowns and example letters are stable. */
export const TODAY = new Date("2026-12-14T15:00:00");

export async function fixClock(page: Page) {
  await page.clock.setFixedTime(TODAY);
}

/** Records every request the page makes, and any Content-Security-Policy violation. */
export function watch(page: Page) {
  const requests: Request[] = [];
  const violations: string[] = [];
  /** Any 4xx or 5xx answer from our own site (a missing file is a bug, even if the page copes). */
  const failures: string[] = [];
  // Context-wide, so requests made by the service worker are checked too.
  page.context().on("request", (r) => requests.push(r));
  page.context().on("response", (r) => { if (r.status() >= 400) failures.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) violations.push(m.text());
  });
  return { requests, violations, failures };
}

export function isOwnOrigin(url: string, base: string) {
  return url.startsWith(base) || url.startsWith("data:") || url.startsWith("blob:");
}

/**
 * The only requests the app may make, even to its own site: pages, hashed build files, Next.js
 * navigation data, and the reading tools. Nothing else has a place to carry letter content.
 */
const ALLOWED_PATHS = [
  /^\/$/,
  /^\/(check|plan|plan\/hearing|examples|about|privacy)\/$/,
  /^\/((check|plan|plan\/hearing|examples|about|privacy)\/)?(index\.txt|__next\.[\w.-]+\.txt)$/,
  /^\/_next\/static\/[\w.~@/-]+$/,
  /^\/vendor\/[\w.@/-]+$/,
  /^\/favicon\.ico$/,
  /^\/sw\.js$/,
];
/** Next.js adds `_rsc=<16-character hash of the route>` to navigation requests; nothing else. */
const ALLOWED_QUERY = /^(\?_rsc=[\w-]{1,24})?$/;

/**
 * Nothing left the site, and nothing that reached our own site could carry the letter:
 * - every request goes to this site (or is a local data:/blob: URL);
 * - only GET and HEAD, with no request body;
 * - every path is on the allowlist above, with no query except Next.js's route hash;
 * - no request header (including Next.js's router headers) contains any piece of the letter;
 * - no cookies exist.
 */
export function expectPrivate(requests: Request[], base: string, letterBits: string[]) {
  const problems: string[] = [];
  for (const r of requests) {
    const raw = r.url();
    if (raw.startsWith("data:") || raw.startsWith("blob:")) continue;
    if (!raw.startsWith(base)) { problems.push(`other site: ${raw}`); continue; }
    const url = new URL(raw);
    if (r.method() !== "GET" && r.method() !== "HEAD") problems.push(`${r.method()} ${url.pathname}`);
    if (r.postData()) problems.push(`request body on ${url.pathname}`);
    if (!ALLOWED_PATHS.some((p) => p.test(url.pathname))) problems.push(`path not on the allowlist: ${url.pathname}`);
    if (!ALLOWED_QUERY.test(url.search)) problems.push(`query string: ${url.pathname}${url.search}`);
    const text = [decodeURIComponent(raw), ...Object.values(r.headers())].join("\n").toLowerCase();
    for (const bit of letterBits) if (text.includes(bit.toLowerCase())) problems.push(`"${bit}" in the request to ${url.pathname}`);
  }
  expect(problems, "requests that could carry letter content").toEqual([]);
}

export async function expectNoCookies(page: import("@playwright/test").Page) {
  expect(await page.context().cookies(), "cookies").toEqual([]);
  expect(await page.evaluate(() => document.cookie), "document.cookie").toBe("");
}

export async function readDownload(download: Download): Promise<string> {
  const path = await download.path();
  return readFile(path!, "utf8");
}

export async function pasteLetter(page: Page, text: string) {
  await page.goto("/check/#paste");
  await expect(page.getByLabel("The words of your letter")).toHaveAttribute("spellcheck", "false");
  await page.getByLabel("The words of your letter").fill(text);
  await page.getByRole("button", { name: "Read my letter" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check 2 things before we start" })).toBeVisible();
}

export async function openExample(page: Page, title: string) {
  await page.goto("/examples/");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) });
  await card.getByRole("button", { name: "Check this letter" }).click();
  await expect(page).toHaveURL(/\/plan\/$/);
}

/** A one-page PDF with a real text layer, built by hand (Helvetica, one line per string). */
export function makePdf(lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const content = `BT /F1 11 Tf 14 TL 60 750 Td ${lines.map((l) => `(${esc(l)}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

// Hand-written test letters (dated relative to TODAY = 2026-12-14). Not evaluation letters.
export const DOCS_LETTER = `LAKEVIEW COUNTY DEPARTMENT OF HUMAN SERVICES
Date: 12/10/2026
Case number: 4471-0932

REQUEST FOR INFORMATION
Supplemental Nutrition Assistance Program (SNAP)

Please send us the papers checked below by January 4, 2027.
[X] Proof of income for the last 30 days
[X] Photo ID

If you cannot get these papers, call us at (217) 555-0142.`;

export const BEFORE_LETTER = `Date: December 10, 2026
Case number: 4471-2210
Please send proof of your income for your SNAP case before January 9, 2027.
Questions? Call (217) 555-0142.`;

export const CONFLICT_LETTER = `SUPPLEMENTAL NUTRITION ASSISTANCE PROGRAM (SNAP)
Date: December 10, 2026
Case number: 4471-3307
We need more information about your SNAP application.
Please send your SNAP pay stubs by January 4, 2027.
The papers listed above must be received by January 8, 2027.
Questions? Call (217) 555-0142.`;
