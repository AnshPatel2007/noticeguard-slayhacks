// Which programs a letter is about, which state sent it, and its case number. Program and state
// names are data: adding a state's own name for SNAP or Medicaid is a one-line change.

import type { Program } from "../types.ts";
import type { TextView } from "../text/view.ts";

interface ProgramName { re: RegExp; program: Program; state?: string; weight: number; name: string }

const P = (name: string, program: Program, weight: number, state?: string, pattern?: string): ProgramName => ({
  re: new RegExp(`(?<![A-Za-z])(?:${pattern ?? name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![A-Za-z])`, "gi"),
  program, state, weight, name,
});

export const PROGRAM_NAMES: ProgramName[] = [
  // SNAP and its state names
  P("SNAP", "snap", 3, undefined, "SNAP"),
  P("Supplemental Nutrition Assistance Program", "snap", 3),
  P("food stamps", "snap", 2, undefined, "food stamps?"),
  P("food assistance", "snap", 2),
  P("food benefits", "snap", 1),
  P("CalFresh", "snap", 3, "CA"),
  P("Basic Food", "snap", 3, "WA"),
  P("FoodShare", "snap", 3, "WI"),
  P("Food Assistance Program", "snap", 3, "MI"),
  P("Nutrition Assistance", "snap", 3, "AZ"),
  P("Food and Nutrition Services", "snap", 3, "NC"),
  P("Food Supplement Program", "snap", 3, undefined, "Food Supplement(?: Program)?"),
  P("3SquaresVT", "snap", 3, "VT"),
  P("cupones de alimentos", "snap", 2),
  P("beneficios de alimentos", "snap", 2),
  P("asistencia alimentaria", "snap", 2),
  P("asistencia de nutrición", "snap", 2, undefined, "asistencia (?:de|para la) nutrici[oó]n"),
  // Medicaid and its state names
  P("Medicaid", "medicaid", 3),
  P("Medical Assistance", "medicaid", 2),
  P("Medi-Cal", "medicaid", 3, "CA", "Medi-?Cal"),
  P("MassHealth", "medicaid", 3, "MA"),
  P("Apple Health", "medicaid", 3, "WA"),
  P("TennCare", "medicaid", 3, "TN"),
  P("AHCCCS", "medicaid", 3, "AZ"),
  P("SoonerCare", "medicaid", 3, "OK"),
  P("HUSKY", "medicaid", 3, "CT", "HUSKY(?: Health)?"),
  P("BadgerCare", "medicaid", 3, "WI", "BadgerCare(?: Plus)?"),
  P("Health First Colorado", "medicaid", 3, "CO"),
  P("NJ FamilyCare", "medicaid", 3, "NJ"),
  P("KanCare", "medicaid", 3, "KS"),
  P("MaineCare", "medicaid", 3, "ME"),
  P("Healthy Louisiana", "medicaid", 3, "LA"),
  P("MO HealthNet", "medicaid", 3, "MO"),
  P("Healthy Indiana Plan", "medicaid", 3, "IN", "Healthy Indiana Plan|Hoosier Healthwise"),
  P("Cardinal Care", "medicaid", 3, "VA"),
  P("Oregon Health Plan", "medicaid", 3, "OR"),
  P("Healthy Michigan Plan", "medicaid", 3, "MI"),
  P("Healthy Connections", "medicaid", 3, "SC"),
  P("Dr. Dynasaur", "medicaid", 3, "VT", "Dr\\.? Dynasaur"),
  P("PeachCare", "medicaid", 2, "GA", "PeachCare(?: for Kids)?"),
  P("ARKids First", "medicaid", 2, "AR"),
  P("Denali KidCare", "medicaid", 2, "AK"),
  P("MinnesotaCare", "medicaid", 2, "MN"),
  P("Centennial Care", "medicaid", 3, "NM", "Centennial Care|Turquoise Care"),
  P("CHIP", "medicaid", 1, undefined, "CHIP"),
  P("health coverage", "medicaid", 1, undefined, "health (?:care )?coverage"),
  P("cobertura médica", "medicaid", 2, undefined, "cobertura (?:m[eé]dica|de salud)"),
  P("seguro médico", "medicaid", 1, undefined, "seguro m[eé]dico"),
];

/** Agencies and portals that identify a state on their own. */
const STATE_SIGNALS: [RegExp, string][] = [
  [/\bOTDA\b|\bHRA\b|\bNew York State\b|\bmybenefits\.ny\.gov/i, "NY"],
  [/\bBenefitsCal\b|\bCalWORKs\b|\bCounty of Los Angeles\b|\bCalifornia\b/i, "CA"],
  [/\bHHSC\b|\bYourTexasBenefits\b|\bTexas Health and Human Services\b/i, "TX"],
  [/\bACCESS Florida\b|\bmyflorida\b|\bFlorida Department of Children and Families\b/i, "FL"],
  [/\bCOMPASS\b|\bPennsylvania Department of Human Services\b/i, "PA"],
  [/\bODJFS\b|\bOhio Department of (?:Job and Family Services|Medicaid)\b/i, "OH"],
  [/\bDFCS\b|\bGeorgia Gateway\b|\bGeorgia Pathways\b/i, "GA"],
  [/\bDSHS\b|\bWashington Healthplanfinder\b|\bHealth Care Authority\b/i, "WA"],
  [/\bDTA\b|\bDepartment of Transitional Assistance\b/i, "MA"],
  [/\bMDHHS\b|\bMI Bridges\b/i, "MI"],
  [/\bDES\b.*\bArizona\b|\bArizona\b/i, "AZ"],
  [/\bACCESS Wisconsin\b|\bWisconsin\b/i, "WI"],
];

