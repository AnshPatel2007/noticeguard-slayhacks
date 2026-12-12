"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bot, CircleAlert, CircleCheck, CircleHelp, CircleX, Copy, PencilLine, Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { noticeBody, type OnDeviceReplies } from "@/lib/api/reviewer";
import { EvidenceList, focusEvidence, NoticeViewer, SourceReferences, type EvidenceTarget, type Side } from "./evidence";
import { DeviceCheck, DeviceRunDetails, type DeviceRun } from "./ondevice";
import { buildReport, changeLabel, changeSentence, reportText, verdict, type Item, type RunSide } from "./report";

export type Result = {
  kind: "own" | "example";
  title: string;
  /** For examples: which county template and versions. */
  subtitle?: string;
  /** For examples: what the editor changed. */
  note?: string;
  runs: RunSide[];
  changed?: { original: Set<string>; revised: Set<string> };
  /** Present when Chrome's built-in AI ran on this computer. */
  device?: DeviceRun;
};

function Card({ item, tone, audit, jump, children }: {
  item: Item;
  tone: "problem" | "review";
  audit: RunSide["audit"];
  jump: (t: EvidenceTarget) => void;
  children?: React.ReactNode;
}) {
  return <li className={`item item-${tone}`}>
    <div className="item-head">
      {tone === "problem" ? <CircleX size={20} aria-hidden="true" /> : <CircleHelp size={20} aria-hidden="true" />}
      <h3>{item.title}</h3>
      {item.change && <span className={`tag tag-${item.change}`}>{changeLabel[item.change]}</span>}
    </div>
    {item.summary && <p className="item-summary">{item.summary}</p>}
    {children}
    {tone === "problem" && <>
      <EvidenceList items={item.evidence} audit={audit} side={item.side} jump={jump} />
      <SourceReferences references={item.references} audit={audit} />
    </>}
    {item.advice && <p className={tone === "problem" ? "item-fix" : "item-advice"}>{tone === "problem" && <strong>How to fix: </strong>}{item.advice}</p>}
    {tone === "problem" && <div className="item-meta">
      <span>{item.by === "ai" ? "Found by AI and checked against the text" : "Found by a fixed rule"}</span>
    </div>}
    {item.aiNote && <p className="ai-note"><Bot size={14} aria-hidden="true" /> <span>{tone === "problem"
      ? <><strong>The AI&apos;s own explanation (not checked):</strong> {item.aiNote}</> : item.aiNote}</span></p>}
  </li>;
}

function MetRow({ item, jump }: { item: Item; jump: (t: EvidenceTarget) => void }) {
  const span = item.evidence.find((e) => "quote" in e);
  return <li>
    <CircleCheck size={18} aria-hidden="true" />
    <span className="met-title">{item.title}</span>
    {span && "quote" in span && <button type="button" className="met-quote" onClick={() => jump({ side: item.side, page: span.page, span })}>
      <span className="sr-only">Show in the document: </span>&ldquo;{span.quote.length > 90 ? `${span.quote.slice(0, 88)}…` : span.quote}&rdquo;
    </button>}
  </li>;
}

function AiSummary({ runs }: { runs: RunSide[] }) {
  const ran = runs.filter((r) => r.audit.semantic.status === "validated");
  if (!ran.length) return null;
  const used = ran.reduce((n, r) => n + r.audit.semantic_checks_used.length, 0);
  const rejected = ran.flatMap((r) => r.audit.semantic_rejections.filter((x) => !x.reason.startsWith("No judgment"))
    .map((x) => ({ ...x, side: r.label })));
  const deferred = ran.reduce((n, r) => n + r.audit.semantic_deferred.length, 0);
  return <div className="verifier-summary">
    <p><strong>Checking the AI.</strong> Every AI answer must point to sentences that really say what it claims, and a
      claimed omission must survive a search of the whole mailing. {used} AI answer{used === 1 ? " was" : "s were"} used
      where the fixed rules could not decide; {rejected.length} {rejected.length === 1 ? "was" : "were"} rejected
      {deferred > 0 && <>; {deferred} could not be confirmed from the text and {deferred === 1 ? "was" : "were"} left for you</>}.</p>
    {rejected.length > 0 && <ul>{rejected.map((r, i) => <li key={i}>{runs.length > 1 && <span>{r.side}: </span>}{r.reason}</li>)}</ul>}
  </div>;
}

