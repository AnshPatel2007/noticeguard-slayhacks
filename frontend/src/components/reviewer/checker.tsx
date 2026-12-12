"use client";

import { useRef, useState } from "react";
import { FileText, LoaderCircle, Plus, ShieldCheck, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EDIT_LIMITS, extractDocument, type NoticeBody } from "@/lib/api/reviewer";

/*
 * The start of the product: give NoticeGuard a notice. Everything except the notice is optional,
 * and each option says in one line why it matters.
 */

export type Doc = { text: string; file?: string; warning?: string };
export type DocSet = { notice: Doc; enclosures: Doc[] };
export type CheckInput = { current: DocSet; earlier: DocSet | null; reason: string; complete: boolean };

const MAX_ENCLOSURES = 2;
const ACCEPT = ".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const emptySet = (): DocSet => ({ notice: { text: "" }, enclosures: [] });
export const emptyInput = (): CheckInput => ({ current: emptySet(), earlier: null, reason: "", complete: true });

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

/** Long text is sent as several pages of at most 20,000 characters, split between paragraphs. */
function pagesOf(text: string) {
  const pages: string[] = [];
  let rest = text;
  while (rest.length > EDIT_LIMITS.page) {
    const cut = rest.lastIndexOf("\n", EDIT_LIMITS.page);
    const at = cut > EDIT_LIMITS.page / 2 ? cut : EDIT_LIMITS.page;
    pages.push(rest.slice(0, at));
    rest = rest.slice(at);
  }
  return [...pages, rest];
}

export function toBody(set: DocSet, input: CheckInput): NoticeBody {
  return {
    facts: { ...PILOT_FACTS, decision_basis: input.reason.trim() },
    complete_inventory: input.complete,
    artifacts: [
      { role: "notice", pages: pagesOf(set.notice.text) },
      ...set.enclosures.filter((e) => e.text.trim()).map((e) => ({ role: "rights" as const, pages: pagesOf(e.text) })),
    ],
  };
}

export function fromBody(body: NoticeBody): DocSet {
  const text = (pages: (string | null)[]) => pages.map((p) => p ?? "").join("\n\n");
  const notice = body.artifacts.find((a) => a.role === "notice");
  return {
    notice: { text: notice ? text(notice.pages) : "" },
    enclosures: body.artifacts.filter((a) => a !== notice).map((a) => ({ text: text(a.pages) })),
  };
}

const size = (set: DocSet) => set.notice.text.length + set.enclosures.reduce((n, e) => n + e.text.length, 0);

const warnings: Record<string, string> = {
  checkboxes: "This PDF has check boxes, and a tick may not come through as text. Check the text below shows which box is ticked; for example, type [X] before the chosen option.",
};

