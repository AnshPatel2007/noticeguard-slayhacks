"use client";

import { useState } from "react";
import { ArrowRight, CircleAlert, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CatalogView, Suite } from "@/lib/api/reviewer";
import { SuiteMatrix } from "./suite";

export type Pick = { mode: "compare" | "audit"; caseId: string; baseline: string; candidate: string };
type Scenario = CatalogView["scenarios"][number];

/**
 * Sample notices for people who want to see NoticeGuard work before using their own, and for
 * judges. Each example plays back AI judgments recorded in advance, checked again on every run.
 */
export function ExamplesView({ catalog, catalogError, retry, slow, busy, ai, onAi, suite, onSuite, onSuiteVersion, onScenario, onPick, active, headingRef }: {
  catalog: CatalogView | null;
  catalogError: string;
  retry: () => void;
  slow: boolean;
  busy: boolean;
  ai: boolean;
  onAi: (next: boolean) => void;
  suite: Suite | null;
  onSuite: (caseId: string) => void;
  onSuiteVersion: (version: string) => void;
  onScenario: (scenario: Scenario) => void;
  onPick: (pick: Pick) => void;
  active: string | null;
  headingRef: (node: HTMLHeadingElement | null) => void;
}) {
  const [pick, setPick] = useState<Pick>({ mode: "compare", caseId: "", baseline: "", candidate: "" });
  const cases = catalog?.cases ?? [];
  const picked = cases.find((c) => c.id === pick.caseId);
  const ready = !!(pick.caseId && pick.baseline && (pick.mode === "audit" || (pick.candidate && pick.candidate !== pick.baseline)));

  return <section className="examples-view" aria-labelledby="examples-title">
    <h1 id="examples-title" ref={headingRef} tabIndex={-1}>Examples</h1>
    <p className="lede">Sample SNAP denial notices from five fictional counties, written by an independent author, not by
      the people who built the checks. Each example compares a county&apos;s notice with a revision, so you can see what a
      change broke.</p>
    <label className="ai-switch">
      <input type="checkbox" role="switch" checked={ai} aria-disabled={busy} onChange={(event) => { if (!busy) onAi(event.target.checked); }} />
      <span className="ai-switch-track" aria-hidden="true"><span /></span>
      <span><strong>Include AI judgments {ai ? "(on)" : "(off)"}</strong><small>Recorded in advance with Gemini and checked
        again against the text each time. Turn off to see what the fixed rules find alone.</small></span>
    </label>

    {catalogError ? <div className="workspace-error">
      <div role="alert"><CircleAlert size={19} aria-hidden="true" /><div><strong>Examples unavailable</strong><p>{catalogError}</p></div></div>
      <Button variant="outline" onClick={retry}>Retry</Button>
    </div> : !catalog ? <p className="panel-empty" role="status">Loading examples…{slow && <> NoticeGuard&apos;s server sleeps
      when idle; waking it can take up to a minute.</>}</p> : <>
      <h2 className="examples-heading">What did the revision break?</h2>
      <ul className="scenario-grid">
        {catalog.scenarios.map((scenario) => {
          const entry = cases.find((c) => c.id === scenario.case_id);
          return <li key={scenario.id}>
            <button type="button" className="scenario-card" aria-pressed={active === scenario.id} disabled={busy}
              onClick={() => onScenario(scenario)}>
              <span className="scenario-meta">{entry?.name}</span>
              <span className="scenario-title">{scenario.title}</span>
              <span className="scenario-question">{scenario.question}</span>
              <span className="scenario-run">{busy && active === scenario.id ? <><LoaderCircle className="animate-spin motion-reduce:animate-none" size={14} aria-hidden="true" /> Checking…</> : <>See the result <ArrowRight size={14} aria-hidden="true" /></>}</span>
            </button>
          </li>;
        })}
      </ul>

      <h2 className="examples-heading">Test every version of a template</h2>
      <p className="section-intro">Run all eight versions of one county&apos;s notice at once, like a test suite, and see which
        revision broke which requirement.</p>
      <ul className="scenario-grid family-grid">
        {cases.map((entry) => <li key={entry.id}>
          <button type="button" className="scenario-card" aria-pressed={suite?.family.id === entry.id} disabled={busy}
            onClick={() => onSuite(entry.id)}>
            <span className="scenario-meta">{entry.versions.length} versions</span>
            <span className="scenario-title">{entry.name}</span>
            <span className="scenario-question">{entry.template}.</span>
            <span className="scenario-run">Run every version <ArrowRight size={14} aria-hidden="true" /></span>
          </button>
        </li>)}
      </ul>
      {suite && <SuiteMatrix suite={suite} open={onSuiteVersion} />}

      <details className="custom-picker">
        <summary>Choose any two versions to compare</summary>
        <div className="mode-switch" role="group" aria-label="What to do">
          <Button variant="ghost" aria-pressed={pick.mode === "compare"} disabled={busy} onClick={() => setPick({ ...pick, mode: "compare" })}>Compare two versions</Button>
          <Button variant="ghost" aria-pressed={pick.mode === "audit"} disabled={busy} onClick={() => setPick({ ...pick, mode: "audit" })}>Check one version</Button>
        </div>
        <form className={`selection-form ${pick.mode === "compare" ? "compare-form" : ""}`} onSubmit={(event) => {
          event.preventDefault();
          if (ready && !busy) onPick(pick);
        }}>
          <label>County
            <select value={pick.caseId} disabled={busy} onChange={(event) => setPick({ ...pick, caseId: event.target.value, baseline: "", candidate: "" })}>
              <option value="">Select a county</option>
              {cases.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <label>{pick.mode === "compare" ? "Earlier version" : "Version"}
            <select value={pick.baseline} disabled={busy || !picked} onChange={(event) => setPick({ ...pick, baseline: event.target.value })}>
              <option value="">Select a version</option>
              {picked?.versions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          </label>
          {pick.mode === "compare" && <label>Later version
            <select value={pick.candidate} disabled={busy || !picked} onChange={(event) => setPick({ ...pick, candidate: event.target.value })}>
              <option value="">Select a version</option>
              {picked?.versions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          </label>}
          <Button type="submit" disabled={!ready} aria-disabled={busy}>{pick.mode === "compare" ? "Compare these versions" : "Check this version"}</Button>
        </form>
        {pick.mode === "compare" && !!pick.baseline && pick.baseline === pick.candidate && <p className="form-hint" role="status">Choose a different later version.</p>}
      </details>
    </>}
  </section>;
}
