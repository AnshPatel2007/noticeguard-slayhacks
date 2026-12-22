// The single entry point: letter pages in, a plan out. Pure and deterministic: `today` is passed
// in, nothing is stored, nothing leaves this function. Store the Letter and the person's Answers,
// never the Plan; recompute it whenever it is needed.

import type { ISODate, Letter, Program, Span } from "./types.ts";
import { buildView, toSpan, type TextView } from "./text/view.ts";
import { sentences as splitSentences } from "./text/sentences.ts";
import { findDates, type DateHit } from "./dates/find.ts";
import { findDamagedDates } from "./dates/damaged.ts";
import { addDays, isoToDays } from "./dates/civil.ts";
import { holidayOn, isWeekend } from "./dates/holidays.ts";
import { findDays } from "./extract/numbers.ts";
import { findPhones, type PhoneHit } from "./extract/phones.ts";
import { findCaseIds, findPrograms, type ProgramSummary } from "./extract/programs.ts";
import { findDocuments } from "./extract/documents.ts";
import { classify } from "./classify/classify.ts";
import { BOILERPLATE_HEADINGS, CONDITIONAL, type Flag, type NoticeType } from "./classify/types.data.ts";
import { assignRoles, type CheckReason, type DatedFact, type DateRole } from "./roles/roles.ts";
import { OVERPAID, rightsFor } from "./rules/rights.ts";
import { unicodeRegExp } from "./text/regex.ts";
import { photoQuality, WEAK_PHOTO } from "./quality.ts";
import { dueDate, type Action, type Answers, type MessageRef, type MissingElement, type Plan, type PlanDate, type PlanDocument, type PlanPhone, type Question, type Status, type Step } from "./plan/types.ts";
import type { MessageKey } from "../i18n/en.ts";

export interface Analysis {
  plan: Plan;
  views: TextView[];
}

/** The roles that hold the main deadline for each kind of letter, most important first. */
/**
 * Where the main deadline comes from, in tiers: the earliest upcoming date in the first tier that
 * has one wins. Action deadlines come before background dates such as the day a rule starts.
 */
const PRIMARY_TIERS: Record<NoticeType, DateRole[][]> = {
  interview: [["appointment", "respondBy"]],
  documents: [["respondBy", "renewalDue", "reportBy"]],
  renewal: [["renewalDue", "respondBy", "reportBy"], ["periodEnd"]],
  denied: [["reopenBy", "respondBy", "hearingBy"]],
  adverse: [["keepBenefitsBy", "respondBy", "renewalDue"], ["effective"], ["hearingBy"]],
  work: [["respondBy", "reportBy"], ["effective"]],
  approval: [["renewalDue", "periodEnd"]],
  overpayment: [["respondBy", "hearingBy"]],
  periodic: [["reportBy", "respondBy"]],
  other: [["respondBy"], ["effective", "appointment"], ["other"]],
  scam: [],
};

/** Generic program words; a state's own brand name (CalFresh, Medi-Cal…) is shown as written. */
const GENERIC_NAMES = new Set(["SNAP", "Supplemental Nutrition Assistance Program", "food stamps", "food assistance", "food benefits",
  "cupones de alimentos", "beneficios de alimentos", "asistencia alimentaria", "asistencia de nutrición", "Medicaid", "Medical Assistance",
  "CHIP", "health coverage", "cobertura médica", "seguro médico"]);

const ASK = unicodeRegExp(String.raw`\b(you must|you need to|you have to|please (send|call|return|bring|complete|submit|provide|sign|contact|fill|mail|answer|report|turn)|send|return|call|bring|complete|submit|provide|report|sign|contact|turn in|mail|fax|upload|attend|please be available|answer|respond|debe|necesita|env[ií]e|llame|devuelva|traiga|complete|presente|firme|responda)\b`);

/** A date or number under an OCR word read with less confidence than this is marked "please check". */
const LOW_CONFIDENCE = 85;
/** Roles where a date far from today is suspicious (a past birth date or application date is not). */
const PLAUSIBLE_ROLES = new Set<DateRole>(["noticeDate", "respondBy", "appointment", "effective", "periodEnd", "hearingBy", "keepBenefitsBy", "renewalDue", "reportBy", "reopenBy", "planAppealBy"]);
/** "If we do not get…", "unless…": what follows is a consequence or a cutoff. */
const NEGATIVE_CONDITION = unicodeRegExp(String.raw`\b(if (we|you|the office|your [\w ]{1,25}) (do|does|did) ?(n't|not)|if (we|you) (fail to|have not|haven't|never)|unless|si (nosotros |usted )?no|a menos que)\b[^.;]{0,160}$`);
/** A health plan's letter deciding an appeal, whichever way it went. */
const RESOLUTION_LETTER = unicodeRegExp(String.raw`\b(notice of (appeal )?resolution|appeal (decision|resolution)|decision on your appeal|resoluci[oó]n de (su )?apelaci[oó]n)\b`);
/** The plan kept its decision. "If we uphold our decision" (a future possibility) is not one. */
const PLAN_UPHELD = unicodeRegExp(String.raw`\b((we|the plan) (have |has )?upheld|(we|the plan) (are|is) upholding|(we|the plan) (did not|will not) change (our|its) decision|your appeal (was|is|has been) (denied|not approved)|mantuvimos nuestra decisi[oó]n)\b`);
/** The plan changed its decision in the person's favor, fully. */
const PLAN_FAVORABLE = unicodeRegExp(String.raw`\b((we|the plan) (have |has )?(reversed|overturned)|(approved|approve|approving) your (appeal|request)|your appeal (was|is|has been) approved|decided in your favor|cambiamos nuestra decisi[oó]n|aprobamos su apelaci[oó]n)\b`);
const PARTLY = unicodeRegExp(String.raw`\b(in part|partly|partially|part of your|some of your|en parte|parcialmente)\b`);
/** A Medicaid signal a private insurer's letter doesn't have: the state fair hearing. */
const STATE_FAIR_HEARING = unicodeRegExp(String.raw`\b(state fair hearing|audiencia imparcial del estado|audiencia imparcial estatal)\b`);
/**
 * Words around a date the photo destroyed, saying what it was for. Stems, because the same photo
 * damage reaches the words too ("Your interviey is scheduleq for:").
 */
const DAMAGED_APPOINTMENT = unicodeRegExp(String.raw`\b(intervi\w*|schedul\w*|appoint\w*|meeting|entrevist\w*|cita|programad\w*)`);
/** A time right after the date ("…, between 8:00 AM and 12:00 PM") marks an appointment. */
const DAMAGED_TIME_AFTER = /^[^.\n]{0,12}\b(between\s+)?\d{1,2}(:\d{2})?\s*([ap]\.?\s?m\.?)/i;
const DAMAGED_DEADLINE = unicodeRegExp(String.raw`\b(by|before|no later than|due|deadline|antes del?|a m[aá]s tardar|fecha l[ií]mite|vence)\b`);
const DAMAGED_DEADLINE_RIGHT_BEFORE = unicodeRegExp(String.raw`\b(by|before|no later than|on or before|due( on| by)?|antes del?|a m[aá]s tardar el)\s*:?\s*$`);
/**
 * What a step is about, for a generic deadline attached to it: the date's own sentence must say
 * so (see "A generic deadline … must say what it is for" in analyze).
 */
