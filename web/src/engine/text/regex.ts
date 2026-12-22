/**
 * JavaScript's `\b` treats accented letters as non-word characters, so `completó\b` never
 * matches. Engine patterns use `\b` freely; this compiles them so that word boundaries also work
 * next to accented letters.
 *
 * Performance matters (letters are read on phones): a pattern with no accented characters keeps
 * the fast native `\b`. Elsewhere each `\b` becomes a single one-sided check, chosen by its place
 * in the pattern: before a word it is "no letter before", after a word "no letter after".
 */
const LETTER = String.raw`[\p{L}\p{N}_]`;
const START = String.raw`(?<!${LETTER})`;
const END = String.raw`(?!${LETTER})`;

export function unicodeRegExp(pattern: string, flags = "i"): RegExp {
  if (!/[^\x00-\x7F]/.test(pattern)) return new RegExp(pattern, flags);
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]!;
    if (ch === "\\") {
      const next = pattern[i + 1];
      if (next === "b") {
        out += isWordEnd(pattern, i) ? END : START;
        i += 1;
        continue;
      }
      out += ch + (next ?? "");
      i += 1;
      continue;
    }
    out += ch;
  }
  return new RegExp(out, `${flags}u`);
}

/**
 * Decides whether a `\b` closes a word ("no letter after") or opens one ("no letter before").
 * What follows is the reliable signal: a letter, digit, group or class opens a word; the end of
 * the pattern, `)`, `|`, a space, an escaped punctuation mark, a quantifier or a lookahead closes
 * one. Only when that is unclear does what comes before decide.
 */
function isWordEnd(pattern: string, at: number): boolean {
  const after = pattern.slice(at + 2);
  if (after === "") return true;
  if (/^(\)|\||\\[sSW.,:;\-$/]|[ .?*+{$,:;'"-]|\[\^|\(\?[=!])/.test(after)) return true;
  if (/^([\p{L}\p{N}_]|\(|\[|\\[dwpDP])/u.test(after)) return false;
  return /([\p{L}\p{N}_)\]]|\\[dw])$/u.test(pattern.slice(0, at));
}
