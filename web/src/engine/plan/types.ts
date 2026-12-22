// The plan the person sees. Text is never stored here as English: every sentence is a message
// key with parameters, so switching between English and Spanish never re-reads the letter.
// Quotes from the letter are the person's own text, carried as evidence spans.

import type { MessageKey } from "../../i18n/en.ts";
import type { CheckReason, DateRole } from "../roles/roles.ts";
import type { Flag, NoticeType } from "../classify/types.data.ts";
import type { Citation } from "../rules/citations.data.ts";
import type { PhoneLabel } from "../extract/phones.ts";
import type { ISODate, Program, Span } from "../types.ts";

export type Param = string | number | MessageRef;
export interface MessageRef {
  key: MessageKey;
  params?: Record<string, Param>;
}

export type Status = "urgent" | "action" | "good" | "info" | "caution";

export interface PlanDate {
  /** Stable across re-analysis: role@page:offset. */
  id: string;
  role: DateRole;
  iso: ISODate;
  time?: string;
  timeEnd?: string;
  label: MessageRef;
  certainty: "sure" | "check";
  checkReasons: CheckReason[];
  /** "stated" in the letter, "relative" (computed from a window in the letter), "rule" (a labelled estimate), or "person" (the person typed it). */
  basis: "stated" | "relative" | "rule" | "person";
  math?: { days: number; unit: "calendar" | "business"; from: ISODate; rule?: boolean };
  evidence?: Span;
  sentence?: Span;
  /** Offices are usually closed on this date; `before` is the business day before it. */
  closed?: { kind: "weekend" | "holiday"; name?: string; before: ISODate };
  primary?: boolean;
  /** Set on combined letters when the date belongs to one program. */
  program?: Program;
  /**
   * The last day to act, when it differs from `iso`: the letter says "before March 9", so the
   * person must act by March 8. The evidence still points at the letter's own words.
   */
  actBy?: ISODate;
  /** The person checked this date against their letter, or corrected it. */
  confirmed?: boolean;
  /** Worked out from another date in the letter (its id). A correction goes to that date. */
  derivedFrom?: string;
  /** The letter gives another date for the same thing, and the person said that one is right. */
  superseded?: boolean;
}

/** The date the person has to act by. */
export function dueDate(d: Pick<PlanDate, "iso" | "actBy">): ISODate {
  return d.actBy ?? d.iso;
}

export type Action =
  | { kind: "call"; digits: string; display: string; ext?: string }
  | { kind: "calendar"; dateId: string }
  | { kind: "hearing" }
  | { kind: "checklist" }
  | { kind: "legalHelp" }
  | { kind: "seeLetter"; evidence: Span }
  /** Go back and take a clearer photo (or paste the text). */
  | { kind: "retake" };

export interface Step {
  id: string;
  text: MessageRef;
  dateId?: string;
  actions: Action[];
}

export interface Right {
  id: string;
  title: MessageRef;
  body: MessageRef;
  citations: Citation[];
}

export interface PlanPhone {
  digits: string;
  display: string;
  ext?: string;
  label: PhoneLabel;
  evidence: Span;
  /** Read from a photo with low confidence, or read differently where the letter repeats it. */
  check?: boolean;
  /** The person checked (or corrected) this number against their letter. */
  confirmed?: boolean;
}

export interface PlanDocument {
  text: string;
  evidence: Span;
  /** From a check-box form: checked, unmarked, or a mark we couldn't read. */
  mark: "listed" | "checked" | "unclear";
}

export type MissingElement = "officePhone" | "hearingRight" | "hearingDeadline" | "continuedBenefits";

export type Question =
  | { kind: "pickType"; blocking: true; options: NoticeType[] }
  | { kind: "pickDate"; blocking: true; role: DateRole; options: { dateId: string; iso: ISODate; evidence?: Span }[] }
  | { kind: "allPages"; blocking: false }
  /** The letter counts a deadline from its own date, and we couldn't find that date. */
  | { kind: "noticeDate"; blocking: false; windows: Span[] };

export interface Plan {
  version: 1;
  program: Program | null;
  programs: Program[];
  /** The letter's own name for the program, e.g. "CalFresh". */
  programName?: string;
  state?: string;
  type: NoticeType;
  flags: Flag[];
  confidence: "high" | "medium" | "low";
  status: Status;
  headline: MessageRef;
  summary: MessageRef;
  dates: PlanDate[];
  primaryDateId?: string;
  steps: Step[];
  /** Sentences in the letter that ask the person to do something, shown so nothing is missed. */
  asks: Span[];
  rights: Right[];
  missing: MissingElement[];
  documents: PlanDocument[];
  phones: PlanPhone[];
  caseIds: { label: string; value: string }[];
  legalHelp: { urgent: boolean; reasons: string[] };
  caution: boolean;
  /** Dates in a photo that were too damaged to read ("January al 2027"): the person must look. */
  damagedDates: Span[];
  /**
   * Deadlines the letter counts from its own date when that date couldn't be found ("within 30
   * days of the date of this notice"), kept in the letter's words instead of being guessed.
   */
  relativeDeadlines: Span[];
  questions: Question[];
  /** How the text was read, and whether OCR was weak. */
  reading: {
    source: string;
    /** The photo was hard to read: every fact needs checking against the letter. */
    weak: boolean;
    /** Share of OCR words read with confidence 80 or more (1 for typed or pasted text). */
    quality: number;
    /** Photo pages that are hard to read on their own (page numbers), when only some are. */
    weakPages?: number[];
    /** PDF pages with no text (likely scanned pictures), when other pages have text. */
    scannedPages?: number[];
  };
}

export interface Answers {
  /** The person chose the letter type. */
  type?: NoticeType;
  /**
   * Dates as printed in the letter, by PlanDate id: the same ISO confirms our reading, a new ISO
   * corrects it. A "before March 9" date corrected to March 10 still means act by March 9.
   */
  dates?: Record<string, ISODate>;
  /** The person says these are all the pages they got. */
  allPages?: boolean;
  /**
   * The date printed on the letter, typed by the person when we couldn't find it. Deadlines the
   * letter counts from its own date ("within 30 days of the date of this notice") use it.
   */
  noticeDate?: ISODate;
  /**
   * Phone numbers the person checked on the confirm screen, by the 10 digits we read: the same
   * digits confirm the reading, different digits correct it.
   */
  phones?: Record<string, string>;
}
