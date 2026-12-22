// A sentence from the person's letter, shown exactly as read, with the key words marked.
// Rendered as text (never HTML) and kept out of browser page translation.

import type { Span } from "@/engine/types";

const MAX_SIDE = 150;

export function Quote({ sentence, highlight, className = "" }: { sentence?: Span; highlight?: Span; className?: string }) {
  const s = sentence ?? highlight;
  if (!s) return null;
  let before = s.quote;
  let marked = "";
  let after = "";
  if (highlight && highlight.page === s.page && highlight.start >= s.start && highlight.end <= s.end) {
    before = s.quote.slice(0, highlight.start - s.start);
    marked = s.quote.slice(highlight.start - s.start, highlight.end - s.start);
    after = s.quote.slice(highlight.end - s.start);
  }
  const flat = (x: string) => x.replace(/\s+/g, " ");
  // A list marker at the very start ("- ", "• ", "3. ") is layout, not words.
  before = flat(before).replace(/^\s*(?:[-–•*▪●◦]|\d{1,2}[.)])\s+/, "");
  after = flat(after);
  if (before.length > MAX_SIDE) before = `…${before.slice(-MAX_SIDE + 10).replace(/^\S*\s/, "")}`;
  if (after.length > MAX_SIDE) after = `${after.slice(0, MAX_SIDE - 10).replace(/\s\S*$/, "")}…`;
  return (
    <blockquote translate="no" className={`rounded-control border-l-4 border-primary bg-paper px-4 py-3 font-mono text-[0.95rem] leading-relaxed ${className}`}>
      {before}{marked ? <mark className="rounded bg-hl-date px-0.5 font-bold text-ink">{flat(marked)}</mark> : null}{after}
    </blockquote>
  );
}
