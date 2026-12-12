import { LoaderCircle, RotateCcw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EDIT_LIMITS } from "@/lib/api/reviewer";

export type EditDocument = { role: "notice" | "rights" | "budget"; pages: string[] };

const roleName = { notice: "Decision notice", rights: "Rights sheet", budget: "Budget worksheet" } as const;

const ideas = [
  "change “90 days” to “60 days”",
  "delete the agency conference paragraphs",
  "add “You cannot request a fair hearing”",
];

export function RevisionEditor({ documents, source, busy, onChange, onRecheck, onDiscard }: {
  documents: EditDocument[];
  source: EditDocument[];
  busy: boolean;
  onChange: (documents: EditDocument[]) => void;
  onRecheck: () => void;
  onDiscard: () => void;
}) {
  const total = documents.reduce((sum, d) => sum + d.pages.reduce((n, p) => n + p.length, 0), 0);
  const tooLong = total > EDIT_LIMITS.total || documents.some((d) => d.pages.some((p) => p.length > EDIT_LIMITS.page));
  const unchanged = JSON.stringify(documents) === JSON.stringify(source);

  return <section className="review-panel edit-panel" aria-labelledby="edit-title">
    <header className="panel-header">
      <h2 id="edit-title">Edit the revision and recheck it</h2>
      <span className="panel-count">{total.toLocaleString()} of {EDIT_LIMITS.total.toLocaleString()} characters</span>
    </header>
    <p className="panel-intro">
      Change the revision&apos;s text, then recheck. The rules re-run on your edit immediately and the comparison
      below shows what it newly broke or fixed. Ideas: {ideas.join(" · ")}.
    </p>
    <p className="edit-boundary"><ShieldCheck size={15} aria-hidden="true" /> Your text is sent to NoticeGuard&apos;s server,
      where the rules check it in memory without storing it. It is never sent to an AI service, so the recheck uses the rules
      only and the reason and case-record checks show as needing a person. In desktop Chrome you can then run those AI checks
      inside your own browser. Use synthetic text only: do not paste a real person&apos;s notice.</p>
    <div className="edit-documents">
      {documents.map((document, d) => document.pages.map((text, p) => <label key={`${d}-${p}`} className="edit-page">
        <span>{roleName[document.role]}{document.pages.length > 1 ? `, page ${p + 1}` : ""}</span>
        <textarea value={text} spellCheck={false} rows={16} disabled={busy}
          aria-invalid={text.length > EDIT_LIMITS.page || undefined}
          onChange={(event) => onChange(documents.map((doc, i) => i !== d ? doc
            : { ...doc, pages: doc.pages.map((old, j) => j === p ? event.target.value : old) }))} />
      </label>))}
    </div>
    <div className="edit-actions">
      <Button onClick={onRecheck} disabled={unchanged || tooLong} aria-disabled={busy}>
        {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        Recheck edits
      </Button>
      <Button variant="outline" onClick={onDiscard} disabled={busy}>
        <RotateCcw size={15} aria-hidden="true" /> Discard edits
      </Button>
      {tooLong && <p className="form-hint" role="status">Edited text is limited to {EDIT_LIMITS.page.toLocaleString()} characters per page and {EDIT_LIMITS.total.toLocaleString()} in total.</p>}
      {unchanged && !tooLong && <p className="form-hint-neutral">Make a change to recheck.</p>}
    </div>
  </section>;
}
