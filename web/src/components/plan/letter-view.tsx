"use client";

// The person's letter, exactly as read, with every fact we used marked in it. Text from the letter
// is rendered as text (never as HTML), and the block is marked translate="no" so browser page
// translation can't send it to a translation server.

import type { Letter, Span } from "@/engine/types";
import type { Plan } from "@/engine/plan/types";
import type { PhotoPage } from "@/store/current";
import { useLang } from "@/i18n/lang";

type Kind = "date" | "primary" | "phone" | "document" | "ask";
interface Mark { start: number; end: number; kind: Kind; id: string }

const CLASS: Record<Kind, string> = {
  primary: "bg-hl-date rounded px-0.5 font-semibold ring-2 ring-action/60",
  date: "bg-hl-date rounded px-0.5",
  phone: "bg-hl-phone rounded px-0.5",
  document: "bg-hl-right rounded px-0.5",
  ask: "underline decoration-primary decoration-2 underline-offset-4",
};
const PRIORITY: Record<Kind, number> = { primary: 5, date: 4, phone: 3, document: 2, ask: 1 };

export const markId = (span: Pick<Span, "page" | "start">) => `hl-${span.page}-${span.start}`;

function marksFor(plan: Plan, page: number): Mark[] {
  const all: Mark[] = [];
  const add = (span: Span | undefined, kind: Kind) => {
    if (span && span.page === page && span.end > span.start) all.push({ start: span.start, end: span.end, kind, id: markId(span) });
  };
  for (const d of plan.dates) add(d.evidence, d.id === plan.primaryDateId ? "primary" : "date");
  for (const p of plan.phones) add(p.evidence, "phone");
  for (const doc of plan.documents) add(doc.evidence, "document");
  for (const a of plan.asks) add(a, "ask");
  // Keep the most important mark where marks overlap.
  all.sort((a, b) => PRIORITY[b.kind] - PRIORITY[a.kind] || a.start - b.start);
  const kept: Mark[] = [];
  for (const m of all) if (!kept.some((k) => m.start < k.end && k.start < m.end)) kept.push(m);
  return kept.sort((a, b) => a.start - b.start);
}

export function LetterView({ letter, plan }: { letter: Letter; plan: Plan }) {
  const { t } = useLang();
  return (
    <div translate="no" className="space-y-6">
      {letter.pages.map((page) => {
        const marks = marksFor(plan, page.n);
        const parts: React.ReactNode[] = [];
        let at = 0;
        for (const m of marks) {
          if (m.start > at) parts.push(page.raw.slice(at, m.start));
          parts.push(
            <mark key={m.id} id={m.id} tabIndex={-1} className={`${CLASS[m.kind]} text-ink outline-none`}>
              {page.raw.slice(m.start, m.end)}
            </mark>,
          );
          at = m.end;
        }
        if (at < page.raw.length) parts.push(page.raw.slice(at));
        return (
          <section key={page.n} id={`letter-page-${page.n}`} tabIndex={-1} className="outline-none" aria-label={t("check.page", { n: page.n })}>
            {letter.pages.length > 1 ? <p className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">{t("check.page", { n: page.n })}</p> : null}
            <div className="letter-text rounded-control border border-line bg-card p-4 font-mono text-[0.92rem] leading-relaxed">{parts}</div>
          </section>
        );
      })}
    </div>
  );
}

/** A crop of the person's own photo around a fact, so they can check what we read. */
export function PhotoCrop({ letter, photos, span, label }: { letter: Letter; photos: PhotoPage[]; span: Span; label: string }) {
  const page = letter.pages.find((p) => p.n === span.page);
  const photo = photos[span.page - 1];
  const words = page?.ocr?.words.filter((w) => w.start < span.end && span.start < w.end) ?? [];
  if (!page?.ocr || !photo || !words.length) return null;
  const pad = 18;
  const x0 = Math.max(0, Math.min(...words.map((w) => w.box[0])) - pad);
  const y0 = Math.max(0, Math.min(...words.map((w) => w.box[1])) - pad);
  const x1 = Math.min(photo.width, Math.max(...words.map((w) => w.box[2])) + pad);
  const y1 = Math.min(photo.height, Math.max(...words.map((w) => w.box[3])) + pad);
  const w = x1 - x0;
  const h = y1 - y0;
  return (
    <figure className="mt-3">
      <div className="relative w-full overflow-hidden rounded-control border-2 border-line-strong bg-paper" style={{ aspectRatio: `${w} / ${h}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a crop of the person's own photo (blob: URL), shown only on this device */}
        <img src={photo.url} alt={label} className="absolute max-w-none"
          style={{ width: `${(photo.width / w) * 100}%`, left: `${(-x0 / w) * 100}%`, top: `${(-y0 / h) * 100}%` }} />
      </div>
    </figure>
  );
}
