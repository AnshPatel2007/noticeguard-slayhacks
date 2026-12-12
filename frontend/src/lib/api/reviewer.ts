import { z } from "zod";
import { request } from "./client";

const selection = z.object({ case_id: z.string(), version_id: z.string() });
const page = z.tuple([z.int().positive(), z.int().positive()]);
const span = z.object({
  page,
  start: z.int().nonnegative(),
  end: z.int().positive(),
  quote: z.string(),
});
const fact = z.object({
  fact: z.enum(["decision_basis", "intended_action", "budget_based"]),
});
const evidence = z.union([span, z.object({ searched: page }), fact]);
const finding = z.object({
  defect: z.string(),
  explanation: z.string(),
  clauses: z.array(z.string()),
  evidence: z.array(evidence),
});
const status = z.enum([
  "assessed", "needs_review", "inapplicable", "out_of_scope",
  "deferred", "unsupported", "skipped", "validation_error",
]);
const outcome = z.object({
  check: z.string(),
  status,
  reason: z.string(),
  references: z.array(z.string()),
  findings: z.array(finding),
  evidence: z.array(z.union([span, fact])),
});
const citation = z.object({ url: z.url({ protocol: /^https?$/ }), pinpoint: z.string() });
const source = citation.extend({
  id: z.string(),
  title: z.string(),
  authority: z.string(),
  authority_type: z.string(),
  jurisdiction: z.string(),
  retrieved_on: z.string(),
  edition: z.string().nullable(),
  provenance: z.string(),
  supporting_citations: z.array(citation),
});
const audit = z.object({
  selection,
  semantic: z.object({
    provider: z.enum(["mock", "gemini", "on_device"]),
    status: z.enum(["mock", "validated", "skipped", "unavailable", "invalid", "failed"]),
    model: z.string().nullable(),
    note: z.string().nullable().optional(),
  }),
  semantic_rejections: z.array(z.object({ check: z.string(), reason: z.string() })),
  /** Answers from the unevaluated on-device model that no text can confirm; a person decides. */
  semantic_deferred: z.array(z.object({ check: z.string(), reason: z.string() })).default([]),
  semantic_checks_used: z.array(z.string()),
  semantic_outcomes: z.array(outcome),
  run: z.object({
    engine: z.string(),
    contract_version: z.string(),
    registry_version: z.string(),
    configuration_hash: z.string(),
    provider: z.enum(["deterministic_offline", "gemini_replay", "on_device_ai"]),
    offset_unit: z.literal("unicode_codepoint"),
    case_hash: z.string(),
    packet_hash: z.string(),
    scope: z.enum(["in_scope", "out_of_scope", "needs_review"]),
    sources: z.array(source),
    outcomes: z.array(outcome),
    budget_context: z.object({
      predicate: z.string(),
      enclosure: z.string(),
      evidence: z.array(span),
    }),
    packet: z.object({
      complete_inventory: z.boolean().nullable(),
      facts: z.object({
        decision_basis: z.string(),
        intended_action: z.enum(["deny", "approve"]),
        budget_based: z.boolean().nullable(),
        scope: z.record(z.string(), z.boolean().nullable()),
      }),
      artifacts: z.array(z.object({
        role: z.enum(["notice", "rights", "budget"]),
        format: z.enum(["pdf", "text", "pages"]),
        pages: z.array(z.string().nullable()),
        error: z.string().nullable(),
        uncertain_selection_pages: z.array(z.int().positive()),
      })),
    }),
  }),
});
const difference = z.object({
  check: z.string(),
  defect: z.string().nullable(),
  status: z.enum(["introduced", "resolved", "persistent", "ambiguous", "unassessed"]),
  baseline: z.array(finding),
  candidate: z.array(finding),
  baseline_status: status,
  candidate_status: status,
});
const comparison = z.object({
  baseline: audit,
  candidate: audit,
  differences: z.array(difference),
  // True when the revision is the visitor's edit, checked by rules only on both sides.
  edited: z.boolean().default(false),
});
const catalogView = z.object({
  cases: z.array(z.object({
    id: z.string(),
    name: z.string(),
    template: z.string(),
    decision: z.string(),
    split: z.string(),
    versions: z.array(z.object({ id: z.string(), label: z.string(), note: z.string().optional() })),
  })),
  scenarios: z.array(z.object({
    id: z.string(),
    title: z.string(),
    question: z.string(),
    case_id: z.string(),
    baseline: z.string(),
    candidate: z.string(),
  })),
});

const cell = z.object({
  status: z.enum(["pass", "problem", "review", "not_covered"]),
  defects: z.array(z.string()),
  by: z.enum(["rules", "ai", "none"]),
  change: z.enum(["new", "fixed", "same", "unknown"]),
});
const suite = z.object({
  family: catalogView.shape.cases.element,
  checks: z.array(z.string()),
  rows: z.array(z.object({
    version: z.object({ id: z.string(), label: z.string(), note: z.string().optional() }),
    cells: z.record(z.string(), cell),
  })),
  ai: z.object({ status: z.string(), note: z.string().nullable().optional() }),
});

