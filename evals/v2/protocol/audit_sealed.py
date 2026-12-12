"""Audit sealed-author transcripts (tool names and file paths only) and hash sealed files.
Prints no dataset content."""
import hashlib, json, sys
from pathlib import Path
ROOT = Path.home() / ".claude/projects/<claude-project>/14ebc841-f2e1-4a79-98f2-188686101a97/subagents"
agents = dict(a.split(":") for a in sys.argv[1:])
report = {}
for fam, agent in agents.items():
    meta = json.loads((ROOT / f"agent-{agent}.meta.json").read_text(encoding="utf-8"))
    calls = []
    for line in (ROOT / f"agent-{agent}.jsonl").read_text(encoding="utf-8").splitlines():
        r = json.loads(line)
        m = r.get("message") or {}
        if r.get("type") == "assistant" and isinstance(m.get("content"), list):
            for c in m["content"]:
                if c.get("type") == "tool_use":
                    inp = c.get("input", {})
                    calls.append({"tool": c["name"], "path": inp.get("file_path") or inp.get("url") or inp.get("path")})
    path = Path(f"sealed/{fam}-author.json")
    data = path.read_bytes()
    parsed = json.loads(data)
    versions = parsed["versions"]
    pages = lambda v: [p for d in v["documents"] for p in d["pages"]]
    bad = sum(1 for v in versions for d in v["defects"] for q in d["quotes"] if not any(q in p for p in pages(v)))
    report[fam] = {
        "agent_type": meta["agentType"], "model": meta.get("model"),
        "tool_calls": [c["tool"] for c in calls],
        "write_targets": [Path(c["path"]).name for c in calls if c["tool"] == "Write"],
        "forbidden_tools": [c["tool"] for c in calls if c["tool"] not in ("Write", "WebFetch", "SubagentHandback")],
        "sha256": hashlib.sha256(data).hexdigest(),
        "versions": len(versions), "defects": sum(len(v["defects"]) for v in versions),
        "quotes_not_found": bad,
    }
print(json.dumps(report, indent=1))
Path("sealed/manifest.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
