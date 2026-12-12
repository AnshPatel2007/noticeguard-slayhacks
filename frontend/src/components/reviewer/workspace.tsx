"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Bot, CircleAlert, FilePen, FileSearch, GitCompareArrows, LoaderCircle, PencilLine, Scale, ShieldCheck, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  auditNotice, compareEdited, compareNotices, customAudit, customCompare, getCatalog, getSuite, noticeBody,
  type AiMode, type CaseEntry, type CatalogRun, type CatalogView, type Comparison, type OnDeviceReplies, type Suite,
} from "@/lib/api/reviewer";
import { changedLines, focusEvidence, NoticeViewer, sideLabels, type EvidenceTarget } from "./evidence";
import { RevisionEditor, type EditDocument } from "./editor";
import { ChecklistPanel, FindingsPanel, ReviewQueue, VerifierSummary, type ReviewNote, type ReviewRow, type RunSide } from "./findings";
import { aiStatus, isPilotCheck, onDeviceStatus } from "./language";
import { DeviceRunDetails, OnDeviceAi, type DeviceRun } from "./ondevice";
import { Workbench, type WorkbenchInput } from "./workbench";
import { SuiteMatrix } from "./suite";

type Request = {
  mode: "compare" | "audit" | "custom"; caseId: string; baseline: string; candidate?: string;
  pages?: string[][]; custom?: WorkbenchInput;
};
type Result = {
  request: Request;
  entry: CaseEntry;
  note?: string;
  edited?: boolean;
  /** Present when AI judgments came from the visitor's device in this browser. */
  device?: DeviceRun;
  runs: RunSide[];
  rows: ReviewRow[];
  changed?: { original: Set<string>; revised: Set<string> };
};

function failureMessage(error: unknown) {
  if (error instanceof Error && error.name === "TimeoutError") return "The review service took too long to respond.";
  if (error instanceof TypeError) return "The review service could not be reached.";
  if (error instanceof Error && (error.name === "ZodError" || error instanceof SyntaxError)) {
    return "The review service returned an unexpected response.";
  }
  return error instanceof Error ? error.message : "The request could not be completed.";
}

const unresolved = new Set(["needs_review", "skipped", "validation_error"]);

/** Short, stable key for a request, so edited text (up to 60,000 characters) never becomes a React key. */
function requestKey(request: Request) {
  const text = request.custom ? JSON.stringify(request.custom) : request.pages?.flat().join("\u0000") ?? "";
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return JSON.stringify({ ...request, custom: undefined, pages: text ? `${text.length}:${hash}` : undefined });
}

function comparisonRows(response: Comparison) {
  return response.differences.map(({ check, defect, status, baseline, candidate }) => ({
    check, defect, status, original: baseline, revised: candidate,
  }));
}

function auditRows(audit: CatalogRun) {
  return audit.run.outcomes.flatMap(({ check, findings }) => findings.map((finding) => ({
    check, defect: finding.defect, status: "finding" as const, original: [finding], revised: [],
  })));
}

/** A visitor's own notice has no catalog entry; this gives the result view its context. */
function customEntry(input: WorkbenchInput): CaseEntry {
  return {
    id: "custom", name: "Your notice", template: "Written in NoticeGuard", split: "custom",
    decision: input.revision.facts.decision_basis, versions: [],
  };
}

