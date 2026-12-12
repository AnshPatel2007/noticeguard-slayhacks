"use client";

import { useEffect, useState } from "react";
import { Cpu, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  auditNotice, customAudit, getCatalog, getSealedNotices, noticeBody,
  type CatalogRun, type CatalogView, type DeviceAnswers, type NoticeBody,
} from "@/lib/api/reviewer";
import { availability, failure, ON_DEVICE_MODEL, runOnDevice } from "./ondevice";

/*
 * Diagnostic: run Chrome's on-device Gemini Nano over NoticeGuard's synthetic notices, one at a
 * time, verify every answer on the server, and (for development notices) compare NoticeGuard's
 * final case-record outcome with the one it reaches using recorded Gemini Flash-Lite judgments.
 * Nothing here is mocked: if the browser has no on-device model, the page says so and runs
 * nothing. "Copy results" exports the raw answers for offline scoring against the labels
 * (python -m evaluation.on_device). The sealed tier is offered only when the local backend was
 * started with the sealed diagnostic enabled.
 */
const AI_CHECKS = ["QA01"];

type Row = {
  key: string; label: string; ms: number | null; checkMs: Record<string, number> | null;
  error: string | null; raw: DeviceAnswers | null; status: string;
  asked: number; used: number; rejected: number; deferred: number; same: number; compared: number;
};
type Item = { key: string; label: string; load: () => Promise<{ body: NoticeBody; recorded?: CatalogRun }> };

function final(audit: CatalogRun, check: string) {
  const row = audit.run.outcomes.find((o) => o.check === check);
  if (!row) return null;
  return row.status === "assessed" ? row.findings.map((f) => f.defect).sort().join(",") || "met" : "person";
}

