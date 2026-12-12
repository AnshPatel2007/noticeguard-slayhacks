import { ExternalLink, ScanText } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CatalogRun, Evidence, PageRef, Span } from "@/lib/api/reviewer";
import { humanize, pageName, roleNames } from "./language";

export type Side = "original" | "revised";
export type EvidenceTarget = { side: Side; page: PageRef; span?: Span };
export const sideLabels = { original: "Original", revised: "Revision" };

function pageId(side: Side, [artifact, page]: PageRef) {
  return `${side}-artifact-${artifact}-page-${page}`;
}

export function focusEvidence(target: EvidenceTarget) {
  const id = pageId(target.side, target.page);
  const element = document.getElementById(`${id}-highlight`) ?? document.getElementById(id);
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: "nearest" });
}

type Line = { start: number; end: number; text: string };

/** Split a canonical page into lines, keeping Unicode code-point offsets into the page. */
function pageLines(text: string): Line[] {
  const points = Array.from(text);
  const lines: Line[] = [];
  let start = 0;
  for (let i = 0; i <= points.length; i++) {
    if (i === points.length || points[i] === "\n") {
      const end = i > start && points[i - 1] === "\r" ? i - 1 : i;
      lines.push({ start, end, text: points.slice(start, end).join("") });
      start = i + 1;
    }
  }
  return lines;
}

const lineKey = (artifact: number, page: number, line: number) => `${artifact}:${page}:${line}`;

function packetLines(audit: CatalogRun) {
  return audit.run.packet.artifacts.flatMap((artifact, a) => artifact.pages.flatMap((text, p) =>
    pageLines(text ?? "").map((line, l) => ({ key: lineKey(a + 1, p + 1, l), text: line.text.trim() }))
      .filter((line) => line.text)));
}

/** Lines present in only one version, by longest common subsequence over trimmed lines. */
export function changedLines(original: CatalogRun, revised: CatalogRun) {
  const a = packetLines(original);
  const b = packetLines(revised);
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i].text === b[j].text ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const removed = new Set<string>();
  const added = new Set<string>();
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].text === b[j].text) { i++; j++; }
    else if (j < b.length && (i === a.length || table[i][j + 1] >= table[i + 1][j])) added.add(b[j++].key);
    else removed.add(a[i++].key);
  }
  return { original: removed, revised: added };
}

function LineContent({ line, span, highlightId }: { line: Line; span?: Span; highlightId: string }) {
  if (!span || span.end <= line.start || span.start >= line.end) return <>{line.text || " "}</>;
  const points = Array.from(line.text);
  const from = Math.max(span.start, line.start) - line.start;
  const to = Math.min(span.end, line.end) - line.start;
  return <>
    {points.slice(0, from).join("")}
    <mark id={span.start >= line.start ? highlightId : undefined} tabIndex={-1}>{points.slice(from, to).join("")}</mark>
    {points.slice(to).join("")}
  </>;
}

