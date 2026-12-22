// The papers a letter asks for. Items come from list lines (bullets, numbers, check boxes) that
// follow a cue such as "We need" or "Please send". On check-box forms only marked boxes count;
// a mark we can't read is kept and flagged, never silently dropped.

import type { TextView } from "../text/view.ts";
import { unicodeRegExp } from "../text/regex.ts";

export interface DocumentHit {
  text: string;
  /** View offsets of the item text. */
  start: number;
  end: number;
  mark: "listed" | "checked" | "unclear";
}

const CUE = unicodeRegExp(String.raw`\b(we need|we still need|please (send|provide|give us|bring|submit|return)|send us|you must (send|provide|give us|submit|return)|provide (us )?(with )?the following|the following (papers|documents|proof|items|information|verification)|proof we need|papers we need|documents? (needed|requested|we need)|verification (needed|requested|checklist)|items? needed|what to send|necesitamos|env[ií]enos|por favor env[ií]e|proporcione|los siguientes documentos|documentos (necesarios|que necesitamos))\b`);
const CHECKED = /^\s*(\[\s*[xX✓✔✗*]\s*\]|[☒☑✓✔■])\s*/;
const UNMARKED = /^\s*(\[\s*\]|[☐□])\s*/;
const UNCLEAR = /^\s*(\[\s*\?\s*\]|\[\s*[^\]xX✓✔✗*\s]\s*\])\s*/;
const BULLET = /^\s*([-•*·▪●◦‣]|\(?\d{1,2}[.)]|\(?[a-z][.)])\s+/;

export function findDocuments(view: TextView): DocumentHit[] {
  const lines: { text: string; start: number }[] = [];
  let at = 0;
  for (const line of view.text.split("\n")) {
    lines.push({ text: line, start: at });
    at += line.length + 1;
  }

  const out: DocumentHit[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!CUE.test(lines[i]!.text)) continue;
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j]!;
      if (line.text.trim() === "") {
        if (out.length && j + 1 < lines.length && isItem(lines[j + 1]!.text)) continue; // a gap inside the list
        break;
      }
      if (!isItem(line.text)) break;
      let mark: DocumentHit["mark"] = "listed";
      let prefix = BULLET.exec(line.text)?.[0] ?? "";
      if (CHECKED.test(line.text)) { mark = "checked"; prefix = CHECKED.exec(line.text)![0]; }
      else if (UNCLEAR.test(line.text)) { mark = "unclear"; prefix = UNCLEAR.exec(line.text)![0]; }
      else if (UNMARKED.test(line.text)) continue; // an unmarked box: not asked for
      const text = line.text.slice(prefix.length).trim();
      if (text.length < 3) continue;
      const start = line.start + line.text.indexOf(text);
      if (!out.some((d) => d.start === start)) out.push({ text, start, end: start + text.length, mark });
    }
  }
  return out;
}

function isItem(text: string): boolean {
  return BULLET.test(text) || CHECKED.test(text) || UNMARKED.test(text) || UNCLEAR.test(text);
}