export type Selection = z.infer<typeof selection>;
export type Suite = z.infer<typeof suite>;
export type CatalogRun = z.infer<typeof audit>;
export type Comparison = z.infer<typeof comparison>;
export type Evidence = z.infer<typeof evidence>;
export type Span = z.infer<typeof span>;
export type PageRef = z.infer<typeof page>;
export type Finding = z.infer<typeof finding>;
export type Outcome = z.infer<typeof outcome>;
export type CatalogView = z.infer<typeof catalogView>;
export type CaseEntry = CatalogView["cases"][number];
export type Scenario = CatalogView["scenarios"][number];
export type AiMode = "off" | "recorded";

export function getCatalog(signal?: AbortSignal) {
  return request("/catalog", catalogView, { signal });
}

export function getSuite(caseId: string, ai: AiMode = "off") {
  return request(`/suite/${encodeURIComponent(caseId)}?ai=${ai}`, suite, {});
}

export function auditNotice(body: Selection, ai: AiMode = "off") {
  return request(`/audit?ai=${ai}`, audit, { body });
}

export function compareNotices(baseline: Selection, candidate: Selection, ai: AiMode = "off") {
  return request(`/compare?ai=${ai}`, comparison, { body: { baseline, candidate } });
}

/** Re-check a visitor's edit of a catalog revision. Edited text is checked by rules only. */
export function compareEdited(baseline: Selection, candidate: Selection, pages: string[][], ai: AiMode = "off") {
  return request(`/compare-edit?ai=${ai}`, comparison, { body: { baseline, candidate, pages } });
}

/** Server-side limits for edited text, mirrored for immediate feedback. */
export const EDIT_LIMITS = { page: 20_000, total: 60_000, basis: 1_000 };

/** A visitor's own synthetic notice packet, in the server's NoticeInput shape. */
export type NoticeBody = {
  facts: CatalogRun["run"]["packet"]["facts"];
  complete_inventory: boolean | null;
  artifacts: { role: "notice" | "rights" | "budget"; pages: (string | null)[] }[];
};
/** Raw on-device answers for one notice version: check -> the model's raw JSON answer. */
export type DeviceAnswers = Record<string, string>;
export type OnDeviceReplies = { model: string; original?: DeviceAnswers | null; revision?: DeviceAnswers | null };

const question = z.object({
  check: z.string(),
  prompt: z.string(),
  response_schema: z.record(z.string(), z.unknown()),
});
const prepared = z.object({
  configuration: z.string(),
  prompt: z.string(),
  /** Per notice: one focused question per check the rules left open, or null when AI is not reliable. */
  notices: z.array(z.array(question).nullable()),
});
export type Prepared = z.infer<typeof prepared>;

/** Check one visitor notice: rules only, or with on-device AI replies to verify. */
export function customAudit(revision: NoticeBody, ai?: OnDeviceReplies) {
  return request("/custom/audit", audit, { body: { revision, ai } });
}

/** Compare two visitor notices for the same case. */
export function customCompare(original: NoticeBody, revision: NoticeBody, ai?: OnDeviceReplies) {
  return request("/custom/compare", comparison, { body: { original, revision, ai } });
}

const sealedNotices = z.array(z.object({ key: z.string(), notice: z.record(z.string(), z.unknown()) }));

/**
 * The sealed corpus v2 notices for a local on-device diagnostic run, or null when the backend
 * was not started with the sealed diagnostic enabled (the default, and always when deployed).
 */
export async function getSealedNotices(): Promise<{ key: string; notice: NoticeBody }[] | null> {
  try {
    const rows = await request("/diagnostics/sealed-notices", sealedNotices);
    return rows.map((row) => ({ key: row.key, notice: row.notice as unknown as NoticeBody }));
  } catch {
    return null;
  }
}

/** The system prompt and the focused questions for running the AI checks on this device. */
export function customPrepare(notices: NoticeBody[]) {
  return request("/custom/prepare", prepared, { body: { notices } });
}

const extracted = z.object({
  format: z.enum(["pdf", "docx", "text"]),
  pages: z.array(z.string()),
  warnings: z.array(z.string()),
});
export type ExtractedDocument = z.infer<typeof extracted>;

/** Read the text of an uploaded PDF, Word or text file. The server keeps nothing. */
export function extractDocument(file: File) {
  const form = new FormData();
  form.append("file", file);
  return request("/custom/extract", extracted, { form });
}

/** Rebuild the request body for a notice the server already returned in a run. */
export function noticeBody(run: CatalogRun): NoticeBody {
  const { facts, complete_inventory, artifacts } = run.run.packet;
  return { facts, complete_inventory, artifacts: artifacts.map(({ role, pages }) => ({ role, pages })) };
}
