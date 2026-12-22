// Makes a printable HTML file of development letters for the real-photo test (docs/TESTING.md).
// Each letter page starts on a new sheet, set in a plain letter style (10.5 pt), so real phone
// photos of the printouts can be read by the app and scored against the letters' labels.
//
//   node scripts/print-letters.mjs                 the recommended 10 letters
//   node scripts/print-letters.mjs --all           all 30 development letters
//   node scripts/print-letters.mjs --ids D-001,D-018
//   node scripts/print-letters.mjs --examples --day 2026-12-20   sample letters for user testing
//
// Writes web/print/real-photo-letters.html (git-ignored). Open it in a browser and print it.
// Development letters only: never print sealed letters.
// Each sheet fits on one printed page (a long letter page is split at a blank line), and its
// only mark is the photo's file name ("D-003.p2"): neutral words, so the mark can't change a plan.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dev = resolve(root, "..", "evals", "v3", "dev", "letters");
const args = process.argv.slice(2);
// A spread of kinds: renewal, missed interview (3 pages), denial, combined programs, OCR-damaged
// print, a check-box closure, Spanish, an appointment with a checklist, the work rule, documents.
const RECOMMENDED = ["D-001", "D-003", "D-008", "D-011", "D-013", "D-016", "D-018", "D-025", "D-026", "D-027"];
const idsArg = args[args.indexOf("--ids") + 1];
const ids = args.includes("--all")
  ? readdirSync(dev).filter((f) => f.endsWith(".txt")).map((f) => f.replace(/\.txt$/, "")).sort()
  : args.includes("--ids") && idsArg ? idsArg.split(",") : RECOMMENDED;

const FONTS = ["Arial, Helvetica, sans-serif", "'Times New Roman', Times, serif", "'Courier New', Courier, monospace"];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// --examples [--day YYYY-MM-DD]: the app's example letters on paper, for user testing
// (docs/USABILITY.md). Their dates are set relative to the test day, as in the app.
if (args.includes("--examples")) {
  const { EXAMPLES } = await import("../src/examples/letters.ts");
  const dayArg = args[args.indexOf("--day") + 1];
  const day = args.includes("--day") && /^\d{4}-\d{2}-\d{2}$/.test(dayArg ?? "") ? dayArg : new Date().toLocaleDateString("en-CA");
  const pick = ["documents", "adverse", "renewalEs", "interview"];
  const chosen = EXAMPLES.filter((e) => pick.includes(e.id)).sort((a, b) => pick.indexOf(a.id) - pick.indexOf(b.id));
  const body = chosen.map((e, i) => `<section class="sheet" style="font-family:${FONTS[i % 2]}"><pre>${esc(e.text(day))}</pre><p class="tag">SAMPLE</p></section>`).join("\n");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>NoticeGuard sample letters for user testing</title>
<style>
  @page { size: letter; margin: 0.75in; }
  body { margin: 0; background: #fff; color: #111; }
  .cover { font: 14px/1.5 Arial, sans-serif; page-break-after: always; }
  .sheet { page-break-after: always; break-inside: avoid; }
  .sheet pre { font: inherit; font-size: 11pt; line-height: 1.4; white-space: pre-wrap; margin: 0; }
  .tag { font: 8pt Arial, sans-serif; color: #888; margin: 10pt 0 0; text-align: right; }
</style></head><body>
<div class="cover">
  <h1>Sample letters for user testing</h1>
  <p>Made-up letters (no real people, fictional 555-01xx phone numbers), dated for a test on <strong>${day}</strong>. Print again if you test on another day, so the deadlines stay in the future.</p>
  <p>In order: SNAP papers needed; Medicaid coverage ending; SNAP renewal in Spanish; SNAP missed interview. See docs/USABILITY.md.</p>
</div>
${body}
</body></html>`;
  mkdirSync(join(root, "print"), { recursive: true });
  writeFileSync(join(root, "print", "user-test-letters.html"), html);
  console.log(`print-letters: ${chosen.length} sample letters for ${day} -> web/print/user-test-letters.html`);
  process.exit(0);
}

/** Splits a letter page into printed sheets of at most ~46 lines, breaking at blank lines. */
const MAX_LINES = 46;
const lineCount = (t) => t.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 92)), 0);
function sheetsOf(page) {
  if (lineCount(page) <= MAX_LINES) return [page];
  const out = [];
  let current = [];
  for (const para of page.split(/\n(?=\s*\n)/)) {
    if (current.length && lineCount([...current, para].join("\n")) > MAX_LINES) {
      out.push(current.join("\n"));
      current = [para.replace(/^\s*\n/, "")];
    } else current.push(para);
  }
  if (current.length) out.push(current.join("\n"));
  return out;
}

const sheets = [];
ids.forEach((id, i) => {
  const text = readFileSync(join(dev, `${id}.txt`), "utf8").replace(/\r\n/g, "\n");
  const pages = text.split(/\n=== PAGE BREAK ===\n/).flatMap(sheetsOf);
  pages.forEach((page, p) => {
    sheets.push(`<section class="sheet" style="font-family:${FONTS[i % FONTS.length]}">
<pre>${esc(page)}</pre>
<p class="tag">${id}.p${p + 1}</p>
</section>`);
  });
});

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>NoticeGuard practice letters for photo testing</title>
<style>
  @page { size: letter; margin: 0.75in; }
  body { margin: 0; background: #fff; color: #111; }
  .cover { font: 14px/1.5 Arial, sans-serif; page-break-after: always; }
  .sheet { page-break-after: always; break-inside: avoid; }
  .sheet pre { font: inherit; font-size: 10.5pt; line-height: 1.35; white-space: pre-wrap; margin: 0; }
  .tag { font: 8pt Arial, sans-serif; color: #888; margin: 10pt 0 0; text-align: right; }
  @media screen { .sheet { border-bottom: 2px dashed #ccc; padding: 24px; max-width: 8in; } }
</style></head><body>
<div class="cover">
  <h1>Practice letters for the real-photo test</h1>
  <p>These are <strong>made-up</strong> development letters (no real people). Print every page, then photograph each printed page with a phone, as described in docs/TESTING.md.</p>
  <p>Letters: ${ids.join(", ")} (${sheets.length} printed pages after this one).</p>
  <p>The small gray mark at the bottom of each page is the name for its photo: a page marked <code>D-003.p2</code> is saved as <code>D-003.p2.jpg</code>. A long letter page may be split over two sheets; photograph every sheet. The mark is deliberately neutral: a check on all 30 development letters found it changes no plan, while a longer label with the word "letter" did.</p>
</div>
${sheets.join("\n")}
</body></html>`;

const outDir = join(root, "print");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "real-photo-letters.html"), html);
console.log(`print-letters: ${ids.length} letters, ${sheets.length} pages -> web/print/real-photo-letters.html`);
