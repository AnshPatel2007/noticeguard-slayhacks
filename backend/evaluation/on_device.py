"""Offline analysis of a /nano-check export: Chrome's Gemini Nano on corpus v2 notices.

Development-tier exports are development testing: that tier was seen by the operator, and each
on-device configuration was designed after inspecting the previous one's answers on it. They are
not comparable with the sealed evaluation of Gemini Flash-Lite. A sealed-tier export of a frozen
configuration is the only independent measurement of the on-device model. Either way the question
is narrow: what does the on-device model add to the rules, and where does it go wrong?

Every cell (notice version x check) is classified by NoticeGuard's final outcome after the rules,
the on-device answers and the verifier:
- defect labeled: "found" (a matching finding), "to_person" (needs a person) or "missed" (the
  check was settled as met, or with a different problem);
- clean: "correct" (settled as met), "to_person" or "false_problem";
- uncertain: "to_person" or "settled_on_uncertain".
The recorded Gemini Flash-Lite outcome for the same cell is reported alongside.

Usage: python -m evaluation.on_device <export.json> [--output report.json]
"""

import argparse
import json
import statistics
from collections import Counter
from functools import cache
from pathlib import Path

from app.services.documents.packet import from_notice
from app.services.review import ondevice, pipeline, semantic
from evaluation.corpus import page_map
from evaluation.corpus_v2 import CHECKS, ROOT, load_corpus_v2
from evaluation.run_v2 import prediction
from evaluation.score_v2 import matches, valid

# Exports 2 and 3 share a format: raw answers per check, re-verified with the current code
# ("verified_with" in the report); "configuration" is what produced the answers.
TOOLS = ("noticeguard nano-check 1", "noticeguard nano-check 2", "noticeguard nano-check 3")


def verify_v1(base, model: str, raw: str | None):
    """Configuration 1 as it ran on 2026-12-11: one seven-check reply, the shared verifier."""
    if raw is None:
        return {}, {}, {}
    try:
        data = json.loads(raw)
        for row in data.get("rows", []) if isinstance(data, dict) else []:
            if isinstance(row, dict) and isinstance(row.get("note"), str):
                row["note"] = row["note"][:400]
        reply = semantic.Reply.model_validate(data)
    except ValueError:
        return {}, {c: "Reply did not match the format." for c in CHECKS}, {}
    text = semantic.prepare(base)[0]
    rows, rejected = semantic.validate(reply, base, text)
    return rows, rejected, {}


@cache
def gemini_receipts(tier: str) -> dict:
    """Gemini Flash-Lite's committed replies for a tier, including recovered notices."""
    receipts = {}
    for name in (tier, f"{tier}-recovered"):
        path = ROOT / "runs" / name / "combined-receipts.json"
        if path.exists():
            receipts |= json.loads(path.read_text(encoding="utf-8"))
    return receipts


def gemini_reply(key: str, tier: str, payload: str):
    """The committed reply for this exact request, or None. Never reads the local ledger."""
    row = gemini_receipts(tier).get(key) or {}
    if row.get("reply") is None or row.get("request") != semantic.request_digest(payload):
        return None
    return semantic.Reply.model_validate(row["reply"])


def classify(outcome, labels, uncertain: bool, pages) -> str:
    settled = outcome.status == "assessed"
    findings = prediction(outcome).findings  # scorer types, as in the sealed runs
    if uncertain:
        return "settled_on_uncertain" if settled else "to_person"
    if labels:
        hit = any(valid(f, pages) and matches(f, lab, pages) for f in findings for lab in labels)
        return "found" if hit else "to_person" if not settled else "missed"
    if not settled:
        return "to_person"
    return "false_problem" if outcome.findings else "correct"


def describe(outcome) -> str:
    if outcome.status != "assessed":
        return "needs a person"
    return ",".join(f.defect for f in outcome.findings) or "met"


