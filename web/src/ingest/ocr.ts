// Reads text from a photo with tesseract.js, entirely in the browser. The engine (WebAssembly)
// and language models are served from this site (no CDN). Each word keeps its confidence and its
// box, so weak readings become "please check" and the key date can be shown as a crop.

import type { Lang, Page } from "@/engine/types";
import { PATHS } from "./vendor";
import { layoutLines, type Line, type TsWord } from "./layout";

export type OcrProgress = (status: "tools" | "reading", progress: number) => void;

type Worker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
let workerPromise: Promise<Worker> | null = null;
let workerLangs = "";

async function getWorker(lang: Lang, onProgress?: OcrProgress): Promise<Worker> {
  const langs = lang === "es" ? "spa+eng" : "eng";
  if (workerPromise && workerLangs === langs) return workerPromise;
  if (workerPromise) (await workerPromise).terminate();
  workerLangs = langs;
  workerPromise = (async () => {
    const { createWorker, OEM } = await import("tesseract.js");
    return createWorker(langs.split("+"), OEM.LSTM_ONLY, {
      workerPath: PATHS.tesseractWorker,
      corePath: PATHS.tesseractCore,
      langPath: PATHS.tessdata,
      workerBlobURL: false,
      logger: (m: { status: string; progress: number }) => {
        if (/loading|initializ/i.test(m.status)) onProgress?.("tools", m.progress);
        else if (/recogniz/i.test(m.status)) onProgress?.("reading", m.progress);
      },
    });
  })();
  return workerPromise;
}

/** Starts fetching the reading tools early (for example while the person frames a photo). */
export function warmUpOcr(lang: Lang) {
  void getWorker(lang).catch(() => {
    workerPromise = null;
  });
}

interface TsLine { words: TsWord[] }
interface TsParagraph { lines: TsLine[] }
interface TsBlock { paragraphs: TsParagraph[] }

export async function readImage(image: HTMLCanvasElement, n: number, lang: Lang, onProgress?: OcrProgress): Promise<Page> {
  const worker = await getWorker(lang, onProgress);
  const { data } = await worker.recognize(image, {}, { text: true, blocks: true });
  const blocks = (data as unknown as { blocks?: TsBlock[] }).blocks ?? [];
  const lines: Line[] = blocks.flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).filter((l) => l.words.length)
    .map((l) => ({ words: l.words, y0: Math.min(...l.words.map((w) => w.bbox.y0)), y1: Math.max(...l.words.map((w) => w.bbox.y1)) }));
  const { raw: laidOut, words } = layoutLines(lines);
  // Fall back to plain text (with no word positions) if the layout came back empty.
  const raw = laidOut || data.text || "";
  const meanConf = words.length ? words.reduce((s, w) => s + w.conf, 0) / words.length : 0;
  return { n, source: "photo-ocr", raw, ocr: { meanConf, words, width: image.width, height: image.height } };
}