export function NoticeViewer({ audit, side, label, versionLabel, target, changed, returnToEvidence }: {
  audit: CatalogRun;
  side: Side;
  label: string;
  versionLabel: string;
  target: EvidenceTarget | null;
  changed?: Set<string>;
  returnToEvidence: () => void;
}) {
  const { packet, scope } = audit.run;
  const inventory = packet.complete_inventory === null ? "Packet completeness unknown"
    : packet.complete_inventory ? "Complete packet" : "Incomplete packet";
  const marker = side === "original" ? "Removed in revision" : "Added in revision";
  return (
    <section className="notice-panel" aria-labelledby={`${side}-title`}>
      <header className="notice-header">
        <div className="notice-icon"><ScanText size={17} aria-hidden="true" /></div>
        <div>
          <p className="notice-side">{label}</p>
          <h3 id={`${side}-title`}>{versionLabel}</h3>
          <p>{inventory}{changed && changed.size > 0 && <> · <span className={`diff-legend diff-${side}`}>{changed.size} {side === "original" ? "removed" : "added"} line{changed.size === 1 ? "" : "s"}</span></>}</p>
        </div>
      </header>
      <div className="notice-body">
        {scope !== "in_scope" && <p className="review-message">{scope === "out_of_scope" ? "Outside the pilot scope. Checks were not run." : "Case facts are incomplete. Checks need review."}</p>}
        {packet.artifacts.map((artifact, index) => (
          <div key={index} className="notice-artifact">
            <div className="artifact-label">{roleNames[artifact.role]} · {artifact.format === "pages" ? "Synthetic text" : artifact.format.toUpperCase()}</div>
            {artifact.error && <p className="review-message">Extraction issue: {humanize(artifact.error)}</p>}
            {artifact.pages.map((content, pageIndex) => {
              const ref: PageRef = [index + 1, pageIndex + 1];
              const id = pageId(side, ref);
              const active = target?.side === side && pageId(side, target.page) === id;
              const span = active ? target.span : undefined;
              const verified = !span || (content !== null && Array.from(content).slice(span.start, span.end).join("") === span.quote);
              return (
                <section key={id} aria-labelledby={id} className={`notice-page ${active ? "notice-page-active" : ""}`}>
                  <h4 id={id} tabIndex={-1} className="page-label">{pageName(audit, ref)}</h4>
                  {artifact.uncertain_selection_pages.includes(pageIndex + 1) && (
                    <p className="review-message">Form selections may be unclear on this page.</p>
                  )}
                  {!verified && <p className="review-message">Evidence offsets could not be verified against this page.</p>}
                  {content?.trim() ? <div className="notice-text">
                    {pageLines(content).map((line, l) => {
                      const state = changed?.has(lineKey(index + 1, pageIndex + 1, l));
                      return <div key={l} className={state ? `notice-line line-${side}` : "notice-line"}>
                        {state && <span className="sr-only">{marker}: </span>}
                        <LineContent line={line} span={verified ? span : undefined} highlightId={`${id}-highlight`} />
                      </div>;
                    })}
                  </div> : <p className="notice-text">Page text is unreadable.</p>}
                  {active && <Button variant="link" className="evidence-link" onClick={returnToEvidence}>Return to finding</Button>}
                </section>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

const factLabels = {
  intended_action: "Case record: decision",
  decision_basis: "Case record: reason",
  budget_based: "Case record: budget-based decision",
};

export function EvidenceList({ items, audit, side, jump }: {
  items: Evidence[];
  audit: CatalogRun;
  side: Side;
  jump: (target: EvidenceTarget) => void;
}) {
  if (!items.length) return null;
  const searched = items.filter((item) => "searched" in item);
  return <ul className="evidence-list">
    {items.map((item, index) => {
      if ("fact" in item) {
        const value = audit.run.packet.facts[item.fact];
        return <li key={index} className="case-evidence"><strong>{factLabels[item.fact]}</strong>
          <span>{value === null ? "Unknown" : typeof value === "boolean" ? value ? "Yes" : "No" : value}</span></li>;
      }
      if ("searched" in item) {
        if (item !== searched[0]) return null;
        return <li key={index} className="search-evidence">
          <span>Searched the complete packet:</span>
          {searched.map((s) => "searched" in s && <Button key={s.searched.join("-")} variant="link" className="evidence-link" onClick={() => jump({ side, page: s.searched })}>
            {pageName(audit, s.searched)}
          </Button>)}
        </li>;
      }
      return <li key={index}>
        <blockquote>{item.quote}</blockquote>
        <Button variant="link" className="evidence-link" onClick={() => jump({ side, page: item.page, span: item })}>
          Show in {pageName(audit, item.page)}
        </Button>
      </li>;
    })}
  </ul>;
}

export function SourceReferences({ references, audit }: { references: string[]; audit: CatalogRun }) {
  if (!references.length) return null;
  return <details className="review-details">
    <summary>Regulation <span>{references.length}</span></summary>
    <div className="source-list">
      {references.map((reference) => {
        const split = reference.indexOf(":");
        const source = audit.run.sources.find(({ id }) => id === reference.slice(0, split));
        const clause = split < 0 ? reference : reference.slice(split + 1);
        return <div key={reference} className="source-entry">
          <strong>{clause}</strong>
          {source ? <>
            <p>{source.title}</p>
            <p>{humanize(source.authority_type)} · {source.authority} · {source.edition ? `Edition ${source.edition}` : `Retrieved ${source.retrieved_on}`}</p>
            <p>{source.pinpoint}</p>
            <a href={source.url} target="_blank" rel="noreferrer">Open {source.id} source (new tab) <ExternalLink size={13} aria-hidden="true" /></a>
          </> : <p>Source metadata unavailable.</p>}
        </div>;
      })}
    </div>
  </details>;
}
