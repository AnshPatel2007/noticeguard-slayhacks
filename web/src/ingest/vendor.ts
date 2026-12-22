// Where the in-browser reading tools are served from (same origin, see scripts/vendor-assets.mjs).
// vendor.test.ts checks these versions against the installed packages.

export const VENDOR = {
  tesseract: "7.0.0",
  tesseractCore: "7.0.0",
  tessdata: "1.0.0",
  pdfjs: "6.5.438",
} as const;

export const PATHS = {
  tesseractWorker: `/vendor/tesseract.js@${VENDOR.tesseract}/worker.min.js`,
  tesseractCore: `/vendor/tesseract.js-core@${VENDOR.tesseractCore}/`,
  tessdata: `/vendor/tessdata@${VENDOR.tessdata}/`,
  pdfWorker: `/vendor/pdfjs-dist@${VENDOR.pdfjs}/pdf.worker.min.mjs`,
  pdfCmaps: `/vendor/pdfjs-dist@${VENDOR.pdfjs}/cmaps/`,
  pdfFonts: `/vendor/pdfjs-dist@${VENDOR.pdfjs}/standard_fonts/`,
  pdfWasm: `/vendor/pdfjs-dist@${VENDOR.pdfjs}/wasm/`,
} as const;

/** Approximate one-time download for the first photo, in MB (worker + one core build + English model). */
export const FIRST_PHOTO_MB = 7;
