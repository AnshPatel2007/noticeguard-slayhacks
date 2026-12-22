"use client";

// Chrome's built-in Prompt API (Gemini Nano, desktop Chrome 138+ with the model available).
// Google says the model runs on the device; the page never sends the letter anywhere. Adapted
// from the earlier agency tool's tested integration (frontend/src/components/reviewer/ondevice.tsx).

import type { SecondReaderPrompt } from "@/engine/second-reader";

/**
 * Off until the pre-registered development gate passes (evals/v3/protocol/metrics.md):
 * at least one true catch, and false flags on no more than 10% of development letters.
 */
export const SECOND_READER_ENABLED = false;

export type NanoAvailability = "unavailable" | "downloadable" | "downloading" | "available" | "unsupported";
interface Session { prompt(input: string, options?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>; destroy(): void }
interface Monitor { addEventListener(type: "downloadprogress", listener: (event: { loaded: number }) => void): void }
interface Api { availability(options?: object): Promise<Exclude<NanoAvailability, "unsupported">>; create(options?: object): Promise<Session> }

const OPTIONS = {
  expectedInputs: [{ type: "text", languages: ["en", "es"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

const api = () => (globalThis as unknown as { LanguageModel?: Api }).LanguageModel;

export async function nanoAvailability(): Promise<NanoAvailability> {
  const model = api();
  if (!model) return "unsupported";
  try {
    return await model.availability(OPTIONS);
  } catch {
    return "unavailable";
  }
}

/** Asks the model once, in a fresh session. Must start from a click (a download may follow). */
export async function askNano(prompt: SecondReaderPrompt, onDownload?: (loaded: number) => void, signal?: AbortSignal): Promise<string> {
  const model = api();
  if (!model) throw new Error("Chrome's built-in AI is not available in this browser.");
  const session = await model.create({
    ...OPTIONS,
    initialPrompts: [{ role: "system", content: prompt.system }],
    monitor(m: Monitor) { m.addEventListener("downloadprogress", (event) => onDownload?.(event.loaded)); },
    signal,
  });
  try {
    return await session.prompt(prompt.user, { responseConstraint: prompt.schema, signal });
  } finally {
    session.destroy();
  }
}
