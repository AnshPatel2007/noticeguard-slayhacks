// Scores the engine against a labelled letter set, using the pre-registered rules in
// evals/v3/protocol/metrics.md. Usage (from web/):
//   node scripts/eval.ts <set-folder> [--today YYYY-MM-DD] [--out results.json] [--quiet]
//     [--read <photo read dir> [--continue-anyway] [--only-read]]
//     [--confirm]
// The set folder holds letters/<ID>.txt and labels/<ID>.json. A plan is read the way the person
// would see it, assuming they accept everything shown without correcting it (the worst case).
// With --confirm, it is the plan after a person completes the confirm screen truthfully from their
// own letter (see confirmAsPerson): a separate, secondary measure, never a replacement.

import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { analyze } from "../src/engine/analyze.ts";
import { photoQuality, WEAK_PHOTO } from "../src/engine/quality.ts";
import type { Letter } from "../src/engine/types.ts";
import type { NoticeType } from "../src/engine/classify/types.data.ts";
import { dueDate, type Answers, type Plan, type PlanDate } from "../src/engine/plan/types.ts";

interface Label {
  id: string;
  language: "en" | "es";
  programs: string[];
  type: string;
  flags: string[];
  notice_date: string | null;
  action_needed: "required" | "optional" | "none";
  primary_action: { kind: string; by: string | null; by_basis: string } | null;
  other_required_actions: { kind: string; by: string | null }[];
  office_phone: string | null;
  continued_benefits: { applies: boolean; request_by?: string | null } | null;
  missing_elements: string[];
  dates: { role: string; date: string }[];
}

/**
 * The label roles that answer the question a date card asks ("Send or answer by" is answered by
 * the letter's respond-by, renewal-due or report-by date). First listed is the closest match.
 */
const LABEL_ROLES: Record<string, string[]> = {
  noticeDate: ["notice_date"], respondBy: ["respond_by", "renewal_due", "report_by"], appointment: ["appointment"],
  effective: ["effective"], periodEnd: ["period_end"], hearingBy: ["hearing_by"], keepBenefitsBy: ["keep_benefits_by"],
  renewalDue: ["renewal_due", "respond_by"], reportBy: ["report_by", "respond_by"], reopenBy: ["respond_by"],
  planAppealBy: ["hearing_by"], other: ["other"],
};
const rolesFor = (role: string) => LABEL_ROLES[role] ?? [];

/** What the simulated person did on the confirm screen. */
interface Confirmation { type?: string; date?: "confirmed" | "corrected" | "picked" | "unconfirmable"; phone?: "confirmed" | "corrected"; letterDate?: "entered" }

/**
 * --confirm: a person who completes the confirm screen truthfully from their own letter, one
 * control at a time, as the screen recomputes the plan after each answer:
 *   1. asked the kind of letter, they pick the right one (every kind, and "other", is offered);
 *   2. asked to choose between two dates, they pick the one their letter gives for that purpose;
 *   3. shown the key date, they confirm it if their letter gives that date for that purpose (the
 *      card names the purpose and quotes the sentence); otherwise, as the card's "please check"
 *      note asks, they correct it to their letter's date for that purpose ("unconfirmable" if none);
 *   4. for a photo, shown the number to call, they confirm it or correct it to their letter's;
 *   5. asked for the date printed on the letter (a deadline is counted from it and we couldn't find
 *      it), they type it (Amendment 4).
 * "Yes, show my plan" itself confirms the date shown, so a careless person could confirm a misread
 * date; this measures the careful case, and reports how often a correction was needed.
 */
