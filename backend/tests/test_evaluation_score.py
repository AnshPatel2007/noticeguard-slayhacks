import pytest
from pydantic import ValidationError

from app.services.policies.contract import FED_DENIAL, load_contract
from evaluation.corpus import DIRECTORY, digest, load_corpus, page_map
from evaluation.predictions import Finding, Outcome, Replay, Span
from evaluation.references import Fact, Search
from evaluation.score import keyword_replay, match_count, metrics, score, score_check


def test_hand_scored_pilot_with_duplicate_misses_abstentions_and_clean_fp():
    inputs, _, _ = load_corpus()
    baseline = keyword_replay("development")
    outcomes = {
        key: dict.fromkeys(row, Outcome(status="abstained"))
        for key, row in baseline.outcomes.items()
    }
    for key, clauses, copies in [("N182", [FED_DENIAL], 2), ("N187", ["FORM:1"], 1)]:
        prediction = Finding(
            defect="omission",
            clauses=clauses,
            evidence=[Search(searched=p) for p in page_map(inputs[key])],
        )
        outcomes[key]["P04"] = Outcome(status="assessed", findings=[prediction] * copies)
    replay = Replay(
        mode="combined",
        engine="test",
        model="test",
        prompt_version="fixture",
        semantic_replay_sha256="a" * 64,
        freeze_sha256=digest(DIRECTORY / "freeze.json"),
        split="development",
        outcomes=outcomes,
    )
    report = score(replay)
    all_ = report["all_checks"]
    assert [all_[k] for k in ("tp", "fp", "fn", "duplicates", "rejected")] == [1, 2, 5, 1, 1]
    assert (all_["precision"], all_["recall"], all_["f1"]) == (1 / 3, 1 / 6, 2 / 9)
    assert all_["abstained"] == 68
    assert all_["policy_citation_integrity"] == 2 / 3
    assert report["clean_notices"] == 6 and report["fp_per_clean_notice"] == 1 / 6
    assert report["by_check"]["P04"]["coverage"] == 2 / 14
    assert report["semantic_capable_checks"]["tp"] == 0


def test_fact_and_passage_evidence_required_for_a_match():
    inputs, rows, _ = load_corpus()
    key = "N522"
    packet = inputs[key]
    (label,) = rows[key].expected
    passage, fact = label.evidence
    start = page_map(packet)[passage.page].index(passage.quote)
    span = Span(**passage.model_dump(), start=start, end=start + len(passage.quote))
    good = Finding(defect=label.defect, evidence=[span, Fact(fact=fact.fact)])
    wrong_offset = good.model_copy(
        update={"evidence": (span.model_copy(update={"start": 0}), fact)}
    )
    only_passage = good.model_copy(update={"evidence": (span,)})
    rule = next(r for r in load_contract().requirements if r.id == label.check)
    counts = score_check(
        Outcome(status="assessed", findings=[wrong_offset, only_passage, good]),
        [label],
        rule,
        packet,
        {"FED", "NY"},
    )
    assert (counts["tp"], counts["fp"], counts["invalid_evidence"]) == (1, 2, 1)


def test_empty_denominators_and_non_greedy_matching():
    from collections import Counter

    empty = metrics(Counter())
    assert all(
        empty[k] is None
        for k in ("precision", "recall", "f1", "coverage", "policy_citation_integrity")
    )
    assert match_count([[0, 1], [0]]) == 2
    assert match_count([[0], [0], []]) == 1


def test_incomplete_packet_cannot_support_an_omission():
    inputs, _, _ = load_corpus()
    rule = next(r for r in load_contract().requirements if r.id == "P04")
    for key in ("N183", "N370", "N840"):
        prediction = Finding(
            defect="omission",
            clauses=[FED_DENIAL],
            evidence=[Search(searched=p) for p in page_map(inputs[key])],
        )
        counts = score_check(
            Outcome(status="assessed", findings=[prediction]), [], rule, inputs[key], {"FED", "NY"}
        )
        assert counts["invalid_evidence"] == counts["fp"] == 1


def test_missing_or_foreign_replays_rejected():
    replay = keyword_replay("held_out")
    for updates in ({"freeze_sha256": "different"}, {"outcomes": {}}, {"split": "development"}):
        with pytest.raises(ValueError, match="exact frozen split"):
            score(replay.model_copy(update=updates))
    replay.outcomes["N525"].pop("P02")
    with pytest.raises(ValueError, match="every active check"):
        score(replay)


def test_mock_and_semantic_provenance():
    replay = keyword_replay("development")
    report = score(replay.model_copy(update={"mode": "mock"}))
    assert report["result_type"] == "integration_only"
    assert "all_checks" not in report
    with pytest.raises(ValidationError, match="Semantic replay"):
        Replay.model_validate(replay.model_dump() | {"mode": "semantic_only"})
