"use client";

import { useState } from "react";
import { FileSearch, GitCompareArrows, LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EDIT_LIMITS, type CaseEntry, type NoticeBody } from "@/lib/api/reviewer";

type Role = NoticeBody["artifacts"][number]["role"];
type Version = Record<Role, string>;
const ROLES: Role[] = ["notice", "rights", "budget"];
const roleName: Record<Role, string> = { notice: "Decision notice", rights: "Rights sheet", budget: "Budget worksheet" };
const empty: Version = { notice: "", rights: "", budget: "" };

// The pilot's scope: synthetic, English, New York outside NYC, SNAP-only initial denials.
const PILOT_FACTS: NoticeBody["facts"] = {
  scope: {
    synthetic: true, english: true, new_york: true, outside_nyc: true,
    snap_only: true, initial_application_denial: true, manual_ldss_3152: null,
  },
  intended_action: "deny",
  decision_basis: "",
  budget_based: null,
};

const PLACEHOLDER = `COUNTY DEPARTMENT OF SOCIAL SERVICES
NOTICE OF DENIAL OF YOUR SNAP APPLICATION

Your application for SNAP benefits is denied because …
You have the right to request a fair hearing …
You may also ask for an agency conference …
Questions? Call the SNAP office at …`;

export type WorkbenchInput = { original: NoticeBody | null; revision: NoticeBody };

function toVersion(body: NoticeBody): Version {
  const version = { ...empty };
  for (const artifact of body.artifacts) {
    version[artifact.role] = artifact.pages.map((page) => page ?? "").join("\n\n");
  }
  return version;
}

function toBody(version: Version, facts: NoticeBody["facts"], complete: boolean): NoticeBody {
  return {
    facts,
    complete_inventory: complete,
    artifacts: ROLES.filter((role) => role === "notice" || version[role].trim())
      .map((role) => ({ role, pages: [version[role]] })),
  };
}

export function Workbench({ cases, busy, load, run }: {
  cases: CaseEntry[];
  busy: boolean;
  load: (caseId: string) => Promise<NoticeBody | null>;
  run: (input: WorkbenchInput) => void;
}) {
  const [source, setSource] = useState("");
  const [facts, setFacts] = useState(PILOT_FACTS);
  const [complete, setComplete] = useState(true);
  const [original, setOriginal] = useState<Version>(empty);
  const [revision, setRevision] = useState<Version>(empty);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  async function start(caseId: string) {
    setSource(caseId);
    setLoadError("");
    if (!caseId) {
      setFacts(PILOT_FACTS); setOriginal(empty); setRevision(empty); setComplete(true);
      return;
    }
    setLoading(true);
    try {
      const body = await load(caseId);
      if (!body) throw new Error("That example could not be loaded.");
      setFacts(body.facts);
      setComplete(body.complete_inventory !== false);
      setOriginal(toVersion(body));
      setRevision(toVersion(body));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "That example could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  const lengths = [original, revision].map((v) => ROLES.reduce((n, role) => n + v[role].length, 0));
  const tooLong = lengths.some((n) => n > EDIT_LIMITS.total)
    || [original, revision].some((v) => ROLES.some((role) => v[role].length > EDIT_LIMITS.page));
  const basisOk = facts.decision_basis.trim().length > 0 && facts.decision_basis.length <= EDIT_LIMITS.basis;
  const canCheck = !!revision.notice.trim() && basisOk && !tooLong && !busy && !loading;
  const canCompare = canCheck && !!original.notice.trim();

  function versionFields(label: string, version: Version, set: (v: Version) => void, optional: boolean) {
    const roles = ROLES.filter((role) => role !== "budget" || version.budget || original.budget || revision.budget);
    return <fieldset className="workbench-version">
      <legend>{label}{optional && <small> (optional, to compare)</small>}</legend>
      {roles.map((role) => <label key={role} className="edit-page">
        <span>{roleName[role]}{role !== "notice" && <small> (optional)</small>}</span>
        <textarea value={version[role]} rows={role === "notice" ? 14 : 8} spellCheck={false} disabled={busy || loading}
          placeholder={role === "notice" && !optional ? PLACEHOLDER : undefined}
          aria-invalid={version[role].length > EDIT_LIMITS.page || undefined}
          onChange={(event) => set({ ...version, [role]: event.target.value })} />
      </label>)}
    </fieldset>;
  }

  return <div className="workbench">
    <p className="edit-boundary"><ShieldCheck size={15} aria-hidden="true" /> Write or paste a synthetic denial notice, or
      start from an example. Your text is sent to NoticeGuard&apos;s server, where the rules check it in memory without
      storing it. It is never sent to an AI service: optional AI checks run inside your own browser, and their answers are
      verified on the server. Use synthetic text only: do
      not paste a real person&apos;s notice.</p>
    <div className="workbench-top">
      <label>Start from
        <select value={source} disabled={busy || loading} onChange={(event) => void start(event.target.value)}>
          <option value="">A blank notice</option>
          {cases.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}: {entry.versions[0]?.label ?? "original"}</option>)}
        </select>
      </label>
      <label className="workbench-basis">Case record: why the agency denied the application
        <textarea rows={2} value={facts.decision_basis} disabled={busy || loading}
          placeholder="For example: The household did not return the pay stubs requested by March 3."
          aria-invalid={facts.decision_basis.length > EDIT_LIMITS.basis || undefined}
          onChange={(event) => setFacts({ ...facts, decision_basis: event.target.value })} />
      </label>
      <label className="workbench-complete">
        <input type="checkbox" checked={complete} disabled={busy || loading} onChange={(event) => setComplete(event.target.checked)} />
        These documents are the complete mailing (lets the rules prove something is missing)
      </label>
    </div>
    {loading && <p className="panel-empty" role="status">Loading the example…</p>}
    {loadError && <p className="form-hint" role="alert">{loadError}</p>}
    <div className="workbench-versions">
      {versionFields("Original", original, setOriginal, true)}
      {versionFields("Revision", revision, setRevision, false)}
    </div>
    <div className="edit-actions">
      <Button disabled={!canCompare} onClick={() => run({
        original: toBody(original, facts, complete), revision: toBody(revision, facts, complete),
      })}>
        {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        <GitCompareArrows size={16} aria-hidden="true" /> Compare original and revision
      </Button>
      <Button variant="outline" disabled={!canCheck} onClick={() => run({ original: null, revision: toBody(revision, facts, complete) })}>
        <FileSearch size={16} aria-hidden="true" /> Check the revision on its own
      </Button>
      {!basisOk && <p className="form-hint-neutral">Add the case record to check.</p>}
      {tooLong && <p className="form-hint" role="status">Each version is limited to {EDIT_LIMITS.total.toLocaleString()} characters.</p>}
    </div>
  </div>;
}