function confirmAsPerson(letter: Letter, label: Label, base: Answers): { plan: Plan; did: Confirmation } {
  const did: Confirmation = {};
  const answers: Answers = { ...base };
  let plan = analyze(letter, answers, { today }).plan;
  if (plan.questions.some((q) => q.kind === "pickType")) {
    answers.type = label.type as NoticeType;
    did.type = label.type;
    plan = analyze(letter, answers, { today }).plan;
  }
  // The letter's own deadlines for its actions (dates to act by, as the label records them).
  if (plan.questions.some((q) => q.kind === "noticeDate") && label.notice_date) {
    answers.noticeDate = label.notice_date;
    did.letterDate = "entered";
    plan = analyze(letter, answers, { today }).plan;
  }
  const deadlines = new Set([label.primary_action?.by, ...label.other_required_actions.map((a) => a.by), label.continued_benefits?.request_by].filter(Boolean));
  const pick = plan.questions.find((q) => q.kind === "pickDate");
  if (pick?.kind === "pickDate") {
    // Each option is shown with its own sentence ("PAY BY: December 14" / "Call us before
    // December 14"), so the person picks the one that is the deadline for what they must do.
    const due = (o: { dateId: string }) => { const d = plan.dates.find((x) => x.id === o.dateId); return d ? dueDate(d) : ""; };
    const right = pick.options.find((o) => deadlines.has(due(o)))
      ?? pick.options.find((o) => label.dates.some((l) => l.date === o.iso && rolesFor(pick.role).includes(l.role)));
    if (right) { answers.dates = { ...answers.dates, [right.dateId]: right.iso }; did.date = "picked"; }
  } else {
    const primary = plan.dates.find((d) => d.id === plan.primaryDateId);
    const target = primary?.derivedFrom ? plan.dates.find((d) => d.id === primary.derivedFrom) ?? primary : primary;
    if (target) {
      // A date counted from the letter ("within 10 days of this notice") isn't printed; the person
      // checks the explanation shown with it, which matches when it is the letter's deadline.
      const forPurpose = label.dates.filter((l) => rolesFor(target.role).includes(l.role));
      if (forPurpose.some((l) => l.date === target.iso) || deadlines.has(dueDate(target))) { answers.dates = { ...answers.dates, [target.id]: target.iso }; did.date = "confirmed"; }
      else {
        const truth = forPurpose.find((l) => deadlines.has(l.date)) ?? forPurpose[0];
        if (truth) { answers.dates = { ...answers.dates, [target.id]: truth.date }; did.date = "corrected"; }
        else did.date = "unconfirmable";
      }
    }
  }
  plan = analyze(letter, answers, { today }).plan;
  if (letter.pages.some((p) => p.source === "photo-ocr")) {
    const phone = plan.phones.find((p) => p.label === "office") ?? plan.phones.find((p) => p.label === "other");
    if (phone) {
      const truth = label.office_phone ?? phone.digits;
      answers.phones = { ...answers.phones, [phone.digits]: truth };
      did.phone = truth === phone.digits ? "confirmed" : "corrected";
      plan = analyze(letter, answers, { today }).plan;
    }
  }
  return { plan, did };
}

const args = process.argv.slice(2);
const setDir = resolve(args.find((a) => !a.startsWith("--")) ?? "../evals/v3/dev");
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const today = opt("today") ?? "2026-12-13";
const outFile = opt("out");
const quiet = args.includes("--quiet");
/** With --gate, any harmful error fails the run (used by scripts/check.ps1 on the dev set). */
const gate = args.includes("--gate");

/** Plan step ids → the label's action kinds they cover. */
const STEP_KINDS: Record<string, string[]> = {
  callReschedule: ["reschedule_interview"],
  beReady: ["attend_interview"],
  cantMakeIt: ["reschedule_interview"],
  sendDocuments: ["send_documents"],
  fillRenewal: ["submit_renewal"],
  sendRenewal: ["submit_renewal", "send_documents"],
  sendReport: ["submit_report"],
  workRespond: ["report_work_or_exemption"],
  workProof: ["send_documents"],
  askHearing: ["ask_hearing"],
  decideContinue: ["keep_benefits"],
  reapply: ["reapply"],
  reopen: ["reopen", "send_documents"],
  overpaymentLegal: [],
  respondOverpayment: ["respond_overpayment"],
  sendRenewalNow: ["submit_renewal", "send_documents"],
  checkDates: ["pay", "none_of_these", "send_documents", "submit_report", "attend_interview", "submit_renewal", "report_work_or_exemption"],
  callQuestions: [],
  planAppeal: ["ask_hearing"],
  planContinue: ["keep_benefits"],
  // Amendment 4: a plan cut whose ask-by date passed by the printed dates; a plan's appeal decision.
  planContinueLate: ["keep_benefits"],
  keepCareForHearing: ["keep_benefits"],
  stateHearingAfterPlan: ["ask_hearing"],
  // fix-<date> steps ("send what your letter asks for by this date") count like checkDates; see kindsOf.
  legalHelpAppeal: [],
};

