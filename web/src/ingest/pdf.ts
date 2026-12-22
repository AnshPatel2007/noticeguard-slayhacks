// Reads the text layer of a PDF in the browser with pdf.js. Nothing leaves the device. Pages with
// no text layer (scans) are reported so the person can take a photo instead.

import { LIMITS } from "./files";
import { PATHS } from "./vendor";

export interface PdfPageText {
  text: string;
  /** No usable text layer: probably a scanned image. */
  empty: boolean;
}

export class PdfTooLong extends Error {}

interface Item { str: string; x: number; y: number; w: number; h: number; eol: boolean }

/** Rebuilds lines from positioned text runs: same baseline → same line; big gaps → spaces. */
function toText(items: Item[]): string {
  const rows: Item[][] = [];
  for (const item of items.filter((i) => i.str.length > 0).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r[0]!.y - item.y) <= Math.max(2, item.h * 0.35));
    if (row) row.push(item);
    else rows.push([item]);
  }
  rows.sort((a, b) => b[0]!.y - a[0]!.y);
  const lines: string[] = [];
  let lastY: number | undefined;
  let lastH = 12;
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let line = "";
    let end = -Infinity;
    for (const item of row) {
      const gap = item.x - end;
      if (line && gap > Math.max(1, item.h * 0.15)) line += gap > item.h * 2.5 ? "   " : " ";
      line += item.str;
      end = item.x + item.w;
    }
    const y = row[0]!.y;
    if (lastY !== undefined && lastY - y > lastH * 1.9) lines.push(""); // a paragraph gap
    lines.push(line.replace(/\s+$/, ""));
    lastY = y;
    lastH = row[0]!.h || lastH;
  }
  return lines.join("\n");
}

export async function readPdf(file: File, onPage?: (n: number, total: number) => void): Promise<PdfPageText[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = PATHS.pdfWorker;
  const data = new Uint8Array(await file.arrayBuffer());
  // pdf.js 6 never uses eval, so the page's Content-Security-Policy needs no exception for it.
  const task = pdfjs.getDocument({
    data,
    cMapUrl: PATHS.pdfCmaps,
    cMapPacked: true,
    standardFontDataUrl: PATHS.pdfFonts,
    wasmUrl: PATHS.pdfWasm,
  });
  const doc = await task.promise;
  try {
    if (doc.numPages > LIMITS.pdfPages) throw new PdfTooLong(`${doc.numPages} pages`);
    const pages: PdfPageText[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      onPage?.(n, doc.numPages);
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const items: Item[] = [];
      for (const raw of content.items) {
        if (!("str" in raw)) continue;
        const [, , , d, e, f] = raw.transform as number[];
        items.push({ str: raw.str, x: e ?? 0, y: f ?? 0, w: raw.width, h: Math.abs(d ?? raw.height ?? 10), eol: raw.hasEOL });
      }
      const text = toText(items);
      pages.push({ text, empty: text.replace(/\s/g, "").length < 20 });
      page.cleanup();
    }
    return pages;
  } finally {
    void task.destroy();
  }
}
