"""Contract 2.0.0 review: sentence-level rules first, then optional verified AI judgments."""

from functools import lru_cache
from pathlib import Path

from app.models.audit import AuditRun, BudgetContext, Outcome, Span
from app.services.documents.packet import Packet, object_hash, sha256
from app.services.policies.contract import (
    ACTIVE_CONTRACT_PATH,
    load_contract,
    regulation_references,
)
from app.services.policies.registry import ACTIVE_REGISTRY_PATH, load_registry
from app.services.review import rules
from app.services.review.text import read_packet

ENGINE = "ny-review-2.0.0"


@lru_cache(maxsize=1)
def policy_pack():
    registry = load_registry(ACTIVE_REGISTRY_PATH)
    return load_contract(ACTIVE_CONTRACT_PATH, registry=registry), registry


@lru_cache(maxsize=1)
def configuration_hash() -> str:
    here = Path(__file__).resolve().parent
    code = {
        name: sha256((here / name).read_bytes().replace(b"\r\n", b"\n"))
        for name in ("text.py", "rules.py", "pipeline.py")
    }
    contract, registry = policy_pack()
    return object_hash(
        [ENGINE, code, contract.model_dump(mode="json"), registry.model_dump(mode="json")]
    )


def _verified(outcome: Outcome, packet: Packet) -> Outcome:
    """Defensive check that every rule-generated span is the exact page text."""
    for item in (*outcome.evidence, *(e for f in outcome.findings for e in f.evidence)):
        if isinstance(item, Span):
            text = packet.artifacts[item.page[0] - 1].pages[item.page[1] - 1] or ""
            if text[item.start : item.end] != item.quote:
                return Outcome(
                    check=outcome.check,
                    status="validation_error",
                    reason="A generated finding failed evidence validation.",
                )
    return outcome


def audit(packet: Packet) -> AuditRun:
    contract, registry = policy_pack()
    rows = {r.id: r for r in contract.requirements}
    gate = rows["P02"].applicability(packet.facts.scope)
    scope = "in_scope" if gate == "applicable" else gate
    if scope == "in_scope" and packet.facts.intended_action != "deny":
        scope = "needs_review"
    text = read_packet(packet)
    clauses = {r.id: regulation_references(r, registry) for r in contract.requirements}
    checks = {}
    if scope == "in_scope":
        checks["P04"] = rules.check_p04(text, packet, clauses["P04"])
        checks["P05"] = rules.check_p05(text, packet, clauses["P05"])
        checks["P06"] = rules.check_p06(text, packet, clauses["P06"])
        checks["P08"] = rules.check_p08(text, packet, clauses["P08"], checks["P04"])
        checks["P02"] = rules.check_p02(text)
        checks["QA01"] = rules.check_qa01(text, packet.facts.intended_action)
        checks["QA02"] = rules.check_qa02(text)
    outcomes = []
    for rule in contract.requirements:
        status = rule.assessment_gate(packet.facts.scope, budget_based=packet.facts.budget_based)
        if scope == "needs_review" and rule.status == "active":
            outcome = rules.review(rule.id, "Required case facts are unknown or inconsistent.")
        elif status != "applicable":
            reason = rule.coverage if status == "deferred" else "Does not apply to this case."
            outcome = Outcome(check=rule.id, status=status, reason=reason)
        else:
            outcome = _verified(checks[rule.id], packet)
        outcomes.append(outcome.model_copy(update={"references": rule.references}))
    outcomes.extend(
        Outcome(check=limit.id, status=limit.status, reason=limit.reason)
        for limit in contract.limits
    )
    enclosure = (
        "present"
        if any(a.role == "budget" for a in packet.artifacts)
        else "unknown"
        if packet.complete_inventory is not True
        else "not_referenced"
    )
    predicate = rows["P07"].applicability(
        packet.facts.scope, budget_based=packet.facts.budget_based
    )
    return AuditRun(
        engine=ENGINE,
        contract_version=contract.version,
        registry_version=registry.version,
        configuration_hash=configuration_hash(),
        case_hash=object_hash(packet.facts.model_dump()),
        packet_hash=object_hash(packet.model_dump()),
        scope=scope,
        packet=packet,
        sources=registry.sources,
        outcomes=outcomes,
        budget_context=BudgetContext(predicate=predicate, evidence=(), enclosure=enclosure),
    )
