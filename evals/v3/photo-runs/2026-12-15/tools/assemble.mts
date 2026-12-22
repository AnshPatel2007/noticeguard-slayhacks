// Adaptive normalization, evaluated without a new OCR run: OCR is deterministic per page, so a page
// "prepared adaptively" reads exactly as the original run (rule says: original) or the normalized run
// (rule says: normalize). The rule sees only the image's own pre-OCR lighting statistics (prep, recorded
// by the scratch copy), never the OCR result or its confidence.
// Usage: node assemble.mts <original reads root> <normalized reads root (with prep)> <out root> <rule> [threshold]
//   roots hold <cond>/ folders (sim) or real/ (screen). Rules: dim (share of dim paper), U (1 - p10/p90).
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
const [origRoot, normRoot, outRoot, rule, thr] = process.argv.slice(2);
const t = Number(thr ?? 0.3);
type Prep = { P: number; U: number; hist: number[] };
/** Share of the paper-bright area (r >= 0.55) that is dim (0.55 <= r < 0.85): uneven light on the page. */
const dimShare = (h: number[]) => { let dim = 0, all = 0; for (let i = 11; i < h.length; i++) { all += h[i]!; if (i < 17) dim += h[i]!; } return all ? dim / all : 0; };
const decide = (p: Prep) => (rule === "U" ? p.U >= t : rule === "dim" ? dimShare(p.hist) >= t : rule === "all");
let pagesNorm = 0, pagesAll = 0;
const perCond: Record<string, [number, number]> = {};
for (const cond of readdirSync(normRoot!)) {
  const nd = join(normRoot!, cond), od = join(origRoot!, cond), outd = join(outRoot!, cond);
  if (!existsSync(od)) continue;
  mkdirSync(outd, { recursive: true });
  for (const f of readdirSync(nd).filter((f) => f.endsWith(".json"))) {
    const n = JSON.parse(readFileSync(join(nd, f), "utf8")), o = JSON.parse(readFileSync(join(od, f), "utf8"));
    if (!n.pages || !o.pages || n.pages.length !== o.pages.length || !n.prep || n.prep.length !== n.pages.length) { writeFileSync(join(outd, f), JSON.stringify(o)); continue; }
    const choose = n.prep.map((p: Prep) => decide(p));
    const pages = n.pages.map((p: unknown, i: number) => (choose[i] ? p : o.pages[i]));
    const k = choose.filter(Boolean).length; pagesNorm += k; pagesAll += choose.length;
    perCond[cond] = [(perCond[cond]?.[0] ?? 0) + k, (perCond[cond]?.[1] ?? 0) + choose.length];
    // Time: each page's share of the letter's time in its own run (an estimate; OCR time per page isn't recorded).
    const seconds = choose.reduce((s: number, c: boolean) => s + (c ? n.seconds : o.seconds) / choose.length, 0);
    writeFileSync(join(outd, f), JSON.stringify({ ...o, seconds, pages, adaptive: choose }));
  }
}
console.log(`rule ${rule} ${t}: normalized ${pagesNorm}/${pagesAll} pages | ` + Object.entries(perCond).map(([c, [a, b]]) => `${c} ${a}/${b}`).join(", "));