def analyse(export: dict) -> dict:
    if export.get("tool") not in TOOLS:
        raise ValueError(f"Unknown export: {export.get('tool')}")
    tiers = {"S": "sealed", "F": "development"}
    inputs, annotations = {}, {}
    for tier in sorted({tiers[row["key"][0]] for row in export["rows"]}):
        tier_inputs, tier_annotations, _ = load_corpus_v2(tier)
        inputs |= tier_inputs
        annotations |= tier_annotations
    cells, by_class, gemini_class, ai_cells = [], Counter(), Counter(), Counter()
    latencies = []
    for row in export["rows"]:
        key = row["key"]
        notice, note = inputs[key], annotations[key]
        pages = page_map(notice)
        base = pipeline.audit(from_notice(notice))
        if export["tool"] == TOOLS[0]:
            rows, rejected, deferred = verify_v1(base, export["model"], row["raw"])
        else:
            _, rows, rejected, deferred = ondevice.assess(base, export["model"], row["raw"])
        final = {o.check: o for o in semantic.combine(base, rows)}
        rules_ = {o.check: o for o in base.outcomes}
        prepared = semantic.prepare(base)
        reply = gemini_reply(key, note.tier, prepared[1])
        g_rows = semantic.validate(reply, base, prepared[0])[0] if reply else {}
        gemini = {o.check: o for o in semantic.combine(base, g_rows)}
        if row.get("error") is None and row.get("ms") is not None:
            latencies.append(row["ms"])
        for check in CHECKS:
            labels = [lab for lab in note.expected if lab.check == check]
            uncertain = check in note.uncertain
            outcome = classify(final[check], labels, uncertain, pages)
            rules_open = rules_[check].status != "assessed"
            ai = (
                "rejected: " + rejected[check]
                if check in rejected
                else "deferred to a person"
                if check in deferred
                else "unsure, to a person"
                if check in rows and rows[check].status != "assessed"
                else "used"
                if check in rows and rules_open
                else "verified, rules kept"
                if check in rows
                else "not asked"
            )
            cell = {
                "key": key,
                "check": check,
                "label": ",".join(lab.defect for lab in labels)
                or ("uncertain" if uncertain else "clean"),
                "rules": describe(rules_[check]),
                "ai": ai,
                "final": describe(final[check]),
                "outcome": outcome,
                "gemini_final": describe(gemini[check]),
                "gemini_outcome": classify(gemini[check], labels, uncertain, pages),
            }
            cells.append(cell)
            by_class[outcome] += 1
            gemini_class[cell["gemini_outcome"]] += 1
            if rules_open:
                ai_cells[outcome] += 1
    defects = sum(1 for c in cells if c["label"] not in ("clean", "uncertain"))
    return {
        "tool": export["tool"],
        "model": export["model"],
        "configuration": export.get("configuration"),
        "verified_with": ondevice.configuration(),
        "tiers": sorted({annotations[row["key"]].tier for row in export["rows"]}),
        "user_agent": export.get("userAgent"),
        "notices": len(export["rows"]),
        "session_ready_ms": export.get("createMs"),
        "inference_ms": {
            "median": statistics.median(latencies) if latencies else None,
            "max": max(latencies) if latencies else None,
            "failed": sum(1 for r in export["rows"] if r.get("error")),
        },
        "defects_labeled": defects,
        "outcomes": dict(by_class),
        "outcomes_where_rules_were_open": dict(ai_cells),
        "gemini_outcomes_same_cells": dict(gemini_class),
        "cells": cells,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("export", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = analyse(json.loads(args.export.read_text(encoding="utf-8")))
    if args.output:
        args.output.write_text(json.dumps(report, indent=1) + "\n", encoding="utf-8")
    summary = {k: v for k, v in report.items() if k != "cells"}
    print(json.dumps(summary, indent=1))
    for c in report["cells"]:
        if c["outcome"] not in ("correct",) or c["ai"].startswith("rejected"):
            print(
                f"{c['key']:6} {c['check']:5} label={c['label']:18} final={c['final']:20} "
                f"{c['outcome']:14} ai={c['ai'][:70]}"
            )


if __name__ == "__main__":
    main()
