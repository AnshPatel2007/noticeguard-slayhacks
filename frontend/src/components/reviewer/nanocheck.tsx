"use client";

import { useEffect, useState } from "react";
import { Cpu, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  auditNotice, customAudit, getCatalog, noticeBody,
  type CatalogRun, type CatalogView, type NoticeBody,
} from "@/lib/api/reviewer";
import { availability, failure, ON_DEVICE_MODEL, runOnDevice } from "./ondevice";

/*
 * Diagnostic: run Chrome's on-device Gemini Nano over the catalog's synthetic development
 * notices, verify every reply on the server, and compare the verified judgments with the
 * recorded Gemini Flash-Lite judgments for the same notices. Nothing here is mocked: if the
 * browser has no on-device model, the page says so and runs nothing.
 */
const AI_CHECKS = ["P02", "QA01", "QA02"];

type Row = {
  key: string; label: string; ms: number | null; error: string | null; raw: string | null;
  status: string; accepted: number; rejected: number; agree: number; compared: number;
};

function judgment(audit: CatalogRun, check: string) {
  const row = audit.semantic_outcomes.find((o) => o.check === check);
  if (!row) return null;
  return row.status === "assessed" ? row.findings.map((f) => f.defect).sort().join(",") || "clear" : "review";
}

export function NanoCheck() {
  const [catalog, setCatalog] = useState<CatalogView | null>(null);
  const [state, setState] = useState("checking");
  const [scope, setScope] = useState("F1");
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState("");
  const [meta, setMeta] = useState<{ before: string; createMs: number } | null>(null);
  const [download, setDownload] = useState<number | null>(null);

  useEffect(() => {
    void availability().then(setState);
    void getCatalog().then(setCatalog).catch(() => setNote("The review service could not be reached."));
  }, []);

  const versions = (catalog?.cases ?? [])
    .filter((c) => scope === "all" || c.id === scope)
    .flatMap((c) => c.versions.map((v) => ({ caseId: c.id, id: v.id, label: `${c.name}: ${v.label}` })));

  async function start() {
    setRunning(true); setRows([]); setNote(""); setMeta(null);
    try {
      for (const v of versions) {
        const recorded = await auditNotice({ case_id: v.caseId, version_id: v.id }, "recorded");
        const body: NoticeBody = noticeBody(recorded);
        const run = await runOnDevice([body], (loaded) => setDownload(loaded < 1 ? loaded : null));
        setDownload(null);
        setMeta((m) => m ?? { before: run.before, createMs: run.createMs });
        const verified = await customAudit(body, { model: ON_DEVICE_MODEL, revision: run.replies[0] });
        let agree = 0, compared = 0;
        for (const check of AI_CHECKS) {
          const mine = judgment(verified, check), theirs = judgment(recorded, check);
          if (mine && theirs) { compared += 1; agree += Number(mine === theirs); }
        }
        const row: Row = {
          key: `${v.caseId}-${v.id}`, label: v.label, ms: run.promptMs[0], error: run.errors[0], raw: run.replies[0],
          status: verified.semantic.status, accepted: verified.semantic_outcomes.length,
          rejected: verified.semantic_rejections.filter((r) => !r.reason.startsWith("No judgment")).length,
          agree, compared,
        };
        setRows((current) => [...current, row]);
      }
    } catch (error) {
      setNote(failure(error));
    } finally {
      setRunning(false);
      setState(await availability());
    }
  }

  const done = rows.filter((r) => r.ms !== null && !r.error);
  const times = done.map((r) => r.ms as number).sort((a, b) => a - b);
  const median = times.length ? times[Math.floor(times.length / 2)] : null;
  const sum = (f: (r: Row) => number) => rows.reduce((n, r) => n + f(r), 0);
  const report = JSON.stringify({
    tool: "noticeguard nano-check 1", userAgent: typeof navigator === "undefined" ? "" : navigator.userAgent,
    model: ON_DEVICE_MODEL, ...meta, rows,
  }, null, 1);

  return <main className="workspace nano-check">
    <h1>On-device AI check</h1>
    <p className="hero-lede">This diagnostic runs Chrome&apos;s built-in Gemini Nano over NoticeGuard&apos;s synthetic
      development notices, one at a time, in this browser. NoticeGuard&apos;s server verifies every reply, and the verified
      judgments are compared with the recorded Gemini 3.1 Flash-Lite judgments for the same notices. Nothing is mocked: if
      this browser has no on-device model, nothing runs.</p>
    <p className="device-ai"><Cpu size={15} aria-hidden="true" /> <span>On-device model status in this browser:{" "}
      <strong>{state}</strong>{state === "downloadable" && ". Starting will download it (several GB, once)."}</span></p>
    <div className="edit-actions">
      <label>Notices{" "}
        <select value={scope} disabled={running} onChange={(e) => setScope(e.target.value)}>
          {(catalog?.cases ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.versions.length})</option>)}
          <option value="all">All templates ({(catalog?.cases ?? []).reduce((n, c) => n + c.versions.length, 0)})</option>
        </select>
      </label>
      <Button onClick={() => void start()} disabled={running || !catalog || !["available", "downloadable", "downloading"].includes(state)}>
        {running && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {running ? `Running ${rows.length + 1} of ${versions.length}…` : "Run the check"}
      </Button>
      {rows.length > 0 && !running && <Button variant="outline" onClick={() => void navigator.clipboard.writeText(report)}>Copy results</Button>}
    </div>
    {download !== null && <label className="device-ai-progress">Chrome is downloading the on-device model (once):{" "}
      {Math.round(download * 100)}% <progress value={download} max={1} /></label>}
    {note && <p className="form-hint" role="alert">{note}</p>}
    {meta && <p className="form-hint-neutral">Model was &ldquo;{meta.before}&rdquo; before the run; session ready in {(meta.createMs / 1000).toFixed(1)} s.</p>}
    {rows.length > 0 && <>
      <p className="nano-summary" role="status">
        {rows.length} notices · median inference {median === null ? "n/a" : `${(median / 1000).toFixed(1)} s`}
        {times.length ? ` · slowest ${(times[times.length - 1] / 1000).toFixed(1)} s` : ""} · {sum((r) => Number(!!r.error))} failed ·{" "}
        {sum((r) => Number(r.status === "invalid"))} unparseable · judgments accepted {sum((r) => r.accepted)}, rejected {sum((r) => r.rejected)} ·
        agreement with recorded Gemini on reason and consistency checks {sum((r) => r.agree)}/{sum((r) => r.compared)}
      </p>
      <div className="suite-scroll"><table className="suite-table">
        <thead><tr><th scope="col">Notice</th><th scope="col">Inference</th><th scope="col">Reply</th><th scope="col">Accepted</th><th scope="col">Rejected</th><th scope="col">Agrees with Gemini</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key}>
          <th scope="row">{r.label}</th>
          <td>{r.ms === null ? "n/a" : `${(r.ms / 1000).toFixed(1)} s`}</td>
          <td>{r.error ?? r.status}</td><td>{r.accepted}</td><td>{r.rejected}</td><td>{r.agree}/{r.compared}</td>
        </tr>)}</tbody>
      </table></div>
    </>}
  </main>;
}
