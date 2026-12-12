import json

import pytest
from pydantic import ValidationError

from app.services.policies.contract import CONTRACT_PATH, PacketSearch, ScopeFacts, load_contract
from app.services.policies.registry import load_registry


@pytest.fixture
def rules():
    return {rule.id: rule for rule in load_contract().requirements}


def scope(**overrides):
    facts = dict.fromkeys(ScopeFacts.model_fields, True)
    return ScopeFacts(**(facts | overrides))


def test_active_contract_and_authority(rules):
    active = {key for key, rule in rules.items() if rule.assessment_gate(scope()) == "applicable"}
    assert active == {"P02", "P04", "P06", "QA01", "QA02"}
    assert rules["QA01"].references == rules["QA02"].references == ()
    assert rules["P02"].methods == ("deterministic", "semantic")
    assert rules["P01"].assessment_gate(scope()) == "deferred"
    assert {limit.status for limit in load_contract().limits} == {"deferred", "unsupported"}


@pytest.mark.parametrize("field", ScopeFacts.model_fields)
def test_scope_boundaries(rules, field):
    assert rules["P04"].assessment_gate(scope(**{field: False})) == "out_of_scope"
    assert rules["P04"].assessment_gate(scope(**{field: None})) == "needs_review"


def test_known_exclusion_precedes_unknown(rules):
    assert rules["P02"].assessment_gate(scope(new_york=None, english=False)) == "out_of_scope"
    with pytest.raises(ValidationError):
        scope(synthetic="unknown")


@pytest.mark.parametrize(
    ("budget", "result"), [(True, "applicable"), (False, "inapplicable"), (None, "needs_review")]
)
def test_budget_applicability_does_not_enable_deferred_authority(rules, budget, result):
    rule = rules["P07"]
    assert rule.applicability(scope(), budget_based=budget) == result
    assert rule.assessment_gate(scope(), budget_based=budget) == "deferred"
    assert rule.passage_gate("shared") == "eligible"  # e.g. the actual attached budget


def test_selected_and_shared_passages(rules):
    for rule in rules.values():
        assert rule.passage_gate("selected") == "eligible"
        assert rule.passage_gate("linked_to_selection") == "eligible"
        assert rule.passage_gate("unselected") == "ignore"
        assert rule.passage_gate("ambiguous") == "needs_review"
    assert rules["P02"].passage_gate("shared") == "ignore"
    assert rules["P04"].passage_gate("shared") == "eligible"


@pytest.mark.parametrize("field", PacketSearch.model_fields)
@pytest.mark.parametrize("unknown_or_false", [None, False])
def test_omission_requires_a_complete_readable_search(field, unknown_or_false):
    facts = dict.fromkeys(PacketSearch.model_fields, True)
    assert PacketSearch(**facts).omission_gate() == "eligible"
    facts[field] = unknown_or_false
    assert PacketSearch(**facts).omission_gate() == "needs_review"


@pytest.mark.parametrize(
    ("id_", "changes", "error"),
    [
        ("P01", {"status": "active"}, "unresolved regulatory authority"),
        ("P01", {"id": "P02"}, "Duplicate contract ID"),
        ("P02", {"references": ["UNKNOWN:1"]}, "UNKNOWN"),
        ("P04", {"references": ["FED:7 CFR 273.10(g)(1)(i)"]}, "clause reference"),
        ("P05", {"references": ["FED:7 CFR 273.10(g)(1)(ii)"]}, "clause reference"),
        ("P06", {"references": ["FORM:attachment 3"]}, "clause reference"),
        ("P02", {"references": ["OTDA:8.F.1.c"]}, "clause reference"),
        ("P07", {"predicate": "in_scope"}, "incorrect applicability"),
        ("QA01", {"references": ["FED:7 CFR 273.10(g)(1)(ii)"]}, "case consistency"),
        ("P01", {"evidence": "  "}, "evidence"),
    ],
)
def test_invalid_contract(tmp_path, id_, changes, error):
    data = json.loads(CONTRACT_PATH.read_bytes())
    rule = next(record for record in data["requirements"] if record["id"] == id_)
    rule.update(changes)
    path = tmp_path / "invalid.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises((ValueError, KeyError), match=error):
        load_contract(path)


def test_contract_rejects_different_registry_version():
    registry = load_registry().model_copy(update={"version": "2.0.0"})
    with pytest.raises(ValueError, match="version mismatch"):
        load_contract(registry=registry)


def test_reviewed_reference_must_exist_in_loaded_registry():
    registry = load_registry()
    sources = tuple(source for source in registry.sources if source.id != "FED")
    with pytest.raises(KeyError, match="FED"):
        load_contract(registry=registry.model_copy(update={"sources": sources}))
