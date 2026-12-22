// False "we couldn't find…" claims (shown but the letter has the element) / all shown, per set, before -> after.
import { readFileSync, existsSync } from "node:fs";
const S = "<scratch>";
const n = (f: string) => {
  const p = `${S}/${f}`; if (!existsSync(p)) return "-";
  const r = JSON.parse(readFileSync(p, "utf8"));
  return `${r.rows.reduce((s: number, x: any) => s + x.missingFalse.length, 0)}/${r.rows.reduce((s: number, x: any) => s + x.missingShown.length, 0)}`;
};
for (const c of ["typed", "flat", "tilted", "shadow", "blurry", "far", "screen"]) {
  const pc = c === "screen" ? "screen--confirm.json" : `${c}-c.json`;
  const pca = c === "screen" ? "screen--continue-anyway.json" : `${c}-ca.json`;
  console.log(`${c.padEnd(7)} false/shown: normal ${n(`pre/${c}.json`)} -> ${n(`fin/${c}.json`)} | continue anyway ${n(`pre/${pca}`)} -> ${n(`fin/${c}-ca.json`)} | confirm ${n(`pre/${pc}`)} -> ${n(`fin/${c}-c.json`)}`);
}