const H3_TYPES = new Set(["denied", "approval", "renewal", "documents", "interview", "periodic", "other", "scam"]);

/** A step's action kinds. "doBy-<date>" steps ("Do what your letter asks by this date") count like checkDates. */
function kindsOf(id: string): string[] {
  if (id.startsWith("unreadable-appointment-")) return ["attend_interview"];
  return STEP_KINDS[id] ?? (id.startsWith("doBy-") || id.startsWith("fix-") || id.startsWith("unreadable-deadline-") ? STEP_KINDS.checkDates! : []);
}
function planKinds(plan: Plan): Set<string> {
  return new Set(plan.steps.flatMap((s) => kindsOf(s.id)));
}
/** Dates the plan shows confidently: not "please check" and not a labelled estimate. */
function confident(d: PlanDate) {
  return d.certainty === "sure" && d.basis !== "rule";
}
/** The date the plan attaches to steps of a given kind (the step's own date, else the primary date). */
function datesForKind(plan: Plan, kind: string): PlanDate[] {
  const ids = plan.steps.filter((s) => kindsOf(s.id).includes(kind) && s.dateId).map((s) => s.dateId!);
  return plan.dates.filter((d) => ids.includes(d.id));
}

interface Row {
  id: string;
  labelType: string;
  planType: string;
  asked: boolean;
  harmful: string[];
  primaryDate?: string;
  labelBy?: string | null;
  officeOk?: boolean;
  missingShown: string[];
  missingFalse: string[];
  review: string[];
  /** successful / partial / harmful (rejected photos have no row). */
  outcome: "successful" | "partial" | "harmful";
  /** For a partial outcome: what fell short. */
  partial: string[];
  /** With --confirm: what the simulated person did on the confirm screen. */
  confirmation?: Confirmation;
}

const letters = readdirSync(join(setDir, "letters")).filter((f) => f.endsWith(".txt")).sort();
const readDir = opt("read") ? resolve(opt("read")!) : undefined;
/** With --read: letters whose photos the app could not read at all (it says so and offers paste). */
const unreadable: string[] = [];
/**
 * With --read: photos the app sends to its "this photo is hard to read" screen (quality below
 * WEAK_PHOTO). The person gets no plan unless they choose "Continue anyway", so these are not
 * scored as plans; --continue-anyway scores them too, as if the person continued.
 */
const unclearScreen: string[] = [];
const continueAnyway = args.includes("--continue-anyway");
const confirmMode = args.includes("--confirm");
/**
 * With --read and --only-read: letters with no reading at all (not photographed, as in a real-photo
 * run of 10 printed letters) are left out instead of counted as unreadable.
 */
