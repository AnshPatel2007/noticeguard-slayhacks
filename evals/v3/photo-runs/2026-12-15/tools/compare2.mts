// Stage 3 comparison of two scored runs (directories of eval.ts --out files, relative to the scratchpad).
// Usage: node compare2.mts <before> <after> [<before sim reads> <after sim reads> <before screen reads> <after screen reads>]
// Files per run: typed.json, typed-c.json, <cond>.json, <cond>-ca.json, <cond>-c.json, screen.json, screen-ca.json, screen-c.json
// (the recorded baseline pre/ names its screen files screen--continue-anyway.json and screen--confirm.json).
import { readFileSync, readdirSync, existsSync } from "node:fs";
const S = "<scratch>";
const [B, A, bSim, aSim, bScr, aScr] = process.argv.slice(2);
const toks = (s: string) => (s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
function readingStats(dir: string) {
  let n = 0, rec = 0; const secs: number[] = [];
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const id = f.replace(".json", "");
    const r = JSON.parse(readFileSync(`${dir}/${f}`, "utf8")); if (typeof r.seconds === "number") secs.push(r.seconds);
    if (!r.pages?.length) { n++; continue; }
    const ot = toks(readFileSync(`../evals/v3/dev/letters/${id}.txt`, "utf8"));
    const bag = new Map<string, number>(); for (const t of toks(r.pages.map((p: any) => p.raw).join("\n"))) bag.set(t, (bag.get(t) ?? 0) + 1);
    let hit = 0; for (const t of ot) { const k = bag.get(t) ?? 0; if (k > 0) { hit++; bag.set(t, k - 1); } }
    n++; rec += hit / ot.length;
  }
  secs.sort((a, b) => a - b);
  return { recall: n ? (100 * rec / n).toFixed(0) + "%" : "-", median: secs.length ? secs[Math.floor(secs.length / 2)]!.toFixed(1) : "-", mean: secs.length ? (secs.reduce((a, b) => a + b, 0) / secs.length).toFixed(1) : "-" };
}
const file = (dir: string, name: string) => {
  const alt: Record<string, string> = { "screen-ca.json": "screen--continue-anyway.json", "screen-c.json": "screen--confirm.json" };
  const p = `${S}/${dir}/${name}`; return existsSync(p) || !alt[name] ? p : `${S}/${dir}/${alt[name]}`;
};
const o = (f: string) => { const r = JSON.parse(readFileSync(f, "utf8")); const s = r.summary.outcomes; return { r, txt: `${s.successful}/${s.partial}/${s.harmful}/${s.rejected}`, key: r.summary.primaryDateExactWhenNotAsked, office: r.summary.officePhoneExact, type: r.summary.typeAccuracyWhenNotAsked }; };
const rank: Record<string, number> = { successful: 0, partial: 1, harmful: 3 };
const why = (y: any) => (y.outcome !== "successful" ? ` (${[...y.partial, ...y.harmful].join("; ")})` : "");
function diff(label: string, before: any, after: any) {
  const worse: string[] = [], better: string[] = [];
  const ids = [...new Set([...before.rows.map((x: any) => x.id), ...after.rows.map((x: any) => x.id)])].sort();
  for (const id of ids) {
    const x = before.rows.find((r: any) => r.id === id), y = after.rows.find((r: any) => r.id === id);
    if (y && !x) (y.outcome === "successful" ? better : worse).push(`${label} ${id}: NEWLY ACCEPTED -> ${y.outcome}${why(y)}`);
    else if (x && !y) worse.push(`${label} ${id}: NEWLY REJECTED (was ${x.outcome})`);
    else if (x && y && rank[y.outcome]! > rank[x.outcome]!) worse.push(`${label} ${id}: WORSE ${x.outcome} -> ${y.outcome}${why(y)}`);
    else if (x && y && rank[y.outcome]! < rank[x.outcome]!) better.push(`${label} ${id}: better ${x.outcome} -> ${y.outcome}`);
  }
  return { worse, better };
}
const conds = ["flat", "tilted", "shadow", "blurry", "far"];
console.log(`${B} -> ${A}`);
console.log("set         workflow         before s/p/h/r -> after   | key date (exact, not asked) | office phone | letter type | better/worse");
const worse: string[] = [], better: string[] = [];
const rows: [string, string, string][] = [["typed", "as shown", "typed.json"], ["typed", "confirm", "typed-c.json"]];
for (const c of conds) rows.push([`sim ${c}`, "normal", `${c}.json`], [`sim ${c}`, "continue anyway", `${c}-ca.json`], [`sim ${c}`, "confirm", `${c}-c.json`]);
rows.push(["screen", "normal", "screen.json"], ["screen", "continue anyway", "screen-ca.json"], ["screen", "confirm", "screen-c.json"]);
for (const [set, wf, name] of rows) {
  const fb = file(B!, name), fa = file(A!, name);
  if (!existsSync(fb) || !existsSync(fa)) { console.log(set.padEnd(11), wf.padEnd(16), "(missing)"); continue; }
  const X = o(fb), Y = o(fa); const d = diff(`${set} (${wf})`, X.r, Y.r); worse.push(...d.worse); better.push(...d.better);
  console.log(`${set.padEnd(11)} ${wf.padEnd(16)} ${X.txt.padEnd(10)} -> ${Y.txt.padEnd(9)}| ${X.key} -> ${Y.key}`.padEnd(84) + `| ${X.office} -> ${Y.office}`.padEnd(17) + `| ${X.type} -> ${Y.type}`.padEnd(18) + `| ${d.better.length}/${d.worse.length}`);
}
if (bSim && aSim) {
  console.log("\nText recognition (share of the letter's words read) and seconds per letter, end to end (median, mean):");
  for (const c of conds) { const x = readingStats(`${S}/${bSim}/${c}`), y = readingStats(`${S}/${aSim}/${c}`); console.log(`  sim ${c.padEnd(7)} recall ${x.recall} -> ${y.recall} | seconds ${x.median} -> ${y.median} (mean ${x.mean} -> ${y.mean})`); }
  if (bScr && aScr) { const x = readingStats(bScr.includes(":") || bScr.startsWith("screen-photos") ? bScr : `${S}/${bScr}`), y = readingStats(`${S}/${aScr}`); console.log(`  screen      recall ${x.recall} -> ${y.recall} | seconds ${x.median} -> ${y.median} (mean ${x.mean} -> ${y.mean})`); }
}
console.log(`\nWorse (${worse.length}), including newly accepted photos that are not fully successful and newly rejected photos:\n` + (worse.map((s) => "  " + s).join("\n") || "  none"));
console.log(`\nBetter (${better.length}):\n` + (better.map((s) => "  " + s).join("\n") || "  none"));
