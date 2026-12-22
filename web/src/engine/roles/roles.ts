// Gives each date in the letter a role (the letter's own date, a respond-by deadline, an
// appointment, the date a change takes effect…) from the words around it. Ties and conflicts are
// never settled silently: they come back as "check", and the plan asks the person.

import type { ISODate, Program } from "../types.ts";
import type { TextView } from "../text/view.ts";
import type { DateHit } from "../dates/find.ts";
import { needsCheck } from "../dates/find.ts";
import type { DaysHit } from "../extract/numbers.ts";
import { addBusinessDays, addDays, isoToDays } from "../dates/civil.ts";
import { federalHolidays } from "../dates/holidays.ts";
import { unicodeRegExp } from "../text/regex.ts";

export type DateRole =
  | "noticeDate" | "respondBy" | "appointment" | "effective" | "periodEnd"
  | "hearingBy" | "keepBenefitsBy" | "renewalDue" | "reportBy" | "reopenBy" | "planAppealBy" | "other";

export interface DatedFact {
  role: DateRole;
  iso: ISODate;
  time?: string;
  timeEnd?: string;
  page: number;
  /** View offsets of the date text (for a computed date: of the "N days" phrase). */
  start: number;
  end: number;
  /** View offsets of the sentence it came from. */
  sentenceStart: number;
  sentenceEnd: number;
  certainty: "sure" | "check";
  /** Why it is "check", for the explanation shown to the person. */
  checkReasons: CheckReason[];
  basis: "stated" | "relative";
  /** For a computed date: the window and what it was counted from. */
  math?: { days: number; unit: "calendar" | "business"; from: ISODate; fromRole: DateRole };
  /** The program the sentence names, when a combined letter gives each program its own date. */
  program?: Program;
  /** The letter says "before" this date (not "on or before"), so the last day to act is the day before. */
  before?: boolean;
}

const DEADLINE_ROLES = new Set<DateRole>(["respondBy", "keepBenefitsBy", "hearingBy", "renewalDue", "reportBy", "reopenBy", "planAppealBy"]);
const BEFORE_WORD = unicodeRegExp(String.raw`(?<!\bon or )\b(before|prior to|antes del?|antes de que)\s*:?\s*$`);

export type CheckReason = "yearInferred" | "ocrRepaired" | "weekdayMismatch" | "weakCue" | "conflict" | "countedFromReceipt" | "anchorUncertain" | "weakPhoto" | "unclearPurpose"
  | "lowConfidence" | "unusualDate" | "cutoff" | "unusualWindow";

interface Cue { role: DateRole; re: RegExp; w: number }
const c = (role: DateRole, pattern: string, w: number): Cue => ({ role, re: unicodeRegExp(pattern), w });

/** Labels that sit right before a date on the same line, e.g. "Due Date: 01/04/2027". */
const LABEL_CUES: Cue[] = [
  c("noticeDate", String.raw`\b(notice date|date of (this )?notice|date of (this )?letter|letter date|mailing date|date mailed|date issued|issue date|print date|fecha( del aviso| de (este|la) (aviso|carta|notificaci[oó]n))?)\s*:?\s*$`, 8),
  // A bare "Date:" label is handled in scoreRoles, because its meaning depends on context.
  c("respondBy", String.raw`\b(due date|due by|due on|due|return by|respond by|reply by|deadline|send by|submit by|fecha l[ií]mite|vence|fecha de vencimiento)\s*:?\s*$`, 8),
  c("appointment", String.raw`\b(interview date|appointment( date| time)?|interview|fecha de (la )?entrevista|cita)\s*:?\s*$`, 7),
  c("effective", String.raw`\b(effective date|effective|date of action|action date|end date|closing date|close date|change date|fecha (de vigencia|efectiva|de la acci[oó]n))\s*:?\s*$`, 8),
  c("periodEnd", String.raw`\b(certification (period )?ends?|benefit period ends?|coverage ends?|period ends?|renewal month|eligible through|certified through|end of (your )?(certification|benefit) period)\s*:?\s*$`, 7),
  c("hearingBy", String.raw`\b(hearing request deadline|last day to (ask|request) (for )?a hearing|appeal by|appeal deadline)\s*:?\s*$`, 8),
  c("renewalDue", String.raw`\b(renewal due( date)?|recertification due( date)?|renew by)\s*:?\s*$`, 8),
  c("reportBy", String.raw`\b(report due( date)?|report by)\s*:?\s*$`, 8),
];

