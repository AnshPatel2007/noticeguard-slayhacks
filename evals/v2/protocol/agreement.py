"""Audit blind labelers (tool names and paths only) and compute author/labeler agreement.

Prints aggregate counts only. Writes sealed/agreement.json and sealed/blind/audit.json.
Cell = (version, check). Status = sorted defect types, or "uncertain", or "clean".
Agreed cells keep the author label (and add the labeler's quotes as alternative evidence).
Defect vs clean, or defect vs uncertain, makes the cell disputed and excluded from scoring.
Uncertain vs clean makes the cell uncertain (review required).
"""
import json, sys
from pathlib import Path

CHECKS = ("P02", "P04", "P05", "P06", "P08", "QA01", "QA02")
ROOT = Path.home() / ".claude/projects/<claude-project>/14ebc841-f2e1-4a79-98f2-188686101a97/subagents"
agents = dict(a.split(":") for a in sys.argv[1:])
audit = {}
for fam, agent in agents.items():
    calls = []
    for line in (ROOT / f"agent-{agent}.jsonl").read_text(encoding="utf-8").splitlines():
        r = json.loads(line)
        m = r.get("message") or {}
        if r.get("type") == "assistant" and isinstance(m.get("content"), list):
            calls += [(c["name"], Path(c["input"].get("file_path", "") or "").name)
                      for c in m["content"] if c.get("type") == "tool_use"]
    audit[fam] = {"model": json.loads((ROOT / f"agent-{agent}.meta.json").read_text())["model"], "calls": calls}
Path("sealed/blind/audit.json").write_text(json.dumps(audit, indent=1), encoding="utf-8")

def status(defects, uncertain, check):
    types = sorted(d["type"] for d in defects if d["check"] == check)
    if types:
        return "defect:" + ",".join(types)
    return "uncertain" if any(u["check"] == check for u in uncertain) else "clean"

cells = agree = 0
presence = {"both": 0, "author_only": 0, "labeler_only": 0, "neither": 0}
outcome = {"agreed": 0, "disputed": 0, "uncertain": 0}
for fam in agents:
    author = json.loads(Path(f"sealed/{fam}-author.json").read_bytes())
    labels = {v["id"]: v for v in json.loads(Path(f"sealed/blind/{fam}-labels.json").read_bytes())["versions"]}
    for v in author["versions"]:
        lab = labels.get(v["id"], {"defects": [], "uncertain": []})
        for check in CHECKS:
            a = status(v["defects"], v["uncertain"], check)
            b = status(lab["defects"], lab.get("uncertain", []), check)
            cells += 1
            agree += a == b
            ad, bd = a.startswith("defect"), b.startswith("defect")
            presence[("both" if ad and bd else "author_only" if ad else "labeler_only" if bd else "neither")] += 1
            if a == b:
                outcome["agreed"] += 1
            elif ad or bd:
                outcome["disputed"] += 1
            else:
                outcome["uncertain"] += 1
n = cells
po = agree / n
pa = (presence["both"] + presence["author_only"]) / n
pb = (presence["both"] + presence["labeler_only"]) / n
pres_obs = (presence["both"] + presence["neither"]) / n
pe = pa * pb + (1 - pa) * (1 - pb)
kappa = (pres_obs - pe) / (1 - pe)
result = {"cells": n, "exact_status_agreement": round(po, 3), "defect_presence_kappa": round(kappa, 3),
          "presence": presence, "cell_outcome": outcome,
          "audit_ok": all([c[0] for c in a["calls"]][:2] == ["Read", "Write"] and len(a["calls"]) <= 3 for a in audit.values())}
Path("sealed/agreement.json").write_text(json.dumps(result, indent=1), encoding="utf-8")
print(json.dumps(result, indent=1))
print({f: [c for c in a["calls"]] for f, a in audit.items()})
