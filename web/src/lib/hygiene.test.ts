import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Guards against invisible control characters in source files (for example a "\b" that a script
// turned into a backspace inside a regular expression).
const src = fileURLToPath(new URL("..", import.meta.url));

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* files(full);
    else if (/\.(ts|tsx|css|json|mjs)$/.test(name)) yield full;
  }
}

test("source files contain no control characters other than tab, CR and LF", () => {
  const bad: string[] = [];
  for (const file of files(src)) {
    const text = readFileSync(file, "utf8");
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code < 32 && code !== 9 && code !== 10 && code !== 13) {
        bad.push(`${file} @${i} (0x${code.toString(16)})`);
        break;
      }
    }
  }
  assert.deepEqual(bad, []);
});