/** A form label naming a deadline, right before the date on its line ("Due Date:", "Return by:"). */
const DEADLINE_LABEL = unicodeRegExp(String.raw`\b(due date|due by|due|return by|respond by|reply by|deadline|send by|submit by|fecha l[ií]mite|vence|fecha de vencimiento)\s*:?\s*$`);
const SEND_TOPIC = unicodeRegExp(String.raw`\b(send|submit|provide|return|mail|fax|upload|bring|proof|papers|documents?|verification|information|forms?|cop(y|ies)|pay stubs|give us|show us|env[ií]e|entregue|documentos|pruebas|comprobantes?|informaci[oó]n|formularios?)\b`);
const INTERVIEW_TOPIC = unicodeRegExp(String.raw`\b(intervi\w*|appointment|reschedul\w*|call|entrevista|cita|llame|ll[aá]menos)\b`);
/** A numbered or bulleted list item starting right after a sentence. */
const LIST_FOLLOWS = /^[:\s]*(\d{1,2}[.)]|[-•*·▪●◦‣]|\(?[a-z][.)])\s/;
/** A sentence that points ahead to a list. */
const POINTS_AHEAD = unicodeRegExp(String.raw`\b(the following|below|lo siguiente|siguientes?|a continuaci[oó]n)\b`);
const STEP_TOPIC: Record<string, RegExp> = {
  sendDocuments: SEND_TOPIC,
  callReschedule: INTERVIEW_TOPIC,
  cantMakeIt: INTERVIEW_TOPIC,
  workRespond: unicodeRegExp(String.raw`\b(work\w*|hours|jobs?|volunteer\w*|community engagement|exempt\w*|exemptions?|report\w*|trabajo|horas|exen\w*|informe)\b`),
  respondOverpayment: unicodeRegExp(String.raw`\b(overpa\w*|over-?issu\w*|repay\w*|pay back|owe|claim|payments?|respond|hearing|sobrepago|reembols\w*|pagar|deuda|responda)\b`),
  sendReport: unicodeRegExp(String.raw`\b(report\w*|informe|reporte)\b`),
  sendRenewal: unicodeRegExp(String.raw`\b(renew\w*|recertif\w*|redetermin\w*|review|forms?|application|renovar|renovaci[oó]n|formulario|solicitud)\b`),
  sendRenewalNow: unicodeRegExp(String.raw`\b(renew\w*|recertif\w*|redetermin\w*|review|forms?|application|renovar|renovaci[oó]n|formulario|solicitud)\b`),
};
/** Steps that are themselves a way to fix the problem the letter describes. */
const FIX_STEPS = new Set(["reopen", "sendDocuments", "sendRenewalNow", "sendRenewal", "sendReport", "callReschedule", "workRespond", "respondOverpayment"]);
/** "If you send / give / return … by": an offer to fix the problem, not a consequence. */
const POSITIVE_OFFER = unicodeRegExp(String.raw`\b(if you (send|give|return|provide|submit|bring|turn in|mail|fax|upload|complete|finish)|si (usted )?(env[ií]a|entrega|devuelve|completa))\b`);
/** Any "if…" earlier in the same clause as the date. */
const CONDITION_IN_CLAUSE = unicodeRegExp(String.raw`\b(if|unless|si|a menos que|en caso de que)\b[^.;:]{0,160}$`);

/** The lowest OCR confidence of the words under a piece of evidence (undefined for typed text). */
function minConfidence(letter: Letter, span: Span | undefined): number | undefined {
  if (!span) return undefined;
  const words = letter.pages.find((p) => p.n === span.page)?.ocr?.words.filter((w) => w.start < span.end && span.start < w.end) ?? [];
  return words.length ? Math.min(...words.map((w) => w.conf)) : undefined;
}

/** The words of a date's sentence that come before the date. */
function clauseBefore(d: PlanDate): string {
  const s = d.sentence;
  const e = d.evidence;
  if (!s || !e || s.page !== e.page || e.start < s.start) return "";
  return s.quote.slice(0, e.start - s.start).replace(/\s+/g, " ");
}

function digitDistance(a: string, b: string): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

/** Deadlines for things the person must do; each upcoming one gets a step. */
const DATED_ACTIONS = new Set<DateRole>(["respondBy", "renewalDue", "reportBy", "reopenBy"]);
/** Further ahead than this, a date is almost always a misread year. */
const FAR_FUTURE_DAYS = 5 * 365;
/**
 * Day counts the SNAP and Medicaid rules use for notice windows: 10 (advance notice, 7 CFR 273.13,
 * 42 CFR 431.211), 30 (renewal forms, 435.916), 60 (plan appeals, 438.402), 90 (SNAP hearings,
 * 273.15(g); Medicaid at most, 431.221(d)) and 120 (state hearing after a plan appeal, 438.408).
 * Any other count read from a photo is marked "please check"; it is never changed.
 */
const STANDARD_WINDOWS = new Set([10, 30, 60, 90, 120]);
/** The words before a date on a photo are "damaged" when under this share were read at this confidence. */
const DAMAGED_CUE_CONF = 80;
const DAMAGED_CUE_SHARE = 0.6;
/** A year at least five years from every reference year that differs from one of them in a single digit. */
function yearSlip(year: number, refs: Set<number>): boolean {
  if ([...refs].some((r) => Math.abs(year - r) < 5)) return false;
  return [...refs].some((r) => [...String(year)].filter((c, i) => c !== String(r)[i]).length === 1);
}
/** A sentence about sending papers. */
const SENDISH = unicodeRegExp(String.raw`\b(send|submit|provide|return|mail|fax|upload|bring|proof|papers|documents?|verification|pay stubs|env[ií]e|entregue|documentos|pruebas|comprobantes?)\b`);
/**
 * A Medicaid health plan's decision about care (managed care): a "notice of adverse benefit
 * determination", an appeal "to your health plan", a plan that denied or is cutting a service, or a
 * denied prior authorization. Deliberately narrow: an enrollment letter ("choose a health plan")
 * must not match.
 */
const MANAGED_CARE = unicodeRegExp(String.raw`\badverse benefit determination\b|\b(appeal|apelaci[oó]n|apelar)\b[^.]{0,80}\b(to|with|a|ante|con)\s+(your|the|su)\s+(health\s+)?plan\b|\b(health plan|your plan|the plan|managed care plan|plan de salud)\b[^.]{0,60}\b(denied|did not approve|has not approved|will not (cover|pay)|won't (cover|pay)|is (reducing|stopping|ending)|neg[oó]|no aprob[oó])|\bprior authori[sz]ation\b[^.]{0,80}\b(denied|not approved|negad|no aprobad)|\bnotice of (appeal )?resolution\b|\b(upheld|upholding)\b[^.]{0,40}\bour decision\b`);

/**
 * In a health plan's letter: a cut to care already approved ("we are reducing your home health aide
 * hours", "your therapy visits will be stopped"), as opposed to a denied new request. It decides the
 * right to keep the care during the plan appeal (42 CFR 438.420), which applies only to such cuts.
 */
const PLAN_CUT = unicodeRegExp(String.raw`\b(we|plan|it)\s+(?:(?:are|is|will|will be|have|has|must)\s+)?(reduc\w*|cut\w*|stop\w*|end\w*|terminat\w*|suspend\w*)\b[^.]{0,60}\b(services?|hours|care|visits|therapy|supplies|equipment|medications?|prescriptions?|nursing|aide)\b|\b(services?|hours|care|visits|therapy|supplies|equipment|medications?|prescriptions?|nursing)\b[^.]{0,40}\b(will be|are being|is being|have been|has been)\s+(reduced|cut|stopped|ended|terminated|suspended)\b|\b(vamos a|va a|el plan|estamos)\s+(reducir|reduciendo|suspender|suspendiendo|terminar|terminando|quitar|quitando)\b`);

const LEGAL_REASONS: [string, RegExp][] = [
  ["managedCare", MANAGED_CARE],
  ["longTermCare", unicodeRegExp(String.raw`\b(nursing (home|facility)|long[- ]term care|home and community[- ]based|cuidado a largo plazo)\b`)],
  ["immigration", unicodeRegExp(String.raw`\b(immigration|citizenship|lawful permanent|qualified (alien|non-?citizen)|immigrant|inmigraci[oó]n|ciudadan[ií]a)\b`)],
  ["disability", unicodeRegExp(String.raw`\b(disability|disabled|SSI|blind(ness)?|discapacidad)\b`)],
];

