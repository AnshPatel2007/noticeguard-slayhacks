"""Score paired semantic-only and combined predictions that use the same model replies.

Modes:
  (default)   mock provider; integration coverage only
  --recorded  replay committed recordings offline under the current validator (no requests)
  --live      genuine inference; requires --frozen <request identity> and the owner's budget
"""

import argparse
import json
import time
from pathlib import Path

from app.services.audit.engine import audit, policy_pack
from app.services.audit.gemini import (
    LIMIT,
    GeminiProvider,
    RecordedProvider,
    connect,
    ledger_receipt,
    used,
)
from app.services.audit.semantic import (
    CHECKS,
    MODEL,
    PROMPT,
    SETTINGS,
    MockProvider,
    assess,
    combine,
    fingerprint,
    prepare,
    request_digest,
    request_identity,
)
from app.services.documents.packet import from_notice, object_hash
from app.services.replays import recorded
from evaluation.corpus import DIRECTORY, digest, load_corpus
from evaluation.predictions import Outcome, Replay
from evaluation.score import score

OUTPUT = DIRECTORY.parents[0] / "results" / "semantic"


def prediction(row):
    if row is None:
        return Outcome(status="not_run")
    return Outcome(
        status={"assessed": "assessed", "needs_review": "abstained"}.get(row.status, "not_run"),
        findings=[f.model_dump(exclude={"explanation"}) for f in row.findings],
    )


def experiment(split, mode="mock", frozen=None, output=None):
    live = mode == "live"
    identity = request_identity()
    if live and frozen != identity:
        raise ValueError("Live experiment requires the recorded request identity (--frozen)")
    inputs, annotations, families = load_corpus()
    runs = {
        key: audit(from_notice(inputs[key]))
        for key, annotation in annotations.items()
        if families[annotation.family].split == split
    }
    if live:
        requests = {request_digest(p[1]) for r in runs.values() if (p := prepare(r))}
        new = {d for d in requests if not (recorded(d) or ledger_receipt(d))}
        with connect() as db:
            if len(new) + used(db) > LIMIT:
                raise ValueError("The authorized request budget cannot cover this split")
    active = [r.id for r in policy_pack()[0].requirements if r.status == "active"]
    provider = {"live": GeminiProvider, "recorded": RecordedProvider}.get(mode, MockProvider)()
    receipts, semantic, combined = {}, {}, {}
    for key, run in runs.items():
        prepared = prepare(run)
        fresh = live and prepared and not recorded(request_digest(prepared[1]))
        receipt, rows, rejected = assess(run, provider)
        if fresh:
            time.sleep(12)
        if live and receipt.status == "unavailable":
            raise ValueError(f"Gemini unavailable: {receipt.note}")
        receipts[key] = {
            "packet": run.packet_hash,
            "request": request_digest(prepared[1]) if prepared else None,
            "rejected": rejected,
            **receipt.model_dump(mode="json"),
        }
        semantic[key] = {c: prediction(rows.get(c)) for c in active}
        if run.scope == "in_scope":
            for c in CHECKS:
                if c not in rows:
                    semantic[key][c] = Outcome(status="abstained")
        combined[key] = {r.check: prediction(r) for r in combine(run, rows) if r.check in active}
    directory = Path(output) if output else OUTPUT / identity / split / mode
    directory.mkdir(parents=True, exist_ok=True)
    artifact = directory / "receipts.json"
    artifact.write_text(json.dumps(receipts, indent=2), encoding="utf-8")
    modes = (
        {"mock": combined} if mode == "mock" else {"semantic_only": semantic, "combined": combined}
    )
    for name, outcomes in modes.items():
        replay = Replay(
            mode=name,
            engine=f"{fingerprint()}/{identity}",
            freeze_sha256=digest(DIRECTORY / "freeze.json"),
            split=split,
            semantic_replay_sha256=None if mode == "mock" else digest(artifact),
            model=None if mode == "mock" else MODEL,
            prompt_version=object_hash(PROMPT),
            settings=SETTINGS,
            outcomes=outcomes,
        )
        (directory / f"{name}.json").write_text(replay.model_dump_json(indent=2), encoding="utf-8")
        report = score(replay)
        (directory / f"{name}-report.json").write_text(
            json.dumps(report, indent=2), encoding="utf-8"
        )
        print(name, json.dumps(report.get("all_checks", report.get("result_type"))))
    print(directory)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("split", choices=["development", "held_out"])
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--live", action="store_true")
    group.add_argument("--recorded", action="store_true")
    parser.add_argument("--frozen")
    parser.add_argument("--output")
    args = parser.parse_args()
    mode = "live" if args.live else "recorded" if args.recorded else "mock"
    experiment(args.split, mode, args.frozen, args.output)


if __name__ == "__main__":
    main()
