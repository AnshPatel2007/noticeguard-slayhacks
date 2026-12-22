"use client";

// The letter being checked right now. It lives in memory and in this tab's session storage only,
// so a reload keeps it but closing the tab clears it. Nothing here is ever sent anywhere.
// We store the letter and the person's answers, never the plan: the plan is recomputed.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { z } from "zod";
import type { Answers } from "@/engine/plan/types";
import type { Letter } from "@/engine/types";

export interface PhotoPage {
  /** Object URL of the photo, for showing crops of key facts. Memory only; never stored. */
  url: string;
  width: number;
  height: number;
}

export interface Current {
  letter: Letter;
  answers: Answers;
  /** The person has checked the key facts (or there was nothing to check). */
  confirmed: boolean;
  source: "photo" | "pdf" | "paste" | "example";
  exampleId?: string;
}

const KEY = "ng.current";

const OcrWord = z.object({ start: z.number(), end: z.number(), conf: z.number(), box: z.tuple([z.number(), z.number(), z.number(), z.number()]) });
const Stored = z.object({
  letter: z.object({
    lang: z.enum(["en", "es"]),
    pages: z.array(z.object({
      n: z.number().int().positive(),
      source: z.enum(["paste", "pdf-text", "pdf-ocr", "photo-ocr", "example"]),
      raw: z.string().max(200_000),
      ocr: z.object({ meanConf: z.number(), words: z.array(OcrWord), width: z.number(), height: z.number() }).optional(),
    })).min(1).max(12),
  }),
  answers: z.object({
    type: z.string().optional(),
    dates: z.record(z.string(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
    allPages: z.boolean().optional(),
    phones: z.record(z.string().regex(/^\d{10}$/), z.string().regex(/^\d{10}$/)).optional(),
    noticeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
  confirmed: z.boolean(),
  source: z.enum(["photo", "pdf", "paste", "example"]),
  exampleId: z.string().optional(),
});

interface Store {
  current: Current | null;
  /** Session storage has been read (so "no letter" really means none). */
  ready: boolean;
  photos: PhotoPage[];
  start: (c: Omit<Current, "answers" | "confirmed">, photos?: PhotoPage[]) => void;
  update: (change: (c: Current) => Current) => void;
  clear: () => void;
}

const Ctx = createContext<Store | null>(null);

export function CurrentLetterProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<Current | null>(null);
  const [photos, setPhotos] = useState<PhotoPage[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      const parsed = raw ? Stored.safeParse(JSON.parse(raw)) : null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage once after hydration
      if (parsed?.success) setCurrent(parsed.data as Current);
    } catch {
      // Unreadable or blocked storage: start empty.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      if (current) sessionStorage.setItem(KEY, JSON.stringify(current));
      else sessionStorage.removeItem(KEY);
    } catch {
      // Storage full or blocked: the letter still works in memory for this page.
    }
  }, [current, ready]);

  const start = useCallback((c: Omit<Current, "answers" | "confirmed">, newPhotos: PhotoPage[] = []) => {
    setPhotos((old) => {
      for (const p of old) URL.revokeObjectURL(p.url);
      return newPhotos;
    });
    setCurrent({ ...c, answers: {}, confirmed: false });
  }, []);

  const update = useCallback((change: (c: Current) => Current) => {
    setCurrent((c) => (c ? change(c) : c));
  }, []);

  const clear = useCallback(() => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // ignore
    }
    for (const p of photos) URL.revokeObjectURL(p.url);
    // A full page load clears the letter from memory and from the page, not just from storage
    // (the Next.js docs advise a hard navigation for exactly this, as on sign-out).
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  }, [photos]);

  const value = useMemo(() => ({ current, ready, photos, start, update, clear }), [current, ready, photos, start, update, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCurrentLetter(): Store {
  const store = useContext(Ctx);
  if (!store) throw new Error("useCurrentLetter needs <CurrentLetterProvider>");
  return store;
}