export function NanoCheck() {
  const [catalog, setCatalog] = useState<CatalogView | null>(null);
  const [sealed, setSealed] = useState<{ key: string; notice: NoticeBody }[] | null>(null);
  const [state, setState] = useState("checking");
  const [scope, setScope] = useState("all");
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState("");
  const [meta, setMeta] = useState<{ configuration: string; before: string; createMs: number } | null>(null);
  const [download, setDownload] = useState<number | null>(null);

  useEffect(() => {
    void availability().then(setState);
    void getCatalog().then(setCatalog).catch(() => setNote("The review service could not be reached."));
    void getSealedNotices().then(setSealed);
  }, []);

  const items: Item[] = scope === "sealed"
    ? (sealed ?? []).map((s) => ({ key: s.key, label: `Sealed ${s.key}`, load: async () => ({ body: s.notice }) }))
    : (catalog?.cases ?? []).filter((c) => scope === "all" || c.id === scope).flatMap((c) => c.versions.map((v) => ({
      key: `${c.id}-${v.id}`, label: `${c.name}: ${v.label}`,
      load: async () => {
        const recorded = await auditNotice({ case_id: c.id, version_id: v.id }, "recorded");
        return { body: noticeBody(recorded), recorded };
      },
    })));

  async function start() {
    setRunning(true); setRows([]); setNote(""); setMeta(null);
    try {
      for (const item of items) {
        const { body, recorded } = await item.load();
        const run = await runOnDevice([body], { download: (loaded) => setDownload(loaded < 1 ? loaded : null) });
        setDownload(null);
        setMeta((m) => m ?? { configuration: run.configuration, before: run.before, createMs: run.createMs });
        const verified = await customAudit(body, { model: ON_DEVICE_MODEL, revision: run.replies[0] });
        let same = 0, compared = 0;
        for (const check of recorded ? AI_CHECKS : []) {
          const mine = final(verified, check), theirs = final(recorded as CatalogRun, check);
          if (mine && theirs) { compared += 1; same += Number(mine === theirs); }
        }
        const row: Row = {
          key: item.key, label: item.label, ms: run.promptMs[0], checkMs: run.checkMs[0],
          error: run.errors[0], raw: run.replies[0], status: verified.semantic.status,
          asked: Object.keys(run.checkMs[0] ?? {}).length, used: verified.semantic_checks_used.length,
          rejected: verified.semantic_rejections.length, deferred: verified.semantic_deferred.length, same, compared,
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
    tool: "noticeguard nano-check 3", userAgent: typeof navigator === "undefined" ? "" : navigator.userAgent,
    model: ON_DEVICE_MODEL, ...meta, rows,
  }, null, 1);
  const compared = sum((r) => r.compared);

  return <main className="workspace nano-check">
    <h1>On-device AI check</h1>
    <p className="hero-lede">This diagnostic runs Chrome&apos;s built-in Gemini Nano over NoticeGuard&apos;s synthetic
      notices, one at a time, in this browser. For each notice it asks whether the stated reason matches the case record,
      the one check NoticeGuard gives the on-device model. NoticeGuard&apos;s server verifies every answer. Nothing is
      mocked: if this browser has no on-device model, nothing runs.</p>
    <p className="device-ai"><Cpu size={15} aria-hidden="true" /> <span>On-device model status in this browser:{" "}
      <strong>{state}</strong>{state === "downloadable" && ". Starting will download it (several GB, once)."}</span></p>
    <div className="edit-actions">
      <label>Notices{" "}
        <select value={scope} disabled={running} onChange={(e) => setScope(e.target.value)}>
          <option value="all">All development templates ({(catalog?.cases ?? []).reduce((n, c) => n + c.versions.length, 0)})</option>
          {(catalog?.cases ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.versions.length})</option>)}
          {sealed && <option value="sealed">Sealed tier ({sealed.length}), local diagnostic</option>}
        </select>
      </label>
      <Button onClick={() => void start()} disabled={running || !items.length || !["available", "downloadable", "downloading"].includes(state)}>
        {running && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {running ? `Running ${rows.length + 1} of ${items.length}…` : "Run the check"}
      </Button>
      {rows.length > 0 && !running && <Button variant="outline" onClick={() => void navigator.clipboard.writeText(report)}>Copy results</Button>}
    </div>
    {download !== null && <label className="device-ai-progress">Chrome is downloading the on-device model (once):{" "}
      {Math.round(download * 100)}% <progress value={download} max={1} /></label>}
    {note && <p className="form-hint" role="alert">{note}</p>}
    {meta && <p className="form-hint-neutral">Model was &ldquo;{meta.before}&rdquo; before the run; session ready in {(meta.createMs / 1000).toFixed(1)} s.</p>}
    {rows.length > 0 && <>
      <p className="nano-summary" role="status">
        {rows.length} notices · {sum((r) => r.asked)} questions · median inference per notice{" "}
        {median === null ? "n/a" : `${(median / 1000).toFixed(1)} s`}
        {times.length ? ` · slowest ${(times[times.length - 1] / 1000).toFixed(1)} s` : ""} · {sum((r) => Number(!!r.error))} failed ·{" "}
        {sum((r) => Number(r.status === "invalid"))} unparseable · answers used {sum((r) => r.used)}, rejected {sum((r) => r.rejected)},
        left to a person {sum((r) => r.deferred)}
        {compared > 0 && ` · same final outcome as with recorded Gemini on the case-record check ${sum((r) => r.same)}/${compared}`}
      </p>
      <div className="suite-scroll"><table className="suite-table">
        <thead><tr><th scope="col">Notice</th><th scope="col">Questions</th><th scope="col">Inference</th><th scope="col">Reply</th>
          <th scope="col">Used</th><th scope="col">Rejected</th><th scope="col">To a person</th><th scope="col">Same as Gemini</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key}>
          <th scope="row">{r.label}</th>
          <td>{r.asked}</td>
          <td>{r.ms === null ? "n/a" : `${(r.ms / 1000).toFixed(1)} s`}</td>
          <td>{r.error ?? r.status}</td><td>{r.used}</td><td>{r.rejected}</td><td>{r.deferred}</td>
          <td>{r.compared ? `${r.same}/${r.compared}` : "n/a"}</td>
        </tr>)}</tbody>
      </table></div>
    </>}
  </main>;
}
