// Writes docs/RIGHTS_REVIEW.md: the exact wording (English and Spanish) of EVERY right the app can
// show, plus the plan-letter steps and closure summaries, for the owner's review. Each item has its
// regulatory sources (verbatim excerpts from the pinned eCFR text) and the conditions under which
// the app shows it. Wording and excerpts are read from the source files, so the document can't drift
// from the app; the conditions are written here in plain words from src/engine/rules/rights.ts and
// src/engine/analyze.ts. The script fails if any right in the app is missing from the document.
//
//   node scripts/rights-review.ts

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { en } from "../src/i18n/en.ts";
import { es } from "../src/i18n/es.ts";
import { citation } from "../src/engine/rules/citations.data.ts";
import { RIGHTS } from "../src/engine/rules/rights.ts";

interface Item { heading: string; keys: string[]; citations: string[]; conditions: string[]; notes?: string[]; rights: string[] }

const right = (id: string) => RIGHTS.find((r) => r.id === id)!;
const PLAN_LETTER = "A letter counts as a Medicaid health plan's letter (\"managed care\") when it says \"adverse benefit determination\", an appeal \"to your health plan\", that the plan denied or is reducing/stopping/ending a service, that a prior authorization was denied, \"notice of (appeal) resolution\" or \"upholding our decision\" (or the Spanish equivalents), **and** it names Medicaid (or a state Medicaid program) or mentions a state fair hearing. A private insurer's or employer plan's letter, a pharmacy receipt, an enrollment letter and a state's own termination are not plan letters (unit tests).";

/** One item per right not covered by the plan and closure sections, with its plain-words condition. */
const OTHER_RIGHTS: [string, string][] = [
  ["snapReopen", "A SNAP denial whose letter mentions reopening or reactivating the application. The plan uses the letter's own deadline; the card explains both federal options (30 days from the denial notice's mailing, or 30 days from the first request for missing proof)."],
  ["snapMissedInterview", "A SNAP letter about a missed interview, when the letter is not about a renewal (this rule covers first applications; renewals follow 7 CFR 273.14)."],
  ["snapLateRecert", "A SNAP closure because a renewal was not finished (the benefit period ended)."],
  ["snapHearing", "A SNAP denial, reduction or closure, approval, or work-rule letter."],
  ["snapClaim", "A SNAP overpayment letter that says money is owed (a fraud finding alone is not a claim)."],
  ["snapDecision60", "A SNAP denial, reduction or closure, or an overpayment letter that isn't only a fraud (disqualification) finding."],
  ["snapVerification10", "A SNAP request for papers."],
  ["snapAssist", "A SNAP request for papers or renewal, or a SNAP denial over paperwork."],
  ["snapNoInPerson", "A SNAP request for papers or renewal."],
  ["snapRecertTimely", "A SNAP renewal letter. The card sends the person to the date in their letter first; the app never computes a 15th-day deadline itself, and the letter's own deadline is what the plan uses."],
  ["snapLegal", "A SNAP denial, reduction or closure, or overpayment letter."],
  ["mcdReinstate", "A state Medicaid reduction or closure (never a plan letter), after the change date, while either window may be open: 10 days after the change date (the state may reinstate), or 10 days after receiving the notice, which counts as 5 days after the date on it (the state must reinstate if the other two conditions also hold). Without a notice date, the change date stands in for it, since a notice is normally dated on or before it."],
  ["mcdReconsider", "A Medicaid closure because a renewal was not finished."],
  ["mcdHearing", "A state Medicaid denial, reduction or closure, approval, or a work-rule letter saying the rule wasn't met. Never a health plan's letter."],
  ["mcdRenewal30", "A Medicaid renewal letter."],
  ["mcdWork30", "A Medicaid work-rule letter saying the state couldn't confirm the rule was met."],
  ["mcdWorkExempt", "A Medicaid work-rule letter."],
];

