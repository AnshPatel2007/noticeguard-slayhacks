// Which rights to show for a letter. A right appears only when its conditions hold: a right that
// doesn't apply (continued benefits on a denial, a computed Medicaid deadline) is a harmful error
// under the evaluation protocol. Each right cites verbatim regulation text (citations.data.ts).

import type { MessageKey } from "../../i18n/en.ts";
import type { Flag, NoticeType } from "../classify/types.data.ts";
import type { DatedFact } from "../roles/roles.ts";
import type { ISODate, Program } from "../types.ts";
import { addDays, isoToDays } from "../dates/civil.ts";
import { citation, type Citation } from "./citations.data.ts";
import { unicodeRegExp } from "../text/regex.ts";

export interface RightContext {
  type: NoticeType;
  flags: Flag[];
  program: Program;
  today: ISODate;
  facts: DatedFact[];
  /** All page views joined, for wording checks such as "reopen". */
  text: string;
}

export interface RightDef {
  id: string;
  program: Program;
  title: MessageKey;
  body: MessageKey;
  citations: string[];
  when: (c: RightContext) => boolean;
}

const has = (c: RightContext, ...types: NoticeType[]) => types.includes(c.type);

/** Words that mean the office says money is owed (as opposed to a fraud finding alone). */
export const OVERPAID = unicodeRegExp(String.raw`\b(overpayment|over-?issuance|overpaid|paid too much|received more|claim|you owe|repay|pay back|pago en exceso|sobrepago|reembols\w*|devolver)\b`);
/** A fraud (intentional program violation) letter: its disqualification hearing has its own rules (7 CFR 273.16). */
const ipvOnly = (c: RightContext) => c.flags.includes("ipv");
/** A Medicaid health plan's decision about care (managed care), not a state action on eligibility. */
const planLetter = (c: RightContext) => c.flags.includes("managedCare");
/** A plan decision a person may contest: any plan letter except one fully reversing itself after an appeal. */
const planDecision = (c: RightContext) => planLetter(c) && !c.flags.includes("planFavorable");
/** The plan's decision on an appeal: the plan appeal is over; the state's fair hearing comes next. */
const planResolution = (c: RightContext) => c.flags.includes("planResolution");
/** A plan that also covers Medicare (an integrated plan): its appeal rules can differ from these. */
const MEDICARE = /\b(medicare|dual[- ]eligible|D-SNP|FIDE ?SNP|HIDE ?SNP)\b/i;
const effective = (c: RightContext) => c.facts.filter((f) => f.role === "effective" || f.role === "keepBenefitsBy")
  .map((f) => f.iso).sort()[0];
/** The change date has not passed (or the letter gives none). */
const beforeChange = (c: RightContext) => {
  const e = effective(c);
  return !e || isoToDays(c.today) <= isoToDays(e);
};
/** Within 10 days of the letter's date (or the letter gives no date). If the plan sent it later
 *  than the date printed on it, the real window is a little longer and the right is hidden a few
 *  days early: the protocol counts a right shown after it lapsed as harmful (H3), so this errs the
 *  other way, and the letter itself must state the rule (42 CFR 438.404(b)(6)). */
const withinTenDaysOfNotice = (c: RightContext) => {
  const notice = c.facts.filter((f) => f.role === "noticeDate").map((f) => f.iso).sort()[0];
  return !notice || isoToDays(c.today) <= isoToDays(addDays(notice, 10));
};
/** A case closing because a renewal wasn't finished: the benefit period ended, so SNAP benefits don't continue on appeal. */
const renewalClosure = (c: RightContext) => c.type === "adverse"
  && /\b(recertif|renew|redetermin|review form|renovaci|renovar)/i.test(c.text)
  && (c.flags.includes("procedural") || c.flags.includes("closing"));

