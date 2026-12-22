// Finds U.S. phone numbers in a page view and labels each one from the words around it, so the
// plan can say which number reaches the person's benefits office. Only numbers printed in the
// letter are ever offered as "call" buttons; nothing is looked up or invented.

import type { TextView } from "../text/view.ts";

export type PhoneLabel = "office" | "hearings" | "legalAid" | "tty" | "fax" | "fraud" | "ebt" | "other";

export interface PhoneHit {
  start: number;
  end: number;
  text: string;
  /** 10 digits, or 3 for "711". */
  digits: string;
  ext?: string;
  display: string;
  tollFree: boolean;
  label: PhoneLabel;
}

const TEN_DIGIT = /(?<![\d])(?:\+?1[\s.-]?)?(?:\((\d{3})\)|(\d{3}))[\s.-]?(\d{3})[\s.-](\d{4})(?![\d])(?:\s*(?:ext\.?|x|extension|ext:)\s*(\d{1,5}))?/gi;
const RELAY = /(?<![\d-])711(?![\d-])/g;
const TOLL_FREE = new Set(["800", "833", "844", "855", "866", "877", "888"]);

// Strong cues name who answers the number; the closest strong cue wins. Weak cues ("call",
// "phone", "questions") only say "this is a number to call", so they count as the office only
// when no strong cue is nearby.
const STRONG: [PhoneLabel, RegExp][] = [
  ["fax", /\b(fax|facsímil|facsimil)\b/gi],
  ["tty", /\b(tty|tdd|relay|hearing[- ]impaired|deaf|sordos)\b/gi],
  ["fraud", /\b(fraud|fraude)\b/gi],
  // "Legal Help Line" ends where "help line" (an office cue) does; legal aid comes first, so it wins the tie.
  ["legalAid", /\b(legal aid|legal services|legal help(?: ?line)?|free legal|lawyer|attorney|abogad[oa]s?|ayuda legal|servicios legales)\b/gi],
  // The longer form first: "Fair Hearings Office" must end where "Office" (an office cue) does.
  ["hearings", /\b((?:fair )?hearings? (?:office|unit|request|line|section)|fair hearings?|(?:ask|asking|request|requesting) (?:for )?a (?:fair )?hearing|appeals?|audiencias?|apelaci[oó]n)\b/gi],
  ["ebt", /\b(ebt|lost (?:or stolen )?card|card services|tarjeta|balance)\b/gi],
  // "Member Services" is a health plan's own line, used for its appeals too.
  ["office", /\b(office|caseworker|case worker|worker|local|county|customer service|member services?|servicios? (?:al|para) miembros|help ?line|helpline|call center|change center|service center|oficina|trabajador(?:a)?|department|departamento|agency|agencia)\b/gi],
];
const WEAK = /\b(call|phone|telephone|contact us|call us|questions?|llámenos|llamenos|llame|teléfono|telefono|preguntas)\b/gi;

/** A label for an identifier right before a number: then the number is not a phone number. */
const ID_LABEL = /\b(case|client|member|customer|account|recipient|household|policy|claim|reference|ref|application|caso|cliente|miembro|cuenta)\s*(number|no\.?|num\.?|#|id|n[uú]mero)?\s*[:#]?\s*$|\b(id|ssn|social security( number)?|n[uú]mero de caso)\s*(number|no\.?|#)?\s*[:#]?\s*$/i;

/**
 * "We will call you at (413) 555-0185": the person's own number, not one to call. Left out, so a
 * "Call your office" button can never dial the person's own phone.
 */
const YOUR_NUMBER = /\b(call(?:s|ing)? you (?:at|on)|reach you at|text you at|le llamaremos (?:al|a)|lo llamaremos (?:al|a)|la llamaremos (?:al|a))\s*[:#]?\s*$/i;

function labelFor(text: string, at: number): PhoneLabel {
  const lineStart = Math.max(text.lastIndexOf("\n", at - 1) + 1, at - 120);
  const before = text.slice(lineStart, at);
  const nextBreak = text.indexOf("\n", at);
  const after = text.slice(at, nextBreak < 0 ? Math.min(text.length, at + 60) : Math.min(nextBreak, at + 60));
  let best: { label: PhoneLabel; distance: number } | null = null;
  for (const [label, re] of STRONG) {
    for (const m of before.matchAll(re)) {
      const distance = before.length - (m.index! + m[0].length);
      if (!best || distance < best.distance) best = { label, distance };
    }
    for (const m of after.matchAll(re)) {
      // "1-800-555-0199 (TTY: 711)": a cue followed by another number labels that number.
      if (/^\s*[:#-]?\s*\(?\d/.test(after.slice(m.index! + m[0].length))) continue;
      const distance = m.index! + 15; // a cue after the number counts, but less than one before it
      if (!best || distance < best.distance) best = { label, distance };
    }
  }
  // "Fax your papers to … or call (217) 555-0142": a nearer "call" means this one is a phone line.
  if (best?.label === "fax") {
    let nearestWeak = Infinity;
    for (const m of before.matchAll(WEAK)) nearestWeak = Math.min(nearestWeak, before.length - (m.index! + m[0].length));
    if (nearestWeak < best.distance) return "office";
  }
  if (best) return best.label;
  WEAK.lastIndex = 0;
  return WEAK.test(before) || WEAK.test(after) ? "office" : "other";
}

export function findPhones(view: TextView): PhoneHit[] {
  const text = view.text;
  const hits: PhoneHit[] = [];
  for (const m of text.matchAll(TEN_DIGIT)) {
    const area = m[1] ?? m[2]!;
    const digits = `${area}${m[3]}${m[4]}`;
    if (area.startsWith("0") || area.startsWith("1")) continue; // not a valid U.S. area code
    // "Case Number: 217-555-0123" is an identifier, not a number to call.
    const lineStart = text.lastIndexOf("\n", m.index! - 1) + 1;
    if (ID_LABEL.test(text.slice(Math.max(lineStart, m.index! - 40), m.index!))) continue;
    if (YOUR_NUMBER.test(text.slice(Math.max(0, m.index! - 40), m.index!))) continue;
    hits.push({
      start: m.index!,
      end: m.index! + m[0].length,
      text: m[0],
      digits,
      ext: m[5],
      display: `(${area}) ${m[3]}-${m[4]}${m[5] ? ` ext. ${m[5]}` : ""}`,
      tollFree: TOLL_FREE.has(area),
      label: labelFor(text, m.index!),
    });
  }
  for (const m of text.matchAll(RELAY)) {
    const context = text.slice(Math.max(0, m.index! - 60), m.index! + 20);
    if (!/\b(tty|tdd|relay|hearing|deaf|sordos|call|llame|dial|marque)\b/i.test(context)) continue;
    hits.push({ start: m.index!, end: m.index! + 3, text: "711", digits: "711", display: "711", tollFree: true, label: "tty" });
  }
  return hits.sort((a, b) => a.start - b.start);
}

/** `tel:` link value for a phone hit (extensions use a pause). */
export function telHref(hit: Pick<PhoneHit, "digits" | "ext">): string {
  const base = hit.digits.length === 10 ? `+1${hit.digits}` : hit.digits;
  return `tel:${base}${hit.ext ? `,${hit.ext}` : ""}`;
}
