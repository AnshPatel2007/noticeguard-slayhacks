"""Visitor-supplied synthetic notices: live rules, and verification of on-device AI replies."""

import json

import pytest
from fastapi.testclient import TestClient

from app.api.review import notice_input
from app.main import app
from app.models.synthetic_notice import NoticeInput
from app.services.audit import gemini
from app.services.documents.packet import from_notice
from app.services.review import pipeline, semantic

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


def test_prepare_returns_the_same_request_the_gemini_pipeline_builds():
    body = client.post("/custom/prepare", json={"notices": [notice()]}).json()
    expected = semantic.prepare(pipeline.audit(from_notice(_input(NOTICE))))[1]
    assert body["prompt"] == semantic.PROMPT and body["payloads"] == [expected]
    assert body["response_schema"]["properties"]["rows"]["items"]["required"] == [
        "check",
        "result",
        "passages",
        "note",
    ]


def test_on_device_judgments_are_verified_before_use():
    reason = sid(NOTICE, "denied because you did not provide")
    reply = {
        "rows": [
            {"check": "P02", "result": "clear", "passages": [reason], "note": "Specific."},
            # The packet does offer a hearing, so this claimed omission must be rejected.
            {"check": "P04", "result": "omission", "passages": [], "note": "Missing."},
            # Not a result P05 can take.
            {"check": "P05", "result": "vague_basis", "passages": [reason], "note": "x" * 900},
        ]
    }
    body = client.post(
        "/custom/audit",
        json={
            "revision": notice(),
            "ai": {"model": "gemini-nano (test)", "revision": json.dumps(reply)},
        },
    ).json()
    assert body["semantic"] == {
        "provider": "on_device",
        "status": "validated",
        "model": "gemini-nano (test)",
        "note": None,
    }
    assert body["run"]["provider"] == "on_device_ai"
    assert "P02" in body["semantic_checks_used"]
    rejected = {r["check"]: r["reason"] for r in body["semantic_rejections"]}
    assert "contradicted" in rejected["P04"] and "not permitted" in rejected["P05"]
    assert outcome(body, "P04")["findings"] == []  # rules stand; the false claim is not used


def test_a_malformed_on_device_reply_leaves_the_rules_result():
    body = client.post(
        "/custom/audit",
        json={"revision": notice(), "ai": {"model": "nano", "revision": "not json"}},
    ).json()
    assert body["semantic"]["status"] == "invalid" and body["semantic_checks_used"] == []
    assert outcome(body, "P08")["status"] == "assessed"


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
