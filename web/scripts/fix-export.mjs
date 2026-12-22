// Works around a Next.js static-export bug on Windows. The exporter names each route-segment
// prefetch file `__next<segment path with "/" replaced by ".">.txt`, but on Windows the segment
// path uses "\", which then becomes a folder: `check/__next.check/__PAGE__.txt` instead of
// `check/__next.check.__PAGE__.txt`. The browser asks for the dotted name and gets a 404.
// This renames such files to the dotted name. On Linux (Vercel) there is nothing to do.

import { existsSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "..", process.argv[2] ?? "out");
let moved = 0;

function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (!statSync(full).isDirectory()) continue;
    if (name.startsWith("__next.")) {
      for (const file of filesUnder(full)) {
        const dotted = `${name}.${relative(full, file).split(sep).join(".")}`;
        renameSync(file, join(dir, dotted));
        moved += 1;
      }
      rmSync(full, { recursive: true, force: true });
    } else {
      walk(full);
    }
  }
}

if (existsSync(out)) walk(out);
console.log(`fix-export: ${moved} segment file(s) renamed`);