export function ResultsView({ result, busy, backLabel, onBack, onEdit, editLabel, onNew, newLabel, verifyOnDevice, headingRef }: {
  result: Result;
  busy: boolean;
  backLabel: string;
  onBack: () => void;
  onEdit?: () => void;
  editLabel?: string;
  onNew?: () => void;
  newLabel?: string;
  verifyOnDevice?: (replies: OnDeviceReplies, run: DeviceRun) => Promise<void>;
  headingRef: (node: HTMLHeadingElement | null) => void;
}) {
  const report = useMemo(() => buildReport(result.runs), [result.runs]);
  const compare = result.runs.length === 2;
  const current = result.runs[result.runs.length - 1];
  const basis = current.audit.run.packet.facts.decision_basis;
  const [side, setSide] = useState<Side>(current.side);
  const [target, setTarget] = useState<EvidenceTarget | null>(null);
  const [copied, setCopied] = useState("");
  const origin = useRef<HTMLElement | null>(null);
  const auditFor = (s: Side) => (result.runs.find((r) => r.side === s) ?? current).audit;

  useEffect(() => { if (target) focusEvidence(target); }, [target, side]);

  // A printed report shows everything: open the collapsed parts while printing, then restore them.
  useEffect(() => {
    let closed: HTMLDetailsElement[] = [];
    const open = () => {
      closed = Array.from(document.querySelectorAll<HTMLDetailsElement>(".results-view details:not([open])"));
      closed.forEach((d) => { d.open = true; });
    };
    const restore = () => { closed.forEach((d) => { d.open = false; }); closed = []; };
    window.addEventListener("beforeprint", open);
    window.addEventListener("afterprint", restore);
    return () => { window.removeEventListener("beforeprint", open); window.removeEventListener("afterprint", restore); };
  }, []);

  function jump(next: EvidenceTarget) {
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSide(next.side);
    setTarget(next);
  }

  function back() {
    const control = origin.current;
    (control?.isConnected ? control : document.getElementById("results-title"))?.focus();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(reportText(result.title, report, basis));
      setCopied("Report copied. You can paste it into an email or a document.");
    } catch {
      setCopied("Copying is not allowed in this browser; use Print instead.");
    }
  }

  const tone = report.problems.length ? "problem" : report.review.length ? "review" : "good";
  const semantic = current.audit.semantic;
  const aiUsed = semantic.status === "validated" ? semantic.provider : null;
  const offerDevice = !!verifyOnDevice && !result.device && semantic.provider === "mock" && basis.trim()
    && report.review.some((item) => item.check === "QA01");
  const shown = result.runs.find((r) => r.side === side) ?? current;

  return <div className={`results-view ${busy ? "is-stale" : ""}`} aria-busy={busy}>
    <nav className="results-nav" aria-label="Result actions">
      <Button variant="ghost" onClick={onBack}><ArrowLeft aria-hidden="true" /> {backLabel}</Button>
      <div className="results-actions">
        {onEdit && <Button variant="outline" onClick={onEdit}><PencilLine aria-hidden="true" /> {editLabel ?? "Edit and check again"}</Button>}
        {onNew && <Button variant="outline" onClick={onNew}><RotateCcw aria-hidden="true" /> {newLabel ?? "Check another notice"}</Button>}
        <Button variant="outline" onClick={() => void copy()}><Copy aria-hidden="true" /> Copy report</Button>
        <Button variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" /> Print or save as PDF</Button>
      </div>
    </nav>
    <p className="sr-only" role="status">{copied}</p>
    {copied && <p className="copied-note" aria-hidden="true">{copied}</p>}

    <header className="results-header">
      <p className="eyebrow">{result.kind === "example" ? "Example" : compare ? "Your notice, compared with the earlier version" : "Your notice"}</p>
      <h1 id="results-title" ref={headingRef} tabIndex={-1}>{result.title}</h1>
      {result.subtitle && <p className="results-subtitle">{result.subtitle}</p>}
      {result.note && <p className="results-note"><strong>What was changed:</strong> {result.note}</p>}
      <p className="results-basis"><strong>Reason on file:</strong> {basis.trim() ? basis.replace(/\.$/, "") + "." : "not given"}</p>
    </header>

    <section className={`verdict verdict-${tone}`} aria-labelledby="verdict-title">
      <h2 id="verdict-title" className="verdict-headline">
        {tone === "problem" ? <CircleAlert aria-hidden="true" /> : tone === "review" ? <CircleHelp aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
        {verdict(report)}
      </h2>
      {report.compare && <p className="verdict-change">{changeSentence(report)}</p>}
      <ul className="verdict-counts">
        <li className="count-problem"><strong>{report.problems.length}</strong> to fix</li>
        <li className="count-review"><strong>{report.review.length}</strong> to check yourself</li>
        <li className="count-good"><strong>{report.met.length}</strong> look good</li>
      </ul>
    </section>

    <div className="results-grid">
      <div className="results-main">
        {report.problems.length > 0 && <section className="result-section" aria-labelledby="fix-title">
          <h2 id="fix-title">To fix</h2>
          <ol className="item-list">{report.problems.map((item) => <Card key={item.check} item={item} tone="problem" audit={auditFor(item.side)} jump={jump} />)}</ol>
        </section>}

        {report.fixed.length > 0 && <section className="result-section" aria-labelledby="fixed-title">
          <h2 id="fixed-title">Fixed in this version</h2>
          <ul className="met-list">{report.fixed.map((item) => <li key={item.check}><CircleCheck size={18} aria-hidden="true" />
            <span className="met-title">{item.title}</span> <span className="met-detail">was a problem in the earlier version</span></li>)}</ul>
        </section>}

        {(report.review.length > 0 || report.noReason) && <section className="result-section" aria-labelledby="review-title">
          <h2 id="review-title">Check yourself</h2>
          <p className="section-intro">NoticeGuard cannot settle these from the text alone. Here is what to look for.</p>
          <ol className="item-list">{report.review.map((item) => <Card key={item.check} item={item} tone="review" audit={auditFor(item.side)} jump={jump}>
            {item.check === "QA01" && offerDevice && <DeviceCheck notices={result.runs.map((r) => noticeBody(r.audit))} verify={verifyOnDevice!} />}
          </Card>)}</ol>
          {report.noReason && <p className="not-checked-note">Not checked: whether the reason matches the case file. Add the
            reason on file for the denial to check it.</p>}
        </section>}

        {report.met.length > 0 && <section className="result-section" aria-labelledby="met-title">
          <h2 id="met-title">Looks good</h2>
          <ul className="met-list">{report.met.map((item) => <MetRow key={item.check} item={item} jump={jump} />)}</ul>
        </section>}

        <details className="how-checked">
          <summary>How this was checked</summary>
          <div className="how-checked-body">
            <p>Fixed rules check the right to a fair hearing, the agency conference, the office phone number and the 90-day
              deadline. Because they search the whole mailing, they can show that something is missing, and they give the
              same answer every time.</p>
            {aiUsed === "gemini" ? <p>Whether the reason is specific, whether it matches the case file and whether the
              notice contradicts itself were judged by AI (Gemini 3.1 Flash-Lite) when this example was prepared. The
              judgments are checked against the text again each time.</p>
              : aiUsed === "on_device" ? <p>Chrome&apos;s built-in AI on this computer compared the notice&apos;s reason with
                the reason on file. Your notice was not sent to any AI service. Its answer was checked against the text; a
                match it reports is left for you to confirm, because a small model was only tested on a small sample.</p>
                : result.kind === "example" ? <p>{semantic.provider === "gemini"
                  ? "The AI judgments recorded for this example could not be used here"
                  : "AI judgments are turned off for this example"}, so whether the reason is specific, whether it matches
                  the case file and whether the notice contradicts itself are left for a person.</p>
                  : <p>Your notice was not sent to any AI service, so whether the reason is specific, whether it matches the
                    case file and whether the notice contradicts itself are left for you.</p>}
            <AiSummary runs={result.runs} />
            {result.device && <DeviceRunDetails run={result.device} labels={result.runs.map((r) => r.label)} />}
            {report.notChecked.length > 0 && <p><strong>Not checked by NoticeGuard yet:</strong> {report.notChecked.join("; ")}.</p>}
            <p>NoticeGuard is advisory: a person makes every decision, and it never decides eligibility. <a href="https://github.com/AnshPatel2007/noticeguard-slayhacks#evaluation-what-the-evidence-does-and-does-not-show">How
              NoticeGuard was tested, and its limits</a>.</p>
          </div>
        </details>
      </div>

      <section className="results-document" aria-labelledby="document-title">
        <div className="document-head">
          <h2 id="document-title">{compare ? "The notices" : "The notice"}</h2>
          {compare && <div className="document-tabs" role="group" aria-label="Version shown">
            {result.runs.slice().reverse().map((r) => <Button key={r.side} variant="ghost" size="sm" aria-pressed={side === r.side}
              onClick={() => { setSide(r.side); setTarget(null); }}>{r.label}</Button>)}
          </div>}
        </div>
        <p className="document-hint">{compare ? "Changed lines are marked. " : ""}Select a quoted sentence on the left to find it here.</p>
        <NoticeViewer key={shown.side} audit={shown.audit} side={shown.side} versionLabel={shown.version}
          target={target} changed={result.changed?.[shown.side]} returnToEvidence={back} />
      </section>
    </div>
  </div>;
}
