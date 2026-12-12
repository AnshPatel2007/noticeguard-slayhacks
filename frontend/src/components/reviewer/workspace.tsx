"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CircleAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  auditNotice, compareNotices, customAudit, customCompare, getCatalog, getSuite, noticeBody,
  type AiMode, type CatalogView, type OnDeviceReplies, type Suite,
} from "@/lib/api/reviewer";
import { Checker, emptyInput, fromBody, toBody, type CheckInput } from "./checker";
import { changedLines, sideLabels } from "./evidence";
import { ExamplesView, type Pick } from "./examples";
import type { DeviceRun } from "./ondevice";
import { buildReport, verdict, type RunSide } from "./report";
import { ResultsView, type Result } from "./results";

type View = "check" | "examples" | "results";
type Origin = { kind: "own" } | { kind: "example"; pick: Pick; title: string; note?: string };

const REPO = "https://github.com/AnshPatel2007/noticeguard-slayhacks";
// A sample with problems the fixed rules can find: the conference and the hearing deadline were cut.
const SAMPLE = { caseId: "F1", version: "v7" };

function failureMessage(error: unknown) {
  if (error instanceof Error && error.name === "TimeoutError") return "NoticeGuard's server took too long to respond.";
  if (error instanceof TypeError) return "NoticeGuard's server could not be reached. Check your connection and try again.";
  if (error instanceof Error && (error.name === "ZodError" || error instanceof SyntaxError)) {
    return "NoticeGuard's server returned an unexpected response.";
  }
  return error instanceof Error ? error.message : "The request could not be completed.";
}

function viewFromLocation(): View {
  if (typeof window === "undefined") return "check";
  return new URLSearchParams(window.location.search).get("view") === "examples" ? "examples" : "check";
}

