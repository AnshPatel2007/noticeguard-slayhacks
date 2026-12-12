"""Visitor-supplied synthetic notices: live rules, and verification of on-device AI replies."""

import json

import pytest
from fastapi.testclient import TestClient

from app.api.review import notice_input
from app.main import app
from app.models.synthetic_notice import NoticeInput
from app.services.audit import gemini
from app.services.documents.packet import from_notice
from app.services.review import ondevice, pipeline, semantic

client = TestClient(app)
FACTS = notice_input("F1", "v1").facts.model_dump()
NOTICE = """COUNTY DEPARTMENT OF SOCIAL SERVICES
NOTICE OF DENIAL OF SNAP APPLICATION

Your application for SNAP benefits is denied.
Your application is denied because you did not provide the pay stubs we asked for by the due date.
You have the right to request a fair hearing.
You must request a fair hearing within 90 days of the date of this notice.
You may also ask for an agency conference with a supervisor at the SNAP office.
If you have questions, call the SNAP office at (315) 555-0147."""


def notice(text=NOTICE, complete=True, **facts):
    return {
        "facts": {**FACTS, **facts},
        "complete_inventory": complete,
        "artifacts": [{"role": "notice", "pages": [text]}],
    }


def outcome(review, check):
    return next(o for o in review["run"]["outcomes"] if o["check"] == check)


def _input(text):
    return NoticeInput.model_validate(notice(text))


def sid(text, fragment):
    sentences = semantic.prepare(pipeline.audit(from_notice(_input(text))))[0].sentences
    return next(n for n, s in enumerate(sentences, 1) if fragment in s.text)


@pytest.fixture(autouse=True)
def no_provider(monkeypatch):
    def refuse(*_args, **_kwargs):
        raise AssertionError("visitor text must never reach an AI provider")

    monkeypatch.setattr(gemini, "_transmit", refuse)


def test_rules_check_a_visitor_notice():
    body = client.post("/custom/audit", json={"revision": notice()}).json()
    assert body["semantic"]["provider"] == "mock"
    for check in ("P04", "P05", "P06", "P08"):
        assert outcome(body, check)["status"] == "assessed"
        assert outcome(body, check)["findings"] == []


def test_comparing_two_visitor_notices_finds_what_the_revision_broke():
    revised = NOTICE.replace("90 days", "60 days").replace(
        "You may also ask for an agency conference with a supervisor at the SNAP office.\n", ""
    )
    body = client.post(
        "/custom/compare", json={"original": notice(), "revision": notice(revised)}
    ).json()
    changed = {(d["check"], d["status"], d["defect"]) for d in body["differences"]}
    assert ("P08", "introduced", "incorrect_deadline") in changed
    assert ("P05", "introduced", "omission") in changed
    assert body["edited"] is True


def prepare(text=NOTICE, **facts):
    body = client.post("/custom/prepare", json={"notices": [notice(text, **facts)]}).json()
    return body, {q["check"]: q for q in body["notices"][0]}


def ask(text=NOTICE, answers=None, **facts):
    replies = {c: json.dumps({"sentences": s, "answer": a}) for c, (s, a) in answers.items()}
    return client.post(
        "/custom/audit",
        json={
            "revision": notice(text, **facts),
            "ai": {"model": "gemini-nano (test)", "revision": replies},
        },
    ).json()


def reasons(body, field):
    return {r["check"]: r["reason"] for r in body[field]}


def test_prepare_asks_only_whether_the_reason_matches_the_case_record():
    body, questions = prepare()
    assert body["prompt"] == ondevice.SYSTEM
    assert body["configuration"] == ondevice.configuration()
    # The one question the on-device model answered reliably in development testing.
    assert set(questions) == {"QA01"}
    prompt = questions["QA01"]["prompt"]
    reason = sid(NOTICE, "denied because you did not provide")
    assert f"[{reason}] Your application is denied because" in prompt
    assert FACTS["decision_basis"] in prompt
    # Headings are shown without a number, so they cannot be cited.
    assert "# NOTICE OF DENIAL OF SNAP APPLICATION" in prompt
    assert questions["QA01"]["response_schema"]["properties"]["answer"]["enum"] == [
        "same",
        "different",
        "no_reason",
        "unsure",
    ]


def test_prepare_skips_notices_ai_cannot_review_reliably():
    body = client.post("/custom/prepare", json={"notices": [notice(), notice(text="   ")]}).json()
    assert body["notices"][0] and body["notices"][1] is None