/** Words shortly before the date inside the same sentence. */
const BEFORE_CUES: Cue[] = [
  c("respondBy", String.raw`\b(by|before|no later than|on or before|must be (received|returned|postmarked) by|is due( on| by)?|are due( on| by)?|due on|deadline (is|of)|until|antes del?|a m[aá]s tardar el|para el)\s*:?\s*$`, 4),
  c("appointment", String.raw`\b(interview|appointment|meeting|call you|scheduled|entrevista|cita|llamaremos)\b[^.]{0,60}$`, 4),
  c("effective", String.raw`\b(effective|starting|beginning|as of|will (stop|end|close|be closed|be reduced|be terminated|be discontinued|change|go down|decrease)( on| after)?|ends? on|ended on|closed on|stopped on|stops on|end on|a partir del?|vigente|terminar[aá] el|se cerrar[aá] el)\s*$`, 5),
  // "Your certification period is January 1, 2027 - June 30, 2027": a dash ends a range too.
  c("periodEnd", String.raw`\b(certification period|benefit period|coverage period|eligibility period|per[ií]odo de (certificaci[oó]n|beneficios|cobertura))\b[^.]{0,60}?(\b(through|thru|to|until|ends?( on)?|hasta)|\s[-–—])\s*$`, 6),
  c("periodEnd", String.raw`\b(through|thru|hasta)\s*$`, 2),
  c("hearingBy", String.raw`\b(fair hearing|hearing|appeal|audiencia|apelaci[oó]n)\b[^.]{0,90}\b(by|before|no later than|on or before|antes del?)\s*$`, 6),
  // Weighted above the hearing cue: a sentence about keeping benefits names the keep-benefits deadline.
  c("keepBenefitsBy", String.raw`\b(keep|continue|continuar|mantener|seguir recibiendo|stay the same|remain the same|seguir igual)\b[^.]{0,120}\b(by|before|no later than|on or before|antes del?)\s*$`, 8),
  c("renewalDue", String.raw`\b(renew(al)?|recertif(y|ication)|renovar|renovaci[oó]n)\b[^.]{0,90}\b(by|before|no later than|on or before|antes del?)\s*$`, 5),
  c("reportBy", String.raw`\b(report|informe)\b[^.]{0,80}\b(by|before|no later than|on or before|is due( on| by)?|due( on| by)?|antes del?)\s*:?\s*$`, 6),
  c("reopenBy", String.raw`\b(reopen|reactivate|reabrir)\b[^.]{0,100}\b(by|before|no later than|within|antes del?)\s*$`, 7),
];

/** Words after the date in the same sentence (weaker than words before it). */
const AFTER_CUES: Cue[] = [
  // "…a hearing before Jan 31, your benefits will continue" names the keep-benefits deadline,
  // which is more specific than the hearing deadline, so it outweighs the hearing cue.
  c("keepBenefitsBy", String.raw`^[^.]{0,80}\b(to keep|keep (getting|receiving) your|your( [\w-]+){0,3} (benefits|coverage|allotment)( will| can| may)? (continue|stay|remain)|(benefits|coverage) (can|will|may) (continue|stay|remain)|para (seguir|mantener)|sus beneficios (continuar[aá]n|seguir[aá]n))`, 9),
  c("effective", String.raw`^[^.]{0,30}\b(your (benefits|coverage|case) will (stop|end|close|change)|will be (your )?last)`, 3),
  // "If you give us the proof by Jan 13, we will reopen your application."
  c("reopenBy", String.raw`^[^.]{0,60}\b(we (will|can|may) (reopen|reactivate)|we'll (reopen|reactivate)|to (reopen|reactivate)|(reopen|reactivate) your (case|application)|reabriremos|podemos reabrir|para reabrir)`, 6),
];

