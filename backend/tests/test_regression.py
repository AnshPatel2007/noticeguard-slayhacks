import pytest
from fastapi.testclient import TestClient

from app.api.audits import fixtures
from app.main import app
from app.services.audit.comparison import compare
from app.services.audit.engine import audit
from tests.test_deterministic_audit import NOTICE, packet


def test_comparison_orders_repairs_introductions_and_partial_coverage():
    old = audit(packet(NOTICE + "\nSNAP office (518) 555-0100"))
    new = audit(packet(NOTICE + "\nYou may request a fair hearing."))
    diff = {d.check: d for d in compare(old, new)}
    assert diff["P04"].status == "resolved" and diff["P04"].baseline
    assert diff["P06"].status == "introduced" and diff["P06"].candidate
    assert diff["P07"].status == "unassessed"
    partial = audit(packet(NOTICE, False))
    assert all(d.status == "unassessed" for d in compare(old, partial) if d.check in ("P04", "P06"))
    assert any(d.status == "persistent" for d in compare(old, old))
    with pytest.raises(ValueError, match="case_hash"):
        compare(old, audit(packet(NOTICE, budget=True)))
    with pytest.raises(ValueError, match="configuration_hash"):
        compare(old, new.model_copy(update={"configuration_hash": "unknown"}))


def test_repeated_matches_preserve_all_evidence():
    run = audit(packet(NOTICE))
    rows = [
        r.model_copy(update={"findings": r.findings * 2}) if r.check == "P04" else r
        for r in run.outcomes
    ]
    repeated = run.model_copy(update={"outcomes": tuple(rows)})
    item = next(d for d in compare(run, repeated) if d.check == "P04")
    assert item.status == "ambiguous" and len(item.candidate) == 2


def test_comparison_api_labels_versions():
    selected = {
        s.version_id: s.model_dump() for s in fixtures() if s.version_id in ("N185", "N188")
    }
    result = TestClient(app).post(
        "/v1/compare", json={"baseline": selected["N185"], "candidate": selected["N188"]}
    )
    assert result.status_code == 200
    assert result.json()["baseline"]["selection"] == selected["N185"]
    assert {d["check"] for d in result.json()["differences"] if d["status"] == "resolved"} == {
        "P04",
        "P06",
    }