def test_a_matching_reason_is_shown_to_a_person_not_used():
    reason = sid(NOTICE, "denied because you did not provide")
    body = ask(answers={"QA01": ([reason], "same")})
    assert body["semantic"] == {
        "provider": "on_device",
        "status": "validated",
        "model": "gemini-nano (test)",
        "note": None,
    }
    assert body["run"]["provider"] == "on_device_ai"
    assert body["run"]["engine"].endswith("+ondevice-3")
    assert body["semantic_checks_used"] == [] and body["semantic_rejections"] == []
    assert "cannot confirm a match" in reasons(body, "semantic_deferred")["QA01"]
    assert outcome(body, "QA01")["status"] == "needs_review"


def test_a_reason_that_only_announces_the_decision_is_rejected():
    # Configuration 1 accepted a "clear" reason that cited only the decision sentence.
    decision = sid(NOTICE, "Your application for SNAP benefits is denied.")
    for choice in ("same", "different"):
        body = ask(answers={"QA01": ([decision], choice)})
        assert "only announce the decision" in reasons(body, "semantic_rejections")["QA01"]
        assert body["semantic_checks_used"] == []


def test_no_reason_or_unsure_leaves_the_check_to_a_person():
    for choice in ("no_reason", "unsure"):
        body = ask(answers={"QA01": ([], choice)})
        assert body["semantic_rejections"] == [] and body["semantic_deferred"] == []
        assert outcome(body, "QA01")["status"] == "needs_review"


def test_a_different_reason_is_a_verified_case_mismatch_citing_the_reason_itself():
    reason = sid(NOTICE, "denied because you did not provide")
    decision = sid(NOTICE, "Your application for SNAP benefits is denied.")
    # Nano often lists the decision sentence first; the finding cites the actual reason.
    body = ask(
        answers={"QA01": ([decision, reason], "different")},
        decision_basis="The household's gross income is over the limit for its size.",
    )
    finding = outcome(body, "QA01")["findings"][0]
    assert finding["defect"] == "case_mismatch"
    assert "did not provide the pay stubs" in finding["evidence"][0]["quote"]
    assert {"fact": "decision_basis"} in finding["evidence"]
    assert body["semantic_checks_used"] == ["QA01"]


def test_a_malformed_on_device_answer_leaves_the_rules_result():
    for raw in ("not json", json.dumps({"sentences": [], "answer": "maybe"})):
        body = client.post(
            "/custom/audit",
            json={"revision": notice(), "ai": {"model": "nano", "revision": {"QA01": raw}}},
        ).json()
        assert body["semantic"]["status"] == "invalid" and body["semantic_checks_used"] == []
        assert "did not match the format" in reasons(body, "semantic_rejections")["QA01"]
        assert outcome(body, "P08")["status"] == "assessed"


def test_the_sealed_diagnostic_is_off_unless_enabled(monkeypatch):
    assert client.get("/diagnostics/sealed-notices").status_code == 404
    monkeypatch.setenv("NOTICEGUARD_SEALED_DIAGNOSTIC", "1")
    rows = client.get("/diagnostics/sealed-notices").json()
    assert len(rows) == 40 and all(r["key"].startswith("S") for r in rows)
    assert set(rows[0]) == {"key", "notice"}  # never labels or titles


def test_on_device_answers_for_both_versions_of_a_comparison():
    revised = NOTICE.replace("did not provide the pay stubs we asked for", "missed your interview")
    reason = sid(NOTICE, "denied because you did not provide")
    answers = {
        "original": {"QA01": json.dumps({"sentences": [reason], "answer": "same"})},
        "revision": {"QA01": json.dumps({"sentences": [reason], "answer": "different"})},
    }
    body = client.post(
        "/custom/compare",
        json={
            "original": notice(),
            "revision": notice(revised),
            "ai": {"model": "nano", **answers},
        },
    ).json()
    qa01 = next(d for d in body["differences"] if d["check"] == "QA01")
    # The original's match cannot be confirmed, so this is not "new", but it is a verified problem.
    assert qa01["status"] == "unassessed" and qa01["baseline_status"] == "needs_review"
    assert qa01["candidate"][0]["defect"] == "case_mismatch"


@pytest.mark.parametrize(
    "payload",
    [
        {"revision": notice(text="x\x00")},
        {"revision": notice(text="x" * 20_001)},
        {"revision": notice(decision_basis="b" * 1_001)},
        {
            "revision": {
                **notice(),
                "artifacts": [{"role": "notice", "pages": ["a"]}] * 4,
            }
        },
    ],
)
def test_visitor_notices_are_bounded(payload):
    assert client.post("/custom/audit", json=payload).status_code == 422


def test_versions_must_share_a_case_record():
    body = {"original": notice(), "revision": notice(decision_basis="Something else.")}
    assert client.post("/custom/compare", json=body).status_code == 422


def test_oversized_bodies_are_refused_before_parsing():
    response = client.post(
        "/custom/audit",
        content=b"{" + b" " * 600_000 + b"}",
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 413
