"""Edit-and-recheck: a visitor edits a catalog revision and the rules re-check it live.

Edited text is checked by rules only and never reaches an AI provider, recorded or live.
"""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.audit import gemini

client = TestClient(app)
CATALOG = json.loads(
    (Path(__file__).resolve().parents[2] / "data/synthetic/v2/catalog.json").read_text(
        encoding="utf-8"
    )
)["families"]
PAIR = {"baseline": {"case_id": "F1", "version_id": "v1"}}


def pages(version="v1"):
    v = next(x for x in CATALOG["F1"]["versions"] if x["id"] == version)
    return [list(a["pages"]) for a in v["input"]["artifacts"]]


def edit(new_pages, version="v1", ai="recorded"):
    body = {**PAIR, "candidate": {"case_id": "F1", "version_id": version}, "pages": new_pages}
    return client.post(f"/compare-edit?ai={ai}", json=body)


def changes(response):
    return {
        (d["check"], d["status"], d["defect"])
        for d in response.json()["differences"]
        if d["status"] in ("introduced", "resolved")
    }


@pytest.fixture(autouse=True)
def no_provider(monkeypatch):
    """Any attempt to reach a provider for edited text fails the test."""

    def refuse(*_args, **_kwargs):
        raise AssertionError("edited text must never reach an AI provider")

    monkeypatch.setattr(gemini, "_transmit", refuse)


def test_unchanged_text_is_the_normal_comparison():
    response = edit(pages("v2"), version="v2")
    expected = client.post(
        "/compare?ai=recorded",
        json={**PAIR, "candidate": {"case_id": "F1", "version_id": "v2"}},
    )
    assert response.status_code == 200 and response.json()["edited"] is False
    assert response.json()["differences"] == expected.json()["differences"]


def test_a_shortened_hearing_deadline_is_caught_by_rules():
    edited = pages()
    assert "90 days" in edited[1][0]
    edited[1][0] = edited[1][0].replace("90 days", "60 days")
    response = edit(edited)
    body = response.json()
    assert response.status_code == 200 and body["edited"] is True
    assert ("P08", "introduced", "incorrect_deadline") in changes(response)
    # Rules only on both sides, so the comparison is like for like.
    assert body["candidate"]["semantic"]["status"] == "mock"
    assert body["baseline"]["semantic"]["status"] == "mock"


def test_a_deleted_office_phone_goes_to_a_person_not_a_guess():
    """Other numbers remain (hearing office, legal aid), so the rules cannot settle it."""
    edited = pages()
    lines = edited[0][0].splitlines()
    edited[0][0] = "\n".join(line for line in lines if "555-0147" not in line)
    body = edit(edited).json()
    p06 = next(o for o in body["candidate"]["run"]["outcomes"] if o["check"] == "P06")
    assert p06["status"] == "needs_review" and "unclear" in p06["reason"]


def test_a_denial_beside_an_offer_goes_to_a_person():
    edited = pages()
    edited[0][0] += "\nYou cannot request a fair hearing about this decision."
    body = edit(edited).json()
    p04 = next(o for o in body["candidate"]["run"]["outcomes"] if o["check"] == "P04")
    assert p04["status"] == "needs_review" and "both offers and denies" in p04["reason"]


def test_removing_the_conference_is_caught_by_rules():
    edited = [
        [
            "\n".join(line for line in page.splitlines() if "conference" not in line.lower())
            for page in a
        ]
        for a in pages()
    ]
    assert ("P05", "introduced", "omission") in changes(edit(edited))


@pytest.mark.parametrize(
    "mutate",
    [
        lambda p: p[:1],  # an artifact is missing
        lambda p: [p[0], p[1] + ["extra page"]],  # page count changed
        lambda p: [[p[0][0] + "\x00"], p[1]],  # NUL byte
        lambda p: [["x" * 20_001], p[1]],  # one page too long
    ],
)
def test_malformed_or_oversized_edits_are_rejected(mutate):
    assert edit(mutate(pages())).status_code == 422


def test_unknown_versions_and_mixed_cases_are_rejected():
    body = {**PAIR, "candidate": {"case_id": "F2", "version_id": "v1"}, "pages": pages()}
    assert client.post("/compare-edit", json=body).status_code == 422
    assert edit(pages(), version="v99").status_code == 404