export function analyze(letter: Letter, answers: Answers = {}, opts: { today: ISODate }): Analysis {
  const today = opts.today;
  const views = letter.pages.map((p) => buildView(p.raw, p.n));
  const sentenceLists = views.map((v) => splitSentences(v));
  const programs = findPrograms(views);

  // Dates: a first pass anchored on today finds the letter's own date, then a second pass uses
  // that date to infer any missing years.
  const firstPass = views.map((v) => findDates(v, { anchor: today, lang: letter.lang }));
  const roleInput = (dates: DateHit[][]) => views.map((view, i) => ({
    view, dates: dates[i]!, days: findDays(view), sentences: sentenceLists[i]!,
  }));
  // Deadlines counted from the letter's date are counted from the date the person typed when the
  // letter's own date can't be found; with neither, their sentences are kept, never guessed.
  const unanchored: { page: number; start: number; end: number }[] = [];
  let facts = assignRoles(roleInput(firstPass), { noticeDate: answers.noticeDate, unanchored });
  const noticeIso = facts.find((f) => f.role === "noticeDate")?.iso ?? answers.noticeDate;
  if (noticeIso) {
    unanchored.length = 0;
    facts = assignRoles(roleInput(views.map((v) => findDates(v, { anchor: noticeIso, lang: letter.lang }))), { noticeDate: answers.noticeDate, unanchored });
  }

  const classification = classify(views, programs.programs);
  // A Medicaid health plan's decision about care is appealed to the plan first (42 CFR 438.402),
  // so it gets its own steps and rights, and never the state's fair-hearing request.
  const allText = views.map((v) => v.text).join("\n\n");
  // Only a Medicaid plan's letter: Medicaid named (or a state program name), or the state fair
  // hearing that private insurance doesn't have. A private insurer's "adverse benefit
  // determination", an employer plan or a pharmacy receipt never gets this guidance.
  const managedCare = MANAGED_CARE.test(allText) && (programs.programs.includes("medicaid") || STATE_FAIR_HEARING.test(allText));
  // A plan that fully reversed itself after an appeal: no appeal guidance at all.
  const planFavorable = managedCare && PLAN_FAVORABLE.test(allText) && !PLAN_UPHELD.test(allText) && !PARTLY.test(allText);
  // A plan's letter is a denial unless it cuts care already approved; the general classifier's
  // "adverse" signals are about benefits or coverage, so a plan cut is recognized here.
  const classifiedType: NoticeType = !managedCare ? classification.type
    : planFavorable ? "approval"
    : PLAN_CUT.test(allText) || classification.type === "adverse" ? "adverse" : "denied";
  const type: NoticeType = answers.type ?? classifiedType;
  // The plan's decision on an appeal that kept its decision (wholly or in part): the state's fair
  // hearing comes next, not another plan appeal (42 CFR 438.408(f), 438.420(c)(2)).
  const planResolution = managedCare && !planFavorable && (PLAN_UPHELD.test(allText) || RESOLUTION_LETTER.test(allText));
  const flags: Flag[] = [...(classifiedType === type ? classification.flags : []), ...(managedCare ? ["managedCare" as const] : []),
    ...(planResolution ? ["planResolution" as const] : []), ...(planFavorable ? ["planFavorable" as const] : [])];
  const confidence = answers.type || managedCare ? "high" : classification.confidence;

  const phones = views.flatMap((v) => findPhones(v).map((p) => ({ ...p, view: v })));
  const caseIds = views.flatMap((v) => findCaseIds(v)).map((c) => ({ label: c.label, value: c.value }));
  const fullText = views.map((v) => v.text).join("\n\n");

  // --- Dates -------------------------------------------------------------------------------
  const viewOf = (page: number) => views.find((v) => v.page === page)!;
  const dates: PlanDate[] = facts.map((f) => toPlanDate(f, viewOf(f.page)));

  // --- Reading from photos ---------------------------------------------------------------------
  // A fact read from a photo is only as good as its weakest word. A date or number under a word
  // read with low confidence, a date implausibly far from today, or a consequence date ("if we
  // don't get it by…") is marked "please check" rather than shown as sure.
  const ocrWords = letter.pages.flatMap((p) => p.ocr?.words ?? []);
  const quality = photoQuality(letter.pages);
  const ocrWeak = letter.pages.some((p) => p.ocr && p.ocr.meanConf < 75) || quality < WEAK_PHOTO;
  // Pages that are hard to read on their own, named so the person can retake just those (only
  // when some, not all, are). The decision that the letter is hard to read is unchanged.
  const photoPages = letter.pages.filter((p) => p.ocr);
  const weakList = photoPages.filter((p) => photoQuality([p]) < WEAK_PHOTO).map((p) => p.n);
  const weakPages = weakList.length && weakList.length < photoPages.length ? weakList : [];
  // PDF pages with no text are probably scanned pictures: their content is missing, never silently.
  const scannedPages = letter.pages.filter((p) => p.source === "pdf-text" && p.raw.replace(/\s/g, "").length < 20).map((p) => p.n);
  const flag = (d: PlanDate, reason: CheckReason) => {
    if (!d.checkReasons.includes(reason)) d.checkReasons.push(reason);
    d.certainty = "check";
  };
  const notice = dates.find((d) => d.role === "noticeDate");
  for (const d of dates) {
    const conf = minConfidence(letter, d.evidence);
    if (conf !== undefined && conf < LOW_CONFIDENCE) flag(d, "lowConfidence");
  }
  // A photo too hard to read (the person chose "Continue anyway"): no date from it is sure until
  // the person checks it against the letter.
  if (ocrWeak) for (const d of dates) flag(d, "weakPhoto");
  for (const d of dates) {
    // A window counted from a date that was hard to read is just as uncertain.
    if (d.basis === "relative" && notice?.checkReasons.includes("lowConfidence") && d.math?.from === notice.iso) flag(d, "lowConfidence");
    const due = dueDate(d);
    if (PLAUSIBLE_ROLES.has(d.role) && Math.abs(isoToDays(due) - isoToDays(today)) > 400) flag(d, "unusualDate");
    if (DATED_ACTIONS.has(d.role) && notice && isoToDays(due) < isoToDays(notice.iso)) flag(d, "unusualDate");
  }
  // Implausible years, whatever the date is for. More than five years ahead is almost always a
  // misread year ("2036" for "2026"). On a photo, a year five or more years from the letter's own
  // that differs from it in one digit ("2016" or "2036" in a 2026 letter) is most likely a misread
  // digit. A flag only: the date is never corrected, replaced or dropped, and a real far date
  // (a ten-year disqualification) still shows, marked "please check".
  const refYears = new Set([Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1]);
  if (notice && notice.certainty === "sure") refYears.add(Number(notice.iso.slice(0, 4)));
  for (const d of dates) {
    if (isoToDays(dueDate(d)) - isoToDays(today) > FAR_FUTURE_DAYS) flag(d, "unusualDate");
    const page = d.evidence ? letter.pages.find((p) => p.n === d.evidence!.page) : undefined;
    if (!page?.ocr) continue;
    if (d.basis === "stated" && yearSlip(Number(d.iso.slice(0, 4)), refYears)) flag(d, "unusualDate");
    // A deadline counted from a number of days the photo read ("within 90 days" read as "within
    // 50 days", with high confidence) is only as good as that number. Unless it is one of the
    // standard windows in the rules, it is marked "please check".
    if (d.basis === "relative" && d.math && !STANDARD_WINDOWS.has(d.math.days)) flag(d, "unusualWindow");
    // A date whose words leading up to it were mostly read with low confidence ("1 yow ask for
    // fie easing by 12/17/2026") can't be trusted to be what its role says.
    if (PLAUSIBLE_ROLES.has(d.role) && d.evidence) {
      const from = d.sentence && d.sentence.page === d.evidence.page ? d.sentence.start : d.evidence.start - 200;
      const lead = page.ocr.words.filter((w) => w.start >= from && w.end <= d.evidence!.start).slice(-10);
      if (lead.length >= 3 && lead.filter((w) => w.conf >= DAMAGED_CUE_CONF).length / lead.length < DAMAGED_CUE_SHARE) flag(d, "unclearPurpose");
    }
  }
  // "IF WE DO NOT GET YOUR REPORT BY 01/11/2027, YOUR BENEFITS WILL STOP" names a cutoff, not the
  // day to act by. Unless the letter also gives that same day as a plain deadline, say so.
  for (const d of dates) {
    if (!DATED_ACTIONS.has(d.role) || !NEGATIVE_CONDITION.test(clauseBefore(d))) continue;
    const plain = dates.some((e) => e !== d && DATED_ACTIONS.has(e.role) && !NEGATIVE_CONDITION.test(clauseBefore(e)) && dueDate(e) === dueDate(d));
    if (!plain) flag(d, "cutoff");
  }
  // The person's answers are the dates as printed in their letter. A correction keeps the
  // letter's wording: "before March 9" still means act by the day before.
  const resolvedConflicts: PlanDate[] = [];
  const printedIso = new Map(dates.map((d) => [d.id, d.iso]));
  for (const d of dates) {
    const fixed = answers.dates?.[d.id];
    if (!fixed) continue;
    if (d.checkReasons.includes("conflict")) resolvedConflicts.push(d);
    if (fixed !== d.iso) {
      d.basis = "person";
      if (d.actBy) d.actBy = addDays(fixed, -1);
      d.iso = fixed;
    }
    d.certainty = "sure";
    d.checkReasons = [];
    d.confirmed = true;
  }
  // The same date printed twice for the same purpose (in the text and again on a reply slip):
  // checking one checks both, so a date the person just confirmed never reappears as "please check".
  // Only a true twin: "call us before December 14" (act by the 13th) is not "pay by December 14".
  for (const d of dates) {
    if (d.confirmed) continue;
    const twin = dates.find((e) => e.confirmed && e.role === d.role && printedIso.get(e.id) === d.iso && Boolean(e.actBy) === Boolean(d.actBy));
    if (!twin) continue;
    if (twin.iso !== d.iso) {
      d.basis = "person";
      if (d.actBy) d.actBy = addDays(twin.iso, -1);
      d.iso = twin.iso;
    }
    d.certainty = "sure";
    d.checkReasons = [];
    d.confirmed = true;
  }
  // When the letter gave two dates for one thing and the person said which is right, the other
  // one is no longer a deadline (it stays listed, marked as not chosen).
  for (const d of dates) {
    if (!d.confirmed && d.checkReasons.includes("conflict") && resolvedConflicts.some((c) => sameDeadline(c, d))) d.superseded = true;
  }

  const primaryProgram: Program | null = programs.programs[0] ?? null;
  const noticeDate = dates.find((d) => d.role === "noticeDate");
  // SNAP only: when a denial or reduction gives no hearing deadline, show the federal 90-day
  // window as a labelled estimate. Medicaid windows are set by each state and never computed.
  if ((type === "denied" || type === "adverse") && programs.programs.includes("snap") && noticeDate
    && !dates.some((d) => d.role === "hearingBy")) {
    dates.push({
      id: "hearingBy@rule", role: "hearingBy", iso: addDays(noticeDate.iso, 90), label: { key: "date.hearingBy" },
      certainty: "sure", checkReasons: [], basis: "rule",
      math: { days: 90, unit: "calendar", from: noticeDate.iso, rule: true },
      derivedFrom: noticeDate.id,
    });
  }
  // A reduction or closure that gives only its change date: benefits continue during an appeal
  // only if the person asks before that date, so the last day to ask is the day before. When the
  // letter itself says "before the effective date" this is the letter's rule; otherwise it is a
  // labelled estimate. Not for a SNAP case closing at the end of its benefit period (no
  // continuation applies there).
  const renewalClosure = type === "adverse" && flags.includes("procedural") && /\b(recertif|renew|redetermin|review form|renovaci|renovar)/i.test(fullText);
  if (type === "adverse" && !managedCare && !dates.some((d) => d.role === "keepBenefitsBy") && !(renewalClosure && primaryProgram === "snap")) {
    const effective = dates.filter((d) => d.role === "effective" && !d.superseded).sort((a, b) => a.iso.localeCompare(b.iso))[0];
    if (effective && isoToDays(effective.iso) > isoToDays(today)) {
      const stated = /\bbefore (the )?(effective date|date of (the )?action|change date|date (your|the) (benefits|coverage) (change|end|stop)s?)|\bantes de la fecha (de vigencia|efectiva|del cambio)/i.test(fullText);
      dates.push({
        id: `keepBenefitsBy@before:${effective.id}`, role: "keepBenefitsBy", iso: effective.iso, actBy: addDays(effective.iso, -1),
        label: { key: "date.keepBenefitsBy" }, certainty: effective.certainty, checkReasons: [...effective.checkReasons],
        basis: stated ? "relative" : "rule", evidence: effective.evidence, sentence: effective.sentence, program: effective.program,
        derivedFrom: effective.id, confirmed: effective.confirmed,
      });
    }
  }
  for (const d of dates) d.closed = closedOn(d);

  // A missed interview is about the "complete it by" date, not the past appointment.
  // After a missed interview, the date to act by is the date to call and set up a new one.
  if (type === "interview" && flags.includes("missed")) {
    for (const d of dates) if (d.role === "respondBy") d.label = { key: "date.rescheduleBy" };
  }
  // In a health plan's letter, a date to "appeal" is the plan appeal, unless it names the state's
  // fair hearing, or the letter is the plan's decision on an appeal (then the hearing is the state's).
  if (managedCare && !planResolution) {
    for (const d of dates) {
      if (d.role === "hearingBy" && d.basis !== "rule" && !/\bstate\b[^.]{0,40}\bhearing|\bhearing\b[^.]{0,40}\bstate\b/i.test(d.sentence?.quote ?? "")) {
        d.role = "planAppealBy";
        d.label = { key: "date.planAppealBy" };
      }
    }
  }
  // A plan cutting care: the letter's last day to ask to keep the care during the appeal comes first
  // when it is the earliest (42 CFR 438.420). It is only ever the letter's own date, never computed.
  const tiers: DateRole[][] = planResolution ? [["keepBenefitsBy", "hearingBy"], ["effective"]]
    : managedCare ? [[...(type === "adverse" ? ["keepBenefitsBy" as const] : []), "planAppealBy", "respondBy"], ["effective"], ["hearingBy"]]
    : type === "interview" && flags.includes("missed") ? [["respondBy", "reopenBy"], ["appointment"]]
    : type === "approval" && flags.includes("mixed") ? [["hearingBy"], ...PRIMARY_TIERS.approval]
      // A closure over paperwork: on the same day, sending what they asked for comes before the
      // keep-benefits decision (the earliest date still wins).
      : type === "adverse" && flags.includes("procedural") ? [["respondBy", "renewalDue", "keepBenefitsBy"], ["effective"], ["hearingBy"]]
      : PRIMARY_TIERS[type];
  // "If you cannot attend, call us by Dec 30": for a scheduled interview, a conditional deadline
  // is the backup plan, not the first thing to do. It stays on the "can't make it" step.
  const isConditional = (d: PlanDate) => Boolean(d.sentence && CONDITIONAL.test(d.sentence.quote.replace(/\s+/g, " "))) || CONDITION_IN_CLAUSE.test(clauseBefore(d));
  const upcomingAppointment = dates.some((d) => d.role === "appointment" && isoToDays(d.iso) >= isoToDays(today));
  const primaryPool = type === "interview" && !flags.includes("missed") && upcomingAppointment
    ? dates.filter((d) => !(d.role === "respondBy" && isConditional(d))) : dates;
  const primary = pickPrimary(primaryPool, tiers, today);
  if (primary) primary.primary = true;
  const daysToPrimary = primary ? isoToDays(dueDate(primary)) - isoToDays(today) : undefined;

  // --- Status ------------------------------------------------------------------------------
  let status: Status;
  if (type === "scam") status = "caution";
  else if (type === "approval") status = "good";
  else if (type === "other") status = primary && daysToPrimary! >= 0 && primary.role !== "other" ? (daysToPrimary! <= 3 ? "urgent" : "action") : "info";
  else if (daysToPrimary !== undefined && daysToPrimary <= 3) status = "urgent";
  else status = "action";
  // Dates a photo damaged beyond repair ("January al 2027") are never lost silently.
  const damagedFound = views.flatMap((view, i) => letter.pages[i]?.source === "photo-ocr"
    ? findDamagedDates(view, (firstPass[i] ?? []).map((h) => ({ start: h.start, end: h.end }))).map((d) => ({ view, d }))
    : []);
  const damagedDates: Span[] = damagedFound.map(({ view, d }) => toSpan(view, d.start, d.end));
  // What each damaged date was for, from its own words, so its action is never lost with it:
  // "Your interview is scheduled for: Thursday, January al 2027" is an appointment; a deadline
  // word right before the date ("call to reschedule by …") makes it a deadline, as for readable dates.
  const damagedKinds = damagedFound.map(({ view, d }) => {
    const around = view.text.slice(Math.max(0, d.start - 120), d.start);
    if (DAMAGED_DEADLINE_RIGHT_BEFORE.test(around)) return "deadline" as const;
    if (DAMAGED_APPOINTMENT.test(around) || DAMAGED_TIME_AFTER.test(view.text.slice(d.end, d.end + 40))) return "appointment" as const;
    return DAMAGED_DEADLINE.test(around) ? "deadline" as const : null;
  });
  // A photo too unclear to trust, or with a date we couldn't read, never says "nothing to do".
  if ((ocrWeak || damagedDates.length || scannedPages.length) && (status === "good" || status === "info")) status = "action";

  // --- Phones and documents ----------------------------------------------------------------
  // The person's check of a number read from a photo ("Fix this number" on the confirm screen),
  // keyed by the digits we read. Applied to the readings themselves, so every call button uses it.
  const confirmedPhones = new Set<string>();
  for (const p of phones) {
    let digits = p.digits;
    for (let i = 0; i < 3 && answers.phones?.[digits] && /^\d{10}$/.test(answers.phones[digits]!); i++) {
      const next = answers.phones[digits]!;
      confirmedPhones.add(next);
      if (next === digits) break;
      digits = next;
    }
    if (digits !== p.digits) {
      p.digits = digits;
      p.display = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}${p.ext ? ` ext. ${p.ext}` : ""}`;
    }
  }
  const planPhones: PlanPhone[] = phones.map((p) => {
    const evidence = toSpan(p.view, p.start, p.end);
    const conf = minConfidence(letter, evidence);
    if (confirmedPhones.has(p.digits)) return { digits: p.digits, display: p.display, ext: p.ext, label: p.label, evidence, confirmed: true };
    return { digits: p.digits, display: p.display, ext: p.ext, label: p.label, evidence, ...(conf !== undefined && conf < LOW_CONFIDENCE ? { check: true } : {}) };
  });
  // A letter often repeats its office number. If two readings of one label differ in exactly one
  // digit (the usual OCR slip), at least one is a misreading: mark them all, so nobody calls a wrong number with confidence.
  if (ocrWords.length) {
    for (const p of planPhones) {
      if (p.confirmed) continue;
      if (p.digits.length === 10 && planPhones.some((q) => q !== p && q.label === p.label && q.digits.length === 10 && q.digits !== p.digits && digitDistance(p.digits, q.digits) === 1)) p.check = true;
    }
  }
  const officePhone = phones.find((p) => p.label === "office") ?? phones.find((p) => p.label === "other");
  const hearingPhone = phones.find((p) => p.label === "hearings") ?? officePhone;
  const documents: PlanDocument[] = views.flatMap((v) => findDocuments(v).map((d) => ({ text: d.text, mark: d.mark, evidence: toSpan(v, d.start, d.end) })));

  // --- Steps -------------------------------------------------------------------------------
  const call = (p?: PhoneHit & { view: TextView }): Action[] => (p ? [{ kind: "call", digits: p.digits, display: p.display, ext: p.ext }] : []);
  const cal = (d?: PlanDate): Action[] => (d ? [{ kind: "calendar", dateId: d.id }] : []);
  const role = (r: DateRole) => dates.filter((d) => d.role === r && !d.superseded).sort((a, b) => dueDate(a).localeCompare(dueDate(b)))[0];
  /** The earliest date among several roles: a step never shows a later date than the real one. */
  const earliest = (...roles: DateRole[]) => dates.filter((d) => roles.includes(d.role) && !d.superseded).sort((a, b) => dueDate(a).localeCompare(dueDate(b)))[0];
  const step = (id: string, key: MessageKey, actions: Action[] = [], dateId?: string): Step => ({ id, text: { key }, actions, dateId });
  const missed = flags.includes("missed");
  const procedural = flags.includes("procedural");

  const stepsFor = (kind: NoticeType): Step[] => {
  const steps: Step[] = [];
  switch (kind) {
    case "interview":
      if (missed) {
        steps.push(step("callReschedule", "step.callReschedule", [...call(officePhone), ...cal(role("respondBy"))], role("respondBy")?.id));
        steps.push(step("prepareInterview", "step.prepareInterview", documents.length ? [{ kind: "checklist" }] : []));
      } else {
        steps.push(step("beReady", "step.beReady", cal(role("appointment")), role("appointment")?.id));
        {
          const resched = dates.filter((d) => d.role === "respondBy" && !d.superseded && isConditional(d)).sort((a, b) => dueDate(a).localeCompare(dueDate(b)))[0];
          steps.push(step("cantMakeIt", "step.cantMakeIt", [...call(officePhone), ...cal(resched)], resched?.id));
        }
        steps.push(step("prepareInterview", "step.prepareInterview", documents.length ? [{ kind: "checklist" }] : []));
      }
      steps.push(step("writeDown", "step.writeDown"));
      break;
    case "documents":
      steps.push(step("sendDocuments", "step.sendDocuments", [...(documents.length ? [{ kind: "checklist" } as Action] : []), ...cal(role("respondBy"))], role("respondBy")?.id));
      steps.push(step("sendHow", "step.sendHow"));
      steps.push(step("callQuestions", "step.callQuestions", call(officePhone)));
      steps.push(step("writeDown", "step.writeDown"));
      break;
    case "renewal": {
      const due = earliest("renewalDue", "respondBy", "reportBy");
      steps.push(step("fillRenewal", "step.fillRenewal"));
      steps.push(step("sendRenewal", "step.sendRenewal", [...(documents.length ? [{ kind: "checklist" } as Action] : []), ...cal(due)], due?.id));
      steps.push(step("callQuestions", "step.callQuestions", call(officePhone)));
      break;
    }
    case "denied":
      if (role("reopenBy") || /\b(reopen|reactivat|reabr)/i.test(fullText)) steps.push(step("reopen", "step.reopen", cal(role("reopenBy")), role("reopenBy")?.id));
      // On a photo, a sentence the photo lost looks the same as one the letter never had. A denial
      // for missing paperwork often says how to fix it without applying again, so the plan says the
      // letter may let them reopen, to look for how and by when, or to ask. No date, no promise.
      else if (procedural && photoPages.length) steps.push(step("reopen", "step.reopenMaybe", call(officePhone)));
      steps.push(step("reapply", "step.reapply", call(officePhone)));
      steps.push(step("askHearing", "step.askHearing", [{ kind: "hearing" }, ...call(hearingPhone), ...cal(role("hearingBy"))], role("hearingBy")?.id));
      break;
    case "adverse": {
      // Closed because a renewal wasn't finished: sending the renewal now is usually the fastest fix.
      if (procedural && /\b(recertif|renew|redetermin|review form|renovaci|renovar)/i.test(fullText)) {
        const late = earliest("renewalDue", "respondBy");
        steps.push(step("sendRenewalNow", "step.sendRenewalNow", cal(late), late?.id));
      }
      const decideBy = role("keepBenefitsBy");
      if (decideBy && isoToDays(today) <= isoToDays(dueDate(decideBy))) steps.push(step("decideContinue", "step.decideContinue", cal(decideBy), decideBy.id));
      steps.push(step("askHearing", "step.askHearing", [{ kind: "hearing" }, ...call(hearingPhone), ...cal(role("hearingBy"))], role("hearingBy")?.id));
      steps.push(step("callQuestions", "step.callQuestions", call(officePhone)));
      steps.push(step("writeDown", "step.writeDown"));
      break;
    }
    case "work":
      steps.push(step("workRespond", "step.workRespond", [...call(officePhone), ...cal(earliest("respondBy", "reportBy"))], earliest("respondBy", "reportBy")?.id));
      steps.push(step("workProof", "step.workProof", documents.length ? [{ kind: "checklist" }] : []));
      steps.push(step("callQuestions", "step.callQuestions", call(officePhone)));
      break;
    case "approval":
      if (flags.includes("mixed")) steps.push(step("askHearing", "step.askHearing", [{ kind: "hearing" }, ...call(hearingPhone), ...cal(role("hearingBy"))], role("hearingBy")?.id));
      steps.push(step("approvalRenew", "step.approvalRenew", cal(earliest("renewalDue", "periodEnd")), earliest("renewalDue", "periodEnd")?.id));
      steps.push(step("approvalReport", "step.approvalReport", call(officePhone)));
      break;
    case "overpayment":
      // A fraud (intentional program violation) letter is not a bill: legal help comes first, and
      // its disqualification hearing is not the fair hearing our request letter is written for.
      if (flags.includes("ipv")) {
        steps.push(step("overpaymentLegal", "step.overpaymentLegal", [{ kind: "legalHelp" }]));
        if (OVERPAID.test(fullText)) steps.push(step("respondOverpayment", "step.respondOverpayment", cal(role("respondBy")), role("respondBy")?.id));
        steps.push(step("callQuestions", "step.callQuestions", call(officePhone)));
        steps.push(step("writeDown", "step.writeDown"));
        break;
      }
      steps.push(step("respondOverpayment", "step.respondOverpayment", cal(role("respondBy")), role("respondBy")?.id));
      steps.push(step("overpaymentLegal", "step.overpaymentLegal", [{ kind: "legalHelp" }]));
      steps.push(step("askHearing", "step.askHearing", [{ kind: "hearing" }, ...call(hearingPhone), ...cal(role("hearingBy"))], role("hearingBy")?.id));
      steps.push(step("callQuestions", "step.callQuestions", call(officePhone)));
      break;
    case "periodic":
      steps.push(step("sendReport", "step.sendReport", cal(earliest("reportBy", "respondBy")), earliest("reportBy", "respondBy")?.id));
      steps.push(step("callQuestions", "step.callQuestions", call(officePhone)));
      break;
    case "scam":
      steps.push(step("scamDont", "step.scamDont"));
      steps.push(step("scamCall", "step.scamCall"));
      break;
    case "other":
      if (dates.some((d) => d.role !== "noticeDate")) steps.push(step("checkDates", "step.checkDates", cal(primary)));
      if (officePhone) steps.push(step("callQuestions", "step.callQuestions", call(officePhone)));
      break;
  }
  return steps;
  };

  const keepCareBy = managedCare && (type === "adverse" || planResolution) ? role("keepBenefitsBy") : undefined;
  const keepCareOpen = keepCareBy && isoToDays(today) <= isoToDays(dueDate(keepCareBy));
  const hearingsPhone = phones.find((p) => p.label === "hearings");
  const steps = planFavorable ? [
    // The plan reversed itself: nothing to appeal. Keep the letter; call with questions.
    step("callQuestions", "step.callQuestions", call(officePhone)),
    step("writeDown", "step.writeDown"),
  ] : planResolution ? [
    // The plan kept its decision after an appeal: the state's fair hearing comes next. Keeping a
    // service during that hearing has its own, much shorter deadline (42 CFR 438.420(c)(2)).
    keepCareOpen
      ? step("keepCareForHearing", "step.keepCareForHearing", [...call(hearingsPhone ?? officePhone), ...cal(keepCareBy)], keepCareBy!.id)
      : step("keepCareForHearing", "step.keepCareForHearing", call(hearingsPhone ?? officePhone)),
    step("stateHearingAfterPlan", "step.stateHearingAfterPlan", [...call(hearingsPhone), ...cal(role("hearingBy"))], role("hearingBy")?.id),
    step("legalHelpAppeal", "step.legalHelpAppeal", [{ kind: "legalHelp" }]),
    step("writeDown", "step.writeDown"),
  ] : managedCare ? [
    // Neutral, like the state-closure decision: the right card explains the conditions and cost.
    // If the letter's date to ask has passed, it may still be open (it depends on when the plan
    // sent the letter), so the person is told to call now rather than shown nothing.
    ...(keepCareBy
      ? [keepCareOpen
        ? step("planContinue", "step.planContinue", [...call(officePhone), ...cal(keepCareBy)], keepCareBy.id)
        : step("planContinueLate", "step.planContinueLate", call(officePhone))]
      : []),
    step("planAppeal", "step.planAppeal", [...call(officePhone), ...cal(role("planAppealBy"))], role("planAppealBy")?.id),
    step("legalHelpAppeal", "step.legalHelpAppeal", [{ kind: "legalHelp" }]),
    step("writeDown", "step.writeDown"),
  ] : stepsFor(type);
  // A photo too unclear to trust, or with a date we couldn't read: the first step is a better photo.
  const needsRetake = ocrWeak || damagedDates.length > 0;
  // When the letter could be one of two kinds, include the other kind's steps too, so a required
  // action is never left out while the person hasn't told us which it is.
  const runnerUp = classification.ranked.find((r) => r.type !== type && r.type !== "scam" && r.type !== "other" && r.score > 0)?.type;
  // After the person says what kind of letter it is, the other kind the letter clearly also talks
  // about keeps its steps: a renewal that also sets an interview still needs "be ready for the
  // interview", even if the interview's date couldn't be read.
  const alsoAbout = answers.type
    ? [classification.type, ...classification.alsoMentions].find((t) => t !== type && t !== "other" && t !== "scam")
    : classification.alsoMentions[0] ?? (confidence !== "high" ? runnerUp : undefined);
  const secondType = !managedCare && type !== "scam" && type !== "other" ? alsoAbout : undefined;
  if (secondType) for (const extra of stepsFor(secondType)) if (!steps.some((x) => x.id === extra.id)) steps.push(extra);

  // Any letter that sets an interview (a renewal, a request for papers) also gets that step.
  const appointment = role("appointment");
  if (appointment && type !== "interview" && type !== "scam" && isoToDays(appointment.iso) >= isoToDays(today) && !steps.some((x) => x.id === "beReady")) {
    steps.splice(Math.min(1, steps.length), 0, step("beReady", "step.beReady", cal(appointment), appointment.id));
  }

  // Every upcoming deadline in the letter gets a step, so a required action is never only a date
  // in a list (for example "send proof by Jan 4" in a letter that also sets an interview).
  if (type !== "scam") {
    const datedDays = new Set(steps.flatMap((s) => { const d = dates.find((x) => x.id === s.dateId); return d ? [dueDate(d)] : []; }));
    const extra: Step[] = [];
    const fixes: Step[] = [];
    for (const d of [...dates].sort((a, b) => dueDate(a).localeCompare(dueDate(b)))) {
      if (!DATED_ACTIONS.has(d.role) || d.superseded || isoToDays(dueDate(d)) < isoToDays(today)) continue;
      // Never a later date for something that already has a step: "IF WE DO NOT GET YOUR REPORT
      // BY 01/11, YOUR BENEFITS WILL STOP" is a final cutoff, and showing it as a step's date
      // could make someone think they have until then. Conditional sentences are consequences
      // or options, not the deadline itself, with one exception: an offer to fix the problem
      // ("If you send the proof by Dec 31, we will look at your case again"), often the fastest fix.
      const clause = clauseBefore(d);
      const offer = isConditional(d) && POSITIVE_OFFER.test(clause) && !NEGATIVE_CONDITION.test(clause);
      if (isConditional(d) && !offer) continue;
      // A step already dated that day usually covers it. An offer to fix is a different action,
      // unless that day's step is already a way to fix it (reopen, send the papers…).
      const fixedThatDay = [...steps, ...fixes].some((s) => (FIX_STEPS.has(s.id) || s.id.startsWith("fix-")) && s.dateId && dueDate(dates.find((x) => x.id === s.dateId)!) === dueDate(d));
      if (datedDays.has(dueDate(d)) && !(offer && !fixedThatDay)) continue;
      if (offer && fixedThatDay) continue;
      if (steps.some((s) => { const x = dates.find((y) => y.id === s.dateId); return x && x.role === d.role && dueDate(x) < dueDate(d); })) continue;
      datedDays.add(dueDate(d));
      if (offer) {
        fixes.push(step(`fix-${d.id}`, "step.sendToFix", [...(documents.length ? [{ kind: "checklist" } as Action] : []), ...cal(d)], d.id));
        continue;
      }
      const send = Boolean(d.sentence && SENDISH.test(d.sentence.quote)) && ![...steps, ...extra].some((s) => s.id === "sendDocuments");
      extra.push(send
        ? step("sendDocuments", "step.sendDocuments", [...(documents.length ? [{ kind: "checklist" } as Action] : []), ...cal(d)], d.id)
        : step(`doBy-${d.id}`, "step.doBy", cal(d), d.id));
    }
    const tail = steps.findIndex((s) => s.id === "callQuestions" || s.id === "writeDown");
    steps.splice(tail < 0 ? steps.length : tail, 0, ...extra);
    // For a denial or a closure, the way to fix it comes first.
    if (type === "denied" || type === "adverse") steps.unshift(...fixes);
    else {
      const at = steps.findIndex((s) => s.id === "callQuestions" || s.id === "writeDown");
      steps.splice(at < 0 ? steps.length : at, 0, ...fixes);
    }
  }
  // A date the photo destroyed still gets its action, without a date we can't know.
  steps.unshift(...damagedKinds.flatMap((k, n) => k
    ? [step(`unreadable-${k}-${n + 1}`, k === "appointment" ? "step.unreadableAppointment" : "step.unreadableDeadline")] : []));
  if (needsRetake) steps.unshift(step("retake", "step.retake", [{ kind: "retake" }]));

  // A generic deadline ("…by April 14") used for a specific step must say what it is for. If the
  // date's own sentence never mentions the step's subject (the words were lost in a photo, or the
  // sentence is about something else), the date is marked "please check" rather than trusted as
  // that step's deadline. Dates with a specific role, or that the person confirmed, are untouched.
  // A deadline label right before the date ("Due Date: 02/15/2027") says it is the deadline, and a
  // sentence that introduces a list says what for in the list that follows, which is read too: it
  // ends in a colon ("You must do one of the following by March 8, 2027:"), or, when OCR lost the
  // colon, it has no closing full stop and a numbered or bulleted list or "the following" follows.
  // A sentence that ends in a full stop never borrows words from what comes after it.
  for (const s of steps) {
    const topic = STEP_TOPIC[s.id];
    const d = topic && s.dateId ? dates.find((x) => x.id === s.dateId) : undefined;
    if (!d || d.role !== "respondBy" || d.confirmed || !d.evidence) continue;
    const raw = letter.pages.find((p) => p.n === d.evidence!.page)?.raw ?? "";
    if (DEADLINE_LABEL.test(raw.slice(raw.lastIndexOf("\n", d.evidence.start - 1) + 1, d.evidence.start))) continue;
    let context = d.sentence?.quote ?? d.evidence.quote;
    const q = d.sentence?.quote ?? "";
    const introducesList = /:\s*$/.test(q) || (!/[.!?]["')\]]*\s*$/.test(q)
      && (LIST_FOLLOWS.test(raw.slice(d.sentence?.end ?? 0, (d.sentence?.end ?? 0) + 40)) || POINTS_AHEAD.test(q)));
    if (d.sentence && introducesList) context += " " + raw.slice(d.sentence.end, d.sentence.end + 400);
    if (!topic!.test(context)) flag(d, "unclearPurpose");
  }

  // --- Things the letter asks for ------------------------------------------------------------
  const asks: Span[] = [];
  if (type !== "scam") {
    views.forEach((view, i) => {
      let inBoilerplate = false;
      for (const s of sentenceLists[i]!) {
        if (s.heading) { inBoilerplate = BOILERPLATE_HEADINGS.test(s.text); continue; }
        if (inBoilerplate || CONDITIONAL.test(s.text) || s.text.length > 260) continue;
        // "Fax: (217) 555-0143" and "Upload: www…" are labels, not requests; very short lines too.
        if (/^\s*[A-Za-z][\w .'/-]{0,30}:\s/.test(s.text) && !/\b(you must|please|must|need to)\b/i.test(s.text)) continue;
        if (s.text.trim().split(/\s+/).length < 4) continue;
        if (ASK.test(s.text) && asks.length < 8) asks.push(toSpan(view, s.start, s.end));
      }
    });
  }

  // --- Rights and things we couldn't find ---------------------------------------------------
  // A photo too hard to read can't tell us which rights apply: the plan says so instead.
  const rights = ocrWeak || type === "scam" || type === "other" ? [] : rightsFor({ type, flags, today, facts, text: fullText }, managedCare && !programs.programs.includes("medicaid") ? [...programs.programs, "medicaid"] : programs.programs)
    .map((r) => ({ id: r.id, title: { key: r.title } as MessageRef, body: { key: r.body } as MessageRef, citations: r.citations }));
  // On a photo, a keep-benefits date the photo lost looks the same as one the letter never gave.
  // When the plan shows the right to keep benefits during a hearing but no date for it was read,
  // the decision step stays, without a date ("Before the change date, decide…").
  if (photoPages.length && type === "adverse" && !role("keepBenefitsBy") && !steps.some((s) => s.id === "decideContinue")
    && rights.some((r) => r.id === "snapContinued" || r.id === "mcdContinued")) {
    const at = steps.findIndex((s) => s.id === "askHearing");
    steps.splice(at < 0 ? steps.length : at, 0, step("decideContinue", "step.decideContinue"));
  }

  const missing: MissingElement[] = [];
  if (answers.allPages && !ocrWeak && !scannedPages.length && (type === "denied" || type === "adverse" || type === "work")) {
    if (!phones.some((p) => p.label === "office")) missing.push("officePhone");
    const hearingWords = /\b(hearing|appeal|audiencia|apelaci)/i.test(fullText);
    if (!hearingWords) missing.push("hearingRight");
    else if (!dates.some((d) => d.role === "hearingBy" && d.basis !== "rule") && !views.some((v) => findDays(v).some((d) => /hearing|appeal|audiencia|apelaci/i.test(v.text.slice(Math.max(0, d.start - 160), d.end + 80))))) {
      missing.push("hearingDeadline");
    }
    if (type === "adverse" && !/\b(continu|keep|stay the same|continuar|mantener|seguir)\w*\b[^.]{0,100}\b(benefit|coverage|beneficio|cobertura)/i.test(fullText)
      && !/\b(benefit|coverage|beneficio|cobertura)\w*\b[^.]{0,100}\b(continu|keep|stay|continuar|mantener|seguir)/i.test(fullText)) {
      missing.push("continuedBenefits");
    }
  }

  // --- Legal help and caution --------------------------------------------------------------
  const reasons: string[] = [];
  if (type === "overpayment") reasons.push("overpayment");
  if (flags.includes("ipv")) reasons.push("ipv");
  for (const [reason, re] of LEGAL_REASONS) if (re.test(fullText)) reasons.push(reason);
  const legalUrgent = reasons.some((r) => r === "overpayment" || r === "ipv" || r === "managedCare" || r === "longTermCare" || r === "immigration")
    || (reasons.includes("disability") && type === "adverse");
  const scamScore = classification.ranked.find((r) => r.type === "scam")?.score ?? 0;

  // --- Questions -----------------------------------------------------------------------------
  const questions: Question[] = [];
  if (!answers.type && confidence !== "high" && type !== "scam") {
    const options = classification.ranked.filter((r) => r.type !== "scam" && r.type !== "other" && r.score > 0).slice(0, 3).map((r) => r.type);
    questions.push({ kind: "pickType", blocking: true, options });
  }
  if (primary && primary.checkReasons.includes("conflict")) {
    const options = dates.filter((d) => sameDeadline(d, primary) && !d.superseded && !d.confirmed)
      .map((d) => ({ dateId: d.id, iso: d.iso, evidence: d.evidence }));
    if (options.length > 1) questions.push({ kind: "pickDate", blocking: true, role: primary.role, options });
  }
  if (answers.allPages === undefined && (type === "denied" || type === "adverse" || type === "work")) {
    questions.push({ kind: "allPages", blocking: false });
  }
  // A deadline counted from the letter's date, with no date to count from: ask for it.
  const relativeDeadlines = unanchored.map((u) => toSpan(viewOf(u.page), u.start, u.end));
  if (relativeDeadlines.length && !answers.noticeDate) questions.push({ kind: "noticeDate", blocking: false, windows: relativeDeadlines });

  // --- Headline ------------------------------------------------------------------------------
  const programParam = programLabel(programs, primaryProgram);
  const unsure = questions.some((q) => q.kind === "pickType");
  // A hard-to-read photo always says so first, whatever kind of letter it seems to be: parts of
  // the letter may be missing from the plan.
  const unreadable = ocrWeak;
  const headline: MessageRef = unreadable ? { key: "headline.unreadable" }
    : planFavorable ? { key: "headline.planFavorable" }
    : planResolution ? { key: "headline.planResolution" }
    : managedCare ? { key: "headline.managedCare" }
      : unsure ? { key: "headline.unsure", params: { program: programParam } } : { key: headlineKey(type, flags, fullText, dates), params: { program: programParam } };
  const summary: MessageRef = { key: unreadable ? "summary.unreadable" : planFavorable ? "summary.planFavorable" : planResolution ? "summary.planResolution" : managedCare ? "summary.managedCare" : unsure ? "summary.unsure" : summaryKey(type, flags) };

  const plan: Plan = {
    version: 1,
    program: primaryProgram,
    programs: programs.programs,
    programName: primaryProgram ? programs.names[primaryProgram] : undefined,
    state: programs.state,
    type,
    flags,
    confidence,
    status,
    headline,
    summary,
    dates: dates.sort((a, b) => Number(b.primary ?? false) - Number(a.primary ?? false) || a.iso.localeCompare(b.iso)),
    primaryDateId: primary?.id,
    steps,
    asks,
    rights,
    missing,
    documents,
    phones: planPhones,
    caseIds,
    legalHelp: { urgent: legalUrgent, reasons },
    caution: type !== "scam" && scamScore >= 3,
    damagedDates,
    relativeDeadlines,
    questions,
    reading: { source: letter.pages[0]?.source ?? "paste", weak: ocrWeak, quality: Math.round(quality * 100) / 100, ...(weakPages.length ? { weakPages } : {}), ...(scannedPages.length ? { scannedPages } : {}) },
  };
  return { plan, views };
}

function toPlanDate(f: DatedFact, view: TextView): PlanDate {
  return {
    id: f.basis === "relative" ? `${f.role}@${f.page}:${f.start}r` : `${f.role}@${f.page}:${f.start}`,
    role: f.role,
    iso: f.iso,
    time: f.time,
    timeEnd: f.timeEnd,
    label: { key: `date.${f.role}` as MessageKey },
    certainty: f.certainty,
    checkReasons: [...f.checkReasons],
    basis: f.basis,
    math: f.math ? { days: f.math.days, unit: f.math.unit, from: f.math.from } : undefined,
    evidence: toSpan(view, f.start, f.end),
    sentence: f.sentenceEnd > f.sentenceStart ? toSpan(view, f.sentenceStart, f.sentenceEnd) : undefined,
    program: f.program,
    actBy: f.before ? addDays(f.iso, -1) : undefined,
  };
}

/** Two dates for the same thing: the same role and program (a date with no program matches any), as roles.ts groups conflicts. */
function sameDeadline(a: PlanDate, b: PlanDate): boolean {
  return a.role === b.role && (!a.program || !b.program || a.program === b.program);
}

const ACT_ROLES = new Set<DateRole>(["respondBy", "renewalDue", "reportBy", "hearingBy", "keepBenefitsBy", "reopenBy", "planAppealBy"]);

/** Offices are usually closed on weekends and federal holidays; say so, but never move the date. */
function closedOn(d: PlanDate): PlanDate["closed"] {
  if (!ACT_ROLES.has(d.role)) return undefined;
  const due = dueDate(d);
  const holiday = holidayOn(due);
  if (!holiday && !isWeekend(due)) return undefined;
  let before = addDays(due, -1);
  while (isWeekend(before) || holidayOn(before)) before = addDays(before, -1);
  return holiday ? { kind: "holiday", name: holiday, before } : { kind: "weekend", before };
}

/**
 * The main deadline: the earliest date still ahead among the roles that matter for this kind of
 * letter. Showing a later date than the real one is the dangerous mistake, so the earliest wins.
 * When every candidate has passed, the latest one is shown (as passed).
 */
function pickPrimary(dates: PlanDate[], tiers: DateRole[][], today: ISODate): PlanDate | undefined {
  let lastPassed: PlanDate | undefined;
  for (const roles of tiers) {
    const candidates = dates.filter((d) => roles.includes(d.role) && !d.superseded)
      // Same day: prefer the reading we're sure of, then the more important role.
      .sort((a, b) => dueDate(a).localeCompare(dueDate(b)) || Number(a.certainty !== "sure") - Number(b.certainty !== "sure") || roles.indexOf(a.role) - roles.indexOf(b.role));
    const ahead = candidates.find((d) => isoToDays(dueDate(d)) >= isoToDays(today));
    if (ahead) return ahead;
    lastPassed ??= candidates[candidates.length - 1];
  }
  return lastPassed;
}

function programLabel(programs: ProgramSummary, program: Program | null): string | MessageRef {
  if (!program) return { key: "program.unknown" };
  const name = programs.names[program];
  return name && !GENERIC_NAMES.has(name) ? name : { key: program === "snap" ? "program.snap" : "program.medicaid" };
}

function headlineKey(type: NoticeType, flags: string[], text: string, dates: PlanDate[]): MessageKey {
  switch (type) {
    case "overpayment":
      return flags.includes("ipv") ? "headline.ipv" : "headline.overpayment";
    case "interview":
      if (flags.includes("missed")) return "headline.interview.missed";
      return dates.some((d) => d.role === "appointment") ? "headline.interview.scheduled" : "headline.interview";
    case "denied":
      return flags.includes("procedural") ? "headline.denied.procedural" : "headline.denied";
    case "adverse":
      if (flags.includes("procedural")) return "headline.adverse.procedural";
      return /\b(reduc|decrease|go(es)? down|lower|new (benefit |monthly )?amount|reducir|disminu)/i.test(text)
        && !/\b(will (stop|end|close)|be (closed|terminated|discontinued)|terminar)/i.test(text) ? "headline.adverse.reduce" : "headline.adverse.stop";
    case "work":
      return flags.includes("noncompliance") ? "headline.work.noncompliance" : "headline.work";
    case "approval":
      return flags.includes("mixed") ? "headline.approval.mixed" : "headline.approval";
    default:
      return `headline.${type}` as MessageKey;
  }
}

function summaryKey(type: NoticeType, flags: string[]): MessageKey {
  if (type === "overpayment" && flags.includes("ipv")) return "summary.ipv";
  if (type === "interview") return flags.includes("missed") ? "summary.interview.missed" : "summary.interview.scheduled";
  if (type === "denied" && flags.includes("procedural")) return "summary.denied.procedural";
  if (type === "approval" && flags.includes("mixed")) return "summary.approval.mixed";
  if (type === "adverse" && flags.includes("procedural")) return "summary.adverse.procedural";
  return `summary.${type}` as MessageKey;
}

