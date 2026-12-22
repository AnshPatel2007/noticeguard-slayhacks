// The optional second reader: an AI model on the person's own device (Chrome's built-in Gemini
// Nano) independently lists the dates the letter says to act by, citing sentence numbers.
// It can only ADD a "please check" flag, never change or confirm anything:
//   - an answer counts only if our own date reader finds that exact date in the cited sentence;
//   - a verified date that the plan already treats as a date to act by adds nothing (agreement
//     between two readers can be a shared mistake, so it never raises confidence);
//   - a verified date the plan does not treat as one becomes a flag for the person to check.
// This module builds the prompt and checks the answer. It never calls a model itself.

import type { ISODate, Letter } from "./types.ts";
import type { Plan } from "./plan/types.ts";
import { buildView } from "./text/view.ts";
import { sentences as splitSentences } from "./text/sentences.ts";
import { findDates } from "./dates/find.ts";

export interface NumberedSentence { n: number; page: number; start: number; end: number; text: string }

export interface SecondReaderPrompt {
  system: string;
  user: string;
  schema: object;
  sentences: NumberedSentence[];
}

export interface SecondReaderFlag {
  iso: ISODate;
  sentence: NumberedSentence;
  action: string;
}

export interface SecondReaderResult {
  flags: SecondReaderFlag[];
  /** Answers already covered by the plan. Reported, but they add no confidence. */
  agreed: number;
  /** Answers that cited a sentence that doesn't contain the date, or were malformed. */
  discarded: number;
}

const MAX_SENTENCES = 120;
const MAX_CHARS = 9000;

const SYSTEM = [
  "You read one letter about SNAP or Medicaid benefits.",
  "List every date by which the reader must do something: send, return, call, attend, ask, renew or report.",
  "For each, give the number of the sentence where the date appears, the date as YYYY-MM-DD, and a few words on what to do.",
  "Use only dates written in that sentence. Do not calculate dates. If there are none, return an empty list.",
].join(" ");

const SCHEMA = {
  type: "object",
  properties: {
    deadlines: {
      type: "array",
      maxItems: 10,
      items: {
        type: "object",
        properties: {
          sentence: { type: "integer", minimum: 1 },
          date: { type: "string", pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" },
          action: { type: "string", maxLength: 80 },
        },
        required: ["sentence", "date", "action"],
        additionalProperties: false,
      },
    },
  },
  required: ["deadlines"],
  additionalProperties: false,
};

/** Numbers the letter's sentences, as the model sees them. Long letters are cut at a safe size. */
export function buildSecondReaderPrompt(letter: Letter): SecondReaderPrompt {
  const numbered: NumberedSentence[] = [];
  let chars = 0;
  for (const page of letter.pages) {
    const view = buildView(page.raw, page.n);
    for (const s of splitSentences(view)) {
      const text = s.text.replace(/\s+/g, " ").trim();
      if (!text || numbered.length >= MAX_SENTENCES || chars + text.length > MAX_CHARS) continue;
      chars += text.length;
      numbered.push({ n: numbered.length + 1, page: page.n, start: s.start, end: s.end, text });
    }
  }
  return { system: SYSTEM, user: numbered.map((s) => `${s.n}. ${s.text}`).join("\n"), schema: SCHEMA, sentences: numbered };
}

const ACT_ROLES = new Set(["respondBy", "appointment", "hearingBy", "keepBenefitsBy", "renewalDue", "reportBy", "reopenBy", "planAppealBy", "effective", "periodEnd"]);

/** Checks the model's answer against the letter and the plan. Never throws on a bad answer. */
export function checkSecondReading(answer: string, prompt: SecondReaderPrompt, plan: Plan, letter: Letter, today: ISODate): SecondReaderResult {
  const result: SecondReaderResult = { flags: [], agreed: 0, discarded: 0 };
  let items: unknown[] = [];
  try {
    const parsed = JSON.parse(answer) as { deadlines?: unknown };
    items = Array.isArray(parsed.deadlines) ? parsed.deadlines.slice(0, 10) : [];
  } catch {
    return { ...result, discarded: 1 };
  }
  const anchor = plan.dates.find((d) => d.role === "noticeDate")?.iso ?? today;
  for (const item of items) {
    const { sentence, date, action } = (item ?? {}) as { sentence?: unknown; date?: unknown; action?: unknown };
    const cited = typeof sentence === "number" ? prompt.sentences.find((s) => s.n === sentence) : undefined;
    if (!cited || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { result.discarded++; continue; }
    // The date must really be written in the cited sentence, as our own reader understands it.
    const page = letter.pages.find((p) => p.n === cited.page);
    const view = page ? buildView(page.raw, page.n) : undefined;
    const inSentence = view ? findDates(view, { anchor, lang: letter.lang }).some((h) => h.iso === date && h.start >= cited.start && h.end <= cited.end) : false;
    if (!inSentence) { result.discarded++; continue; }
    const covered = plan.dates.some((d) => ACT_ROLES.has(d.role) && (d.iso === date || d.actBy === date));
    if (covered) { result.agreed++; continue; }
    if (!result.flags.some((f) => f.iso === date)) {
      result.flags.push({ iso: date, sentence: cited, action: typeof action === "string" ? action.slice(0, 80) : "" });
    }
  }
  return result;
}
