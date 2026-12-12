import type { CatalogRun, Evidence, Finding, Outcome } from "@/lib/api/reviewer";
import type { Side } from "./evidence";
import { CHECK_ORDER, checkName, decidedBy, findingName, fixFor, metName, plain, question } from "./language";

/*
 * The reader's report, built from one run (a single notice) or two (an earlier version and the
 * current one). The current version is what the reader is about to send, so every list is about it;
 * the earlier version only says what changed.
 */

export type RunSide = { side: Side; audit: CatalogRun; label: string; version: string };
export type Change = "new" | "still" | "unknown";

export type Item = {
  check: string;
  title: string;
  /** What NoticeGuard found or needs, in plain words. */
  summary: string;
  /** For problems: what to change. For checks to review: what to look for. */
  advice?: string;
  findings: Finding[];
  evidence: Evidence[];
  references: string[];
  by: "rules" | "ai";
  /** For problems in a comparison: whether the earlier version had it too. */
  change?: Change;
  /** The AI's own words or its unconfirmed view; never used as a result. */
  aiNote?: string;
  side: Side;
};

export type Report = {
  compare: boolean;
  problems: Item[];
  fixed: Item[];
  review: Item[];
  met: Item[];
  /** Checks NoticeGuard does not cover. */
  notChecked: string[];
  /** The case-file comparison could not run because no reason was given. */
  noReason: boolean;
  newCount: number;
};

const SETTLED = "assessed";
const OPEN = new Set(["needs_review", "skipped", "validation_error"]);

function outcomeOf(audit: CatalogRun, check: string) {
  return audit.run.outcomes.find((o) => o.check === check);
}

/** Split "… AI note: …" off a server explanation: the note is the model's, not verified. */
function split(text: string) {
  const [verified, note] = text.split(" AI note: ");
  return { text: plain(verified), note };
}

function problemItem(run: RunSide, outcome: Outcome, change?: Change): Item {
  const finding = outcome.findings[0];
  const { text, note } = split(finding.explanation);
  return {
    check: outcome.check, title: findingName(outcome.check, finding.defect), summary: text,
    advice: fixFor(outcome.check, finding.defect), findings: outcome.findings,
    evidence: outcome.findings.flatMap((f) => f.evidence), references: finding.clauses.length ? finding.clauses : outcome.references,
    by: decidedBy(run.audit, outcome.check), change, aiNote: note, side: run.side,
  };
}

function aiView(audit: CatalogRun, check: string) {
  const rejected = audit.semantic_rejections.find((r) => r.check === check && !r.reason.startsWith("No judgment"));
  const deferred = audit.semantic_deferred.find((r) => r.check === check);
  if (deferred) return deferred.reason;
  if (rejected) return `An AI answer was not used: ${rejected.reason}`;
  return undefined;
}

export function buildReport(runs: RunSide[]): Report {
  const current = runs[runs.length - 1];
  const earlier = runs.length === 2 ? runs[0] : undefined;
  const basis = current.audit.run.packet.facts.decision_basis.trim();
  const report: Report = {
    compare: !!earlier, problems: [], fixed: [], review: [], met: [], notChecked: [], noReason: false, newCount: 0,
  };
  for (const check of CHECK_ORDER) {
    const outcome = outcomeOf(current.audit, check);
    if (!outcome) continue;
    const before = earlier && outcomeOf(earlier.audit, check);
    if (outcome.status === SETTLED && outcome.findings.length) {
      const change: Change | undefined = !before ? undefined
        : before.status === SETTLED && !before.findings.length ? "new"
          : before.status === SETTLED ? "still" : "unknown";
      report.problems.push(problemItem(current, outcome, change));
      if (change === "new") report.newCount += 1;
      continue;
    }
    if (outcome.status === SETTLED) {
      const { text, note } = split(outcome.reason);
      report.met.push({
        check, title: metName(check), summary: text, findings: [], evidence: outcome.evidence,
        references: outcome.references, by: decidedBy(current.audit, check), aiNote: note, side: current.side,
      });
      if (before?.status === SETTLED && before.findings.length && earlier) report.fixed.push(problemItem(earlier, before));
      continue;
    }
    if (!OPEN.has(outcome.status)) {
      report.notChecked.push(checkName(check));
      continue;
    }
    if (check === "QA01" && !basis) {
      report.noReason = true;
      continue;
    }
    const [title, advice] = question(check);
    // The engine's own explanation is useful for the rule checks (for example, why absence
    // cannot be proven); for the reading checks the question already says what to do.
    const summary = ["P04", "P05", "P06", "P08"].includes(check) ? plain(outcome.reason) : "";
    report.review.push({
      check, title, summary, advice: check === "QA01" ? `${advice} On file: “${basis.replace(/\.$/, "")}.”` : advice,
      findings: [], evidence: outcome.evidence, references: outcome.references, by: "rules",
      aiNote: aiView(current.audit, check), side: current.side,
    });
  }
  for (const outcome of current.audit.run.outcomes) {
    if (!CHECK_ORDER.includes(outcome.check) && ["deferred", "unsupported"].includes(outcome.status)) {
      report.notChecked.push(checkName(outcome.check));
    }
  }
  // New problems first: they are what this revision broke.
  const rank = { new: 0, unknown: 1, still: 2 } as const;
  report.problems.sort((a, b) => (rank[a.change ?? "unknown"] ?? 1) - (rank[b.change ?? "unknown"] ?? 1));
  return report;
}