export function ReviewerWorkspace() {
  const [view, setView] = useState<View>("check");
  const [input, setInput] = useState<CheckInput>(emptyInput);
  const [result, setResult] = useState<Result | null>(null);
  const [origin, setOrigin] = useState<Origin>({ kind: "own" });
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [runError, setRunError] = useState("");
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [catalog, setCatalog] = useState<CatalogView | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [ai, setAi] = useState(true);
  const [suite, setSuite] = useState<Suite | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const errorBox = useRef<HTMLDivElement | null>(null);
  const moveFocus = useRef(false);
  const hasResult = useRef(false);
  useEffect(() => { hasResult.current = !!result; }, [result]);
  const waiting = busy || (view === "examples" && !catalog && !catalogError);

  // The page opens on the view in its address; Back and Forward move between views.
  useEffect(() => {
    const initial = viewFromLocation();
    window.history.replaceState({ ngView: initial }, "");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    setView(initial);
    function onPop(event: PopStateEvent) {
      const next = (event.state?.ngView as View | undefined) ?? viewFromLocation();
      moveFocus.current = true;
      setView(next === "results" && !hasResult.current ? "check" : next);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (moveFocus.current) {
      moveFocus.current = false;
      heading.current?.focus();
      window.scrollTo({ top: 0 });
    }
  }, [view, result]);

  // A failure is shown where the reader is looking, not only at the top of the page.
  useEffect(() => {
    if (runError) errorBox.current?.scrollIntoView({ block: "center" });
  }, [runError]);

  // After a few seconds of waiting, say why: the free hosting may be waking up.
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [waiting]);

  useEffect(() => {
    const controller = new AbortController();
    getCatalog(controller.signal).then((next) => {
      if (!controller.signal.aborted) setCatalog(next);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setCatalogError(failureMessage(error));
    });
    return () => controller.abort();
  }, [attempt]);

  function navigate(next: View) {
    if (next !== view) {
      window.history.pushState({ ngView: next }, "", next === "examples" ? "/?view=examples" : next === "check" ? "/" : window.location.pathname + window.location.search);
    }
    moveFocus.current = true;
    setRunError("");
    setView(next);
  }

  function show(next: Result, from: Origin) {
    setResult(next);
    setOrigin(from);
    const report = buildReport(next.runs);
    setAnnouncement(`Check complete. ${verdict(report)}. ${report.review.length} to check yourself, ${report.met.length} look good.`);
    navigate("results");
  }

  async function guarded(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setRunError("");
    setRetry(() => () => void guarded(task));
    try {
      await task();
    } catch (error) {
      setRunError(failureMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function checkOwn(next: CheckInput = input) {
    void guarded(async () => {
      const current = toBody(next.current, next);
      const name = next.current.notice.file ?? "Your notice";
      if (next.earlier) {
        const response = await customCompare(toBody(next.earlier, next), current);
        show({
          kind: "own", title: name, changed: changedLines(response.baseline, response.candidate),
          runs: [
            { side: "original", audit: response.baseline, label: sideLabels.original, version: next.earlier.notice.file ?? "Earlier version" },
            { side: "revised", audit: response.candidate, label: sideLabels.revised, version: next.current.notice.file ?? "This version" },
          ],
        }, { kind: "own" });
      } else {
        const audit = await customAudit(current);
        show({ kind: "own", title: name, runs: [{ side: "revised", audit, label: sideLabels.revised, version: name }] }, { kind: "own" });
      }
    });
  }

  function openExample(pick: Pick, meta: { title: string; note?: string }, mode: AiMode = ai ? "recorded" : "off") {
    const entry = catalog?.cases.find((c) => c.id === pick.caseId);
    if (!entry) return;
    const label = (id: string) => entry.versions.find((v) => v.id === id)?.label ?? id;
    void guarded(async () => {
      if (pick.mode === "compare") {
        const pair = [{ case_id: entry.id, version_id: pick.baseline }, { case_id: entry.id, version_id: pick.candidate }] as const;
        const response = await compareNotices(pair[0], pair[1], mode);
        show({
          kind: "example", title: meta.title, note: meta.note,
          subtitle: `${entry.name} · ${label(pick.baseline)} compared with ${label(pick.candidate)}`,
          changed: changedLines(response.baseline, response.candidate),
          runs: [
            { side: "original", audit: response.baseline, label: sideLabels.original, version: label(pick.baseline) },
            { side: "revised", audit: response.candidate, label: sideLabels.revised, version: label(pick.candidate) },
          ],
        }, { kind: "example", pick, ...meta });
      } else {
        const audit = await auditNotice({ case_id: entry.id, version_id: pick.baseline }, mode);
        show({
          kind: "example", title: meta.title, subtitle: `${entry.name} · ${label(pick.baseline)}`,
          runs: [{ side: "revised", audit, label: sideLabels.revised, version: label(pick.baseline) }],
        }, { kind: "example", pick, ...meta });
      }
    });
  }

  function loadSuite(caseId: string, mode: AiMode = ai ? "recorded" : "off") {
    void guarded(async () => { setSuite(await getSuite(caseId, mode)); });
  }

  function toggleAi(next: boolean) {
    setAi(next);
    if (suite) loadSuite(suite.family.id, next ? "recorded" : "off");
  }

  /** Verify answers from Chrome's built-in AI and show the result with them. */
  async function verifyOnDevice(replies: OnDeviceReplies, device: DeviceRun) {
    if (!result) return;
    const current = result;
    const notices = current.runs.map((r) => noticeBody(r.audit));
    moveFocus.current = true;
    if (notices.length === 2) {
      const response = await customCompare(notices[0], notices[1], replies);
      setResult({ ...current, device, runs: [{ ...current.runs[0], audit: response.baseline }, { ...current.runs[1], audit: response.candidate }] });
    } else {
      const audit = await customAudit(notices[0], replies);
      setResult({ ...current, device, runs: [{ ...current.runs[0], audit }] });
    }
    setAnnouncement("The AI's answer was checked. The result is updated.");
  }

  function loadSample() {
    void guarded(async () => {
      // The examples may still be loading when the button is pressed.
      const cases = (catalog ?? await getCatalog()).cases;
      const entry = cases.find((c) => c.id === SAMPLE.caseId) ?? cases[0];
      const version = entry?.versions.find((v) => v.id === SAMPLE.version) ?? entry?.versions.at(-1);
      if (!entry || !version) throw new Error("The sample notice is not available right now.");
      const body = noticeBody(await auditNotice({ case_id: entry.id, version_id: version.id }, "off"));
      setInput({ current: fromBody(body), earlier: null, reason: body.facts.decision_basis, complete: body.complete_inventory !== false });
      setAnnouncement(`Sample notice from ${entry.name} filled in. Select Check notice to see the result.`);
      // On a phone the sample button sits below the form: bring the reader back to it.
      requestAnimationFrame(() => {
        const check = document.querySelector<HTMLButtonElement>(".check-actions button[type=submit]");
        check?.scrollIntoView({ block: "center" });
        check?.focus();
      });
    });
  }

  /** Open an example's notices in the checker, to change them and check again. */
  function editExample(runs: RunSide[]) {
    const bodies = runs.map((r) => noticeBody(r.audit));
    const current = bodies[bodies.length - 1];
    setInput({
      current: fromBody(current), earlier: bodies.length === 2 ? fromBody(bodies[0]) : null,
      reason: current.facts.decision_basis, complete: current.complete_inventory !== false,
    });
    setAnnouncement("The example is filled in below. Change it, then check it again.");
    navigate("check");
  }

  const headingRef = (node: HTMLHeadingElement | null) => { heading.current = node; };

  return <>
    <a href="#workspace" className="skip-link">Skip to main content</a>
    <header className="app-header">
      <div className="app-header-inner">
        <Link className="identity" href="/" onClick={(event) => { event.preventDefault(); navigate("check"); }}>
          <span className="brand-icon"><ShieldCheck size={20} aria-hidden="true" /></span>
          <span>NoticeGuard</span>
        </Link>
        <nav aria-label="Main">
          <ul className="app-nav">
            <li><Link href="/" aria-current={view === "check" ? "page" : undefined}
              onClick={(event) => { event.preventDefault(); navigate("check"); }}>Check a notice</Link></li>
            <li><Link href="/?view=examples" aria-current={view === "examples" ? "page" : undefined}
              onClick={(event) => { event.preventDefault(); navigate("examples"); }}>Examples</Link></li>
          </ul>
        </nav>
      </div>
    </header>

    <main id="workspace" className="workspace" tabIndex={-1}>
      <p className="sr-only" role="status">{busy ? "Checking…" : announcement}</p>
      {busy && slow && <p className="waking-note" role="status">Still working. NoticeGuard&apos;s server sleeps when idle; waking
        it can take up to a minute the first time.</p>}
      {runError && <div ref={errorBox} className="workspace-error">
        <div role="alert"><CircleAlert size={19} aria-hidden="true" /><div><strong>NoticeGuard could not finish</strong><p>{runError}</p></div></div>
        {retry && <Button variant="outline" onClick={retry}>Try again</Button>}
      </div>}

      {view === "check" && <Checker input={input} onChange={setInput} onCheck={() => checkOwn()} busy={busy}
        onSample={loadSample} onExamples={() => navigate("examples")} headingRef={headingRef} />}

      {view === "examples" && <ExamplesView catalog={catalog} catalogError={catalogError} slow={slow} busy={busy}
        retry={() => { setCatalogError(""); setAttempt(attempt + 1); }}
        ai={ai} onAi={toggleAi} suite={suite} onSuite={(id) => loadSuite(id)} active={active}
        onSuiteVersion={(version) => {
          if (!suite) return;
          const label = suite.rows.find((r) => r.version.id === version)?.version;
          setActive(null);
          openExample({ mode: "compare", caseId: suite.family.id, baseline: suite.rows[0].version.id, candidate: version },
            { title: `${suite.family.name}: ${label?.label ?? version}`, note: label?.note });
        }}
        onScenario={(scenario) => {
          setActive(scenario.id);
          const entry = catalog?.cases.find((c) => c.id === scenario.case_id);
          openExample({ mode: "compare", caseId: scenario.case_id, baseline: scenario.baseline, candidate: scenario.candidate },
            { title: scenario.title, note: entry?.versions.find((v) => v.id === scenario.candidate)?.note });
        }}
        onPick={(pick) => {
          setActive(null);
          const entry = catalog?.cases.find((c) => c.id === pick.caseId);
          const label = (id: string) => entry?.versions.find((v) => v.id === id)?.label ?? id;
          openExample(pick, { title: pick.mode === "compare" ? `${label(pick.baseline)} compared with ${label(pick.candidate)}` : label(pick.baseline) });
        }}
        headingRef={headingRef} />}

      {view === "results" && result && <ResultsView result={result} busy={busy} headingRef={headingRef}
        backLabel={origin.kind === "own" ? "Back to your notice" : "Back to the examples"}
        onBack={() => window.history.back()}
        onEdit={origin.kind === "own" ? () => navigate("check") : () => editExample(result.runs)}
        editLabel={origin.kind === "own" ? "Edit and check again" : "Change this example yourself"}
        onNew={origin.kind === "own" ? () => { setInput(emptyInput()); navigate("check"); } : undefined}
        verifyOnDevice={origin.kind === "own" ? verifyOnDevice : undefined} />}

      <footer className="workspace-footer">
        <p>NoticeGuard is a prototype for New York SNAP application denials, built for SLAY HACKS 2026. It is advisory: a
          person makes every decision, and it never decides eligibility. Use templates or sample notices only.</p>
        <p><a href={`${REPO}#evaluation-what-the-evidence-does-and-does-not-show`}>How it was tested, and its limits</a> ·{" "}
          <a href={REPO}>Source code (MIT)</a></p>
      </footer>
    </main>
  </>;
}
