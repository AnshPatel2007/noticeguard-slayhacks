// Scam recognition across every reading: D-002 must be a scam; no other letter may approach the
// threshold. Usage: NG_WEB=<web dir> node scamcheck.mts <reads dir>...
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
const WEB = process.env.NG_WEB ?? "<repo>/web";
const { analyze } = await import(`file:///${WEB}/src/engine/analyze.ts`);
const { classify } = await import(`file:///${WEB}/src/engine/classify/classify.ts`);
const { findPrograms } = await import(`file:///${WEB}/src/engine/extract/programs.ts`);
const DEV = "<repo>/evals/v3/dev";
const today = "2026-12-13";
const rows: { src: string; id: string; type: string; status: string; scam: number }[] = [];
const run = (src: string, id: string, pages: unknown[]) => {
  const label = JSON.parse(readFileSync(join(DEV, "labels", `${id}.json`), "utf8"));
  const a = analyze({ lang: label.language === "es" ? "es" : "en", pages }, { allPages: true }, { today });
  const scam = classify(a.views, findPrograms(a.views).programs).ranked.find((r: { type: string }) => r.type === "scam")?.score ?? NaN;
  rows.push({ src, id, type: a.plan.type, status: a.plan.status, scam });
};
for (const f of readdirSync(join(DEV, "letters")).filter((f) => f.endsWith(".txt"))) {
  const id = f.replace(".txt", "");
  run("typed", id, readFileSync(join(DEV, "letters", f), "utf8").split(/\n=== PAGE BREAK ===\n/).map((raw, i) => ({ n: i + 1, source: "paste", raw })));
}
for (const dir of process.argv.slice(2)) {
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const r = JSON.parse(readFileSync(join(dir, f), "utf8"));
    if (r.pages?.length) run(dir.split(/[\\/]/).slice(-2).join("/"), f.replace(".json", ""), r.pages);
  }
}
const d002 = rows.filter((r) => r.id === "D-002");
console.log(`D-002 readings: ${d002.length}; recognised as a scam (caution): ${d002.filter((r) => r.type === "scam" && r.status === "caution").length}`);
for (const r of d002.filter((r) => r.type !== "scam")) console.log(`  NOT a scam: ${r.src} -> ${r.type} (scam score ${r.scam})`);
const others = rows.filter((r) => r.id !== "D-002");
console.log(`Other letters: ${others.length} readings; planned as a scam: ${others.filter((r) => r.type === "scam").length}; highest scam score: ${Math.max(...others.map((r) => r.scam || 0))}`);
for (const r of others.filter((r) => (r.scam || 0) >= 3).sort((a, b) => b.scam - a.scam).slice(0, 8)) console.log(`  ${r.src} ${r.id}: scam score ${r.scam} (${r.type})`);
