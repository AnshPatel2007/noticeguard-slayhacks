"""Contract 2.0.0 rules and the semantic-2 verifiers, on development-tier notices only."""

import json

import pytest

from app.services.documents.packet import from_notice
from app.services.review import pipeline, semantic
from app.services.review.semantic import Judgment, Reply
from evaluation.corpus_v2 import load_corpus_v2

INPUTS, ORACLE, _ = load_corpus_v2("development")


def prepared(key):
    run = pipeline.audit(from_notice(INPUTS[key]))
    text, payload = semantic.prepare(run)
    return run, text, payload


def sid(text, fragment):
    return next(n for n, s in enumerate(text.sentences, 1) if fragment in s.text)


def outcome(run, check):
    return next(r for r in run.outcomes if r.check == check)


def test_rules_flag_conflicting_hearing_time_limits():
    key = next(
        k
        for k, a in ORACLE.items()
        if any(
            lab.check == "QA02"
            and "days" in " ".join(getattr(e, "quote", "") for e in lab.evidence)
            for lab in a.expected
        )
    )
    run = pipeline.audit(from_notice(INPUTS[key]))
    assert outcome(run, "QA02").findings[0].defect == "contradiction"
    assert outcome(run, "P08").status == "needs_review"


def test_rules_never_claim_absence_in_an_incomplete_packet():
    key = next(k for k, n in INPUTS.items() if n.complete_inventory is not True)
    run = pipeline.audit(from_notice(INPUTS[key]))
    assert not any(f.defect == "omission" for r in run.outcomes for f in r.findings)


@pytest.mark.parametrize(
    ("check", "result", "fragment", "accepted"),
    [
        ("P08", "incorrect_deadline", "90 days", False),  # cites the correct limit
        ("P08", "clear", "90 days", True),
        ("P04", "denied_right", "right to request a fair hearing", False),  # an offer, not a denial
        ("P02", "vague_basis", "Free legal help", False),  # not the notice itself
        ("QA02", "contradiction", "90 days", False),  # one passage only
        ("P06", "clear", "Marlowe Ridge SNAP office at (315) 555-0147", True),
        ("P06", "clear", "Northern Hollow Legal Aid at (315) 555-0188", False),  # legal aid's
        ("P06", "clear", "state hearing office toll-free", False),  # the hearing line
    ],
)
def test_verifier_checks_claimed_content(check, result, fragment, accepted):
    run, text, _ = prepared("F1-v1")
    ids = [sid(text, fragment)]
    reply = Reply(rows=[Judgment(check=check, result=result, passages=ids, note="")])
    rows, rejected = semantic.validate(reply, run, text)
    assert (check in rows) is accepted and (check in rejected) is not accepted


def test_claimed_omission_is_checked_against_a_full_search():
    run, text, _ = prepared("F1-v1")
    for check in ("P04", "P05", "P06", "P08"):
        reply = Reply(rows=[Judgment(check=check, result="omission", passages=[], note="")])
        rows, rejected = semantic.validate(reply, run, text)
        assert check in rejected and "contradicted" in rejected[check]


def test_valid_mismatch_cites_notice_and_case_fact():
    run, text, _ = prepared("F1-v4")
    ids = [sid(text, "gross monthly income is over the limit")]
    reply = Reply(
        rows=[
            Judgment(
                check="QA01", result="case_mismatch", passages=ids, note="Income, not pay stubs."
            )
        ]
    )
    rows, rejected = semantic.validate(reply, run, text)
    finding = rows["QA01"].findings[0]
    assert "QA01" not in rejected and finding.defect == "case_mismatch"
    assert finding.evidence[-1].fact == "decision_basis" and "AI note" in finding.explanation
    merged = {r.check: r for r in semantic.combine(run, rows)}
    assert merged["QA01"].findings[0].defect == "case_mismatch"
    assert merged["P05"] == outcome(run, "P05")  # rules-assessed rows stand


def test_out_of_range_and_duplicate_citations_are_rejected():
    run, text, _ = prepared("F1-v1")
    for ids in ([0], [len(text.sentences) + 1], [3, 3]):
        reply = Reply(
            rows=[
                Judgment(
                    check="QA02",
                    result="contradiction",
                    passages=ids * (2 // len(ids) or 1),
                    note="",
                )
            ]
        )
        assert "QA02" in semantic.validate(reply, run, text)[1]


def test_payload_is_data_only():
    _, _, payload = prepared("F1-v1")
    body = json.loads(payload)
    assert set(body) == {"case_record", "packet_complete", "passages"}
    assert "F1" not in payload and "v1" not in json.dumps(body["case_record"])


def test_reviewer_api_serves_v2_catalog_without_labels():
    from fastapi.testclient import TestClient

    from app.main import app

    client = TestClient(app)
    catalog = client.get("/catalog").json()
    assert {c["id"] for c in catalog["cases"]} == {"F1", "F2", "F3", "F4", "F5"}
    assert "expected" not in str(catalog) and "defects" not in str(catalog)
    scenario = next(s for s in catalog["scenarios"] if s["id"] == "deadline-updated")
    body = {
        "baseline": {"case_id": scenario["case_id"], "version_id": scenario["baseline"]},
        "candidate": {"case_id": scenario["case_id"], "version_id": scenario["candidate"]},
    }
    result = client.post("/compare?ai=off", json=body).json()
    introduced = [d for d in result["differences"] if d["status"] == "introduced"]
    assert [(d["check"], d["defect"]) for d in introduced] == [("P08", "incorrect_deadline")]
    assert client.post("/audit", json={"case_id": "F9", "version_id": "v1"}).status_code == 404


@pytest.mark.parametrize(
    ("p02", "qa01", "accepted"),
    [
        ("vague_basis", "clear", False),
        ("vague_basis", "case_mismatch", False),
        ("clear", "clear", True),
    ],
)
def test_vague_reason_cannot_be_judged_against_the_case_record(p02, qa01, accepted):
    """Spec rule 3, both directions: a reason judged vague is neither a match nor a mismatch.

    Post-hoc (2026-12-11): the sealed analysis found five replies calling a reason both
    vague (P02) and matching the case record (QA01); only the mismatch half was enforced.
    """
    run, text, _ = prepared("F1-v1")
    ids = [sid(text, "Your application is denied because")]
    reply = Reply(
        rows=[
            Judgment(check="P02", result=p02, passages=ids, note=""),
            Judgment(check="QA01", result=qa01, passages=ids, note=""),
        ]
    )
    rows, rejected = semantic.validate(reply, run, text)
    assert ("QA01" in rows) is accepted
    if not accepted:
        assert "cannot be compared with the case record" in rejected["QA01"]


def test_a_met_right_cites_the_sentence_that_offers_it():
    """Tamarack Valley's notice mentions both rights first in "A conference does not take away your
    right to a fair hearing." The citation must be the sentence that actually offers each right."""
    run = pipeline.audit(from_notice(INPUTS["F2-v1"]))
    hearing, conference = outcome(run, "P04"), outcome(run, "P05")
    assert hearing.status == conference.status == "assessed"
    assert hearing.evidence[0].quote.endswith("Ask for a fair hearing.")
    assert conference.evidence[0].quote.endswith("Ask for an agency conference.")
