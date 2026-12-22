// Lighting statistics per condition, from a run of the scratch copy (prep recorded per page):
// the unevenness measures the adaptive rule could use, and where the letter's own words sit relative
// to N3's flattening zone (background below 50% of the paper level), against the junk tokens.
// Usage: node prepstats.mts <reads root>
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const root = process.argv[2]!;
const DEV = "<repo>/evals/v3/dev";
const toks = (s: string) => s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
const dimShare = (h: number[]) => { let dim = 0, all = 0; for (let i = 11; i < h.length; i++) { all += h[i]!; if (i < 17) dim += h[i]!; } return all ? dim / all : 0; };
const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN; };
for (const cond of readdirSync(root)) {
  const U: number[] = [], dim: number[] = [], letterR: number[] = [], junkR: number[] = [];
  for (const f of readdirSync(join(root, cond)).filter((f) => f.endsWith(".json"))) {
    const r = JSON.parse(readFileSync(join(root, cond, f), "utf8"));
    if (!r.prep || !r.pages) continue;
    const vocab = new Set(toks(readFileSync(join(DEV, "letters", f.replace(".json", ".txt")), "utf8")));
    r.prep.forEach((p: { U: number; hist: number[]; r: number[] }, i: number) => {
      U.push(p.U); dim.push(dimShare(p.hist));
      const page = r.pages[i]; if (!page?.ocr) return;
      page.ocr.words.forEach((w: { start: number; end: number }, j: number) => {
        const word = page.raw.slice(w.start, w.end).toLowerCase().replace(/[^a-z0-9]/g, "");
        if (p.r[j] === undefined) return;
        (word.length >= 3 && vocab.has(word) ? letterR : junkR).push(p.r[j]!);
      });
    });
  }
  const below = (a: number[], x: number) => a.filter((v) => v < x).length;
  console.log(`${cond.padEnd(7)} pages ${String(U.length).padStart(3)} | U p10/p50/p90 ${[0.1, 0.5, 0.9].map((p) => q(U, p).toFixed(2)).join("/")} | dim p10/p50/p90 ${[0.1, 0.5, 0.9].map((p) => q(dim, p).toFixed(2)).join("/")} | letter words ${letterR.length}: r<0.5 ${below(letterR, 0.5)}, r<0.4 ${below(letterR, 0.4)}, min ${Math.min(...letterR).toFixed(2)}, p1 ${q(letterR, 0.01).toFixed(2)} | other tokens ${junkR.length}: r<0.3 ${below(junkR, 0.3)}, r<0.5 ${below(junkR, 0.5)}`);
}
