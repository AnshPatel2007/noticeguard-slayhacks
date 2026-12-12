import pytest
from fastapi.testclient import TestClient

from app.api.audits import fixtures, run_audit
from app.main import app
from app.models.audit import Search
from app.models.synthetic_notice import CaseFacts
from app.services.audit.engine import audit, policy_pack, validate_finding
from app.services.documents.packet import Packet, extract
from app.services.documents.selection import read_content
from app.services.policies.contract import ScopeFacts
from tests.test_packet_ingestion import pdf


def packet(text, complete=True, budget=False, extra=(), **scope):
    facts = CaseFacts(
        scope=dict.fromkeys(ScopeFacts.model_fields, True) | scope,
        intended_action="deny",
        decision_basis="Excess countable income",
        budget_based=budget,
    )
    return Packet(
        facts=facts,
        complete_inventory=complete,
        artifacts=(extract(text.encode(), "notice", "text"), *extra),
    )


def by_id(run):
    return {row.check: row for row in run.outcomes}


NOTICE = "[X] Denied\nReason: countable income exceeds the limit."


def test_true_omissions_and_deferred_budget():
    worksheet = extract(pdf("Budget $600 less $40 = $560"), "budget", "pdf")
    source = packet(
        NOTICE + "\n[ ] Approved — you can request a fair hearing.", budget=True, extra=(worksheet,)
    )
    run = audit(source)
    rows = by_id(run)
    assert rows["P04"].findings[0].evidence == (Search(searched=(1, 1)), Search(searched=(2, 1)))
    assert rows["P06"].findings[0].defect == "omission"
    assert rows["P02"].status == "assessed" and not rows["P02"].findings
    assert rows["QA01"].status == "assessed" and not rows["QA01"].findings
    assert rows["QA02"].status == "skipped"
    assert rows["P07"].status == "deferred" and run.budget_context.evidence[0].page == (2, 1)
    assert audit(packet(NOTICE)).budget_context.predicate == "inapplicable"
    assert audit(packet(NOTICE, budget=None)).budget_context.predicate == "needs_review"


@pytest.mark.parametrize(
    "complete,extra", [(False, ()), (None, ()), (True, (extract(b"", "rights", "text"),))]
)
def test_incomplete_never_supports_absence(complete, extra):
    rows = by_id(audit(packet(NOTICE, complete, extra=extra)))
    assert rows["P04"].status == rows["P06"].status == "needs_review"


def test_boundaries_and_ambiguous_action():
    assert audit(packet("", outside_nyc=False)).scope == "out_of_scope"
    assert audit(packet("", english=None)).scope == "needs_review"
    rows = by_id(audit(packet("[?] Denied   [?] Approved\nReason: excess income")))
    assert rows["P02"].status == rows["QA01"].status == "needs_review"


def test_evidence_integrity():
    source = packet("[X] Approved")
    run = audit(source)
    finding = by_id(run)["QA01"].findings[0]
    contract, registry = policy_pack()
    rule = next(r for r in contract.requirements if r.id == "QA01")
    span, fact = finding.evidence
    for updates in [
        {"clauses": ("FORM:1",)},
        {"evidence": (span.model_copy(update={"start": 0}), fact)},
        {"evidence": (span.model_copy(update={"quote": "invented"}), fact)},
        {"evidence": (span, fact.model_copy(update={"fact": "budget_based"}))},
    ]:
        with pytest.raises(ValueError):
            validate_finding(
                finding.model_copy(update=updates), rule, registry, source, read_content(source)
            )


def test_catalog_api_only_accepts_known_pairs():
    client = TestClient(app)
    # Exercise a development notice only during engineering.
    selection = next(s for s in fixtures() if s.version_id == "N187")
    assert selection.model_dump() in client.get("/v1/fixtures").json()
    assert client.post("/v1/audit", json=selection.model_dump()).json() == run_audit(
        selection
    ).model_dump(mode="json")
    assert (
        client.post("/v1/audit", json={"case_id": "unknown", "version_id": "../file"}).status_code
        == 404
    )
    assert client.post("/v1/audit", json={"path": "file.pdf"}).status_code == 422


def test_file_backed_catalog_workflow():
    client = TestClient(app)
    response = client.post(
        "/v1/compare",
        json={
            "baseline": {"case_id": "C18", "version_id": "M201"},
            "candidate": {"case_id": "C18", "version_id": "M202"},
        },
    )
    assert response.status_code == 200
    data = response.json()
    (pdf_artifact,) = data["baseline"]["run"]["packet"]["artifacts"]
    assert pdf_artifact["format"] == "pdf" and len(pdf_artifact["pages"]) == 2
    assert data["candidate"]["run"]["packet"]["artifacts"][0]["format"] == "text"
    changes = {d["check"]: d["status"] for d in data["differences"]}
    assert changes["P04"] == "resolved" and changes["P06"] == "introduced"


def test_missing_and_unsubmitted_enclosures_are_distinct():
    text = NOTICE + "\nSee the enclosed budget."
    assert audit(packet(text, budget=True)).budget_context.enclosure == "confirmed_absent"
    assert audit(packet(text, False, True)).budget_context.enclosure == "unknown"
    assert by_id(audit(packet(text, budget=True)))["P07"].status == "deferred"


def test_unclassified_explanation_and_qualified_hearing_language_require_review():
    text = (
        "We denied your application as the requested records never arrived.\n"
        "You cannot request a fair hearing by email."
    )
    rows = by_id(audit(packet(text)))
    assert rows["P02"].status == rows["P04"].status == "needs_review"


def test_standalone_rights_survive_unreadable_decision():
    rights = extract(b"You may request a fair hearing.", "rights", "text")
    rows = by_id(audit(packet("", extra=(rights,))))
    assert rows["P04"].status == "assessed" and rows["P04"].evidence
    assert rows["P02"].status == "needs_review"


def test_explicit_link_to_separate_explanation():
    text = "[X] Denied\nReason: See the attached explanation."
    supplement = extract(
        b"Reason: Your countable income exceeded the case limit.", "notice", "text"
    )
    assert by_id(audit(packet(text, extra=(supplement,))))["P02"].evidence[0].page == (2, 1)
    assert by_id(audit(packet(text)))["P02"].status == "needs_review"