export function ReviewerWorkspace() {
  const [catalog, setCatalog] = useState<CatalogView | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [ai, setAi] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  const [view, setView] = useState<"examples" | "suite" | "custom">("examples");
  const [suite, setSuite] = useState<Suite | null>(null);
  const [custom, setCustom] = useState<Request>({ mode: "compare", caseId: "", baseline: "", candidate: "" });
  const [busy, setBusy] = useState(false);
  const [runError, setRunError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [lastRequest, setLastRequest] = useState<Request | null>(null);
  const [target, setTarget] = useState<EvidenceTarget | null>(null);
  const evidenceControl = useRef<HTMLElement | null>(null);
  const resultsHeading = useRef<HTMLHeadingElement | null>(null);
  const focusResults = useRef(false);
  const [notes, setNotes] = useState<Record<string, Record<number, ReviewNote>>>({});
  const [edits, setEdits] = useState<{ source: EditDocument[]; documents: EditDocument[] } | null>(null);
  const editorHeading = useRef<HTMLElement | null>(null);
  const waiting = busy || (!catalog && !catalogError);
  const [slow, setSlow] = useState(false);

  // After a few seconds of waiting, say why: the free hosting may be waking up.
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [waiting]);

  useEffect(() => {
    const controller = new AbortController();
    getCatalog(controller.signal).then((view) => {
      if (!controller.signal.aborted) setCatalog(view);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setCatalogError(failureMessage(error));
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (target) focusEvidence(target);
  }, [target]);

  useEffect(() => {
    if (result && focusResults.current) {
      focusResults.current = false;
      resultsHeading.current?.focus();
    }
  }, [result]);

  const cases = catalog?.cases ?? [];
  const customCase = cases.find((entry) => entry.id === custom.caseId);
  const customReady = !!(custom.caseId && custom.baseline
    && (custom.mode === "audit" || (custom.candidate && custom.candidate !== custom.baseline)));

  function jump(next: EvidenceTarget) {
    evidenceControl.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setTarget(next);
  }

  function returnToEvidence() {
    const control = evidenceControl.current;
    (control?.isConnected ? control : document.getElementById("findings-title"))?.focus();
  }

  async function run(request: Request, aiMode: AiMode = ai ? "recorded" : "off", moveFocus = true) {
    const entry = request.custom ? customEntry(request.custom) : cases.find((item) => item.id === request.caseId);
    if (!entry || busy) return;
    setBusy(true);
    setRunError("");
    setTarget(null);
    setLastRequest(request);
    focusResults.current = moveFocus;
    const label = (id: string) => entry.versions.find((v) => v.id === id)?.label ?? id;
    const note = (id: string) => entry.versions.find((v) => v.id === id)?.note ?? "";
    try {
      if (request.custom) {
        const { original, revision } = request.custom;
        if (original) {
          const response = await customCompare(original, revision);
          setResult({
            request, entry, edited: true, rows: comparisonRows(response),
            runs: [
              { side: "original", audit: response.baseline, label: sideLabels.original, version: "Your original" },
              { side: "revised", audit: response.candidate, label: sideLabels.revised, version: "Your revision" },
            ],
            changed: changedLines(response.baseline, response.candidate),
          });
        } else {
          const audit = await customAudit(revision);
          setResult({ request, entry, edited: true, rows: auditRows(audit),
            runs: [{ side: "original", audit, label: "Notice", version: "Your notice" }] });
        }
      } else if (request.mode === "compare" && request.candidate) {
        const pair = [{ case_id: entry.id, version_id: request.baseline }, { case_id: entry.id, version_id: request.candidate }] as const;
        const response = request.pages
          ? await compareEdited(pair[0], pair[1], request.pages, aiMode)
          : await compareNotices(pair[0], pair[1], aiMode);
        setResult({
          request, entry, edited: response.edited, note: response.edited ? undefined : note(request.candidate),
          runs: [
            { side: "original", audit: response.baseline, label: sideLabels.original, version: label(request.baseline) },
            { side: "revised", audit: response.candidate, label: sideLabels.revised,
              version: response.edited ? `Your edit of ${label(request.candidate)}` : label(request.candidate) },
          ],
          rows: comparisonRows(response),
          changed: changedLines(response.baseline, response.candidate),
        });
      } else {
        const audit = await auditNotice({ case_id: entry.id, version_id: request.baseline }, aiMode);
        setResult({
          request, entry,
          runs: [{ side: "original", audit, label: "Notice", version: label(request.baseline) }],
          rows: auditRows(audit),
        });
      }
    } catch (error) {
      setResult(null);
      setRunError(failureMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function loadSuite(caseId: string, aiMode: AiMode = ai ? "recorded" : "off") {
    if (busy) return;
    setBusy(true);
    setRunError("");
    setResult(null);
    try {
      setSuite(await getSuite(caseId, aiMode));
    } catch (error) {
      setSuite(null);
      setRunError(failureMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function startEditing() {
    const revised = result?.runs[1];
    if (!revised || result?.edited) return;
    const documents = revised.audit.run.packet.artifacts.map((a) => ({ role: a.role, pages: a.pages.map((page) => page ?? "") }));
    setEdits({ source: documents, documents });
    requestAnimationFrame(() => editorHeading.current?.scrollIntoView({ block: "start" }));
  }

  function recheck() {
    if (!result || !edits) return;
    void run({ ...result.request, pages: edits.documents.map((d) => d.pages) }, ai ? "recorded" : "off", false);
  }

  function discardEdits() {
    if (!result) return;
    setEdits(null);
    void run({ ...result.request, pages: undefined });
  }

  /** Verify on-device AI replies for the result on screen and show the combined result. */
  async function verifyOnDevice(replies: OnDeviceReplies, device: DeviceRun) {
    if (!result) return;
    const current = result;
    const notices = current.runs.map((r) => noticeBody(r.audit));
    // The "Run" button unmounts once AI results arrive; keep focus in the results.
    focusResults.current = true;
    if (notices.length === 2) {
      const response = await customCompare(notices[0], notices[1], replies);
      setResult({
        ...current, device, rows: comparisonRows(response),
        runs: [{ ...current.runs[0], audit: response.baseline }, { ...current.runs[1], audit: response.candidate }],
      });
    } else {
      const audit = await customAudit(notices[0], replies);
      setResult({ ...current, device, rows: auditRows(audit), runs: [{ ...current.runs[0], audit }] });
    }
  }

  async function loadExample(caseId: string) {
    const entry = cases.find((item) => item.id === caseId);
    if (!entry?.versions[0]) return null;
    return noticeBody(await auditNotice({ case_id: caseId, version_id: entry.versions[0].id }, "off"));
  }

  function toggleAi(next: boolean) {
    if (busy) return;
    setAi(next);
    if (view === "suite" && suite) void loadSuite(suite.family.id, next ? "recorded" : "off");
    else if (result && !result.request.custom) void run(result.request, next ? "recorded" : "off", false);
  }

  const compare = result?.runs.length === 2;
  const semanticNow = result?.runs[result.runs.length - 1].audit.semantic;
  const rulesOnly = !!result?.runs.every((r) => r.audit.semantic.provider === "mock");
  const counts = result?.rows.reduce<Record<string, number>>((total, { status }) => {
    total[status] = (total[status] ?? 0) + 1;
    return total;
  }, {}) ?? {};
  const needsPerson = result ? new Set(result.runs.flatMap((r) => r.audit.run.outcomes
    .filter((row) => isPilotCheck(row.check) && unresolved.has(row.status)).map((row) => row.check))).size : 0;
  // Verified problems in the revision whose check the original could not settle: real, maybe not new.
  const unsettled = result?.rows.filter((row) => row.status === "unassessed" && row.revised.length > 0).length ?? 0;
  const alsoInRevision = unsettled ? ` (and ${unsettled} more in the revision; the original's check needs a person)` : "";
  const resultKey = result ? JSON.stringify([requestKey(result.request), result.runs.map((r) => r.audit.run.configuration_hash)]) : "";
  const announcement = busy ? "Running NoticeGuard…" : result ? compare
    ? `Comparison complete. ${counts.introduced ?? 0} new problems${alsoInRevision}, ${counts.resolved ?? 0} fixed, ${needsPerson} checks need a person.`
    : `Check complete. ${result.rows.length} problems found, ${needsPerson} checks need a person.` : "";

  return <>
    <a href="#workspace" className="skip-link">Skip to workspace</a>
    <header className="app-header">
      <div className="app-header-inner">
        <div className="identity">
          <div className="brand-icon"><ShieldCheck size={22} aria-hidden="true" /></div>
          <span>NoticeGuard</span>
        </div>
        <span className="environment"><span aria-hidden="true" /> Synthetic data only · advisory, never decides eligibility</span>
      </div>
    </header>

    <main id="workspace" className="workspace" tabIndex={-1}>
      <section className="hero" aria-labelledby="hero-title">
        <p className="eyebrow">Regression testing for benefit denial notices · New York SNAP pilot</p>
        <h1 id="hero-title">See what a notice revision breaks before it reaches families.</h1>
        <p className="hero-lede">
          A denial notice must tell people why they were denied and how to appeal. When an agency revises a notice
          template, that information can quietly disappear or stop matching the decision. NoticeGuard tests each
          revision against the case decision behind it, then shows what changed, with the exact text and regulation
          for every finding.
        </p>
        <ol className="how-it-works">
          <li><Scale size={18} aria-hidden="true" /><span><strong>Rules</strong> check required content: hearing and conference rights, the 90-day deadline, the office phone.</span></li>
          <li><Bot size={18} aria-hidden="true" /><span><strong>AI</strong> judges meaning that rules can&apos;t: vague reasons, reasons that don&apos;t match the case, statements that contradict each other.</span></li>
          <li><UserCheck size={18} aria-hidden="true" /><span><strong>Verification</strong> checks every AI citation against the exact text. Anything uncertain goes to a person.</span></li>
        </ol>
      </section>

      <section className="review-panel scenario-panel" aria-labelledby="scenarios-title">
        <div className="scenario-heading">
          <div>
            <h2 id="scenarios-title">{{ examples: "Try a template revision", suite: "Test a whole template", custom: "Check your own notice" }[view]}</h2>
            <p>{{
              examples: "Each example compares two versions of one notice for the same denial. The notices were written by an independent author, not by the people who built the checks.",
              suite: "Run every revision of a template at once, like a test suite. See which revisions broke which requirement.",
              custom: "Write a notice, or start from an example and change it. Compare two versions or check one.",
            }[view]}</p>
            <div className="mode-switch view-switch" role="group" aria-label="View">
              <Button variant="ghost" aria-pressed={view === "examples"} disabled={busy} onClick={() => { setView("examples"); if (result?.request.custom) setResult(null); }}>
                <GitCompareArrows size={16} aria-hidden="true" /> Example revisions
              </Button>
              <Button variant="ghost" aria-pressed={view === "suite"} disabled={busy} onClick={() => { setView("suite"); setResult(null); setEdits(null); }}>
                <FileSearch size={16} aria-hidden="true" /> Test a whole template
              </Button>
              <Button variant="ghost" aria-pressed={view === "custom"} disabled={busy} onClick={() => { setView("custom"); setResult(null); setEdits(null); }}>
                <FilePen size={16} aria-hidden="true" /> Check your own notice
              </Button>
            </div>
          </div>
          {view !== "custom" && <label className="ai-switch">
            <input type="checkbox" role="switch" checked={ai} aria-disabled={busy} onChange={(event) => toggleAi(event.target.checked)} />
            <span className="ai-switch-track" aria-hidden="true"><span /></span>
            <span><strong>AI review {ai ? "on" : "off"}</strong><small>Recorded Gemini judgments, re-verified on every run</small></span>
          </label>}
        </div>
        {catalogError ? <div className="workspace-error">
          <div role="alert"><CircleAlert size={19} aria-hidden="true" /><div><strong>Examples unavailable</strong><p>{catalogError}</p></div></div>
          <Button variant="outline" onClick={() => { setCatalogError(""); setAttempt(attempt + 1); }}>Retry</Button>
        </div> : !catalog ? <p className="panel-empty" role="status">Loading examples…{slow && <> The review service runs on free hosting that sleeps when idle; waking it takes up to a minute.</>}</p> : view === "custom" ? <Workbench
          cases={cases} busy={busy} load={loadExample}
          run={(input) => { setActive(null); setEdits(null); void run({ mode: "custom", caseId: "custom", baseline: "", custom: input }); }} />
        : view === "suite" ? <ul className="scenario-grid">
          {cases.map((entry) => <li key={entry.id}>
            <button type="button" className="scenario-card" aria-pressed={suite?.family.id === entry.id} disabled={busy}
              onClick={() => void loadSuite(entry.id)}>
              <span className="scenario-meta">{entry.versions.length} versions</span>
              <span className="scenario-title">{entry.name}</span>
              <span className="scenario-question">{entry.template}. Case record: {entry.decision}</span>
              <span className="scenario-run">{busy && suite?.family.id !== entry.id ? "Run test suite" : "Run test suite"} <ArrowRight size={14} aria-hidden="true" /></span>
            </button>
          </li>)}
        </ul> : <ul className="scenario-grid">
          {catalog.scenarios.map((scenario) => {
            const entry = cases.find((c) => c.id === scenario.case_id);
            return <li key={scenario.id}>
              <button type="button" className="scenario-card" aria-pressed={active === scenario.id} disabled={busy}
                onClick={() => {
                  setActive(scenario.id);
                  setEdits(null);
                  void run({ mode: "compare", caseId: scenario.case_id, baseline: scenario.baseline, candidate: scenario.candidate });
                }}>
                <span className="scenario-meta">{entry?.name} · {entry?.template}</span>
                <span className="scenario-title">{scenario.title}</span>
                <span className="scenario-question">{scenario.question}</span>
                <span className="scenario-run">{busy && active === scenario.id ? "Running…" : "Run comparison"} <ArrowRight size={14} aria-hidden="true" /></span>
              </button>
            </li>;
          })}
        </ul>}

        {catalog && view === "examples" && <details className="custom-picker">
          <summary>Choose any versions</summary>
          <div className="mode-switch" role="group" aria-label="Review mode">
            <Button variant="ghost" aria-pressed={custom.mode === "compare"} disabled={busy} onClick={() => setCustom({ ...custom, mode: "compare" })}>
              <GitCompareArrows size={16} aria-hidden="true" /> Compare two versions
            </Button>
            <Button variant="ghost" aria-pressed={custom.mode === "audit"} disabled={busy} onClick={() => setCustom({ ...custom, mode: "audit" })}>
              <FileSearch size={16} aria-hidden="true" /> Check one version
            </Button>
          </div>
          <form className={`selection-form ${custom.mode === "compare" ? "compare-form" : ""}`} onSubmit={(event) => {
            event.preventDefault();
            if (customReady) { setActive(null); setEdits(null); void run(custom); }
          }}>
            <label>Notice template
              <select value={custom.caseId} disabled={busy} onChange={(event) => setCustom({ ...custom, caseId: event.target.value, baseline: "", candidate: "" })}>
                <option value="">Select a template</option>
                {cases.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}: {entry.template}</option>)}
              </select>
            </label>
            <label>{custom.mode === "compare" ? "Original version" : "Version"}
              <select value={custom.baseline} disabled={busy || !customCase} onChange={(event) => setCustom({ ...custom, baseline: event.target.value })}>
                <option value="">Select a version</option>
                {customCase?.versions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
            </label>
            {custom.mode === "compare" && <label>Revision
              <select value={custom.candidate} disabled={busy || !customCase} onChange={(event) => setCustom({ ...custom, candidate: event.target.value })}>
                <option value="">Select a version</option>
                {customCase?.versions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
            </label>}
            <Button type="submit" disabled={!customReady} aria-disabled={busy} className="run-button">
              {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {custom.mode === "compare" ? "Run comparison" : "Run check"}
            </Button>
          </form>
          {custom.mode === "compare" && !!custom.baseline && custom.baseline === custom.candidate &&
            <p className="form-hint" role="status">Choose a different revision.</p>}
          {customCase && <p className="form-hint-neutral">Case record: {customCase.decision}.</p>}
        </details>}
      </section>

      <p className="sr-only" role="status">{announcement}</p>
      {busy && slow && <p className="waking-note" role="status">Still working. The review service runs on free hosting that sleeps when idle; waking it takes up to a minute.</p>}
      {view === "suite" && suite && !result && <SuiteMatrix suite={suite} open={(version) => {
        setEdits(null);
        void run({ mode: "compare", caseId: suite.family.id, baseline: suite.rows[0].version.id, candidate: version });
      }} />}
      {view === "suite" && result && <Button variant="outline" className="back-to-suite" onClick={() => { setResult(null); setEdits(null); }}>Back to the test suite</Button>}
      {runError && <div className="workspace-error">
        <div role="alert"><CircleAlert size={19} aria-hidden="true" /><div><strong>NoticeGuard could not run</strong><p>{runError}</p></div></div>
        {lastRequest && <Button variant="outline" onClick={() => void run(lastRequest)}>Try again</Button>}
      </div>}

      {result && edits && <div ref={(node) => { editorHeading.current = node; }} className="edit-anchor">
        <RevisionEditor documents={edits.documents} source={edits.source} busy={busy}
          onChange={(documents) => setEdits({ ...edits, documents })} onRecheck={recheck} onDiscard={discardEdits} />
      </div>}

      {result && <div key={resultKey} className={`review-results ${busy ? "is-stale" : ""}`} aria-busy={busy}>
        <section className="result-context" aria-labelledby="result-title">
          <p className="eyebrow">{result.entry.name} · {result.entry.template}</p>
          <h2 id="result-title" ref={resultsHeading} tabIndex={-1}>
            {compare ? <>{result.runs[0].version} <ArrowRight size={18} aria-label="to" /> {result.runs[1].version}</> : result.runs[0].version}
          </h2>
          {result.note && <p className="edit-note"><strong>What the editor changed:</strong> {result.note}</p>}
          {result.edited && <p className="edit-note"><strong>{result.request.custom ? "Your notice." : "Your edit."}</strong> {rulesOnly
            ? "Checked by rules only." : "Checked by rules, then AI on your device, with every AI judgment verified."} Your text was not sent to an AI service.</p>}
          <p><strong>Case record:</strong> {result.entry.decision.replace(/\.$/, "")}.</p>
          <p className="ai-line"><Bot size={14} aria-hidden="true" /> {semanticNow?.provider === "on_device"
            ? onDeviceStatus[semanticNow.status] : aiStatus[semanticNow?.status ?? "mock"]}</p>
          <VerifierSummary runs={result.runs} />
          {result.device && <DeviceRunDetails run={result.device} labels={result.runs.map((r) => r.label)} />}
          {result.edited && rulesOnly && <OnDeviceAi key={resultKey} notices={result.runs.map((r) => noticeBody(r.audit))} verify={verifyOnDevice} />}
        </section>

        <section className="result-summary" aria-label="Summary">
          {compare ? <>
            <div className="summary-introduced"><strong>{counts.introduced ?? 0}</strong><span>new problem{counts.introduced === 1 ? "" : "s"}</span>
              {unsettled > 0 && <small>+{unsettled} in the revision; original unsettled</small>}</div>
            <div className="summary-resolved"><strong>{counts.resolved ?? 0}</strong><span>fixed</span></div>
            <div className="summary-persistent"><strong>{counts.persistent ?? 0}</strong><span>in both versions</span></div>
          </> : <div className="summary-introduced"><strong>{result.rows.length}</strong><span>problem{result.rows.length === 1 ? "" : "s"} found</span></div>}
          <div className="summary-review"><strong>{needsPerson}</strong><span>need{needsPerson === 1 ? "s" : ""} a person</span></div>
        </section>

        <div className="inspection-grid">
          <div className="inspection-side">
            <FindingsPanel rows={result.rows} runs={result.runs} jump={jump} notes={notes[resultKey] ?? {}}
              save={(index, note) => setNotes((current) => ({ ...current, [resultKey]: { ...current[resultKey], [index]: note } }))} />
            <ReviewQueue runs={result.runs} />
          </div>
          <section className="notice-workspace" aria-labelledby="notices-title">
            <header className="notice-workspace-heading">
              <div><h2 id="notices-title">Notice text</h2><p>{compare ? "Removed and added lines are marked. Evidence buttons highlight the exact passage." : "Evidence buttons highlight the exact passage."}</p></div>
              {compare && !edits && !result.request.custom && <Button variant="outline" onClick={startEditing} disabled={busy}>
                <PencilLine size={15} aria-hidden="true" /> Edit the revision
              </Button>}
            </header>
            <div className={`notice-grid ${compare ? "two-versions" : ""}`}>
              {result.runs.map((run) => <NoticeViewer key={run.side} audit={run.audit} side={run.side} label={run.label}
                versionLabel={run.version} target={target} changed={result.changed?.[run.side]} returnToEvidence={returnToEvidence} />)}
            </div>
          </section>
        </div>
        <ChecklistPanel runs={result.runs} jump={jump} />
      </div>}

      <footer className="workspace-footer">
        <p>NoticeGuard is a hackathon prototype. Every notice and case record here is synthetic. Findings are advisory: a person makes every decision, and NoticeGuard never decides eligibility.</p>
        <p><a href="https://github.com/AnshPatel2007/noticeguard-slayhacks#evaluation-what-the-evidence-does-and-does-not-show">How
          it was evaluated, and its limits</a> · <a href="https://github.com/AnshPatel2007/noticeguard-slayhacks">Source code (MIT)</a></p>
      </footer>
    </main>
  </>;
}
