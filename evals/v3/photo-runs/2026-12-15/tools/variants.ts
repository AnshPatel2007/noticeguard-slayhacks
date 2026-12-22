// SCRATCH COPY ONLY (experiments for the owner's items 2 and 3, 2026-12-15). Not in the app.
//
// Variants of background normalization, chosen before any run:
//   U    : the current normalization (block mean, blur, divide), for reference.
//   N2   : the background is estimated from each block's BRIGHTER pixels (mean of its brightest
//          eighth), then a small max filter (radius 2 blocks), then the same blur. Text can no
//          longer darken the estimate, so dense small text keeps its contrast, and the paper
//          side of a page edge pushes outward over the dark surroundings.
//   N2N3 : N2, plus areas far darker than the page (a bezel, a table) are flattened to the page's
//          background brightness with a gradual edge: background below 30% of the paper level is
//          flat, above 50% is normalized, smooth in between. They stop producing junk words.
//   N3   : U's background, plus the same flattening as N2N3 (relative to U's own paper level).
//   N3b  : N3 with a wide safety margin: flat only below 20% of the paper level, normalized above 30%
//          (the dimmest letter text seen on the development photos sat at 42%).
//   OFF  : no normalization (the original preparation).
// Every variant records, for the adaptive rule and the safety margin: the paper level P (95th
// percentile of the N2 background), the unevenness U of the lit area (1 - p10/p90 of the N2
// background where it is at least 50% of P), and the N2 background map for per-word ratios.

const TARGET = 235;
const FLAT_BELOW = 0.3, NORMAL_ABOVE = 0.5;

export interface PrepStat { w: number; h: number; f: number; sw: number; sh: number; P: number; U: number; small: Float32Array; variant: string; hist: number[] }

export function prepareGray(gray: Uint8ClampedArray, width: number, height: number, variant: string): { out: Uint8ClampedArray; stat: PrepStat } {
  const f = Math.max(1, Math.round(Math.max(width, height) / 400));
  const sw = Math.ceil(width / f), sh = Math.ceil(height / f);
  const sigma = Math.max(8, Math.round(Math.max(width, height) / 64)) / f;
  const k = Math.max(1, Math.round(sigma));
  const blur3 = (a: Float32Array) => { let s = a; for (let p = 0; p < 3; p++) s = boxBlur(boxBlur(s, sw, sh, k, true), sw, sh, k, false); return s; };

  const bright = blur3(dilate(blockStat(gray, width, height, f, sw, sh, true), sw, sh, 2));
  const sorted = Float32Array.from(bright).sort();
  const P = Math.max(1, sorted[Math.floor(sorted.length * 0.95)]!);
  const lit = Array.from(bright).filter((v) => v >= 0.5 * P).sort((a, b) => a - b);
  const U = lit.length ? 1 - lit[Math.floor(lit.length * 0.1)]! / Math.max(1, lit[Math.floor(lit.length * 0.9)]!) : 0;
  // Share of the image by background brightness relative to the paper level, in 0.05 steps (last bin: 1.2+).
  const hist = new Array(25).fill(0);
  for (const v of bright) hist[Math.min(24, Math.floor((v / P) / 0.05))] += 1 / bright.length;
  const stat: PrepStat = { w: width, h: height, f, sw, sh, P, U, small: bright, variant, hist: hist.map((x) => Math.round(x * 1000) / 1000) };

  if (variant === "OFF") return { out: gray, stat };
  const meanBg = variant === "U" || variant === "N3" || variant === "N3b";
  const bgSmall = meanBg ? blur3(blockStat(gray, width, height, f, sw, sh, false)) : bright;
  const Pv = meanBg ? Math.max(1, Float32Array.from(bgSmall).sort()[Math.floor(bgSmall.length * 0.95)]!) : P;
  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(sh - 1, Math.max(0, (y + 0.5) / f - 0.5));
    const y0 = Math.floor(sy), y1 = Math.min(sh - 1, y0 + 1), fy = sy - y0;
    for (let x = 0; x < width; x++) {
      const sx = Math.min(sw - 1, Math.max(0, (x + 0.5) / f - 0.5));
      const x0 = Math.floor(sx), x1 = Math.min(sw - 1, x0 + 1), fx = sx - x0;
      const bg = (bgSmall[y0 * sw + x0]! * (1 - fx) + bgSmall[y0 * sw + x1]! * fx) * (1 - fy)
        + (bgSmall[y1 * sw + x0]! * (1 - fx) + bgSmall[y1 * sw + x1]! * fx) * fy;
      const g = gray[y * width + x]!;
      let v = (g / Math.max(1, bg)) * TARGET;
      if (variant === "N2N3" || variant === "N3" || variant === "N3b") {
        const lo = variant === "N3b" ? 0.2 : FLAT_BELOW, hi = variant === "N3b" ? 0.3 : NORMAL_ABOVE;
        const t = Math.min(1, Math.max(0, (bg / Pv - lo) / (hi - lo)));
        const w = t * t * (3 - 2 * t);
        v = w * v + (1 - w) * TARGET;
      }
      out[y * width + x] = Math.round(v);
    }
  }
  return { out, stat };
}

/** Per-block mean (bright=false) or mean of the brightest eighth (bright=true). */
function blockStat(gray: ArrayLike<number>, width: number, height: number, f: number, sw: number, sh: number, bright: boolean): Float32Array {
  const small = new Float32Array(sw * sh);
  const buf = new Uint8Array(f * f);
  for (let by = 0; by < sh; by++) {
    for (let bx = 0; bx < sw; bx++) {
      let n = 0, sum = 0;
      for (let y = by * f; y < Math.min(height, by * f + f); y++) for (let x = bx * f; x < Math.min(width, bx * f + f); x++) { const g = gray[y * width + x]!; buf[n++] = g; sum += g; }
      if (!n) continue;
      if (!bright) { small[by * sw + bx] = sum / n; continue; }
      const part = buf.subarray(0, n).sort();
      const top = Math.max(1, Math.floor(n / 8));
      let s = 0; for (let i = n - top; i < n; i++) s += part[i]!;
      small[by * sw + bx] = s / top;
    }
  }
  return small;
}

/** Max filter of radius r, rows then columns. */
function dilate(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length), dst = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) m = Math.max(m, src[y * w + i]!); tmp[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let i = Math.max(0, y - r); i <= Math.min(h - 1, y + r); i++) m = Math.max(m, tmp[i * w + x]!); dst[y * w + x] = m; }
  return dst;
}

function boxBlur(src: Float32Array, w: number, h: number, k: number, horizontal: boolean): Float32Array {
  const dst = new Float32Array(src.length);
  const n = horizontal ? w : h, lines = horizontal ? h : w;
  const at = (line: number, i: number) => (horizontal ? line * w + i : i * w + line);
  const size = 2 * k + 1;
  for (let line = 0; line < lines; line++) {
    let sum = 0;
    for (let i = -k; i <= k; i++) sum += src[at(line, Math.min(n - 1, Math.max(0, i)))]!;
    for (let i = 0; i < n; i++) {
      dst[at(line, i)] = sum / size;
      sum += src[at(line, Math.min(n - 1, i + k + 1))]! - src[at(line, Math.max(0, i - k))]!;
    }
  }
  return dst;
}