const ITEMS: Item[] = [
  {
    heading: "1. Right: appeal to the health plan, including a fast appeal (`mcdPlanAppeal`)",
    rights: ["mcdPlanAppeal"],
    keys: [right("mcdPlanAppeal").title, right("mcdPlanAppeal").body],
    citations: right("mcdPlanAppeal").citations,
    conditions: [PLAN_LETTER, "Shown for a plan's decision, but not for the plan's decision on an appeal (item 4), which ends the plan appeal, nor for a decision fully in the person's favor (item 5)."],
  },
  {
    heading: "2. Right: keep the care during the plan appeal (`mcdPlanContinue`, and `mcdPlanContinueLate` once the printed dates have passed)",
    rights: ["mcdPlanContinue", "mcdPlanContinueLate"],
    keys: [right("mcdPlanContinue").title, right("mcdPlanContinue").body, right("mcdPlanContinueLate").title, right("mcdPlanContinueLate").body, "step.planContinue", "step.planContinueLate", "date.keepBenefitsBy"],
    citations: [...right("mcdPlanContinue").citations, ...right("mcdPlanContinueLate").citations],
    conditions: [
      "A plan decision (item 1) that cuts care the plan already approved: the letter says the plan is reducing, cutting, stopping, ending, terminating or suspending services, hours, care, visits, therapy, supplies, equipment, medication or nursing. Never for a denied new request, never on the plan's decision on an appeal (unit tests).",
      "`mcdPlanContinue` while the window may be open by the letter's printed dates: today is on or before the change date, or the letter gives no change date, or today is within 10 calendar days after the letter's date.",
      "`mcdPlanContinueLate` after that. The right is never hidden because the printed dates have passed: the plan may have sent the letter later than its date. It says the time may have passed, that it depends on when the plan sent the letter, and to call the plan today.",
      "Every 438.420(b) condition is stated: a timely appeal, a timely request to keep the service (on or before the change date, or within 10 calendar days after the plan sent the letter, whichever is later), a previously authorized service, ordered by an authorized provider, within its approval period. Repayment is qualified by the state's rules, as 438.420(d) is.",
      "When the letter states a last day to ask to keep the care, that date (never a computed one) is the key date if it is the earliest, labelled `date.keepBenefitsBy`, and the first step is `step.planContinue` with the plan's number. If that date has passed, the step is `step.planContinueLate` with the number and no date.",
    ],
  },
  {
    heading: "3. Right: state fair hearing after the plan's decision, with the separate 10-day rule (`mcdPlanThenHearing`)",
    rights: ["mcdPlanThenHearing"],
    keys: [right("mcdPlanThenHearing").title, right("mcdPlanThenHearing").body],
    citations: right("mcdPlanThenHearing").citations,
    conditions: [
      "Shown for every plan decision a person may contest (item 1), including the plan's decision on an appeal; not for a decision fully in the person's favor.",
      "Two deadlines, distinguished: the ordinary one (a state-set window of 90 to 120 calendar days from the plan's decision letter; the letter gives the exact day, and the app never invents one) and the much shorter one to keep a service during the state hearing (10 calendar days after the plan sends its decision, for both the hearing request and the request to keep the service).",
      "If the plan doesn't decide the appeal on time, the person can go to the state hearing without waiting (deemed exhaustion).",
    ],
  },
  {
    heading: "4. A plan's decision on an appeal that kept its decision, wholly or in part",
    rights: [],
    keys: ["headline.planResolution", "summary.planResolution", "step.keepCareForHearing", "step.stateHearingAfterPlan"],
    citations: ["mcd-plan-hearing-10-days", "mcd-plan-hearing-after", "mcd-plan-hearing-120"],
    conditions: [
      "A plan letter that says the plan upheld its decision, is upholding it, did not change it, or denied the appeal; or that is a notice of appeal resolution or an appeal decision that does not fully reverse the plan's decision. \"If we uphold our decision\" (a future possibility) doesn't count. A decision approving only part of the request counts here.",
      "Steps, in order: keep the care (with the letter's own 10-day date if it gives one, else without a date), the state fair hearing (with the letter's deadline), legal aid. A date \"to appeal\" in this letter is the state's hearing, never another plan appeal.",
    ],
  },
  {
    heading: "5. A plan's decision fully in the person's favor",
    rights: [],
    keys: ["headline.planFavorable", "summary.planFavorable"],
    citations: [],
    conditions: ["A plan letter saying the plan reversed or overturned its decision, approved the appeal or request, or decided in the person's favor, with no upholding wording and nothing approved only in part. No rights or appeal steps are shown (there is nothing to appeal): only \"call with questions\" and \"write down who you talk to\"."],
  },
  {
    heading: "6. Out of scope, said plainly: plans covering both Medicare and Medicaid (`mcdPlanIntegrated`)",
    rights: ["mcdPlanIntegrated"],
    keys: [right("mcdPlanIntegrated").title, right("mcdPlanIntegrated").body],
    citations: right("mcdPlanIntegrated").citations,
    conditions: ["A plan decision whose letter mentions Medicare, dual eligibility, a D-SNP, a FIDE SNP or a HIDE SNP. Their unified appeal rules (42 CFR 422.629–634) are not modelled here, so the app says so instead of giving guidance that may not fit."],
  },
  {
    heading: "7. Closure summaries and the continued-benefits cards they rest on (`snapContinued`, `mcdContinued`)",
    rights: ["snapContinued", "mcdContinued"],
    keys: ["summary.adverse", "summary.adverse.procedural", right("snapContinued").title, right("snapContinued").body, right("mcdContinued").title, right("mcdContinued").body],
    citations: [...right("snapContinued").citations, ...right("mcdContinued").citations],
    conditions: [
      "`summary.adverse`: a letter that reduces, stops or closes benefits, not over paperwork, not a plan letter, when the app isn't asking what kind of letter it is.",
      "`summary.adverse.procedural`: the same, over paperwork. Its plan puts \"send what your letter asks for\" first when the letter offers that fix.",
      "`snapContinued`: a SNAP reduction or closure, before the change date, and not a closure because the benefit period ended. Repayment concerns what was received beyond what should have been (overissuances), with exceptions; not all benefits.",
      "`mcdContinued`: a state Medicaid reduction or closure, before the change date (431.230(a) says \"before the date of action\", so this deadline is exclusive in both languages), never a plan letter. The law-or-policy exception needs both a determination at the hearing and prompt written notice from the agency.",
    ],
  },
  ...OTHER_RIGHTS.map(([id, condition], i): Item => ({
    heading: `${8 + i}. Right: ${en[right(id).title as keyof typeof en]} (\`${id}\`)`,
    rights: [id],
    keys: [right(id).title, right(id).body],
    citations: right(id).citations,
    conditions: [condition],
  })),
];

