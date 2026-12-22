// Side-by-side summary of several pipelines, all scored with the same engine.
// Usage (from web/): node summary.mts name=<score dir>:<sim reads dir>:<screen reads dir> ...  (dirs relative to the scratchpad)
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
const S = "<scratch>";
const DEV = "<repo>/evals/v3/dev";
const conds = ["flat", "tilted", "shadow", "blurry", "far"];
const toks = (s: string) => s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
const ratio = (s: string) => { const [a, b] = s.split("/").map(Number); return [a!, b!] as const; };
function reading(dir: string) {
  let n = 0, rec = 0; const secs: number[] = [];
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const r = JSON.parse(readFileSync(join(dir, f), "utf8")); if (typeof r.seconds === "number") secs.push(r.seconds);
    if (!r.pages?.length) { n++; continue; }
    const ot = toks(readFileSync(join(DEV, "letters", f.replace(".json", ".txt")), "utf8"));
    const bag = new Map<string, number>(); for (const t of toks(r.pages.map((p: { raw: string }) => p.raw).join("\n"))) bag.set(t, (bag.get(t) ?? 0) + 1);
    let hit = 0; for (const t of ot) { const k = bag.get(t) ?? 0; if (k > 0) { hit++; bag.set(t, k - 1); } }
    n++; rec += hit / ot.length;
  }
  secs.sort((a, b) => a - b);
  return { recall: n ? Math.round((100 * rec) / n) : NaN, median: secs.length ? secs[Math.floor(secs.length / 2)]! : NaN };
}
const pipes = process.argv.slice(2).map((a) => { const [name, rest] = a.split("="); const [score, sim, screen] = rest!.split(":"); return { name: name!, score: score!, sim: sim!, screen: screen! }; });
const load = (dir: string, f: string) => { const p = join(S, dir, f); return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null; };
const out = (r: { summary: { outcomes: { successful: number; partial: number; harmful: number; rejected: number } } } | null) => (r ? r.summary.outcomes : null);
const fmt = (o: { successful: number; partial: number; harmful: number; rejected: number } | null) => (o ? `${o.successful}/${o.partial}/${o.harmful}/${o.rejected}` : "-");
for (const wf of [["as shown", ""], ["continue anyway", "-ca"], ["confirm", "-c"]] as const) {
  console.log(`\n== ${wf[0]}: successful/partial/harmful/sent to retake`);
  console.log("pipeline   " + conds.map((c) => c.padEnd(12)).join("") + "sim total     screen");
  for (const p of pipes) {
    const tot = { successful: 0, partial: 0, harmful: 0, rejected: 0 };
    const cells = conds.map((c) => { const o = out(load(p.score, `${c}${wf[1]}.json`)); if (o) for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += o[k]; return fmt(o).padEnd(12); });
    console.log(p.name.padEnd(11) + cells.join("") + fmt(tot).padEnd(14) + fmt(out(load(p.score, `screen${wf[1]}.json`))));
  }
}
console.log("\n== as shown: key date exact / office phone exact / letter type exact (when not asked), simulated total and screen (\"Continue anyway\")");
for (const p of pipes) {
  const sum = (field: string, files: string[]) => { let a = 0, b = 0; for (const f of files) { const r = load(p.score, f); if (!r) continue; const [x, y] = ratio(r.summary[field]); a += x; b += y; } return `${a}/${b}`; };
  const sim = conds.map((c) => `${c}.json`);
  console.log(`${p.name.padEnd(11)} key ${sum("primaryDateExactWhenNotAsked", sim).padEnd(8)} office ${sum("officePhoneExact", sim).padEnd(8)} type ${sum("typeAccuracyWhenNotAsked", sim).padEnd(8)} | screen: key ${sum("primaryDateExactWhenNotAsked", ["screen-ca.json"])} office ${sum("officePhoneExact", ["screen-ca.json"])} type ${sum("typeAccuracyWhenNotAsked", ["screen-ca.json"])}`);
}
console.log("\n== harmful outcomes (every workflow)");
for (const p of pipes) {
  const list: string[] = [];
  for (const c of [...conds, "screen"]) for (const wf of ["", "-ca", "-c"]) {
    const r = load(p.score, `${c}${wf}.json`); if (!r) continue;
    for (const row of r.rows.filter((x: { outcome: string }) => x.outcome === "harmful")) list.push(`${c}${wf || " as shown"} ${row.id} (${row.harmful.join(", ")})`);
  }
  console.log(`${p.name.padEnd(11)} ${list.length}: ${list.join(" | ") || "none"}`);
}
console.log("\n== reading: share of the letter's words read | median seconds per letter");
console.log("pipeline   " + [...conds, "screen"].map((c) => c.padEnd(13)).join(""));
for (const p of pipes) console.log(p.name.padEnd(11) + [...conds.map((c) => reading(join(S, p.sim, c))), reading(join(S, p.screen))].map((x) => `${x.recall}% ${x.median.toFixed(1)}s`.padEnd(13)).join(""));
