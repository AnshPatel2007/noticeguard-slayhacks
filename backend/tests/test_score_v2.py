from evaluation.corpus import page_map
from evaluation.corpus_v2 import CHECKS, ROOT, digest, load_corpus_v2
from evaluation.predictions import Outcome
from evaluation.references import Passage
from evaluation.score_v2 import ReplayV2, score


def oracle_replay(tier="development", **changes):
    """Predictions that restate the oracle (development tier only; sealed stays unopened)."""
    inputs, annotations, _ = load_corpus_v2(tier)
    outcomes = {}
    for key, row in annotations.items():
        pages = page_map(inputs[key])
        per_check = {}
        for check in CHECKS:
            findings = []
            for label in row.expected:
                if label.check != check:
                    continue
                evidence = []
                for e in label.evidence:
                    if isinstance(e, Passage):
                        start = pages[e.page].find(e.quote)
                        evidence.append(
                            {
                                "page": e.page,
                                "start": start,
                                "end": start + len(e.quote),
                                "quote": e.quote,
                            }
                        )
                    else:
                        evidence.append(e.model_dump())
                findings.append({"defect": label.defect, "evidence": evidence})
            status = "abstained" if check in row.uncertain else "assessed"
            per_check[check] = Outcome(
                status=status, findings=findings if status == "assessed" else []
            )
        outcomes[key] = per_check
    return ReplayV2(
        system="oracle",
        tier=tier,
        freeze_sha256=digest(ROOT / "freeze.json"),
        outcomes=outcomes,
        **changes,
    )


def test_oracle_scores_perfectly_and_empty_scores_zero():
    report = score(oracle_replay())
    total = report["all_checks"]
    assert total["tp"] == total["expected"] == 34 and total["fp"] == total["fn"] == 0
    assert report["false_positives_on_clean"] == 0
    empty = oracle_replay()
    empty = empty.model_copy(
        update={
            "outcomes": {k: {c: Outcome(status="assessed") for c in CHECKS} for k in empty.outcomes}
        }
    )
    assert score(empty)["all_checks"]["recall"] == 0.0


def test_invented_quote_and_wrong_place_are_false_positives():
    replay = oracle_replay()
    key, check = next(
        (k, c)
        for k, o in replay.outcomes.items()
        for c, v in o.items()
        if v.findings and v.findings[0].defect == "vague_basis"
    )
    finding = replay.outcomes[key][check].findings[0]
    span = finding.evidence[0]
    invented = finding.model_copy(
        update={"evidence": (span.model_copy(update={"quote": "Invented."}),)}
    )
    elsewhere = finding.model_copy(
        update={"evidence": (span.model_copy(update={"start": 0, "end": 5, "quote": None}),)}
    )
    outcomes = {
        **replay.outcomes,
        key: {**replay.outcomes[key], check: Outcome(status="assessed", findings=[invented])},
    }
    report = score(replay.model_copy(update={"outcomes": outcomes}))
    assert (
        report["by_check"][check]["invalid_evidence"] == 1 and report["by_check"][check]["fn"] == 1
    )
    del elsewhere