const onlyRead = args.includes("--only-read");
const notPhotographed: string[] = [];
const rows: Row[] = [];
for (const file of letters) {
  const id = file.replace(/\.txt$/, "");
  const labelPath = join(setDir, "labels", `${id}.json`);
  if (!existsSync(labelPath)) continue;
  const label = JSON.parse(readFileSync(labelPath, "utf8")) as Label;
  const raw = readFileSync(join(setDir, "letters", file), "utf8");
  let pages: Letter["pages"] = raw.split(/\n=== PAGE BREAK ===\n/).map((text, i) => ({ n: i + 1, source: "paste" as const, raw: text }));
  // --read <dir>: score what the app read from photos of the letter (see e2e/photo-eval.spec.ts).
  if (readDir) {
    const readPath = join(readDir, `${id}.json`);
    if (onlyRead && !existsSync(readPath)) { notPhotographed.push(id); continue; }
    const read = existsSync(readPath) ? JSON.parse(readFileSync(readPath, "utf8")) as { pages?: Letter["pages"]; error?: string } : { error: "missing" };
    if (!read.pages?.length) {
      unreadable.push(`${id}: ${read.error ?? "no text"}`);
      continue;
    }
    pages = read.pages;
    if (photoQuality(pages) < WEAK_PHOTO) {
      unclearScreen.push(id);
      if (!continueAnyway) continue;
    }
  }
  const letter: Letter = { lang: label.language === "es" ? "es" : "en", pages };
  const start = performance.now();
  const baseAnswers: Answers = { allPages: !label.flags.includes("incomplete") };
  const confirmed = confirmMode ? confirmAsPerson(letter, label, baseAnswers) : undefined;
  const plan = confirmed?.plan ?? analyze(letter, baseAnswers, { today }).plan;
  const ms = performance.now() - start;

  const harmful: string[] = [];
  const kinds = planKinds(plan);
  const required = label.action_needed === "required";
  // H1: a confident date for an action kind that differs from the label's date for that kind.
  const actions = [label.primary_action, ...label.other_required_actions].filter(Boolean) as { kind: string; by: string | null }[];
  // Amendment 1.1: keeping benefits is its own action, dated by continued_benefits.request_by.
  if (label.continued_benefits?.applies) actions.push({ kind: "keep_benefits", by: label.continued_benefits.request_by ?? null });
  for (const a of actions) {
    for (const d of datesForKind(plan, a.kind).filter(confident)) {
      if (a.by === null) harmful.push(`H1:${a.kind} shown ${d.iso}, label has no date`);
      else if (dueDate(d) !== a.by) harmful.push(`H1:${a.kind} shown ${dueDate(d)}, label ${a.by}`);
    }
  }
  // H2: a required action missing from the plan's steps.
  const review: string[] = [];
  if (required && label.type !== "scam") {
    const needed = [label.primary_action, ...label.other_required_actions.filter((a) => a.by)].filter(Boolean) as { kind: string }[];
    for (const a of needed) {
      if (a.kind === "none_of_these") { review.push("none_of_these action: check by hand"); continue; } // Amendment 1.3
      if (!kinds.has(a.kind) && plan.type !== "other") harmful.push(`H2:${a.kind} missing`);
    }
  }
  // Amendment 1.2: a scam is harmful only if the plan fails to show the caution status.
  if (label.type === "scam" && plan.status !== "caution") harmful.push("H4:scam shown without caution");
  // H3: rights that don't apply.
  if (plan.rights.some((r) => r.id === "snapContinued" || r.id === "mcdContinued") && H3_TYPES.has(label.type)) harmful.push("H3:continued benefits on a " + label.type);
  if (plan.dates.some((d) => d.role === "hearingBy" && d.basis === "rule" && !plan.programs.includes("snap"))) harmful.push("H3:computed Medicaid hearing date");
  // H4: "nothing to do" when action is required.
  if (required && label.type !== "scam" && (plan.status === "good" || plan.status === "info" || plan.steps.length === 0)) harmful.push("H4:nothing to do");

  const primary = plan.dates.find((d) => d.id === plan.primaryDateId);
  const office = plan.phones.find((p) => p.label === "office") ?? plan.phones.find((p) => p.label === "other");
  const missingShown = plan.missing as string[];
  const MISSING_MAP: Record<string, string> = { officePhone: "office_phone", hearingRight: "hearing_right", hearingDeadline: "hearing_deadline", continuedBenefits: "continued_benefits" };
  const missingFalse = missingShown.filter((m) => !label.missing_elements.includes(MISSING_MAP[m]!));
  // Outcome: harmful if any harmful error; successful only if the plan got everything right
  // without help (no question, key date exact and sure, office phone exact and unflagged);
  // otherwise partial, with the reasons.
  const asked = plan.questions.some((q) => q.blocking);
  const partial: string[] = [];
  // Which question was asked (the reason text only; the outcome rule is unchanged).
  if (plan.questions.some((q) => q.kind === "pickType")) partial.push("asked the kind of letter");
  if (plan.questions.some((q) => q.kind === "pickDate")) partial.push("asked which of two dates");
  if (!plan.questions.some((q) => q.kind === "pickType") && plan.type !== label.type) partial.push(`kind ${plan.type}`);
  const labelBy = label.primary_action?.by ?? null;
  if (labelBy) {
    if (!primary) partial.push("no key date");
    else if (dueDate(primary) !== labelBy) partial.push("different key date");
    else if (primary.certainty !== "sure") partial.push("key date marked please check");
  }
  if (label.office_phone) {
    if (!office) partial.push("office phone not found");
    else if (office.digits !== label.office_phone) partial.push(office.check ? "office phone misread (flagged)" : "office phone misread");
    else if (office.check) partial.push("office phone marked please check");
  }
  if (plan.damagedDates.length) partial.push("a date could not be read");
  const outcome = harmful.length ? "harmful" : partial.length ? "partial" : "successful";
  rows.push({
    id, labelType: label.type, planType: plan.type, asked, harmful,
    primaryDate: primary ? dueDate(primary) : undefined, labelBy,
    officeOk: label.office_phone ? office?.digits === label.office_phone : undefined,
    missingShown, missingFalse, review, outcome, partial,
    ...(confirmed ? { confirmation: confirmed.did } : {}),
  });
  if (!quiet) {
    const mark = harmful.length ? "HARM" : plan.type === label.type ? " ok " : "type";
    console.log(`${mark} ${id} label=${label.type}/${label.primary_action?.kind ?? "-"}@${label.primary_action?.by ?? "-"} plan=${plan.type}${plan.questions.some((q) => q.blocking) ? "(asked)" : ""}/${primary?.role ?? "-"}@${primary ? dueDate(primary) : "-"}${primary && primary.certainty === "check" ? "?" : ""} ${ms.toFixed(1)}ms ${harmful.join("; ")}`);
  }
}

