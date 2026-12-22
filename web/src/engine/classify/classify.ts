// Decides what kind of letter this is. Sentences in rights boilerplate and hypothetical "if…"
// sentences count for little, headings and the top of the letter count for more, and a type
// only wins clearly when it beats the runner-up by a margin; otherwise the person is asked.

import type { Program } from "../types.ts";
import type { TextView } from "../text/view.ts";
import { sentences } from "../text/sentences.ts";
import { BOILERPLATE_HEADINGS, CONDITIONAL, TYPES, type Flag, type NoticeType } from "./types.data.ts";
import { unicodeRegExp } from "../text/regex.ts";

export interface Hit {
  type: NoticeType;
  signal: string;
  page: number;
  /** View offsets of the sentence that matched. */
  start: number;
  end: number;
  points: number;
}

export interface Classification {
  type: NoticeType;
  confidence: "high" | "medium" | "low";
  flags: Flag[];
  ranked: { type: NoticeType; score: number; hits: Hit[] }[];
  /** Other letter types this letter also clearly is (a combined notice). */
  alsoMentions: NoticeType[];
}

const PROCEDURAL = unicodeRegExp(String.raw`\b(did not (provide|return|send|complete|submit|give us|turn in)|didn't (provide|return|send|complete|submit)|failure to (provide|return|comply|complete|cooperate|submit)|failed to (provide|return|comply|complete|submit)|we did not (receive|get)|we have not received|missing (information|verification|proof|documents?)|not (returned|received|completed)|no (proof|verification) (was )?(received|provided)|incomplete (application|form)|no (devolvi[oó]|envi[oó]|entreg[oó]|complet[oó])|no recibimos)\b`);
const MAX_PER_SIGNAL = 2;
/**
 * A line shaped like a check box: it starts with an opening bracket or brace, or with a closing
 * bracket whose opener a photo lost ("[ ]", "[ 1", "{ ]", "] "), or with a box character. Not "(1)",
 * which numbers a list. It counts only when clearly marked: an X or a check mark.
 */
const BOX_LINE = /^\s*([[{]|\]\s|[☐□☒☑])/;
const MARKED_BOX = /^\s*([[{]\s*[xX✓✔✗*]\s*[\]}|]|[☒☑])/;

export function classify(views: TextView[], programs: Program[]): Classification {
  const total = views.reduce((n, v) => n + v.text.length, 0) || 1;
  const scores = new Map<NoticeType, number>();
  const hits = new Map<NoticeType, Hit[]>();
  const flags = new Map<NoticeType, Set<Flag>>();
  const counts = new Map<string, number>();
  let procedural = false;
  let offsetBefore = 0;

  for (const view of views) {
    let inBoilerplate = false;
    for (const sentence of sentences(view)) {
      if (sentence.heading) inBoilerplate = BOILERPLATE_HEADINGS.test(sentence.text);
      let factor = 1;
      if (sentence.heading) factor *= 2;
      if ((offsetBefore + sentence.start) / total < 0.35) factor *= 1.5;
      if (inBoilerplate && !sentence.heading) factor *= 0.3;
      // A reason the letter did not mark ("[ ] You did not provide the verification") is not what
      // happened, and one whose mark a photo made unreadable can't be trusted: no evidence at all.
      // (The line the sentence starts on: "[?]" alone ends a sentence before the reason it marks.)
      const line = view.text.slice(view.text.lastIndexOf("\n", sentence.start - 1) + 1, sentence.end);
      if (BOX_LINE.test(line) && !MARKED_BOX.test(line)) continue;
      const conditional = CONDITIONAL.test(sentence.text);
      if (conditional) factor *= 0.25;
      const firm = factor >= 0.75;
      if (firm && PROCEDURAL.test(sentence.text)) procedural = true;

      for (const def of TYPES) {
        for (const signal of def.signals) {
          if (!signal.re.test(sentence.text)) continue;
          const key = `${def.type}:${signal.id}`;
          const seen = counts.get(key) ?? 0;
          if (seen >= MAX_PER_SIGNAL) continue;
          counts.set(key, seen + 1);
          const points = signal.w * factor;
          scores.set(def.type, (scores.get(def.type) ?? 0) + points);
          const list = hits.get(def.type) ?? [];
          list.push({ type: def.type, signal: signal.id, page: view.page, start: sentence.start, end: sentence.end, points });
          hits.set(def.type, list);
          if (signal.flag && firm) {
            const set = flags.get(def.type) ?? new Set<Flag>();
            set.add(signal.flag);
            flags.set(def.type, set);
          }
        }
      }
    }
    offsetBefore += view.text.length;
  }

  const ranked = TYPES.map((def) => ({ type: def.type, score: Math.round((scores.get(def.type) ?? 0) * 100) / 100, hits: hits.get(def.type) ?? [], min: def.min }))
    .sort((a, b) => b.score - a.score);
  const strip = (r: (typeof ranked)[number]) => ({ type: r.type, score: r.score, hits: r.hits });

  const scam = ranked.find((r) => r.type === "scam")!;
  if (scam.score >= scam.min && (programs.length === 0 || scam.score >= 8)) {
    return { type: "scam", confidence: "high", flags: [], ranked: ranked.map(strip), alsoMentions: [] };
  }
  if (programs.length === 0) {
    return { type: "other", confidence: "high", flags: [], ranked: ranked.map(strip), alsoMentions: [] };
  }

  const eligible = ranked.filter((r) => r.type !== "scam" && r.score >= r.min);
  // A decision for several people where some were approved and some were not: call it an approval
  // with the "mixed" flag, so the headline never tells an approved household it was denied.
  const approval = eligible.find((r) => r.type === "approval");
  const denial = eligible.find((r) => r.type === "denied");
  if (approval && denial && Math.min(approval.score, denial.score) >= 0.4 * Math.max(approval.score, denial.score)
    && approval.hits.some((h) => h.signal === "approved-row" || h.signal === "approved")) {
    const mixedFlags: Flag[] = ["mixed"];
    if (programs.length > 1) mixedFlags.push("combined");
    return { type: "approval", confidence: "high", flags: mixedFlags, ranked: ranked.map(strip), alsoMentions: ["denied"] };
  }
  const top = eligible[0];
  if (!top) {
    return { type: "other", confidence: "low", flags: [], ranked: ranked.map(strip), alsoMentions: [] };
  }
  const second = eligible[1];
  const clear = !second || top.score - second.score >= 4 || top.score >= 1.6 * second.score;
  const topFlags = new Set<Flag>(flags.get(top.type) ?? []);
  if (procedural && (top.type === "denied" || top.type === "adverse")) topFlags.add("procedural");
  if (programs.length > 1) topFlags.add("combined");
  const alsoMentions = eligible.slice(1).filter((r) => r.score >= 0.5 * top.score).map((r) => r.type);

  return {
    type: top.type,
    confidence: clear ? "high" : "medium",
    flags: [...topFlags],
    ranked: ranked.map(strip),
    alsoMentions,
  };
}