function DocumentField({ id, label, doc, busy, multiple, onChange, onFiles, onRemove, placeholder }: {
  id: string;
  label: string;
  doc: Doc;
  busy: boolean;
  multiple?: boolean;
  onChange: (doc: Doc) => void;
  onFiles: (docs: Doc[]) => void;
  onRemove?: () => void;
  placeholder: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  async function read(files: File[]) {
    if (!files.length) return;
    setError("");
    setReading(true);
    try {
      const docs = [];
      for (const file of files) {
        const extracted = await extractDocument(file);
        docs.push({
          text: extracted.pages.join("\n\n").trim(), file: file.name,
          warning: extracted.warnings.map((w) => warnings[w]).filter(Boolean).join(" ") || undefined,
        });
      }
      onFiles(docs);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The file could not be read.");
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  }

  const words = doc.text.trim() ? doc.text.trim().split(/\s+/).length : 0;
  return <div className={`doc-field ${dragging ? "is-dragging" : ""}`}
    onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
    onDragLeave={() => setDragging(false)}
    onDrop={(event) => { event.preventDefault(); setDragging(false); void read(Array.from(event.dataTransfer.files)); }}>
    <div className="doc-field-head">
      <label htmlFor={`${id}-text`} className="doc-field-label">{label}</label>
      <div className="doc-field-actions">
        <Button type="button" variant="secondary" disabled={busy || reading} onClick={() => input.current?.click()}>
          {reading ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Upload aria-hidden="true" />}
          {reading ? "Reading…" : "Upload PDF, Word or text"}
        </Button>
        {onRemove && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onRemove}><X aria-hidden="true" /> Remove</Button>}
      </div>
      <input ref={input} type="file" accept={ACCEPT} multiple={multiple} className="sr-only" tabIndex={-1} aria-hidden="true"
        data-testid={`${id}-file`} onChange={(event) => void read(Array.from(event.target.files ?? []))} />
    </div>
    {doc.file && <p className="doc-file"><FileText size={15} aria-hidden="true" /> {doc.file} · {words.toLocaleString()} words. Check the text below; you can correct it.</p>}
    {doc.warning && <p className="form-hint">{doc.warning}</p>}
    <textarea id={`${id}-text`} className="doc-text" value={doc.text} disabled={busy} spellCheck={false}
      placeholder={placeholder} rows={doc.text ? 14 : 6}
      onChange={(event) => onChange({ ...doc, text: event.target.value })} />
    {error && <p className="form-hint" role="alert">{error}</p>}
  </div>;
}

function DocumentSet({ prefix, set, busy, onChange, label }: {
  prefix: string;
  set: DocSet;
  busy: boolean;
  onChange: (set: DocSet) => void;
  label: string;
}) {
  // Several files dropped on the notice: the first is the notice, the rest are its enclosures.
  function addFiles(docs: Doc[]) {
    const [first, ...rest] = docs;
    onChange({ notice: first, enclosures: [...set.enclosures, ...rest].slice(0, MAX_ENCLOSURES) });
  }
  return <>
    <DocumentField id={`${prefix}-notice`} label={label} doc={set.notice} busy={busy} multiple
      placeholder="Paste the notice text here, or drop a PDF, Word or text file onto this box."
      onChange={(notice) => onChange({ ...set, notice })} onFiles={addFiles} />
    {set.enclosures.map((doc, i) => <DocumentField key={i} id={`${prefix}-enclosure-${i + 1}`}
      label={`Enclosure ${i + 1}`} doc={doc} busy={busy}
      placeholder="Paste the enclosure's text here, such as a rights page or a budget worksheet."
      onChange={(next) => onChange({ ...set, enclosures: set.enclosures.map((e, j) => (j === i ? next : e)) })}
      onFiles={(docs) => onChange({ ...set, enclosures: set.enclosures.map((e, j) => (j === i ? docs[0] : e)) })}
      onRemove={() => onChange({ ...set, enclosures: set.enclosures.filter((_, j) => j !== i) })} />)}
    {set.enclosures.length < MAX_ENCLOSURES && <button type="button" className="add-link" disabled={busy}
      onClick={() => onChange({ ...set, enclosures: [...set.enclosures, { text: "" }] })}>
      <Plus size={15} aria-hidden="true" /> Add an enclosure, such as a rights page
    </button>}
  </>;
}

export function Checker({ input, onChange, onCheck, busy, onSample, onExamples, headingRef }: {
  input: CheckInput;
  onChange: (input: CheckInput) => void;
  onCheck: () => void;
  busy: boolean;
  onSample: () => void;
  onExamples: () => void;
  headingRef: (node: HTMLHeadingElement | null) => void;
}) {
  const sets = [input.current, ...(input.earlier ? [input.earlier] : [])];
  const missing = sets.some((set) => !set.notice.text.trim());
  const tooLong = sets.some((set) => size(set) > EDIT_LIMITS.total);
  const reasonTooLong = input.reason.length > EDIT_LIMITS.basis;
  const problem = missing ? (input.earlier && input.current.notice.text.trim() ? "Add the earlier version's text, or remove it." : "Add the notice first: upload a file or paste its text.")
    : tooLong ? `A notice and its enclosures can have up to ${EDIT_LIMITS.total.toLocaleString()} characters.`
      : reasonTooLong ? `The reason on file can have up to ${EDIT_LIMITS.basis.toLocaleString()} characters.` : "";

  return <div className="check-view">
    <section className="check-main" aria-labelledby="check-title">
      <h1 id="check-title" ref={headingRef} tabIndex={-1}>Check a SNAP denial notice</h1>
      <p className="lede">Find what is missing or wrong before a notice goes out, such as the reason for the denial, the
        hearing rights or the 90-day deadline. Each problem points to the sentence in your notice and the rule behind it.</p>

      <form className="check-form" onSubmit={(event) => { event.preventDefault(); if (!problem && !busy) onCheck(); }}>
        <DocumentSet prefix="current" label="Notice" set={input.current} busy={busy}
          onChange={(current) => onChange({ ...input, current })} />

        <label className="field">
          <span className="field-label">Reason on file for the denial <small>optional</small></span>
          <input type="text" value={input.reason} disabled={busy} maxLength={EDIT_LIMITS.basis + 200}
            placeholder="For example: did not return the pay stubs requested by March 3"
            aria-describedby="reason-help" onChange={(event) => onChange({ ...input, reason: event.target.value })} />
          <small id="reason-help" className="field-help">From the case file. NoticeGuard checks that the notice gives this
            same reason. Leave it empty for a template.</small>
        </label>

        <label className="check-option">
          <input type="checkbox" checked={input.complete} disabled={busy} onChange={(event) => onChange({ ...input, complete: event.target.checked })} />
          <span>This is everything the household receives
            <small>Uncheck if an enclosure (such as the rights page) is not included here, so NoticeGuard does not report
              its contents as missing.</small></span>
        </label>

        {input.earlier ? <fieldset className="earlier-version">
          <legend>Earlier version <small>to see what changed</small></legend>
          <DocumentSet prefix="earlier" label="Earlier notice" set={input.earlier} busy={busy}
            onChange={(earlier) => onChange({ ...input, earlier })} />
          <button type="button" className="add-link" disabled={busy} onClick={() => onChange({ ...input, earlier: null })}>
            <X size={15} aria-hidden="true" /> Remove the earlier version
          </button>
        </fieldset> : <button type="button" className="add-link" disabled={busy} onClick={() => onChange({ ...input, earlier: emptySet() })}>
          <Plus size={15} aria-hidden="true" /> Compare with an earlier version of this notice
        </button>}

        <div className="check-actions">
          <Button type="submit" size="lg" disabled={!!problem} aria-disabled={busy} aria-describedby={problem ? "check-problem" : undefined}>
            {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {busy ? "Checking…" : input.earlier ? "Compare versions" : "Check notice"}
          </Button>
          {problem && <p id="check-problem" className="field-help">{problem}</p>}
        </div>
        <p className="privacy-line"><ShieldCheck size={16} aria-hidden="true" /> <span>Your notice is checked on NoticeGuard&apos;s
          server and is not stored. It is never sent to an AI service. Use a template or a sample notice, not a real
          person&apos;s notice.</span></p>
      </form>
    </section>

    <aside className="check-aside" aria-labelledby="aside-title">
      <h2 id="aside-title">New to NoticeGuard?</h2>
      <p>See what it finds in sample notices from five counties, or fill in a sample here.</p>
      <div className="aside-actions">
        <Button variant="outline" onClick={onExamples}>See examples</Button>
        <Button variant="ghost" disabled={busy} onClick={onSample}>Fill in a sample notice</Button>
      </div>
      <h2>What it checks</h2>
      <ul className="checks-list">
        <li>The notice gives a specific reason for the denial</li>
        <li>The reason matches the reason on file</li>
        <li>The right to a fair hearing is offered</li>
        <li>The 90-day deadline to ask for a hearing is stated</li>
        <li>An agency conference is offered</li>
        <li>The SNAP office phone number is given</li>
        <li>The notice does not contradict itself</li>
      </ul>
      <p className="aside-note">For New York SNAP application denials. NoticeGuard advises; a person makes every decision.</p>
    </aside>
  </div>;
}
