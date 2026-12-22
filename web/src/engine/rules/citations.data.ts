// Every legal statement NoticeGuard shows is backed by one of these citations. Regulation
// excerpts are copied verbatim from the eCFR text pinned in ./ecfr/ (retrieved 2026-12-13);
// citations.test.ts fails if any excerpt is not found word for word in its pinned file.
// Wording is the source's, including its typos ("to request a hearings").

export type CitationKind = "regulation" | "guidance";

export interface Citation {
  id: string;
  kind: CitationKind;
  /** Short human title, e.g. "7 CFR 273.15(k)(1)". */
  title: string;
  url: string;
  /** Verbatim text from the source. */
  excerpt: string;
  retrieved: string;
  /** For regulations: the pinned file the excerpt must appear in. */
  pinned?: string;
}

const ECFR = (title: number, section: string) => `https://www.ecfr.gov/current/title-${title}/section-${section}`;
const RETRIEVED = "2026-12-13";

const reg = (id: string, title: string, section: string, pinned: string, excerpt: string, cfrTitle = 7): Citation => ({
  id, kind: "regulation", title, url: ECFR(cfrTitle, section), excerpt, retrieved: RETRIEVED, pinned,
});

export const CITATIONS: Citation[] = [
  // SNAP: hearings and continued benefits
  reg("snap-hearing-90", "7 CFR 273.15(g)", "273.15", "7-273.15.txt",
    "A household shall be allowed to request a hearing on any action by the State agency or loss of benefits which occurred in the prior 90 days."),
  reg("snap-hearing-oral", "7 CFR 273.15(h)", "273.15", "7-273.15.txt",
    "A request for a hearing is defined as a clear expression, oral or written, by the household or its representative to the effect that it wishes to appeal a decision"),
  reg("snap-continued", "7 CFR 273.15(k)(1)", "273.15", "7-273.15.txt",
    "If a household requests a fair hearing within the period provided by the notice of adverse action, as set forth in § 273.13, and its certification period has not expired, the household's participation in the program shall be continued on the basis authorized immediately prior to the notice of adverse action, unless the household specifically waives continuation of benefits."),
  reg("snap-continued-repay", "7 CFR 273.15(k)(1)", "273.15", "7-273.15.txt",
    "If the State agency action is upheld by the hearing decision, a claim against the household shall be established for all overissuances, with one exception."),
  reg("snap-continued-cert-expires", "7 CFR 273.15(k)(2)(i)", "273.15", "7-273.15.txt",
    "The certification period expires."),
  reg("snap-mass-change", "7 CFR 273.12(e)(6)", "273.12", "7-273.12.txt",
    "A household which requests a fair hearing due to a mass change shall be entitled to continued benefits at its previous level only if the household meets three criteria;"),
  reg("snap-decision-60", "7 CFR 273.15(c)(1)", "273.15", "7-273.15.txt",
    "Within 60 days of receipt of a request for a fair hearing, the State agency shall assure that the hearing is conducted, a decision is reached, and the household and local agency are notified of the decision."),
  reg("snap-notice-10-days", "7 CFR 273.13(a)(1)", "273.13", "7-273.13.txt",
    "provided that the period includes at least 10 days from the date the notice is mailed to the date upon which the action becomes effective."),
  reg("snap-weekend", "7 CFR 273.13(a)(1)", "273.13", "7-273.13.txt",
    "if the adverse notice period ends on a weekend or holiday, and a request for a fair hearing and continuation of benefits is received the day after the weekend or holiday, the State agency shall consider the request timely received."),
  reg("snap-free-legal", "7 CFR 273.13(a)(2)", "273.13", "7-273.13.txt",
    "If there is an individual or organization available that provides free legal representation, the notice shall also advise the household of the availability of the service."),
  // SNAP: applications, interviews, verification
  reg("snap-verification-10", "7 CFR 273.2(f)", "273.2", "7-273.2.txt",
    "The State agency must give households at least 10 days to provide required verification."),
  reg("snap-assist", "7 CFR 273.2(f)(5)(i)", "273.2", "7-273.2.txt",
    "The State agency must assist the household in obtaining this verification provided the household is cooperating with the State agency"),
  reg("snap-no-in-person", "7 CFR 273.2(f)(5)(i)", "273.2", "7-273.2.txt",
    "The State agency must not require the household to present verification in person at the SNAP office."),
  reg("snap-missed-interview", "7 CFR 273.2(e)(3)", "273.2", "7-273.2.txt",
    "The State agency must notify each household that misses its interview appointment that it missed the scheduled interview and that the household is responsible for rescheduling a missed interview."),
  reg("snap-second-interview", "7 CFR 273.2(e)(3)", "273.2", "7-273.2.txt",
    "If the household contacts the State agency within the 30 day application processing period, the State agency must schedule a second interview."),
  reg("snap-no-denial-before-30", "7 CFR 273.2(e)(3)", "273.2", "7-273.2.txt",
    "may not deny a household's application prior to the 30th day after application if the household fails to appear for the first scheduled interview."),
  reg("snap-denial-reopen", "7 CFR 273.10(g)(1)(ii)", "273.10", "7-273.10.txt",
    "that the case will be reopened without a new application if action is taken within 30 days of the date the notice of denial was mailed"),
  // SNAP: renewals
  reg("snap-recert-timely", "7 CFR 273.14(c)(2)", "273.14", "7-273.14.txt",
    "Other households reporting required changes in circumstances that submit applications by the 15th day of the last month of the certification period shall be considered to have made a timely application for recertification."),
  reg("snap-late-recert", "7 CFR 273.14(e)(3)", "273.14", "7-273.14.txt",
    "If a household files an application within 30 days after the end of the certification period, the application shall be considered an application for recertification; however, benefits must be prorated in accordance with § 273.10(a)."),
  reg("snap-late-recert-complete", "7 CFR 273.14(e)(2)", "273.14", "7-273.14.txt",
    "the household has 30 days after the end of the certification period to complete the process and have its application be treated as an application for recertification."),
  reg("snap-late-recert-restored", "7 CFR 273.14(e)(3)", "273.14", "7-273.14.txt",
    "the State agency shall provide restored benefits to the household back to the date the household's certification period should have begun had the State agency not erred and the household been able to apply timely."),
  reg("snap-recert-agency-fault", "7 CFR 273.14(e)(1)", "273.14", "7-273.14.txt",
    "the State agency must continue to process the case and provide a full month's allotment for the first month of the new certification period."),
  reg("snap-recert-short", "7 CFR 273.14(c)(1)", "273.14", "7-273.14.txt",
    "Households reporting required changes in circumstances that are certified for one month or certified in the second month of a two-month certification period shall have 15 days from the date the NOE is received to file a timely application for recertification."),
  reg("snap-recert-monthly", "7 CFR 273.14(c)(3)", "273.14", "7-273.14.txt",
    "For monthly reporting households, the filing deadline shall be either the 15th of the last month of the certification period or the normal date for filing a monthly report, at the State agency's option."),
  reg("snap-reopen-verification", "7 CFR 273.10(g)(1)(ii)", "273.10", "7-273.10.txt",
    "reopening the application in cases where verification is lacking only if household provides verification within 30 days of the date of the initial request for verification, the State agency shall include on the notice of denial the date by which the household must provide the missing verification."),
  reg("snap-hearing-current-level", "7 CFR 273.15(g)", "273.15", "7-273.15.txt",
    "In addition, at any time within a certification period a household may request a fair hearing to dispute its current level of benefits."),
  reg("snap-decision-postpone", "7 CFR 273.15(c)(4)", "273.15", "7-273.15.txt",
    "The postponement shall not exceed 30 days and the time limit for action on the decision may be extended for as many days as the hearing is postponed."),
  // SNAP: overpayment claims
  reg("snap-claim-hearing", "7 CFR 273.18(e)(3)(iv)(I)", "273.18", "7-273.18.txt",
    "The household will have 90 days to request a fair hearing."),
  reg("snap-claim-not-delinquent", "7 CFR 273.18(e)(6)(i)", "273.18", "7-273.18.txt",
    "A claim awaiting a fair hearing decision must not be considered delinquent."),
  // Medicaid
  reg("mcd-hearing-90", "42 CFR 431.221(d)", "431.221", "42-431.221.txt",
    "The agency must allow the applicant or beneficiary a reasonable time, not to exceed 90 days from the date that notice of action is mailed, to request a hearings.", 42),
  reg("mcd-notice-10-days", "42 CFR 431.211", "431.211", "42-431.211.txt",
    "The State or local agency must send a notice at least 10 days before the date of action, except as permitted under §§ 431.213 and 431.214.", 42),
  reg("mcd-continued", "42 CFR 431.230(a)", "431.230", "42-431.230.txt",
    "and the beneficiary requests a hearing before the date of action, the agency may not terminate or reduce services until a decision is rendered after the hearing unless—", 42),
  reg("mcd-continued-law-policy", "42 CFR 431.230(a)(1)", "431.230", "42-431.230.txt",
    "It is determined at the hearing that the sole issue is one of Federal or State law or policy; and", 42),
  reg("mcd-continued-law-policy-notice", "42 CFR 431.230(a)(2)", "431.230", "42-431.230.txt",
    "The agency promptly informs the beneficiary in writing that services are to be terminated or reduced pending the hearing decision.", 42),
  reg("mcd-recovery", "42 CFR 431.230(b)", "431.230", "42-431.230.txt",
    "If the agency's action is sustained by the hearing decision, the agency may institute recovery procedures against the applicant or beneficiary to recoup the cost of any services furnished the beneficiary, to the extent they were furnished solely by reason of this section.", 42),
  reg("mcd-reinstate-may", "42 CFR 431.231(a)", "431.231", "42-431.231.txt",
    "The agency may reinstate services if a beneficiary requests a hearing not more than 10 days after the date of action.", 42),
  reg("mcd-reinstate-must", "42 CFR 431.231(c)", "431.231", "42-431.231.txt",
    "The agency must reinstate and continue services until a decision is rendered after a hearing if—", 42),
  reg("mcd-reinstate-no-notice", "42 CFR 431.231(c)(1)", "431.231", "42-431.231.txt",
    "Action is taken without the advance notice required under § 431.211 or § 431.214 of this subpart;", 42),
  reg("mcd-reinstate-receipt", "42 CFR 431.231(c)(2)", "431.231", "42-431.231.txt",
    "The beneficiary requests a hearing within 10 days from the date that the individual receives the notice of action. The date on which the notice is received is considered to be 5 days after the date on the notice, unless the beneficiary shows that he or she did not receive the notice within the 5-day period; and", 42),
  reg("mcd-reinstate-not-law", "42 CFR 431.231(c)(3)", "431.231", "42-431.231.txt",
    "The agency determines that the action resulted from other than the application of Federal or State law or policy.", 42),
  reg("mcd-renewal-30", "42 CFR 435.916(a)(3)(i)(B)", "435.916", "42-435.916.txt",
    "At least 30 days from the date of the renewal form to respond and provide any necessary information", 42),
  reg("mcd-reconsider-90", "42 CFR 435.916(a)(3)(iii)", "435.916", "42-435.916.txt",
    "Reconsider in a timely manner the eligibility of an individual who is terminated for failure to submit the renewal form or necessary information, if the individual subsequently submits the renewal form within 90 days after the date of termination, or a longer period elected by the State, without requiring a new application", 42),
  // Medicaid managed care: a health plan's decision is appealed to the plan first (pinned 2026-12-14).
  { ...reg("mcd-plan-appeal-60", "42 CFR 438.402(c)(2)(ii)", "438.402", "42-438.402.txt",
    "Following receipt of a notification of an adverse benefit determination by an MCO, PIHP, or PAHP, an enrollee has 60 calendar days from the date on the adverse benefit determination notice in which to file a request for an appeal to the managed care plan.", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-appeal-oral", "42 CFR 438.402(c)(3)(ii)", "438.402", "42-438.402.txt",
    "The enrollee may request an appeal either orally or in writing.", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-hearing-after", "42 CFR 438.408(f)(1)", "438.408", "42-438.408.txt",
    "An enrollee may request a State fair hearing only after receiving notice that the MCO, PIHP, or PAHP is upholding the adverse benefit determination.", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-hearing-120", "42 CFR 438.408(f)(2)", "438.408", "42-438.408.txt",
    "The enrollee must have no less than 90 calendar days and no more than 120 calendar days from the date of the MCO's, PIHP's, or PAHP's notice of resolution to request a State fair hearing.", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-continue", "42 CFR 438.420(b)(2)", "438.420", "42-438.420.txt",
    "The appeal involves the termination, suspension, or reduction of previously authorized services;", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-continue-timely", "42 CFR 438.420(a)", "438.420", "42-438.420.txt",
    "Timely files means files for continuation of benefits on or before the later of the following:", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-continue-repay", "42 CFR 438.420(d)", "438.420", "42-438.420.txt",
    "may, consistent with the state's usual policy on recoveries under § 431.230(b) of this chapter and as specified in the MCO's, PIHP's, or PAHP's contract, recover the cost of services furnished to the enrollee while the appeal and state fair hearing was pending", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-continue-timely-appeal", "42 CFR 438.420(b)(1)", "438.420", "42-438.420.txt",
    "The enrollee files the request for an appeal timely in accordance with § 438.402(c)(1)(ii) and (c)(2)(ii);", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-continue-ordered", "42 CFR 438.420(b)(3)", "438.420", "42-438.420.txt",
    "The services were ordered by an authorized provider;", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-continue-authorization", "42 CFR 438.420(b)(4)", "438.420", "42-438.420.txt",
    "The period covered by the original authorization has not expired; and", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-continue-request", "42 CFR 438.420(b)(5)", "438.420", "42-438.420.txt",
    "The enrollee timely files for continuation of benefits.", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-continue-10-days", "42 CFR 438.420(a)(i)", "438.420", "42-438.420.txt",
    "Within 10 calendar days of the MCO, PIHP, or PAHP sending the notice of adverse benefit determination.", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-continue-effective", "42 CFR 438.420(a)(ii)", "438.420", "42-438.420.txt",
    "The intended effective date of the MCO's, PIHP's, or PAHP's proposed adverse benefit determination.", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-hearing-10-days", "42 CFR 438.420(c)(2)", "438.420", "42-438.420.txt",
    "The enrollee fails to request a state fair hearing and continuation of benefits within 10 calendar days after the MCO, PIHP, or PAHP sends the notice of an adverse resolution to the enrollee's appeal under § 438.408(d)(2).", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-deemed", "42 CFR 438.402(c)(1)(i)(A)", "438.402", "42-438.402.txt",
    "In the case of an MCO, PIHP, or PAHP that fails to adhere to the notice and timing requirements in § 438.408, the enrollee is deemed to have exhausted the MCO's, PIHP's, or PAHP's appeals process. The enrollee may initiate a State fair hearing.", 42), retrieved: "2026-12-14" },
  { ...reg("mcd-plan-expedited", "42 CFR 438.410(a)", "438.410", "42-438.410.txt",
    "taking the time for a standard resolution could seriously jeopardize the enrollee's life, physical or mental health, or ability to attain, maintain, or regain maximum function.", 42), retrieved: "2026-12-15" },
  { ...reg("mcd-integrated", "42 CFR 438.400(a)(4)", "438.400", "42-438.400.txt",
    "establish procedures unifying grievances and appeals procedures", 42), retrieved: "2026-12-15" },
  { ...reg("mcd-integrated-applicable", "42 CFR 438.400(c)(2)", "438.400", "42-438.400.txt",
    "Provisions in this part affecting applicable integrated plans, as defined in § 422.561 of this chapter, are applicable no later than January 1, 2021.", 42), retrieved: "2026-12-15" },
  // Medicaid community engagement (work) requirement: CMS guidance, not yet in the pinned eCFR.
  {
    id: "cms-ce-30-days", kind: "guidance", title: "CMS fact sheet, Medicaid community engagement interim final rule (June 1, 2026)",
    url: "https://www.cms.gov/newsroom/fact-sheets/medicaid-community-engagement-requirement-certain-individuals-interim-final-rule-comment-period-cms",
    excerpt: "If a state cannot verify someone meets the requirement, they must provide the individual 30 days to show the state that they meet the requirement or that they are exempt.",
    retrieved: RETRIEVED,
  },
  {
    id: "cms-ce-population", kind: "guidance", title: "CMS fact sheet, Medicaid community engagement interim final rule (June 1, 2026)",
    url: "https://www.cms.gov/newsroom/fact-sheets/medicaid-community-engagement-requirement-certain-individuals-interim-final-rule-comment-period-cms",
    excerpt: 'The work requirement applies to "applicable individuals" or non-pregnant adults between the ages of 19 and 64 who are not entitled to or enrolled in Medicare',
    retrieved: "2026-12-15",
  },
  {
    id: "cms-ce-pregnant", kind: "guidance", title: "CMS fact sheet, Medicaid community engagement interim final rule (June 1, 2026)",
    url: "https://www.cms.gov/newsroom/fact-sheets/medicaid-community-engagement-requirement-certain-individuals-interim-final-rule-comment-period-cms",
    excerpt: "Pregnant or eligible for postpartum coverage in their state.",
    retrieved: "2026-12-15",
  },
  {
    id: "cms-ce-treatment", kind: "guidance", title: "CMS fact sheet, Medicaid community engagement interim final rule (June 1, 2026)",
    url: "https://www.cms.gov/newsroom/fact-sheets/medicaid-community-engagement-requirement-certain-individuals-interim-final-rule-comment-period-cms",
    excerpt: "Participants in a drug or alcohol rehabilitation or treatment program;",
    retrieved: "2026-12-15",
  },
  {
    id: "cms-ce-state-identifies", kind: "guidance", title: "CMS fact sheet, Medicaid community engagement interim final rule (June 1, 2026)",
    url: "https://www.cms.gov/newsroom/fact-sheets/medicaid-community-engagement-requirement-certain-individuals-interim-final-rule-comment-period-cms",
    excerpt: "Identifying who is and is not subject to the work requirement, including who meets an exception;",
    retrieved: "2026-12-15",
  },
  {
    id: "cms-ce-exemptions", kind: "guidance", title: "CMS fact sheet, Medicaid community engagement interim final rule (June 1, 2026)",
    url: "https://www.cms.gov/newsroom/fact-sheets/medicaid-community-engagement-requirement-certain-individuals-interim-final-rule-comment-period-cms",
    excerpt: "Parents, guardians, caretaker relatives, or family caregivers of a dependent child 13 years of age and under, or a disabled individual",
    retrieved: RETRIEVED,
  },
];

const BY_ID = new Map(CITATIONS.map((c) => [c.id, c]));

export function citation(id: string): Citation {
  const c = BY_ID.get(id);
  if (!c) throw new Error(`Unknown citation: ${id}`);
  return c;
}