const STATE_CODES = new Set(("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY").split(" "));
const STATE_NAMES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT",
  delaware: "DE", "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL",
  indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD",
  massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT",
  nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY",
  "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA",
  "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
};
const CITY_STATE_ZIP = /\b[A-Z][A-Za-z .'-]+,?\s+([A-Z]{2})\.?\s+\d{5}(?:-\d{4})?\b/g;
const STATE_OF = new RegExp(`\\b(?:State of|Commonwealth of|Estado de)\\s+(${Object.keys(STATE_NAMES).join("|")})\\b`, "gi");

export interface ProgramHit { start: number; end: number; text: string; program: Program; name: string; state?: string }

export interface ProgramSummary {
  /** Programs the letter is about, strongest first. */
  programs: Program[];
  scores: Record<Program, number>;
  hits: ProgramHit[];
  /** The name the letter itself uses for each program, e.g. "CalFresh". */
  names: Partial<Record<Program, string>>;
  state?: string;
  stateEvidence?: string;
}

export function findPrograms(views: TextView[]): ProgramSummary {
  const hits: ProgramHit[] = [];
  const scores: Record<Program, number> = { snap: 0, medicaid: 0 };
  const nameCounts = new Map<string, { program: Program; name: string; count: number; weight: number }>();
  const stateVotes = new Map<string, { votes: number; evidence: string }>();
  const vote = (code: string, weight: number, evidence: string) => {
    const v = stateVotes.get(code) ?? { votes: 0, evidence };
    v.votes += weight;
    stateVotes.set(code, v);
  };

  // A letter about a program names it near the top. A mention late in the letter ("customers who
  // receive SNAP may also qualify…") counts half, so it can't make a utility bill a SNAP letter.
  const total = views.reduce((n, v) => n + v.text.length, 0) || 1;
  let before = 0;
  for (const view of views) {
    // "Nutrition Assistance" (Arizona's name for SNAP) also appears inside "Supplemental Nutrition
    // Assistance Program": a name inside a longer name counts once, as the longer one.
    const found = PROGRAM_NAMES.flatMap((def) => [...view.text.matchAll(def.re)].map((m) => ({ def, m, start: m.index!, end: m.index! + m[0].length })));
    const outer = found.filter((a) => !found.some((b) => b !== a && b.start <= a.start && b.end >= a.end && b.end - b.start > a.end - a.start));
    for (const { def, m } of outer) {
      {
        hits.push({ start: m.index!, end: m.index! + m[0].length, text: m[0], program: def.program, name: def.name, state: def.state });
        const at = before + m.index!;
        const early = at < 600 || at / total < 0.4;
        scores[def.program] += def.weight * (early ? 1 : 0.5);
        const key = `${def.program}:${def.name}`;
        const c = nameCounts.get(key) ?? { program: def.program, name: def.name, count: 0, weight: def.weight };
        c.count += 1;
        nameCounts.set(key, c);
        if (def.state) vote(def.state, 3, m[0]);
      }
    }
    for (const [re, code] of STATE_SIGNALS) {
      const m = re.exec(view.text);
      if (m) vote(code, 2, m[0]);
    }
    for (const m of view.text.matchAll(CITY_STATE_ZIP)) if (STATE_CODES.has(m[1]!)) vote(m[1]!, 1, m[0]);
    for (const m of view.text.matchAll(STATE_OF)) vote(STATE_NAMES[m[1]!.toLowerCase()]!, 2, m[0]);
    before += view.text.length;
  }

  // "Food Assistance Program" also matches "food assistance"; prefer the most specific name.
  const names: Partial<Record<Program, string>> = {};
  for (const program of ["snap", "medicaid"] as Program[]) {
    const best = [...nameCounts.values()].filter((c) => c.program === program)
      .sort((a, b) => b.weight - a.weight || b.name.length - a.name.length || b.count - a.count)[0];
    if (best) names[program] = best.name;
  }
  const programs = (["snap", "medicaid"] as Program[]).filter((p) => scores[p] >= 3).sort((a, b) => scores[b] - scores[a]);
  const state = [...stateVotes.entries()].sort((a, b) => b[1].votes - a[1].votes)[0];
  return { programs, scores, hits, names, state: state?.[0], stateEvidence: state?.[1].evidence };
}

export interface CaseIdHit { start: number; end: number; label: string; value: string }

const CASE_ID = /\b(Case (?:Number|No\.?|#)|Case ID|Client ID|Client Number|CIN|Recipient ID|Member ID|Medicaid ID|Notice (?:Number|No\.?)|N[uú]mero de caso|Caso (?:N[uú]m\.?|#))\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,20})\b/gi;

export function findCaseIds(view: TextView): CaseIdHit[] {
  const out: CaseIdHit[] = [];
  for (const m of view.text.matchAll(CASE_ID)) {
    if (!/\d/.test(m[2]!)) continue;
    out.push({ start: m.index!, end: m.index! + m[0].length, label: m[1]!, value: m[2]! });
  }
  return out;
}