export const RIGHTS: RightDef[] = [
  { id: "snapReopen", program: "snap", title: "right.snapReopen.title", body: "right.snapReopen.body", citations: ["snap-denial-reopen", "snap-reopen-verification"],
    when: (c) => has(c, "denied") && /\b(reopen|reactivat)/i.test(c.text) },
  { id: "snapMissedInterview", program: "snap", title: "right.snapMissedInterview.title", body: "right.snapMissedInterview.body",
    citations: ["snap-missed-interview", "snap-second-interview", "snap-no-denial-before-30"],
    when: (c) => has(c, "interview") && c.flags.includes("missed") && !/\b(recertif|renew|redetermin)/i.test(c.text) },
  { id: "snapContinued", program: "snap", title: "right.snapContinued.title", body: "right.snapContinued.body",
    citations: ["snap-continued", "snap-continued-cert-expires", "snap-mass-change", "snap-continued-repay", "snap-notice-10-days"],
    when: (c) => has(c, "adverse") && !renewalClosure(c) && beforeChange(c) },
  { id: "snapLateRecert", program: "snap", title: "right.snapLateRecert.title", body: "right.snapLateRecert.body", citations: ["snap-late-recert", "snap-late-recert-complete", "snap-recert-agency-fault", "snap-late-recert-restored"],
    when: (c) => renewalClosure(c) },
  { id: "snapHearing", program: "snap", title: "right.snapHearing.title", body: "right.snapHearing.body", citations: ["snap-hearing-90", "snap-hearing-current-level", "snap-hearing-oral"],
    when: (c) => has(c, "denied", "adverse", "approval", "work") },
  { id: "snapClaim", program: "snap", title: "right.snapClaim.title", body: "right.snapClaim.body", citations: ["snap-claim-hearing", "snap-claim-not-delinquent"],
    // Only when the letter says money is owed; a fraud finding alone is not a claim.
    when: (c) => has(c, "overpayment") && OVERPAID.test(c.text) },
  { id: "snapDecision60", program: "snap", title: "right.snapDecision60.title", body: "right.snapDecision60.body", citations: ["snap-decision-60", "snap-decision-postpone"],
    when: (c) => has(c, "denied", "adverse") || (has(c, "overpayment") && !ipvOnly(c)) },
  { id: "snapVerification10", program: "snap", title: "right.snapVerification10.title", body: "right.snapVerification10.body", citations: ["snap-verification-10"],
    when: (c) => has(c, "documents") },
  { id: "snapAssist", program: "snap", title: "right.snapAssist.title", body: "right.snapAssist.body", citations: ["snap-assist"],
    when: (c) => has(c, "documents", "renewal") || (has(c, "denied") && c.flags.includes("procedural")) },
  { id: "snapNoInPerson", program: "snap", title: "right.snapNoInPerson.title", body: "right.snapNoInPerson.body", citations: ["snap-no-in-person"],
    when: (c) => has(c, "documents", "renewal") },
  { id: "snapRecertTimely", program: "snap", title: "right.snapRecertTimely.title", body: "right.snapRecertTimely.body", citations: ["snap-recert-timely", "snap-recert-short", "snap-recert-monthly"],
    when: (c) => has(c, "renewal") },
  { id: "snapLegal", program: "snap", title: "right.snapLegal.title", body: "right.snapLegal.body", citations: ["snap-free-legal"],
    when: (c) => has(c, "denied", "adverse", "overpayment") },

  { id: "mcdContinued", program: "medicaid", title: "right.mcdContinued.title", body: "right.mcdContinued.body", citations: ["mcd-continued", "mcd-continued-law-policy", "mcd-continued-law-policy-notice", "mcd-recovery"],
    when: (c) => has(c, "adverse") && beforeChange(c) && !planLetter(c) },
  { id: "mcdReinstate", program: "medicaid", title: "right.mcdReinstate.title", body: "right.mcdReinstate.body", citations: ["mcd-reinstate-may", "mcd-reinstate-must", "mcd-reinstate-no-notice", "mcd-reinstate-receipt", "mcd-reinstate-not-law"],
    // After the change date, while either window may be open: 10 days after the change date
    // (may reinstate, 431.231(a)), or 10 days after receiving the notice, presumed 5 days after its
    // date (must reinstate if the other conditions hold, 431.231(c)(2)). Without a notice date, the
    // change date stands in for it, since a notice is normally dated on or before it.
    when: (c) => {
      const e = effective(c);
      if (!has(c, "adverse") || planLetter(c) || !e || isoToDays(c.today) <= isoToDays(e)) return false;
      const notice = c.facts.filter((f) => f.role === "noticeDate").map((f) => f.iso).sort()[0] ?? e;
      return isoToDays(c.today) <= Math.max(isoToDays(addDays(e, 10)), isoToDays(addDays(notice, 15)));
    } },
  { id: "mcdReconsider", program: "medicaid", title: "right.mcdReconsider.title", body: "right.mcdReconsider.body", citations: ["mcd-reconsider-90"],
    when: (c) => renewalClosure(c) },
  { id: "mcdHearing", program: "medicaid", title: "right.mcdHearing.title", body: "right.mcdHearing.body", citations: ["mcd-hearing-90"],
    when: (c) => !planLetter(c) && (has(c, "denied", "adverse", "approval") || (has(c, "work") && c.flags.includes("noncompliance"))) },
  // A health plan's decision (Medicaid managed care) is appealed to the plan first; the state
  // fair hearing comes only after the plan upholds it (42 CFR 438.402, 438.408).
  { id: "mcdPlanAppeal", program: "medicaid", title: "right.mcdPlanAppeal.title", body: "right.mcdPlanAppeal.body", citations: ["mcd-plan-appeal-60", "mcd-plan-appeal-oral", "mcd-plan-expedited"],
    when: (c) => planDecision(c) && !planResolution(c) },
  // A plan cutting or stopping care already approved (not a denial of a new request): the care can
  // continue during the plan appeal if asked for in time (42 CFR 438.420). "In time" is the later of
  // 10 days after the plan sent the notice or the change date; the app never computes it, and only
  // stops showing the right once both the change date and 10 days after the notice date have passed.
  { id: "mcdPlanContinue", program: "medicaid", title: "right.mcdPlanContinue.title", body: "right.mcdPlanContinue.body",
    citations: ["mcd-plan-continue-timely-appeal", "mcd-plan-continue", "mcd-plan-continue-ordered", "mcd-plan-continue-authorization", "mcd-plan-continue-request", "mcd-plan-continue-timely", "mcd-plan-continue-10-days", "mcd-plan-continue-effective", "mcd-plan-continue-repay"],
    when: (c) => planDecision(c) && !planResolution(c) && has(c, "adverse") && (beforeChange(c) || withinTenDaysOfNotice(c)) },
  // The same right once the window has passed by the letter's printed dates: it is never hidden,
  // because the plan may have sent the letter later than its date. It says so, and to ask now.
  { id: "mcdPlanContinueLate", program: "medicaid", title: "right.mcdPlanContinueLate.title", body: "right.mcdPlanContinueLate.body",
    citations: ["mcd-plan-continue-10-days", "mcd-plan-continue-effective", "mcd-plan-continue", "mcd-plan-continue-timely-appeal", "mcd-plan-continue-ordered", "mcd-plan-continue-authorization", "mcd-plan-continue-repay"],
    when: (c) => planDecision(c) && !planResolution(c) && has(c, "adverse") && !(beforeChange(c) || withinTenDaysOfNotice(c)) },
  { id: "mcdPlanThenHearing", program: "medicaid", title: "right.mcdPlanThenHearing.title", body: "right.mcdPlanThenHearing.body",
    citations: ["mcd-plan-hearing-after", "mcd-plan-hearing-120", "mcd-plan-hearing-10-days", "mcd-plan-deemed"],
    when: (c) => planDecision(c) },
  // Out of scope, said plainly: plans covering both Medicare and Medicaid follow unified rules.
  { id: "mcdPlanIntegrated", program: "medicaid", title: "right.mcdPlanIntegrated.title", body: "right.mcdPlanIntegrated.body", citations: ["mcd-integrated", "mcd-integrated-applicable"],
    when: (c) => planDecision(c) && MEDICARE.test(c.text) },
  { id: "mcdRenewal30", program: "medicaid", title: "right.mcdRenewal30.title", body: "right.mcdRenewal30.body", citations: ["mcd-renewal-30"],
    when: (c) => has(c, "renewal") },
  { id: "mcdWork30", program: "medicaid", title: "right.mcdWork30.title", body: "right.mcdWork30.body", citations: ["cms-ce-30-days"],
    when: (c) => has(c, "work") && c.flags.includes("noncompliance") },
  { id: "mcdWorkExempt", program: "medicaid", title: "right.mcdWorkExempt.title", body: "right.mcdWorkExempt.body", citations: ["cms-ce-population", "cms-ce-exemptions", "cms-ce-pregnant", "cms-ce-treatment", "cms-ce-state-identifies"],
    when: (c) => has(c, "work") },
];

export interface ShownRight { id: string; title: MessageKey; body: MessageKey; citations: Citation[] }

/** The rights that apply to this letter, for each program it is about. */
export function rightsFor(base: Omit<RightContext, "program">, programs: Program[]): ShownRight[] {
  const out: ShownRight[] = [];
  for (const program of programs) {
    for (const r of RIGHTS) {
      if (r.program !== program || !r.when({ ...base, program })) continue;
      out.push({ id: r.id, title: r.title, body: r.body, citations: r.citations.map(citation) });
    }
  }
  return out;
}
