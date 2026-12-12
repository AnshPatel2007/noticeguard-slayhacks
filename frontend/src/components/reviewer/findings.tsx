import { useState } from "react";
import { Bot, ChevronDown, CircleCheck, CircleHelp, CircleX, ClipboardCheck, Minus, Scale, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { CatalogRun, Comparison, Finding, Outcome } from "@/lib/api/reviewer";
import { EvidenceList, SourceReferences, type EvidenceTarget, type Side } from "./evidence";
import { checkName, decidedBy, findingName, isPilotCheck, statusNames } from "./language";

export type ReviewRow = {
  check: string;
  defect: string | null;
  status: Comparison["differences"][number]["status"] | "finding";
  original: Finding[];
  revised: Finding[];
};

export type ReviewNote = { disposition: string; rationale: string };

export type RunSide = { side: Side; audit: CatalogRun; label: string; version: string };

type Jump = (target: EvidenceTarget) => void;

const unresolved = new Set(["needs_review", "skipped", "validation_error"]);

/**
 * A comparison row is listed when it compares two settled checks, or when one version has a
 * verified problem although the other version's check needs a person: that problem is real even
 * though NoticeGuard cannot say whether it is new.
 */
const shown = (row: ReviewRow) => row.status !== "unassessed" || row.original.length + row.revised.length > 0;
const notCovered = new Set(["deferred", "unsupported"]);

function outcomeOf(audit: CatalogRun, check: string) {
  return audit.run.outcomes.find((row) => row.check === check);
}

function SourceTag({ audit, check }: { audit: CatalogRun; check: string }) {
  return decidedBy(audit, check) === "ai"
    ? <span className="source-tag source-ai"><Bot size={13} aria-hidden="true" /> AI judgment, evidence verified</span>
    : <span className="source-tag source-rules"><Scale size={13} aria-hidden="true" /> Rules engine</span>;
}

/** Server explanations may end with the model's own note, which is not verified. */
export function Explanation({ text }: { text: string }) {
  const [verified, note] = text.split(" AI note: ");
  return <>
    <p>{verified}</p>
    {note && <p className="ai-note"><Bot size={13} aria-hidden="true" /> <span><strong>AI&apos;s explanation (not verified):</strong> {note}</span></p>}
  </>;
}

function SideDetail({ row, run, jump }: { row: ReviewRow; run: RunSide; jump: Jump }) {
  const outcome = outcomeOf(run.audit, row.check);
  if (!outcome) return null;
  const findings = run.side === "original" ? row.original : row.revised;
  return <div className="finding-side">
    <h4>{run.label} <span>{run.version}</span></h4>
    {outcome.status === "assessed" && <SourceTag audit={run.audit} check={row.check} />}
    {findings.length ? findings.map((finding, index) => <div key={index}>
      <Explanation text={finding.explanation} />
      <EvidenceList items={finding.evidence} audit={run.audit} side={run.side} jump={jump} />
      <SourceReferences references={finding.clauses} audit={run.audit} />
    </div>) : <>
      <Explanation text={outcome.reason} />
      <EvidenceList items={outcome.evidence} audit={run.audit} side={run.side} jump={jump} />
    </>}
  </div>;
}

function Disposition({ note, save }: { note?: ReviewNote; save: (note: ReviewNote) => void }) {
  const [disposition, setDisposition] = useState(note?.disposition ?? "");
  const [rationale, setRationale] = useState(note?.rationale ?? "");
  const saved = note?.disposition === disposition && note?.rationale === rationale.trim();
  return <details className="review-details disposition">
    <summary>Reviewer decision {note && <span>Saved</span>}</summary>
    <form onSubmit={(event) => {
      event.preventDefault();
      if (disposition && rationale.trim()) save({ disposition, rationale: rationale.trim() });
    }}>
      <label>Decision
        <select value={disposition} onChange={(event) => setDisposition(event.target.value)} required>
          <option value="">Select a decision</option>
          <option>Confirm</option>
          <option>Disagree</option>
          <option>Escalate for review</option>
        </select>
      </label>
      <label>Rationale
        <Textarea value={rationale} onChange={(event) => setRationale(event.target.value)} required rows={3} />
      </label>
      <Button type="submit" size="sm" disabled={!disposition || !rationale.trim() || saved}>Save decision</Button>
      <p role="status">{saved ? "Saved for this session." : "Decisions stay in this browser tab until reload."}</p>
    </form>
  </details>;
}

export function FindingsPanel({ rows, runs, jump, notes, save }: {
  rows: ReviewRow[];
  runs: RunSide[];
  jump: Jump;
  notes: Record<number, ReviewNote>;
  save: (index: number, note: ReviewNote) => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(rows.findIndex(shown));
  const comparing = runs.length > 1;
  const findings = rows.map((row, index) => ({ row, index })).filter(({ row }) => shown(row));
  return <section className="review-panel findings-panel" aria-labelledby="findings-title">
    <header className="panel-header">
      <ClipboardCheck size={18} aria-hidden="true" />
      <h2 id="findings-title" tabIndex={-1}>{comparing ? "What changed" : "Problems found"}</h2>
      <span className="panel-count">{findings.length}</span>
    </header>
    {findings.length ? <ul>{findings.map(({ row, index }) => {
      const open = expanded === index;
      const sides = comparing ? runs : runs.slice(0, 1);
      const ai = sides.some((run) => outcomeOf(run.audit, row.check)?.status === "assessed" && decidedBy(run.audit, row.check) === "ai");
      return <li key={index} className="finding-row">
        <button type="button" className="finding-toggle" aria-expanded={open} onClick={() => setExpanded(open ? null : index)}>
          <span className="finding-meta">
            <span className={`result-tag result-${row.status}`}>{row.status !== "unassessed" ? statusNames[row.status]
              : row.revised.length ? "In revision; original unsettled" : "In original; revision unsettled"}</span>
            <span>{ai ? "Found by AI" : "Found by rules"}</span>
          </span>
          <span className="finding-title">{findingName(row.check, row.defect ?? row.revised[0]?.defect ?? row.original[0]?.defect)} <ChevronDown size={15} aria-hidden="true" /></span>
          {notes[index] && <span className="saved-note">{notes[index].disposition} · decision saved</span>}
        </button>
        {open && <div className="finding-inspector">
          {sides.map((run) => <SideDetail key={run.side} row={row} run={run} jump={jump} />)}
          <Disposition note={notes[index]} save={(note) => save(index, note)} />
        </div>}
      </li>;
    })}</ul> : <p className="panel-empty">{comparing
      ? "No differences in the checks both versions could assess. See below for checks that need a person."
      : "No problems in the checks NoticeGuard could assess. See below for checks that need a person."}</p>}
  </section>;
}

/** Checks a person must resolve: unresolved by rules and not settled by a verified AI judgment. */
export function ReviewQueue({ runs }: { runs: RunSide[] }) {
  const items = runs.flatMap((run) => run.audit.run.outcomes
    .filter((row) => isPilotCheck(row.check) && unresolved.has(row.status))
    .map((row) => ({
      run, row,
      rejection: run.audit.semantic_rejections.find((r) => r.check === row.check),
      deferred: run.audit.semantic_deferred.find((r) => r.check === row.check),
      abstained: run.audit.semantic_outcomes.some((r) => r.check === row.check && r.status === "needs_review"),
    })));
  if (!items.length) return null;
  return <section className="review-panel queue-panel" aria-labelledby="queue-title">
    <header className="panel-header">
      <CircleHelp size={18} aria-hidden="true" />
      <h2 id="queue-title">Needs a person</h2>
      <span className="panel-count">{items.length}</span>
    </header>
    <p className="panel-intro">NoticeGuard does not guess. These checks lacked enough reliable evidence for an automatic conclusion.</p>
    <ul className="queue-list">
      {items.map(({ run, row, rejection, deferred, abstained }) => <li key={`${run.side}-${row.check}`}>
        <strong>{checkName(row.check)}</strong>
        {runs.length > 1 && <span className="queue-side">{run.label}</span>}
        <p>{row.reason}</p>
        {rejection && <p className="queue-ai"><Bot size={13} aria-hidden="true" /> The AI answer was rejected: {rejection.reason}</p>}
        {deferred && <p className="queue-ai"><Bot size={13} aria-hidden="true" /> {deferred.reason}</p>}
        {abstained && <p className="queue-ai"><Bot size={13} aria-hidden="true" /> The AI reviewer also found the evidence insufficient.</p>}
      </li>)}
    </ul>
  </section>;
}

function Cell({ audit, row }: { audit: CatalogRun; row?: Outcome }) {
  if (!row) return <span className="cell cell-none">—</span>;
  if (row.status === "assessed") {
    const by = decidedBy(audit, row.check) === "ai" ? "AI" : "Rules";
    return row.findings.length
      ? <span className="cell cell-problem"><CircleX size={14} aria-hidden="true" /> Problem <small>{by}</small></span>
      : <span className="cell cell-pass"><CircleCheck size={14} aria-hidden="true" /> Pass <small>{by}</small></span>;
  }
  if (unresolved.has(row.status)) return <span className="cell cell-review"><CircleHelp size={14} aria-hidden="true" /> Needs a person</span>;
  if (notCovered.has(row.status)) return <span className="cell cell-none"><Minus size={14} aria-hidden="true" /> Not covered yet</span>;
  return <span className="cell cell-none"><Minus size={14} aria-hidden="true" /> {row.status === "inapplicable" ? "Not applicable" : "Not checked"}</span>;
}

export function ChecklistPanel({ runs, jump }: { runs: RunSide[]; jump: Jump }) {
  const checks = runs[0].audit.run.outcomes.map((row) => row.check);
  const pilot = checks.filter((check) => isPilotCheck(check) && runs.some((run) => !notCovered.has(outcomeOf(run.audit, check)?.status ?? "")));
  const later = checks.filter((check) => !pilot.includes(check));
  return <section className="review-panel coverage-panel" aria-labelledby="coverage-title">
    <header className="panel-header">
      <h2 id="coverage-title">What NoticeGuard checked</h2>
    </header>
    <div className={`checklist checklist-${runs.length}`} role="list">
      <div className="checklist-head" aria-hidden="true">
        <span>Check</span>{runs.map((run) => <span key={run.side}>{run.label}</span>)}
      </div>
      {pilot.map((check) => <details key={check} className="checklist-row" role="listitem">
        <summary>
          <span className="rule-name">{checkName(check)}</span>
          {runs.map((run) => <span key={run.side} className="checklist-cell">
            <span className="cell-side">{run.label}: </span><Cell audit={run.audit} row={outcomeOf(run.audit, check)} />
          </span>)}
        </summary>
        <div className="coverage-detail">
          {runs.map((run) => {
            const row = outcomeOf(run.audit, check);
            if (!row) return null;
            const ai = run.audit.semantic_outcomes.find((s) => s.check === check);
            const rejection = run.audit.semantic_rejections.find((r) => r.check === check);
            const deferred = run.audit.semantic_deferred.find((r) => r.check === check);
            return <div key={run.side} className="coverage-side">
              {runs.length > 1 && <h4>{run.label}</h4>}
              <Explanation text={row.reason} />
              <EvidenceList items={[...row.evidence, ...row.findings.flatMap((f) => f.evidence)]} audit={run.audit} side={run.side} jump={jump} />
              {ai && decidedBy(run.audit, check) !== "ai" && <p className="coverage-ai"><Bot size={13} aria-hidden="true" /> AI judgment: {ai.reason} The rules engine result was kept.</p>}
              {rejection && <p className="coverage-ai"><Bot size={13} aria-hidden="true" /> AI answer rejected by the validator: {rejection.reason}</p>}
              {deferred && <p className="coverage-ai"><Bot size={13} aria-hidden="true" /> {deferred.reason}</p>}
              <SourceReferences references={row.references} audit={run.audit} />
            </div>;
          })}
        </div>
      </details>)}
    </div>
    <details className="review-details later-list">
      <summary>Not covered in this pilot <span>{later.length}</span></summary>
      <ul>
        {later.map((check) => {
          const row = outcomeOf(runs[0].audit, check);
          return <li key={check}><strong>{checkName(check)}</strong> <span>{row?.reason}</span></li>;
        })}
      </ul>
    </details>
  </section>;
}

/**
 * What the verifier did with the AI's judgments: proposed, accepted, used and rejected.
 * Shown whenever an AI ran, and opened when anything was rejected, because checking the
 * AI is NoticeGuard's job, not an implementation detail.
 */
export function VerifierSummary({ runs }: { runs: RunSide[] }) {
  const ran = runs.filter((run) => run.audit.semantic.status === "validated");
  if (!ran.length) return null;
  const accepted = ran.reduce((n, run) => n + run.audit.semantic_outcomes.length, 0);
  const used = ran.reduce((n, run) => n + run.audit.semantic_checks_used.length, 0);
  const all = ran.flatMap((run) => run.audit.semantic_rejections.map((r) => ({ ...r, side: run.label })));
  // The validator also records checks the AI did not answer; those are not judgments.
  const missing = all.filter((r) => r.reason.startsWith("No judgment was returned"));
  const rejected = all.filter((r) => !missing.includes(r));
  const deferred = ran.reduce((n, run) => n + run.audit.semantic_deferred.length, 0);
  return <details className="verifier-summary" open={rejected.length > 0}>
    <summary>
      <ShieldCheck size={14} aria-hidden="true" /> Verifier: {accepted + rejected.length + deferred} AI judgments checked against the text,{" "}
      {rejected.length} rejected, {used} used where the rules could not decide
      {deferred > 0 && `, ${deferred} left to a person because no text can confirm ${deferred === 1 ? "it" : "them"}`}
      {missing.length > 0 && `; ${missing.length} check${missing.length === 1 ? "" : "s"} got no AI answer`}
    </summary>
    <p>Each AI judgment must cite sentences that actually say what it claims, and a claimed omission must survive a
      search of the whole packet. Rejected judgments are never used.{deferred > 0 && " The on-device model is small and was not part of the evaluation, so its view that a reason matches the case record is shown to a person instead of being used."}</p>
    {rejected.length > 0 && <ul>
      {rejected.map((r, index) => <li key={index}>
        {runs.length > 1 && <span className="verifier-side">{r.side}: </span>}<strong>{checkName(r.check)}</strong>: {r.reason}
      </li>)}
    </ul>}
  </details>;
}
