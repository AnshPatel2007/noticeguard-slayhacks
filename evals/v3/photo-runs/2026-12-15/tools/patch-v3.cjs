const fs = require("fs");
const p = "src/ingest/variants.ts";
let s = fs.readFileSync(p, "utf8");
const sub = (a, b) => { if (s.split(a).length !== 2) throw new Error("anchor: " + a.slice(0, 70)); s = s.replace(a, b); };
sub(`//   OFF  : no normalization (the original preparation).`, `//   N3b  : N3 with a wide safety margin: flat only below 20% of the paper level, normalized above 30%
//          (the dimmest letter text seen on the development photos sat at 42%).
//   OFF  : no normalization (the original preparation).`);
sub(`  const bgSmall = variant === "U" || variant === "N3" ? blur3`, `  const meanBg = variant === "U" || variant === "N3" || variant === "N3b";
  const bgSmall = meanBg ? blur3`);
sub(`  const Pv = variant === "U" || variant === "N3" ? Math.max`, `  const Pv = meanBg ? Math.max`);
sub(`      if (variant === "N2N3" || variant === "N3") {
        const t = Math.min(1, Math.max(0, (bg / Pv - FLAT_BELOW) / (NORMAL_ABOVE - FLAT_BELOW)));`,
`      if (variant === "N2N3" || variant === "N3" || variant === "N3b") {
        const lo = variant === "N3b" ? 0.2 : FLAT_BELOW, hi = variant === "N3b" ? 0.3 : NORMAL_ABOVE;
        const t = Math.min(1, Math.max(0, (bg / Pv - lo) / (hi - lo)));`);
fs.writeFileSync(p, s);
console.log("patched");
