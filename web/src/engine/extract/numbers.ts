// Money amounts and "within N days" windows.

import type { TextView } from "../text/view.ts";

export interface MoneyHit {
  start: number;
  end: number;
  text: string;
  cents: number;
}

const MONEY = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?(?![\d,])/g;

export function findMoney(view: TextView): MoneyHit[] {
  const out: MoneyHit[] = [];
  for (const m of view.text.matchAll(MONEY)) {
    const dollars = Number(m[1]!.replace(/,/g, ""));
    out.push({ start: m.index!, end: m.index! + m[0].length, text: m[0], cents: dollars * 100 + Number(m[2] ?? 0) });
  }
  return out;
}

export function formatMoney(cents: number, lang: "en" | "es" = "en"): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat(lang === "es" ? "es-US" : "en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2,
  }).format(cents / 100);
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty-five": 45,
  sixty: 60, ninety: 90, "one hundred twenty": 120, uno: 1, cinco: 5, diez: 10, quince: 15, veinte: 20,
  treinta: 30, cuarenta: 40, sesenta: 60, noventa: 90,
};
const NUMBER_WORD = Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join("|");

export type DayUnit = "calendar" | "business";
export type DayAnchor = "notice" | "mailed" | "received" | "action" | "unknown";

export interface DaysHit {
  start: number;
  end: number;
  text: string;
  days: number;
  unit: DayUnit;
  anchor: DayAnchor;
}

// "ninety (90) days", "90 calendar days", "10 business days", "30 días", "treinta (30) días hábiles".
const DAYS = new RegExp(
  `(?<![\\w])(?:(${NUMBER_WORD})\\s*\\((\\d{1,3})\\)|(\\d{1,3})|(${NUMBER_WORD}))\\s+(calendar\\s+|business\\s+|working\\s+|work\\s+)?(?:d[ií]as?|days?)(\\s+(?:h[aá]biles|calendario|naturales))?`,
  "gi",
);

function anchorOf(after: string): DayAnchor {
  const a = after.toLowerCase();
  if (/^\s*(of|from|after)\s+(the\s+)?(date\s+(of|on)\s+)?(this|the|our)\s+(notice|letter|form)|^\s*(of|from)\s+(the\s+)?(notice|letter)\s+date|^\s*(a partir de|desde|despu[eé]s de)\s+la\s+fecha\s+de\s+(este|esta)\s+(aviso|carta|notificaci[oó]n)|^\s*(de|desde)\s+la\s+fecha\s+de\s+(este|esta)/.test(a)) return "notice";
  if (/^\s*(of|from|after)\s+(the\s+)?(date\s+)?(this\s+(notice|letter)\s+(was|is)\s+mailed|mailing|the\s+mailing\s+date)/.test(a)) return "mailed";
  if (/^\s*(of|from|after)\s+(the\s+date\s+)?(you\s+(get|receive|received)|receipt|receiving)/.test(a)) return "received";
  if (/^\s*(of|from|after|before)\s+(the\s+)?(date\s+of\s+(the\s+)?action|action|effective\s+date|change)/.test(a)) return "action";
  // "within 90 days after your coverage ends" counts from the date the coverage ends.
  if (/^\s*(after|from|of)\s+(the\s+date\s+)?((your|the)\s+)?(coverage|benefits|case|eligibility|assistance)\s+(ends|ended|stops|stopped|closes|closed|is terminated|was terminated)|^\s*(after|from|of)\s+(the\s+)?(date\s+of\s+)?(termination|closure|closing)|^\s*despu[eé]s\s+de\s+que\s+(termine|terminen|se cierre)/.test(a)) return "action";
  return "unknown";
}

export function findDays(view: TextView): DaysHit[] {
  const out: DaysHit[] = [];
  for (const m of view.text.matchAll(DAYS)) {
    const days = m[2] ? Number(m[2]) : m[3] ? Number(m[3]) : NUMBER_WORDS[(m[1] ?? m[4] ?? "").toLowerCase()];
    if (!days || days > 366) continue;
    const unitWord = (m[5] ?? "") + (m[6] ?? "");
    const unit: DayUnit = /business|working|work|h[aá]biles/i.test(unitWord) ? "business" : "calendar";
    const end = m.index! + m[0].length;
    out.push({ start: m.index!, end, text: m[0], days, unit, anchor: anchorOf(view.text.slice(end, end + 70)) });
  }
  return out;
}
