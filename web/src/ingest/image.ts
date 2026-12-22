// Prepares a photo for reading, in the browser: fixes camera rotation, scales it to a size OCR
// reads well, and makes a high-contrast grayscale copy for the reader. The colour copy is kept
// in memory (an object URL) so the confirm screen can show a crop of the key date.

/**
 * Longest side of the image OCR reads. 3200 px keeps a phone photo of a whole page near 200 dpi:
 * in the Dec 14 photo evaluation, letters photographed from farther away went from a 29% to a
 * 5% character error rate compared with 2200 px, at about 1.5x the reading time. 3200 x 2400
 * stays well inside mobile browsers' canvas limits. The evaluation can try other sizes.
 */
const MAX_SIDE = (globalThis as { __ngOcrMaxSide?: number }).__ngOcrMaxSide ?? 3200;

export interface PreparedImage {
  /** Grayscale, contrast-stretched canvas for OCR. */
  ocr: HTMLCanvasElement;
  /** Object URL of the colour copy at the same size (for crops). */
  url: string;
  width: number;
  height: number;
}

export async function prepareImage(file: Blob): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const colour = document.createElement("canvas");
  colour.width = width;
  colour.height = height;
  const cctx = colour.getContext("2d")!;
  cctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const url = URL.createObjectURL(await new Promise<Blob>((resolve, reject) =>
    colour.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode image"))), "image/jpeg", 0.85)));

  const ocr = document.createElement("canvas");
  ocr.width = width;
  ocr.height = height;
  const octx = ocr.getContext("2d")!;
  const img = cctx.getImageData(0, 0, width, height);
  const px = img.data;
  // Grayscale, then stretch contrast between the 2nd and 98th percentile of brightness.
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) {
    const g = Math.round(0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!);
    px[i] = px[i + 1] = px[i + 2] = g;
    hist[g]! += 1;
  }
  const total = width * height;
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]!; if (acc >= total * 0.02) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]!; if (acc >= total * 0.02) { hi = v; break; } }
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.max(0, Math.min(255, Math.round(((px[i]! - lo) * 255) / range)));
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  octx.putImageData(img, 0, 0);
  return { ocr, url, width, height };
}