// Every right in the app must be in this document.
const covered = new Set(ITEMS.flatMap((i) => i.rights));
const missing = RIGHTS.map((r) => r.id).filter((id) => !covered.has(id));
if (missing.length) throw new Error(`rights missing from the review: ${missing.join(", ")}`);

const text = (key: string, lang: Record<string, string>) => lang[key] ?? `(missing: ${key})`;
const out: string[] = [
  "# Rights and summaries for the owner's review",
  "",
  `Generated by \`node web/scripts/rights-review.ts\` from the app's source, so the wording below is exactly what the app shows. It covers **all ${RIGHTS.length} rights** the app can show, plus the plan-letter steps and the closure summaries; the script fails if a right is missing. The excerpts are verbatim from the pinned eCFR text in \`web/src/engine/rules/ecfr/\` (or the CMS guidance cited), which a unit test checks word for word. The conditions are a plain-words reading of \`web/src/engine/rules/rights.ts\` and \`web/src/engine/analyze.ts\`.`,
  "",
  "**Review status (2026-12-15): the planned AI-assisted regulatory and translation review is complete.** Two rounds by the owner, with AI assistance, corrections applied the same day. Round 1: inclusive Spanish wording for 42 CFR 438.420(a), calendar days, the 90–120 calendar-day window, both 10-day requests, the full 438.410(a) scope, the 431.230(a) exception's two conditions, SNAP repayment limited to overissuances, and plan guidance never triggering on private insurance, unrelated documents or fully favorable decisions. Round 2: SNAP renewal timing for short periods and monthly reporting (273.14(c)); discretionary and mandatory Medicaid reinstatement (431.231(a), (c)), with the card no longer hidden while the receipt-based window may be open; the missing-proof reopening option (273.10(g)(1)(ii)); late versus incomplete SNAP renewals and agency delays (273.14(e)); what the SNAP 90 days run from and disputing the current benefit level (273.15(g)); the 60-day decision clock and postponements (273.15(c)); longer reconsideration periods and missing information (435.916(a)(3)(iii)); who the Medicaid work rule covers and qualified exemptions (CMS fact sheet); inclusive Spanish deadline wording; and repayment limited to care received only because coverage or a service was kept. **This is not independent legal validation, and not a review by a native Spanish speaker. Both remain outstanding.**",
  "",
  "**General conditions:** rights appear only for the programs found in the letter; none for scams, letters of another kind, or photos too hard to read; a health plan's letter gets only the plan items (1–6), never the state-agency rights.",
  "",
  "**What to check:** that each statement is true to its source, that nothing promises more than the rule gives, that the conditions are right, and that the Spanish says the same thing.",
  "",
];
for (const item of ITEMS) {
  out.push(`## ${item.heading}`, "", "| Key | English | Spanish |", "|---|---|---|");
  for (const key of item.keys) out.push(`| \`${key}\` | ${text(key, en)} | ${text(key, es)} |`);
  out.push("", "**Shown when:**", "", ...item.conditions.map((c) => `- ${c}`), "");
  if (item.notes) out.push("**Note:**", "", ...item.notes.map((n) => `- ${n}`), "");
  if (item.citations.length) {
    out.push("**Sources:**", "");
    for (const id of [...new Set(item.citations)]) {
      const c = citation(id);
      out.push(`- **${c.title}** ([source](${c.url}); retrieved ${c.retrieved}${c.pinned ? `; pinned in \`${c.pinned}\`` : ""}): "${c.excerpt}"`);
    }
    out.push("");
  }
}
const path = resolve(import.meta.dirname, "..", "..", "docs", "RIGHTS_REVIEW.md");
writeFileSync(path, out.join("\n"));
console.log(`rights-review: ${ITEMS.length} items, ${covered.size}/${RIGHTS.length} rights -> docs/RIGHTS_REVIEW.md`);
