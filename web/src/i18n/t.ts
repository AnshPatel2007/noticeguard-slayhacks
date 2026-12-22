// Turns message keys and parameters into text, and formats dates, times and money for the
// person's language. Pure: no React, so the engine's tests and the interface share it.

import { en, type MessageKey } from "./en.ts";
import { es } from "./es.ts";
import type { Lang } from "../engine/types.ts";
import type { MessageRef, Param } from "../engine/plan/types.ts";

export const messages: Record<Lang, Record<MessageKey, string>> = { en, es };

export function t(lang: Lang, ref: MessageRef | MessageKey, params?: Record<string, Param>): string {
  const key = typeof ref === "string" ? ref : ref.key;
  const values = typeof ref === "string" ? params : { ...ref.params, ...params };
  const template = messages[lang][key] ?? en[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = values?.[name];
    if (value === undefined) return whole;
    return typeof value === "object" ? t(lang, value) : String(value);
  });
}

const LOCALE: Record<Lang, string> = { en: "en-US", es: "es-US" };

function utc(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d, 12);
}

/**
 * "Friday, January 8, 2027" / "viernes, 8 de enero de 2027". Never shifted by time zones.
 * "plain" leaves out the weekday: use it when repeating the letter's own words, so a quote
 * never shows a weekday the letter didn't print.
 */
export function formatDate(iso: string, lang: Lang, style: "long" | "plain" | "short" | "weekday" = "long"): string {
  const options: Intl.DateTimeFormatOptions = style === "long"
    ? { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }
    : style === "plain" ? { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }
      : style === "short" ? { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }
        : { weekday: "long", timeZone: "UTC" };
  return new Intl.DateTimeFormat(LOCALE[lang], options).format(utc(iso));
}

/** "10:30 AM" / "10:30 a. m." from "10:30". */
export function formatTime(hhmm: string, lang: Lang): string {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return new Intl.DateTimeFormat(LOCALE[lang], { hour: "numeric", minute: "2-digit", timeZone: "UTC" })
    .format(Date.UTC(2000, 0, 1, h, m));
}