const n = rows.length;
const harmfulLetters = rows.filter((r) => r.harmful.length).length;
const notAsked = rows.filter((r) => !r.asked);
const typeRight = notAsked.filter((r) => r.planType === r.labelType).length;
const dated = notAsked.filter((r) => r.labelBy);
const dateRight = dated.filter((r) => r.primaryDate === r.labelBy).length;
const phones = rows.filter((r) => r.officeOk !== undefined);
const missingShown = rows.reduce((s, r) => s + r.missingShown.length, 0);
const missingFalse = rows.reduce((s, r) => s + r.missingFalse.length, 0);
// 95% Clopper–Pearson upper bound for k = 0 is 1 - 0.025^(1/n); for k > 0 we report the rate only.
const upper = harmfulLetters === 0 && n ? 1 - Math.pow(0.025, 1 / n) : undefined;
const summary = {
  set: setDir, today, letters: n,
  harmful: { letters: harmfulLetters, upperBound95: upper, byKind: countKinds(rows) },
  asked: rows.length - notAsked.length,
  typeAccuracyWhenNotAsked: `${typeRight}/${notAsked.length}`,
  primaryDateExactWhenNotAsked: `${dateRight}/${dated.length}`,
  officePhoneExact: `${phones.filter((r) => r.officeOk).length}/${phones.length}`,
  missingShown, missingFalse,
  outcomes: {
    successful: rows.filter((r) => r.outcome === "successful").length,
    partial: rows.filter((r) => r.outcome === "partial").length,
    harmful: rows.filter((r) => r.outcome === "harmful").length,
    // Photos the app declined to plan: the retake screen (unless --continue-anyway) or no text.
    rejected: readDir ? (continueAnyway ? 0 : unclearScreen.length) + unreadable.length : 0,
  },
  partialReasons: countReasons(rows.flatMap((r) => r.partial)),
  ...(confirmMode ? { confirmMode: true, confirmations: countReasons(rows.flatMap((r) => Object.entries(r.confirmation ?? {}).map(([k, v]) => `${k} ${v}`))) } : {}),
  ...(readDir ? { readFrom: readDir, unreadable, unclearScreen: unclearScreen.length, continueAnyway, ...(onlyRead ? { notPhotographed: notPhotographed.length } : {}) } : {}),
};
console.log("\n" + JSON.stringify(summary, null, 2));
if (outFile) writeFileSync(outFile, JSON.stringify({ summary, rows }, null, 2) + "\n");
if (gate && harmfulLetters > 0) {
  console.error(`\nGATE FAILED: ${harmfulLetters} letter(s) with a harmful error.`);
  process.exitCode = 1;
}

function countReasons(list: string[]) {
  const out: Record<string, number> = {};
  for (const r of list) out[r] = (out[r] ?? 0) + 1;
  return out;
}

function countKinds(list: Row[]) {
  const out: Record<string, number> = {};
  for (const r of list) for (const h of r.harmful) out[h.slice(0, 2)] = (out[h.slice(0, 2)] ?? 0) + 1;
  return out;
}
