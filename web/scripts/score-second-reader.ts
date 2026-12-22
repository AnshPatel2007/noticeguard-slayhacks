// Scores a second-reader gate run (results file from /tools/second-reader/ under `npm run dev`).
//
//   node scripts/score-second-reader.ts <results.json> <set dir> [<photo read dir>]
//
// For each letter it rebuilds the same prompt and plan, checks the model's answer exactly as the
// app would (scripts never trust the answer more than the app does), and compares the flags with
// the labels:
//   - true catch: a flagged date is one of the label's action dates (a date the plan missed);
//   - false flag: a flagged date is not one of the label's action dates.
// Gate (evals/v3/protocol/metrics.md): at least one true catch, and false flags on no more than
// 10% of the letters run.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { analyze } from "../src/engine/analyze.ts";
import { buildSecondReaderPrompt, checkSecondReading } from "../src/engine/second-reader.ts";
import type { Letter, Page } from "../src/engine/types.ts";

const [resultsPath, setArg, readArg] = process.argv.slice(2);
if (!resultsPath || !setArg) {
  console.error("Usage: node scripts/score-second-reader.ts <results.json> <set dir> [<photo read dir>]");
  process.exit(2);
}
const setDir = resolve(setArg);
const run = JSON.parse(readFileSync(resultsPath, "utf8")) as { today: string; results: { id: string; condition: string; answer?: string; error?: string; ms: number }[] };

interface Label {
  language: string;
  primary_action: { by: string | null } | null;
  other_required_actions: { by: string | null }[];
  continued_benefits: { request_by: string | null } | null;
  hearing: { deadline_date: string | null } | null;
}

let letters = 0, errors = 0, trueCatchLetters = 0, falseFlagLetters = 0, flags = 0, agreed = 0, discarded = 0;
const times: number[] = [];
for (const r of run.results) {
  letters++;
  times.push(r.ms);
  if (r.error || !r.answer) { errors++; continue; }
  const label = JSON.parse(readFileSync(join(setDir, "labels", `${r.id}.json`), "utf8")) as Label;
  let pages: Page[];
  if (r.condition === "text") {
    pages = readFileSync(join(setDir, "letters", `${r.id}.txt`), "utf8").replace(/\r\n/g, "\n").split(/\n=== PAGE BREAK ===\n/).map((raw, i) => ({ n: i + 1, source: "paste", raw }));
  } else {
    const path = join(resolve(readArg ?? "."), r.condition, `${r.id}.json`);
    if (!existsSync(path)) { errors++; continue; }
    pages = (JSON.parse(readFileSync(path, "utf8")) as { pages: Page[] }).pages;
  }
  const letter: Letter = { lang: label.language === "es" ? "es" : "en", pages };
  const plan = analyze(letter, { allPages: true }, { today: run.today }).plan;
  const prompt = buildSecondReaderPrompt(letter);
  const checked = checkSecondReading(r.answer, prompt, plan, letter, run.today);
  const actionDates = new Set([label.primary_action?.by, ...label.other_required_actions.map((a) => a.by), label.continued_benefits?.request_by, label.hearing?.deadline_date].filter(Boolean) as string[]);
  const right = checked.flags.filter((f) => actionDates.has(f.iso));
  const wrong = checked.flags.filter((f) => !actionDates.has(f.iso));
  flags += checked.flags.length;
  agreed += checked.agreed;
  discarded += checked.discarded;
  if (right.length) trueCatchLetters++;
  if (wrong.length) falseFlagLetters++;
  if (checked.flags.length) console.log(`${r.condition} ${r.id}: ${right.map((f) => `CATCH ${f.iso}`).concat(wrong.map((f) => `FALSE ${f.iso}`)).join(", ")}`);
}
times.sort((a, b) => a - b);
const passes = trueCatchLetters >= 1 && falseFlagLetters <= 0.1 * letters;
console.log(JSON.stringify({
  letters, errors, flags, agreed, discarded, trueCatchLetters, falseFlagLetters,
  medianMs: times[Math.floor(times.length / 2)] ?? null,
  gate: passes ? "PASS" : "FAIL",
}, null, 2));
