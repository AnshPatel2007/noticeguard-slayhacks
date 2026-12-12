"""Produce and score corpus v2 replays.

Arms: rules (NoticeGuard rules only), ai (verified AI judgments only), combined (NoticeGuard),
baseline (one plain prompt to the same model). Providers: mock (no requests), recorded (replay
only) or live (genuine inference within the owner's budget; requires --confirm-live).

Usage: python -m evaluation.run_v2 <tier> <arm> [--provider mock|recorded|live] [--output DIR]
"""

import argparse
import json
from pathlib import Path

from app.services.audit.gemini import (
    LIMIT,
    GeminiProvider,
    RecordedProvider,
    batch_status,
    ledger_receipt,
)
from app.services.documents.packet import from_notice, object_hash
from app.services.replays import recorded
from app.services.review import pipeline, semantic
from app.services.review.providers import SEMANTIC_V2
from evaluation import baseline
from evaluation.corpus_v2 import CHECKS, ROOT, digest, load_corpus_v2
from evaluation.predictions import Outcome
from evaluation.score_v2 import ReplayV2, score

RESULTS = ROOT.parents[0] / "results/v2"


def prediction(row) -> Outcome:
    if row is None:
        return Outcome(status="not_run")
    status = {"assessed": "assessed", "needs_review": "abstained"}.get(row.status, "not_run")
    findings = (
        [f.model_dump(exclude={"explanation"}) for f in row.findings]
        if status == "assessed"
        else []
    )
    return Outcome(status=status, findings=findings)


def new_requests(spec, payloads):
    return {
        d
        for d in (spec.digest(p) for p in payloads)
        if not (recorded(d) or ledger_receipt(d, spec.receipt))
    }


class Routed:
    """Sends the named families to the live boundary and plays back everything else.

    Limits, pacing and halting are enforced at the transmission boundary (gemini._transmit);
    this wrapper only stops the run as soon as the boundary reports a failure or a refusal.
    """

    name = "gemini"

    def __init__(self, spec, packets, live_hashes):
        self.live = GeminiProvider(spec, approved=lambda: packets)
        self.playback = RecordedProvider(spec)
        self.live_hashes = live_hashes

    def generate(self, packet_hash, payload):
        if packet_hash not in self.live_hashes:
            return self.playback.generate(packet_hash, payload)
        receipt = self.live.generate(packet_hash, payload)
        if receipt.status in ("failed", "unavailable"):
            raise SystemExit(
                f"Stopped: live request {receipt.status} ({receipt.note or 'transport'})."
            )
        return receipt


def run(tier, arm, mode="mock", families=None, max_requests=0):
    inputs, _, _ = load_corpus_v2(tier)
    packets = {object_hash(from_notice(n).model_dump()): from_notice(n) for n in inputs.values()}
    spec = baseline.spec() if arm == "baseline" else SEMANTIC_V2
    if mode == "live":
        if arm == "rules":
            raise SystemExit("The rules arm never calls a provider.")
        live = {
            object_hash(from_notice(n).model_dump())
            for k, n in inputs.items()
            if not families or k.split("-")[0] in families
        }
        payloads = [b for h in live if (b := spec.rebuild(packets[h]))]
        pending = new_requests(spec, payloads)
        batch = batch_status()
        remaining = (batch["allowed"] - batch["sent"]) if batch and batch["status"] == "open" else 0
        if len(pending) != max_requests or len(pending) > remaining:
            raise SystemExit(
                f"Refusing: {len(pending)} new requests needed; expected {max_requests}; "
                f"open batch allows {remaining}."
            )
        print(
            f"{len(pending)} new live requests; "
            f"ledger {batch['ledger_used']}/{LIMIT} before this run"
        )
        provider = Routed(spec, packets, live)
    elif mode == "recorded":
        provider = RecordedProvider(spec)
    else:
        provider = semantic.MockProvider() if arm != "baseline" else None
    outcomes, receipts = {}, {}
    for key, notice in inputs.items():
        packet = from_notice(notice)
        if arm == "baseline":
            body = baseline.payload(notice)
            receipt = (
                provider.generate(object_hash(packet.model_dump()), body)
                if provider
                else baseline.Receipt(provider="mock", status="mock")
            )
            outcomes[key] = baseline.outcomes(
                notice, receipt.reply if receipt.status == "validated" else None
            )
            receipts[key] = {"request": spec.digest(body), **receipt.model_dump(mode="json")}
            continue
        run_ = pipeline.audit(packet)
        prepared = semantic.prepare(run_)
        if arm == "rules":
            rows = {r.check: r for r in run_.outcomes}
        else:
            receipt, ai_rows, rejected = semantic.assess(run_, provider)
            receipts[key] = {
                "request": spec.digest(prepared[1]) if prepared else None,
                "rejected": rejected,
                **receipt.model_dump(mode="json"),
            }
            if arm == "ai":
                rows = {
                    c: ai_rows.get(c) or semantic.rules.review(c, "No verified AI judgment.")
                    for c in CHECKS
                }
            else:
                rows = {r.check: r for r in semantic.combine(run_, ai_rows)}
        outcomes[key] = {c: prediction(rows.get(c)) for c in CHECKS}
    replay = ReplayV2(
        system={
            "rules": f"rules/{pipeline.ENGINE}",
            "ai": f"ai/{semantic.VERSION}",
            "combined": f"noticeguard/{pipeline.ENGINE}+{semantic.VERSION}",
            "baseline": baseline.VERSION,
        }[arm],
        tier=tier,
        freeze_sha256=digest(ROOT / "freeze.json"),
        model=None if arm == "rules" else spec.model,
        configuration=pipeline.configuration_hash() if arm == "rules" else spec.identity(),
        notes=f"provider={mode}",
        outcomes=outcomes,
    )
    return replay, receipts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tier", choices=["development", "sealed"])
    parser.add_argument("arm", choices=["rules", "ai", "combined", "baseline"])
    parser.add_argument("--provider", choices=["mock", "recorded", "live"], default="mock")
    parser.add_argument("--confirm-live", action="store_true")
    parser.add_argument("--families", help="comma-separated families to run live")
    parser.add_argument("--max-requests", type=int, default=0, help="hard ceiling for this run")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.provider == "live" and not args.confirm_live:
        raise SystemExit("Live inference spends the owner's budget; pass --confirm-live.")
    families = args.families.split(",") if args.families else None
    replay, receipts = run(args.tier, args.arm, args.provider, families, args.max_requests)
    report = score(replay)
    if args.output:
        args.output.mkdir(parents=True, exist_ok=True)
        (args.output / f"{args.arm}.json").write_text(
            replay.model_dump_json(indent=1), encoding="utf-8"
        )
        (args.output / f"{args.arm}-report.json").write_text(
            json.dumps(report, indent=1), encoding="utf-8"
        )
        if receipts:
            (args.output / f"{args.arm}-receipts.json").write_text(
                json.dumps(receipts, indent=1), encoding="utf-8"
            )
    print(
        json.dumps(
            {k: report[k] for k in ("all_checks", "recall_by_defect", "false_positives_on_clean")},
            indent=1,
        )
    )


if __name__ == "__main__":
    main()
