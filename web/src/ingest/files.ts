// Identifies an uploaded file by its first bytes (not its name), and enforces size limits.

export type FileKind = "pdf" | "image" | "text" | "unknown";

export const LIMITS = { bytes: 20 * 1024 * 1024, pdfPages: 12, photos: 8 } as const;

/**
 * True for an iPhone-style HEIC/HEIF photo (an ISO-BMFF "ftyp" box with a HEIF brand). Chrome on
 * Windows and Android can't decode these, so the person is told why instead of a generic error.
 */
export async function isHeic(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  return ascii(4, 8) === "ftyp" && ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1", "heif"].includes(ascii(8, 12));
}

export async function sniff(file: File): Promise<FileKind> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const starts = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46)) return "pdf"; // %PDF
  if (starts(0xff, 0xd8, 0xff)) return "image"; // JPEG
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image"; // PNG
  if (starts(0x52, 0x49, 0x46, 0x46) && head[8] === 0x57 && head[9] === 0x45) return "image"; // WEBP
  if (file.type.startsWith("image/")) return "image"; // e.g. HEIC, which the browser may still decode
  if (file.type.startsWith("text/") || /\.txt$/i.test(file.name)) return "text";
  return "unknown";
}
