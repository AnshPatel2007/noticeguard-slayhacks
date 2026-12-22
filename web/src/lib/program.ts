// The program name shown in sentences. A letter's own brand name ("CalFresh", "Apple Health")
// is kept as written. A name that is only generic English words ("Food Assistance Program")
// would sit untranslated in a Spanish sentence, so Spanish shows "SNAP" or "Medicaid" instead.

import type { MessageRef, Param, Plan } from "../engine/plan/types.ts";
import type { Lang } from "../engine/types.ts";

const GENERIC_WORDS = new Set(
  "food assistance program programs medical nutrition services service supplement supplemental and the of basic health coverage benefits benefit family care plan".split(" "),
);

export function isDescriptiveName(name: string): boolean {
  const words = name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return words.length > 0 && words.every((w) => GENERIC_WORDS.has(w));
}

export function programParam(plan: Plan, lang: Lang): Param {
  const p = plan.headline.params?.program;
  if (typeof p === "string" && lang === "es" && plan.program && isDescriptiveName(p)) {
    return { key: plan.program === "snap" ? "program.snap" : "program.medicaid" };
  }
  return p ?? { key: "program.unknown" };
}

/** The plan's headline, with the program name suited to the reader's language. */
export function headlineFor(plan: Plan, lang: Lang): MessageRef {
  if (!plan.headline.params?.program) return plan.headline;
  return { ...plan.headline, params: { ...plan.headline.params, program: programParam(plan, lang) } };
}
