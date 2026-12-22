// Item 5 diagnostic (scratch; not a scoring rule). Compares each photo plan with the plan the SAME engine
// makes from the letter's clean text, to find what incomplete OCR invents or loses.
// Usage (from web/): node support.mts <reads dir> [--ca] [--list]
//   <reads dir>: a folder of photo readings (one condition, or screen "real").
//   --ca: include photos the app sends to retake ("Continue anyway"); default: as shown (gate applied).
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
const WEB = process.env.NG_WEB ?? "<repo>/web";
const { analyze } = await import(`file:///${WEB}/src/engine/analyze.ts`);
const { photoQuality, WEAK_PHOTO } = await import(`file:///${WEB}/src/engine/quality.ts`);

const DEV = "<repo>/evals/v3/dev";
const today = "2026-12-13";
const [dir, ...flags] = process.argv.slice(2);
const ca = flags.includes("--ca"), list = flags.includes("--list");
// Steps that are about how to act, not what the letter requires.
/** Step ids without the text position some carry ("doBy-respondBy@2:196"). */
const base = (id: string) => id.replace(/@.*$/, "");
const GENERIC = new Set(["retake", "callQuestions", "writeDown", "sendHow", "legalHelpAppeal", "overpaymentLegal", "prepareInterview", "scamDont", "scamCall", "checkDates"]);

let n = 0, confNotInLetter = 0, unsupportedStepDate = 0, extra = 0, lost = 0;
const notes: string[] = [];
for (const f of readdirSync(dir!).filter((f) => f.endsWith(".json")).sort()) {
  const id = f.replace(".json", "");
  const read = JSON.parse(readFileSync(join(dir!, f), "utf8"));
  if (!read.pages?.length) continue;
  if (!ca && photoQuality(read.pages) < WEAK_PHOTO) continue;
  const label = JSON.parse(readFileSync(join(DEV, "labels", `${id}.json`), "utf8"));
  const lang = label.language === "es" ? "es" : "en";
  const allPages = !label.flags.includes("incomplete");
  const rawText = readFileSync(join(DEV, "letters", `${id}.txt`), "utf8");
  const cleanPages = rawText.split(/\n=== PAGE BREAK ===\n/).map((t: string, i: number) => ({ n: i + 1, source: "paste" as const, raw: t }));
  const clean = analyze({ lang, pages: cleanPages }, { allPages }, { today }).plan;
  const photo = analyze({ lang, pages: read.pages }, { allPages }, { today }).plan;
  n++;
  const cleanIsos = new Set(clean.dates.map((d) => d.iso));
  for (const d of photo.dates) {
    if (d.certainty === "sure" && d.basis !== "rule" && !cleanIsos.has(d.iso)) { confNotInLetter++; notes.push(`${id}: sure date ${d.iso} (${d.role}) is not in the letter`); }
  }
  const dateOf = (p: typeof clean, s: { dateId?: string }) => (s.dateId ? p.dates.find((d) => d.id === s.dateId) : undefined);
  for (const s of photo.steps) {
    const d = dateOf(photo, s);
    if (!d || d.certainty !== "sure" || d.basis === "rule") continue;
    const c = clean.steps.find((x) => base(x.id) === base(s.id));
    const cd = c ? dateOf(clean, c) : undefined;
    if (!cd || cd.iso !== d.iso) { unsupportedStepDate++; notes.push(`${id}: step ${s.id} sure ${d.iso}; clean text: ${cd?.iso ?? "no date"}`); }
  }
  const cleanIds = new Set(clean.steps.map((s) => base(s.id))), photoIds = new Set(photo.steps.map((s) => base(s.id)));
  const sureOf = (id) => { const st = photo.steps.find((x) => base(x.id) === id); const d = st && dateOf(photo, st); return d ? `${d.iso} ${d.certainty}${d.checkReasons.length ? " " + d.checkReasons.join(",") : ""}` : "no date"; };
  for (const s of photoIds) if (!GENERIC.has(s) && !cleanIds.has(s) && !s.startsWith("unreadable-")) { extra++; notes.push(`${id}: extra action ${s} [${sureOf(s)}] (${photo.type}; clean ${clean.type})`); }
  for (const s of cleanIds) if (!GENERIC.has(s) && !photoIds.has(s)) { lost++; notes.push(`${id}: lost action ${s}`); }
}
console.log(`${dir!.split(/[\\/]/).slice(-2).join("/").padEnd(18)} ${ca ? "continue" : "as shown"} | plans ${String(n).padStart(2)} | sure dates not in letter ${confNotInLetter} | sure step dates the clean text doesn't support ${unsupportedStepDate} | extra actions ${extra} | lost actions ${lost}`);
if (list) for (const s of notes) console.log("    " + s);
