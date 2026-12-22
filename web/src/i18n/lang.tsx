"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Lang } from "@/engine/types";
import type { MessageKey } from "./en";
import type { MessageRef, Param } from "@/engine/plan/types";
import { formatDate, formatTime, t as translate } from "./t";

const KEY = "ng.lang";
const listeners = new Set<() => void>();

function read(): Lang {
  try {
    return localStorage.getItem(KEY) === "es" ? "es" : "en";
  } catch {
    return "en";
  }
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

export function setLang(lang: Lang) {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Private modes can refuse storage; the choice still applies to this page.
  }
  document.documentElement.lang = lang;
  for (const l of listeners) l();
}

export function useLang() {
  const lang = useSyncExternalStore(subscribe, read, () => "en" as Lang);
  const t = useCallback((ref: MessageRef | MessageKey, params?: Record<string, Param>) => translate(lang, ref, params), [lang]);
  return useMemo(() => ({
    lang,
    setLang,
    t,
    date: (iso: string, style?: "long" | "plain" | "short" | "weekday") => formatDate(iso, lang, style),
    time: (hhmm: string) => formatTime(hhmm, lang),
  }), [lang, t]);
}
