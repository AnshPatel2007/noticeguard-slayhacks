// Reading quality of the photo evaluation (see e2e/photo-eval.spec.ts).
//
//   node scripts/photo-report.ts <set dir> <read dir> [--today 2026-12-13] [--threshold 80] [--quiet]
//
// For each simulated condition (a subfolder of <read dir>) it reports:
//   - letters the app could not read at all;
//   - character error rate of the OCR text against the original letter;
//   - phantom dates: dates shown WITHOUT "please check" that appear nowhere in the letter (misreads);
//   - phantom phones: phone numbers in the plan that are not in the letter;
//   - the lowest OCR word confidence under each right and wrong date or phone, to choose the
//     confidence below which a fact must be marked "please check".
// It prints counts and ids only (never letter text), so it can also summarize a sealed run.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { analyze } from "../src/engine/analyze.ts";
import { buildView } from "../src/engine/text/view.ts";
import { findPhones } from "../src/engine/extract/phones.ts";
import type { Letter, Page, Span } from "../src/engine/types.ts";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const positional = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1]!.startsWith("--")));
const setDir = resolve(positional[0] ?? "../evals/v3/dev");
const readRoot = resolve(positional[1] ?? ".");
const today = opt("today") ?? "2026-12-13";
const quiet = args.includes("--quiet");

interface Label {
  language: string;
  notice_date: string | null;
  dates: { date: string }[];
  primary_action: { by: string | null } | null;
  other_required_actions: { by: string | null }[];
  hearing: { deadline_date: string | null } | null;
  continued_benefits: { request_by: string | null } | null;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]!;
}
const norm = (s: string) => s.replace(/=== PAGE BREAK ===/g, " ").replace(/\s+/g, " ").trim();

function minConf(pages: Page[], span: Span | undefined): number | undefined {
  if (!span) return undefined;
  const page = pages.find((p) => p.n === span.page);
  const words = page?.ocr?.words.filter((w) => w.start < span.end && span.start < w.end) ?? [];
  return words.length ? Math.min(...words.map((w) => w.conf)) : undefined;
}

const conditions = readdirSync(readRoot).filter((d) => statSync(join(readRoot, d)).isDirectory()).sort();
const confRight: number[] = [];
const confWrong: number[] = [];

for (const condition of conditions) {
  const dir = join(readRoot, condition);
  const ids = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")).sort();
  let unreadable = 0;
  let cerSum = 0;
  let cerN = 0;
  let seconds = 0;
  const phantomDates: string[] = [];
  const phantomPhones: string[] = [];
  let datesShown = 0;
  let phonesShown = 0;
  for (const id of ids) {
    const read = JSON.parse(readFileSync(join(dir, `${id}.json`), "utf8")) as { pages?: Page[]; error?: string; seconds: number };
    seconds += read.seconds;
    if (!read.pages?.length) { unreadable++; continue; }
    const original = readFileSync(join(setDir, "letters", `${id}.txt`), "utf8").replace(/\r\n/g, "\n");
    const label = JSON.parse(readFileSync(join(setDir, "labels", `${id}.json`), "utf8")) as Label;
    const ocrText = read.pages.map((p) => p.raw).join("\n");
    const a = norm(original);
    const b = norm(ocrText);
    cerSum += levenshtein(a, b) / Math.max(1, a.length);
    cerN++;

    const letter: Letter = { lang: label.language === "es" ? "es" : "en", pages: read.pages };
    const plan = analyze(letter, { allPages: true }, { today }).plan;
    const truthDates = new Set([
      ...label.dates.map((d) => d.date), label.notice_date, label.primary_action?.by,
      ...label.other_required_actions.map((x) => x.by), label.hearing?.deadline_date, label.continued_benefits?.request_by,
    ].filter(Boolean) as string[]);
    for (const d of plan.dates) {
      if (d.basis !== "stated") continue;
      const conf = minConf(read.pages, d.evidence);
      const right = truthDates.has(d.iso);
      if (conf !== undefined) (right ? confRight : confWrong).push(conf);
      if (d.certainty === "sure") {
        datesShown++;
        if (!right) phantomDates.push(`${id} ${d.role} ${d.iso} (conf ${conf?.toFixed(0) ?? "?"})`);
      }
    }
    const truthPhones = new Set(original.split(/\n=== PAGE BREAK ===\n/).flatMap((t) => findPhones(buildView(t)).map((p) => p.digits)));
    for (const p of plan.phones) {
      phonesShown++;
      const conf = minConf(read.pages, p.evidence);
      const right = truthPhones.has(p.digits);
      if (conf !== undefined) (right ? confRight : confWrong).push(conf);
      if (!right) phantomPhones.push(`${id} ${p.label} ${p.digits} (conf ${conf?.toFixed(0) ?? "?"})${p.check ? " flagged" : " NOT FLAGGED"}`);
    }
  }
  console.log(`\n== ${condition}: ${ids.length} letters, ${unreadable} unreadable, mean ${(seconds / Math.max(1, ids.length)).toFixed(1)} s per letter`);
  console.log(`   character error rate: ${((cerSum / Math.max(1, cerN)) * 100).toFixed(1)}%`);
  console.log(`   phantom dates shown as sure: ${phantomDates.length} of ${datesShown}`);
  console.log(`   phantom phone numbers: ${phantomPhones.length} of ${phonesShown}, shown without a check flag: ${phantomPhones.filter((x) => x.endsWith("NOT FLAGGED")).length}`);
  if (!quiet) for (const x of [...phantomDates.map((d) => `   date  ${d}`), ...phantomPhones.map((p) => `   phone ${p}`)]) console.log(x);
}

const pct = (list: number[], p: number) => { const s = [...list].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]!.toFixed(0) : "-"; };
console.log(`\nLowest OCR word confidence under each date or phone:`);
console.log(`  read right: n=${confRight.length}, 5th percentile ${pct(confRight, 0.05)}, median ${pct(confRight, 0.5)}`);
console.log(`  read wrong: n=${confWrong.length}, median ${pct(confWrong, 0.5)}, 95th percentile ${pct(confWrong, 0.95)}`);
for (const t of [60, 70, 75, 80, 85, 90]) {
  const caught = confWrong.filter((c) => c < t).length;
  const flaggedRight = confRight.filter((c) => c < t).length;
  console.log(`  threshold ${t}: catches ${caught}/${confWrong.length} wrong readings, flags ${flaggedRight}/${confRight.length} right ones`);
}
if (!existsSync(setDir)) process.exitCode = 1;
