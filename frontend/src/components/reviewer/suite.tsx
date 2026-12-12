import { ArrowRight, CircleCheck, CircleHelp, CircleX, Minus } from "lucide-react";
import type { Suite } from "@/lib/api/reviewer";
import { checkName } from "./language";

const short: Record<string, string> = {
  P02: "Reason", P04: "Hearing right", P05: "Conference", P06: "Office phone",
  P08: "90-day deadline", QA01: "Matches file", QA02: "Consistent",
};

function Cell({ cell }: { cell: Suite["rows"][number]["cells"][string] }) {
  const by = cell.by === "ai" ? "AI" : cell.by === "rules" ? "Rules" : "";
  if (cell.status === "problem") {
    return <span className="cell cell-problem"><CircleX size={14} aria-hidden="true" /> Problem
      {cell.change === "new" && <span className="new-badge">new</span>}<small>{by}</small></span>;
  }
  if (cell.status === "pass") {
    return <span className="cell cell-pass"><CircleCheck size={14} aria-hidden="true" /> OK
      {cell.change === "fixed" && <span className="new-badge fixed">fixed</span>}<small>{by}</small></span>;
  }
  if (cell.status === "review") return <span className="cell cell-review"><CircleHelp size={14} aria-hidden="true" /> Check</span>;
  return <span className="cell cell-none"><Minus size={14} aria-hidden="true" /> Not checked</span>;
}

export function SuiteMatrix({ suite, open }: { suite: Suite; open: (version: string) => void }) {
  const broken = suite.rows.slice(1).filter((row) => Object.values(row.cells).some((c) => c.change === "new")).length;
  return <section className="review-panel suite-panel" aria-labelledby="suite-title">
    <header className="panel-header">
      <h2 id="suite-title">Every version of {suite.family.name}</h2>
      <span className="panel-count">{broken} of {suite.rows.length - 1} revisions break something</span>
    </header>
    <p className="panel-intro">Each version checked against the same case file. &ldquo;New&rdquo; marks a problem the first version did not have; &ldquo;Check&rdquo; means a person should look. Select a version to see its full result.</p>
    <div className="suite-scroll">
      <table className="suite-table">
        <caption className="sr-only">Check results for each version of {suite.family.name}</caption>
        <thead>
          <tr>
            <th scope="col">Version</th>
            {suite.checks.map((check) => <th key={check} scope="col"><abbr title={checkName(check)}>{short[check] ?? check}</abbr></th>)}
          </tr>
        </thead>
        <tbody>
          {suite.rows.map((row, index) => <tr key={row.version.id} className={index === 0 ? "suite-original" : ""}>
            <th scope="row">
              {index === 0 ? <span className="suite-version"><strong>{row.version.label}</strong><small>The starting version</small></span>
                : <button type="button" className="suite-version suite-open" onClick={() => open(row.version.id)}>
                  <strong>{row.version.label}</strong>
                  {row.version.note && <small>{row.version.note}</small>}
                  <span className="suite-compare">See what changed <ArrowRight size={12} aria-hidden="true" /></span>
                </button>}
            </th>
            {suite.checks.map((check) => <td key={check}><span className="sr-only">{checkName(check)}: </span><Cell cell={row.cells[check]} /></td>)}
          </tr>)}
        </tbody>
      </table>
    </div>
  </section>;
}
