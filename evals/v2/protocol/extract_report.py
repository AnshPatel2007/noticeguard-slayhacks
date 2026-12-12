"""Extract a subagent's final report verbatim from its harness transcript, plus a tool-use audit.

Usage: python extract_report.py <agent_id> <out_basename>
Writes <out>.report.txt (exact handback text) and <out>.audit.json (model, agent type, tool calls).
"""
import hashlib, json, sys
from pathlib import Path

ROOT = Path.home() / ".claude/projects/<claude-project>/14ebc841-f2e1-4a79-98f2-188686101a97/subagents"
agent, out = sys.argv[1], Path(sys.argv[2])
meta = json.loads((ROOT / f"agent-{agent}.meta.json").read_text(encoding="utf-8"))
rows = [json.loads(l) for l in (ROOT / f"agent-{agent}.jsonl").read_text(encoding="utf-8").splitlines()]
tools, report = [], None
for r in rows:
    m = r.get("message") or {}
    if r.get("type") != "assistant" or not isinstance(m.get("content"), list):
        continue
    for c in m["content"]:
        if c.get("type") == "tool_use":
            tools.append({"name": c["name"], "input_keys": sorted(c.get("input", {}))})
            if c["name"] == "SubagentHandback":
                inp = c["input"]
                report = next(v for v in inp.values() if isinstance(v, str) and len(v) > 200)
if report is None:
    sys.exit("no handback report found")
out.with_suffix(".report.txt").write_text(report, encoding="utf-8", newline="\n")
audit = {"agent_id": agent, "agent_type": meta["agentType"], "model": meta.get("model"),
         "tool_calls": tools, "report_sha256": hashlib.sha256(report.encode()).hexdigest()}
out.with_suffix(".audit.json").write_text(json.dumps(audit, indent=2), encoding="utf-8")
print(json.dumps({k: audit[k] for k in ("agent_type", "model", "report_sha256")}), [t["name"] for t in tools])
