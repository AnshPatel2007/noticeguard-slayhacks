const fs = require("fs");
let p = "src/ingest/variants.ts", s = fs.readFileSync(p, "utf8");
const sub = (a, b) => { if (s.split(a).length !== 2) throw new Error("anchor: " + a.slice(0, 70)); s = s.replace(a, b); };
sub(`//   OFF  : no normalization (the original preparation).`, `//   N3   : U's background, plus the same flattening as N2N3 (relative to U's own paper level).
//   OFF  : no normalization (the original preparation).`);
sub(`export interface PrepStat { w: number; h: number; f: number; sw: number; sh: number; P: number; U: number; small: Float32Array; variant: string }`,
`export interface PrepStat { w: number; h: number; f: number; sw: number; sh: number; P: number; U: number; small: Float32Array; variant: string; hist: number[] }`);
sub(`  const stat: PrepStat = { w: width, h: height, f, sw, sh, P, U, small: bright, variant };`,
`  // Share of the image by background brightness relative to the paper level, in 0.05 steps (last bin: 1.2+).
  const hist = new Array(25).fill(0);
  for (const v of bright) hist[Math.min(24, Math.floor((v / P) / 0.05))] += 1 / bright.length;
  const stat: PrepStat = { w: width, h: height, f, sw, sh, P, U, small: bright, variant, hist: hist.map((x) => Math.round(x * 1000) / 1000) };`);
sub(`  const bgSmall = variant === "U" ? blur3(blockStat(gray, width, height, f, sw, sh, false)) : bright;`,
`  const bgSmall = variant === "U" || variant === "N3" ? blur3(blockStat(gray, width, height, f, sw, sh, false)) : bright;
  const Pv = variant === "U" || variant === "N3" ? Math.max(1, Float32Array.from(bgSmall).sort()[Math.floor(bgSmall.length * 0.95)]!) : P;`);
sub(`      if (variant === "N2N3") {
        const t = Math.min(1, Math.max(0, (bg / P - FLAT_BELOW) / (NORMAL_ABOVE - FLAT_BELOW)));`,
`      if (variant === "N2N3" || variant === "N3") {
        const t = Math.min(1, Math.max(0, (bg / Pv - FLAT_BELOW) / (NORMAL_ABOVE - FLAT_BELOW)));`);
fs.writeFileSync(p, s);
p = "e2e/photo-eval.spec.ts"; s = fs.readFileSync(p, "utf8");
sub(`return S.map((s, i) => ({ variant: s.variant, w: s.w, h: s.h, P: Math.round(s.P), U: Math.round(s.U * 1000) / 1000, r:`,
`return S.map((s, i) => ({ variant: s.variant, w: s.w, h: s.h, P: Math.round(s.P), U: Math.round(s.U * 1000) / 1000, hist: (s as { hist?: number[] }).hist, r:`);
fs.writeFileSync(p, s);
console.log("patched");