/**
 * A deadline word right before the date ("by", "before"…). Then a nearby "interview" is what the
 * deadline is about ("call to set up a new interview by Jan 4"), not the interview itself. Words
 * that can also introduce an appointment ("until", "para el") are left out on purpose.
 */
const DEADLINE_WORD = unicodeRegExp(String.raw`\b(by|before|no later than|on or before|antes del?|a m[aá]s tardar el)\s*:?\s*$`);

const WEAK = 4;

/** A time of day right before a date: "… 5:00 p.m. on " / "… 5 p.m. el ". */
const TIME_TAIL = /\s+\d{1,2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?|o'?clock)\s*(?:on|el)?\s*$/i;

function lineBefore(text: string, at: number): string {
  const lineStart = text.lastIndexOf("\n", at - 1) + 1;
  return text.slice(lineStart, at);
}

const BARE_DATE_LABEL = /^\s*(date|fecha)\s*:?\s*$/i;
const APPOINTMENT_CONTEXT = unicodeRegExp(String.raw`\b(interview|appointment|meeting|scheduled|entrevista|cita)\b`);

/** The few non-blank lines just above the line containing `at`. */
function linesAbove(text: string, at: number, count: number): string {
  const lineStart = text.lastIndexOf("\n", at - 1) + 1;
  const above = text.slice(0, Math.max(0, lineStart - 1)).split("\n").filter((l) => l.trim() !== "");
  return above.slice(-count).join("\n");
}

function scoreRoles(text: string, hit: DateHit, sentenceStart: number, sentenceEnd: number): Map<DateRole, number> {
  const scores = new Map<DateRole, number>();
  const add = (role: DateRole, w: number) => scores.set(role, (scores.get(role) ?? 0) + w);
  const label = lineBefore(text, hit.start);
  for (const cue of LABEL_CUES) if (cue.re.test(label)) add(cue.role, cue.w);
  // "Date:" means the letter's date near the top, but the appointment under "We scheduled an
  // interview for you:".
  if (BARE_DATE_LABEL.test(label)) {
    if (APPOINTMENT_CONTEXT.test(linesAbove(text, hit.start, 3))) add("appointment", 8);
    else if (hit.start < Math.max(500, text.length * 0.25)) add("noticeDate", 7);
  }
  let before = text.slice(Math.max(sentenceStart, hit.start - 140), hit.start);
  // "no later than 5:00 p.m. on January 4": a deadline with a time of day. Read the cues as if
  // the time weren't there, and don't let the time make it look like an appointment.
  const untimed = before.replace(TIME_TAIL, " ");
  const timedDeadline = untimed !== before && DEADLINE_WORD.test(untimed);
  if (timedDeadline) before = untimed;
  const deadlineWord = DEADLINE_WORD.test(before);
  for (const cue of BEFORE_CUES) {
    if (deadlineWord && cue.role === "appointment") continue;
    if (cue.re.test(before)) add(cue.role, cue.w);
  }
  const after = text.slice(hit.end, sentenceEnd);
  for (const cue of AFTER_CUES) if (cue.re.test(after)) add(cue.role, cue.w);
  if (hit.time && !timedDeadline) add("appointment", 3);
  return scores;
}

export interface RoleInput {
  view: TextView;
  dates: DateHit[];
  days: DaysHit[];
  /** View offsets of each sentence, for context windows. */
  sentences: { start: number; end: number }[];
}

function sentenceOf(sentences: { start: number; end: number }[], at: number) {
  return sentences.find((s) => s.start <= at && at < s.end) ?? { start: at, end: at };
}

/** Assigns roles to every date on every page, then resolves "within N days" windows. */
export interface RoleOptions {
  /** The letter's date as the person typed it, when the letter's own date wasn't found. */
  noticeDate?: ISODate;
  /** Collects the sentences of windows counted from the letter's date when there is no date to count from. */
  unanchored?: { page: number; start: number; end: number }[];
}

/** A clock time right after a date: "12/15/26, 12:44 AM", "12/15/2026 10:32". */
const STAMP_TIME_AFTER = /^,?\s*\d{1,2}:\d{2}\b/;
/** Words that say what a date is for; a header or footer timestamp has none of them. */
const STAMP_CUE = unicodeRegExp(String.raw`\b(interview|appointment|meeting|scheduled|hearing|due|deadline|by|before|until|on|at|date|time|come|visit|call|report|entrevista|cita|audiencia|fecha|hora|antes|venga|llame)\b`);

/**
 * A print, fax or screen header or footer timestamp ("12/15/26, 12:44 AM  NoticeGuard practice
 * letters", "12/15/2026 10:32 AM FAX FROM COUNTY"): a date with a clock time right after it, on
 * one of the first or last three lines of a page, with no word on that line or the line above
 * saying what the date is for. It is when the page was printed, faxed or shown, so it is neither
 * an appointment nor the letter's own date.
 */
function isPageStamp(text: string, hit: DateHit): boolean {
  if (!hit.time || !STAMP_TIME_AFTER.test(text.slice(hit.end, hit.end + 14))) return false;
  const lineStart = text.lastIndexOf("\n", hit.start - 1) + 1;
  const lineEnd = text.indexOf("\n", hit.end);
  const line = text.slice(lineStart, lineEnd < 0 ? text.length : lineEnd);
  // "Your interview is scheduled for:" on the line above introduces the date; a finished sentence
  // above ("…Call us if you cannot come.") does not.
  const above = linesAbove(text, hit.start, 1);
  if (STAMP_CUE.test(line.replace(hit.text, " ")) || (APPOINTMENT_CONTEXT.test(above) && !/[.!?]\s*$/.test(above))) return false;
  const starts: number[] = [];
  let at = 0;
  for (const l of text.split("\n")) { if (l.trim()) starts.push(at); at += l.length + 1; }
  const index = starts.indexOf(lineStart); // the date's own line is never blank
  return index >= 0 && (index < 3 || index >= starts.length - 3);
}

export function assignRoles(pages: RoleInput[], opts: RoleOptions = {}): DatedFact[] {
  const facts: DatedFact[] = [];
  let firstDateSeen = false;

  for (const page of pages) {
    const text = page.view.text;
    for (const hit of page.dates) {
      const s = sentenceOf(page.sentences, hit.start);
      // A page's print, fax or screen timestamp is just a date: no role, and it never takes the
      // letter's own date's place as the first date at the top.
      const stamp = isPageStamp(text, hit);
      const scores = stamp ? new Map<DateRole, number>() : scoreRoles(text, hit, s.start, s.end);
      // The first date near the top of page 1, on a line of its own or after a label, is usually
      // the letter's own date.
      if (!stamp && !firstDateSeen && page.view.page === 1 && hit.start < Math.max(400, text.length * 0.2)) {
        const line = text.slice(text.lastIndexOf("\n", hit.start - 1) + 1, (text.indexOf("\n", hit.end) + 1 || text.length + 1) - 1);
        if (line.replace(hit.text, "").replace(/[^A-Za-z]/g, "").length <= 12) scores.set("noticeDate", (scores.get("noticeDate") ?? 0) + 5);
      }
      if (!stamp) firstDateSeen = true;
      const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
      // "RENEWAL DUE DATE:" matches both the generic "due date" and the specific "renewal due" label
      // equally: the specific deadline wins the tie (both say "this is the deadline").
      if (ranked[0]?.[0] === "respondBy" && ranked[1] && ranked[1][1] === ranked[0][1] && DEADLINE_ROLES.has(ranked[1][0])) {
        ranked.splice(0, 2, ranked[1], ranked[0]);
      }
      const [role, score] = ranked[0] ?? ["other", 0];
      // Every specific deadline cue ("renew… by", "reopen… by") also matches the plain "by" cue,
      // so for a specific deadline the generic respond-by score is not a rival reading.
      const specific = DEADLINE_ROLES.has(role) && role !== "respondBy";
      const runner = ranked.slice(1).find(([r]) => !(specific && r === "respondBy"))?.[1] ?? 0;
      const reasons: CheckReason[] = [];
      if (hit.yearInferred) reasons.push("yearInferred");
      if (hit.repaired) reasons.push("ocrRepaired");
      if (hit.weekdayMismatch) reasons.push("weekdayMismatch");
      const chosen: DateRole = score >= 2 ? role : "other";
      if (chosen !== "other" && (score < WEAK || score - runner < 2)) reasons.push("weakCue");
      facts.push({
        role: chosen, iso: hit.iso, time: hit.time, timeEnd: hit.timeEnd, page: page.view.page,
        start: hit.start, end: hit.end, sentenceStart: s.start, sentenceEnd: s.end,
        certainty: reasons.length || needsCheck(hit) ? "check" : "sure", checkReasons: reasons, basis: "stated",
        program: programIn(text.slice(lineStartOf(text, s.start), s.end)),
        before: DEADLINE_ROLES.has(chosen) && BEFORE_WORD.test(text.slice(Math.max(s.start, hit.start - 30), hit.start)),
      });
    }
  }

  const noticeDates = facts.filter((f) => f.role === "noticeDate");
  // The letter's own date, or the one the person typed when we couldn't find it.
  const notice: Pick<DatedFact, "role" | "iso" | "certainty" | "checkReasons"> | undefined = noticeDates[0]
    ?? (opts.noticeDate ? { role: "noticeDate", iso: opts.noticeDate, certainty: "sure", checkReasons: [] } : undefined);

  // "Within N days of the date of this notice" → a computed date, with the math shown.
  for (const page of pages) {
    const text = page.view.text;
    for (const d of page.days) {
      const s = sentenceOf(page.sentences, d.start);
      const sentence = text.slice(s.start, s.end);
      // Skip windows that already sit next to a stated date ("by January 4 (10 days)").
      if (facts.some((f) => f.page === page.view.page && f.sentenceStart === s.start && f.basis === "stated" && f.role !== "noticeDate")) continue;
      let role = relativeRole(sentence);
      // "You can ask for a fair hearing. You must ask within 30 days from the date of this
      // notice.": a window with no topic of its own belongs to the sentence before it.
      if (!role) {
        const prev = [...page.sentences].reverse().find((x) => x.end <= s.start);
        const prevRole = prev ? relativeRole(text.slice(prev.start, prev.end)) : undefined;
        if (prevRole === "hearingBy" || prevRole === "keepBenefitsBy") role = prevRole;
      }
      // "Give us the proof within 30 days of this notice. If you do, we will reopen…": the next
      // sentence says what the window is for.
      const next = page.sentences.find((x) => x.start >= s.end);
      if (role === "respondBy" && next && RELATIVE_ROLE.find(([r]) => r === "reopenBy")![1].test(text.slice(next.start, next.end))) role = "reopenBy";
      if (!role) continue;
      if (d.anchor === "unknown" && !/\b(of|from|after)\b/i.test(text.slice(d.end, d.end + 12))) continue;
      // A window "after your coverage ends" counts from the change date; anything else from the
      // letter's own date. With nothing to count from, nothing is computed.
      const program = programIn(text.slice(lineStartOf(text, s.start), s.end));
      const anchorFact = d.anchor === "action"
        ? facts.filter((f) => f.role === "effective" && f.basis === "stated" && (!program || !f.program || f.program === program)).sort((a, b) => a.iso.localeCompare(b.iso))[0]
        : notice;
      if (!anchorFact) {
        // Nothing to count from: keep the letter's words, never a guess.
        if (d.anchor !== "action" && !opts.unanchored?.some((u) => u.page === page.view.page && u.start === s.start)) {
          opts.unanchored?.push({ page: page.view.page, start: s.start, end: s.end });
        }
        continue;
      }
      const from = anchorFact.iso;
      const holidays = new Set<ISODate>([...federalHolidays(Number(from.slice(0, 4))).keys(), ...federalHolidays(Number(from.slice(0, 4)) + 1).keys()]);
      const iso = d.unit === "business" ? addBusinessDays(from, d.days, holidays) : addDays(from, d.days);
      const reasons: CheckReason[] = [];
      if (d.anchor === "received") reasons.push("countedFromReceipt");
      if (d.anchor === "unknown") reasons.push("anchorUncertain");
      if (anchorFact.certainty === "check") reasons.push(...anchorFact.checkReasons);
      facts.push({
        role, iso, page: page.view.page, start: d.start, end: d.end, sentenceStart: s.start, sentenceEnd: s.end,
        certainty: reasons.length ? "check" : "sure", checkReasons: reasons, basis: "relative",
        math: { days: d.days, unit: d.unit, from, fromRole: anchorFact.role },
        program,
      });
    }
  }

  // Two different dates claiming the same role (other than "other") are a conflict, unless they
  // belong to different programs (a combined letter can give SNAP and Medicaid their own dates).
  const byRole = new Map<string, DatedFact[]>();
  for (const f of facts) {
    if (f.role === "other" || f.role === "noticeDate") continue;
    const key = `${f.role}:${f.program ?? "any"}`;
    byRole.set(key, [...(byRole.get(key) ?? []), f]);
  }
  for (const [key, list] of byRole) {
    // Dates with no program also clash with each program's own dates for the same role.
    if (key.endsWith(":any")) continue;
    const any = byRole.get(key.replace(/:[a-z]+$/, ":any")) ?? [];
    if (any.length) byRole.set(key, [...list, ...any]);
  }
  for (const list of byRole.values()) {
    const distinct = new Set(list.map((f) => f.iso));
    if (distinct.size > 1) for (const f of list) if (!f.checkReasons.includes("conflict")) { f.checkReasons.push("conflict"); f.certainty = "check"; }
  }
  if (new Set(noticeDates.map((f) => f.iso)).size > 1) {
    for (const f of noticeDates) { f.checkReasons.push("conflict"); f.certainty = "check"; }
  }
  return facts.sort((a, b) => a.page - b.page || a.start - b.start);
}

const RELATIVE_ROLE: [DateRole, RegExp][] = [
  // "Services" too: a health plan keeps services, not benefits, during an appeal (42 CFR 438.420).
  ["keepBenefitsBy", unicodeRegExp(String.raw`\b(keep|continue|continuar|mantener|seguir recibiendo)\b[^.]*\b(benefits|coverage|services|beneficios|cobertura|servicios)\b|\b(benefits|coverage|services|beneficios|cobertura|servicios)\b[^.]*\b(continue|keep|continuar)\b`)],
  ["hearingBy", unicodeRegExp(String.raw`\b(fair hearing|hearing|appeal|audiencia|apelaci[oó]n)\b`)],
  ["reopenBy", unicodeRegExp(String.raw`\b(reopen|reactivate|reabrir)\b`)],
  ["renewalDue", unicodeRegExp(String.raw`\b(renew|renewal|recertif|renovar|renovaci[oó]n)`)],
  ["reportBy", unicodeRegExp(String.raw`\b(report|informe)\b`)],
  ["respondBy", unicodeRegExp(String.raw`\b(send|return|provide|submit|respond|reply|call|contact|show|turn in|give( us)?|complete|env[ií]e|devuelva|llame|responda|entregue|complete)\b`)],
];

const SNAP_WORDS = unicodeRegExp(String.raw`\b(SNAP|food stamps?|food assistance|food benefits|CalFresh|Basic Food|FoodShare|Nutrition Assistance|cupones de alimentos|beneficios de alimentos)\b`);
const MEDICAID_WORDS = unicodeRegExp(String.raw`\b(Medicaid|Medical Assistance|Medi-?Cal|MassHealth|Apple Health|TennCare|AHCCCS|SoonerCare|HUSKY|BadgerCare|Health First Colorado|NJ FamilyCare|KanCare|MaineCare|Healthy Louisiana|CHIP|health coverage|cobertura m[eé]dica)\b`);

/** The program a sentence names, when it names exactly one. */
function programIn(sentence: string): Program | undefined {
  const snap = SNAP_WORDS.test(sentence);
  const medicaid = MEDICAID_WORDS.test(sentence);
  return snap === medicaid ? undefined : snap ? "snap" : "medicaid";
}

function lineStartOf(text: string, at: number): number {
  return text.lastIndexOf("\n", at - 1) + 1;
}

function relativeRole(sentence: string): DateRole | undefined {
  for (const [role, re] of RELATIVE_ROLE) if (re.test(sentence)) return role;
  return undefined;
}

/** Days from `today` to a fact's date (negative when it has passed). */
export function daysLeft(fact: Pick<DatedFact, "iso">, today: ISODate): number {
  return isoToDays(fact.iso) - isoToDays(today);
}
