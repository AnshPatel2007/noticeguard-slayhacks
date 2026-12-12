"""Run the finalized offline engine on a single frozen split."""

import argparse
import json
from pathlib import Path

from app.services.audit.engine import ENGINE, audit, configuration_hash, policy_pack
from app.services.documents.packet import from_notice
from evaluation.corpus import DIRECTORY, digest, load_corpus
from evaluation.predictions import Outcome, Replay
from evaluation.score import score


def deterministic_replay(split):
    inputs, annotations, families = load_corpus()
    contract, _ = policy_pack()
    active = {rule.id: rule for rule in contract.requirements if rule.status == "active"}
    outcomes = {}
    for key, row in annotations.items():
        if families[row.family].split != split:
            continue
        run = audit(from_notice(inputs[key]))
        results = {}
        for result in run.outcomes:
            if result.check not in active:
                continue
            if result.status == "validation_error":
                raise ValueError(f"Engine rejected generated evidence for {key}/{result.check}")
            status = {"assessed": "assessed", "needs_review": "abstained"}.get(
                result.status, "not_run"
            )
            if "deterministic" not in active[result.check].methods:
                status = "not_run"
            results[result.check] = Outcome(
                status=status,
                findings=[f.model_dump(exclude={"explanation"}) for f in result.findings],
            )
        outcomes[key] = results
    return Replay(
        mode="deterministic",
        engine=f"{ENGINE}/{configuration_hash()}",
        freeze_sha256=digest(DIRECTORY / "freeze.json"),
        split=split,
        outcomes=outcomes,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("split", choices=["development", "held_out"])
    parser.add_argument("--write-replay", type=Path)
    args = parser.parse_args()
    replay = deterministic_replay(args.split)
    report = score(replay)
    if args.write_replay:
        args.write_replay.write_text(replay.model_dump_json(indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