/** One sentence that answers "is this notice OK?". */
export function verdict(report: Report) {
  const n = report.problems.length;
  if (n) return `${n} problem${n === 1 ? "" : "s"} to fix before this notice is sent`;
  if (report.review.length) return "No problems found in what NoticeGuard can check";
  return "No problems found";
}

export function changeSentence(report: Report) {
  if (!report.compare) return "";
  const parts = [`${report.newCount} new problem${report.newCount === 1 ? "" : "s"}`,
    `${report.fixed.length} fixed`];
  return `Compared with the earlier version: ${parts.join(", ")}.`;
}

export const changeLabel: Record<Change, string> = {
  new: "New in this version",
  still: "Also in the earlier version",
  unknown: "In this version",
};

function quotes(item: Item) {
  return item.evidence.flatMap((e) => ("quote" in e ? [e.quote] : []));
}

/** The report as plain text, for pasting into an email, a ticket or a review log. */
export function reportText(title: string, report: Report, basis: string) {
  const lines = [`NoticeGuard check: ${title}`, `Date: ${new Date().toLocaleDateString()}`,
    `Reason on file: ${basis.trim() || "not given"}`, "", `Result: ${verdict(report)}.`];
  if (report.compare) lines.push(changeSentence(report));
  const section = (heading: string, items: Item[], body: (item: Item, i: number) => string[]) => {
    if (!items.length) return;
    lines.push("", heading.toUpperCase());
    items.forEach((item, i) => lines.push(...body(item, i)));
  };
  section("To fix", report.problems, (item, i) => [
    `${i + 1}. ${item.title}${item.change ? ` (${changeLabel[item.change]})` : ""}`,
    `   ${item.summary}`,
    ...quotes(item).map((q) => `   In the notice: “${q}”`),
    ...(item.advice ? [`   How to fix: ${item.advice}`] : []),
    ...(item.references.length ? [`   Requirement: ${item.references.map((r) => r.split(":").slice(1).join(":")).join("; ")}`] : []),
  ]);
  section("Fixed in this version", report.fixed, (item) => [`- ${item.title}`]);
  section("Check yourself", report.review, (item) => [`- ${item.title} ${item.advice ?? ""}`.trim(), ...(item.summary ? [`  ${item.summary}`] : [])]);
  section("Looks good", report.met, (item) => [`- ${item.title}${quotes(item)[0] ? `: “${quotes(item)[0]}”` : ""}`]);
  if (report.noReason) lines.push("", "Not checked: whether the reason matches the case file (no reason on file was given).");
  if (report.notChecked.length) lines.push("", `NoticeGuard does not check yet: ${report.notChecked.join("; ")}.`);
  lines.push("", "NoticeGuard is advisory. A person makes every decision, and NoticeGuard never decides eligibility.");
  return lines.join("\n");
}
