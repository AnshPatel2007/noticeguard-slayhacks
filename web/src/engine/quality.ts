// How well a photo was read. Shared by the engine (which marks every fact "please check" on a weak
// reading) and the capture screen (which offers a retake before showing a plan).

import type { Page } from "./types.ts";

/**
 * A photo with fewer than this share of words read with confidence 80+ is too unclear to trust.
 * Chosen on the Dec 14 development photo evaluation: it set aside every blurry photo and none of
 * the flat or shadowed ones, and 18 of the 23 photos whose plans had a harmful error.
 */
export const WEAK_PHOTO = 0.75;

/** Share of OCR words read with confidence 80 or more; 1 when nothing was read by OCR. */
export function photoQuality(pages: Pick<Page, "ocr">[]): number {
  const words = pages.flatMap((p) => p.ocr?.words ?? []);
  return words.length ? words.filter((w) => w.conf >= 80).length / words.length : 1;
}
