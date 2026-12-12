"""Bounded, offline audit of an already canonicalized synthetic packet."""

import re
from functools import lru_cache
from pathlib import Path

from app.models.audit import AuditRun, BudgetContext, Fact, Finding, Outcome, Search, Span
from app.services.documents.packet import Packet, object_hash, sha256
from app.services.documents.selection import Content, read_content
from app.services.policies.contract import FED_DENIAL, PacketSearch, load_contract
from app.services.policies.registry import load_registry

ENGINE = "ny-deterministic-1.1.0"
PHONE = re.compile(r"(?<!\d)(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]\d{4}(?!\d)")
BASIS = {
    "verification": r"\b(?:wage statement|requested verification|proof of income)\b",
    "income": r"\b(?:excess (?:countable )?income|income (?:exceed\w*|(?:is |was )?(above|over)))",
    "interview": (
        r"\b(?:missed (?:your |the )?(?:required )?interview|"
        r"did not attend (?:the |your )?interview)"
    ),
}
BASIS_CUE = re.compile(r"\b(?:reason|because|basis|due to|requirements|qualify)\b", re.I)
QUALIFIED_BASIS = re.compile(
    r"\b(?:if|unless|whether|might|may|could|would|possibly|example|hypothetical|"
    r"either|or|previously|disputed|pending|not because|no longer)\b",
    re.I,
)
BARE_DENIAL = re.compile(
    r"(?:\d+[.)]\s*)?(?:(?:disposition|action|decision)(?: on your (?:request|application))?"
    r"\s*[:|]\s*)?(?:denied|denial|we (?:have )?denied your (?:snap )?application"
    r"(?: for snap)?|your (?:snap )?application (?:is|was) denied)[.!]?",
    re.I,
)
RIGHT = re.compile(r"\bfair hearing\b", re.I)
OFFER = re.compile(
    r"\b(?:you (?:may|can|have the right to) (?:ask|request)|"
    r"right to (?:a |request)|at your request|request a fair hearing)\b",
    re.I,
)
DENIED_RIGHT = re.compile(
    r"^(?:\d+[.)]\s*)?you (?:cannot|may not|have no right to) "
    r"(?:request|ask for) a fair hearing(?: (?:about|for|on) this "
    r"(?:decision|denial|action))?[.!]?$",
    re.I,
)
OFFICE = re.compile(r"\b(?:SNAP|food stamp)(?: benefits?)? (?:office|unit|center)\b", re.I)
DEFECTS = {
    "P02": {"omission"},
    "P04": {"omission", "denied_right"},
    "P06": {"omission"},
    "QA01": {"case_mismatch"},
}


@lru_cache(maxsize=1)
def policy_pack():
    registry = load_registry()
    return load_contract(registry=registry), registry


@lru_cache(maxsize=1)
def configuration_hash():
    backend = Path(__file__).resolve().parents[3]
    paths = (
        "app/services/audit/engine.py",
        "app/services/documents/selection.py",
        "app/services/documents/packet.py",
        "app/services/policies/contract.py",
        "app/services/policies/registry.py",
        "app/models/synthetic_notice.py",
        "app/models/audit.py",
        "requirements.txt",
    )
    code = {name: sha256((backend / name).read_bytes().replace(b"\r\n", b"\n")) for name in paths}
    contract, registry = policy_pack()
    return object_hash(
        [ENGINE, code, contract.model_dump(mode="json"), registry.model_dump(mode="json")]
    )


def page_refs(packet):
    return tuple(
        Search(searched=(i, j))
        for i, a in enumerate(packet.artifacts, 1)
        for j in range(1, len(a.pages) + 1)
    )


def can_prove_absence(packet, content):
    return (
        PacketSearch(
            complete_inventory=packet.complete_inventory,
            all_relevant_pages_readable=all(
                not a.error and all((p or "").strip() for p in a.pages) for a in packet.artifacts
            ),
            searched_all_relevant_pages=True,
            applicable_content_identified=not content.ambiguous,
        ).omission_gate()
        == "eligible"
    )


def basis_types(text):
    if re.search(r"\b(?:not because|did not exceed|never missed|no longer need)\b", text, re.I):
        return set()
    types = {kind for kind, pattern in BASIS.items() if re.search(pattern, text, re.I)}
    if "verification" in types and not re.search(
        r"\b(?:missing|need|needed|failed|failure|did not|not received)\b", text, re.I
    ):
        types.remove("verification")
    return types


def reasons(packet, content):
    """Only consider the operative notice following (or containing) its selected action."""
    start = {span.page[0]: (span.page[1], span.start) for _, span in reversed(content.actions)}
    lines = [
        s
        for s in content.lines
        if packet.artifacts[s.page[0] - 1].role == "notice"
        and s.page[0] in start
        and (s.page[1], s.start) >= start[s.page[0]]
    ]
    candidates = [s for s in lines if basis_types(s.quote) or BASIS_CUE.search(s.quote)]
    links = [
        s
        for s in lines
        if re.fullmatch(
            r"(?:reason:\s*)?see (?:the )?(?:attached|enclosed) (?:denial )?explanation[.]?",
            s.quote,
            re.I,
        )
    ]
    supplements = [
        i for i, a in enumerate(packet.artifacts, 1) if a.role == "notice" and i not in start
    ]
    if links and len(supplements) == 1:
        linked = [
            s
            for s in content.lines
            if s.page[0] == supplements[0] and (basis_types(s.quote) or BASIS_CUE.search(s.quote))
        ]
        if linked:
            return [s for s in candidates if s not in links] + linked
    return candidates


def review(check, message):
    return Outcome(check=check, status="needs_review", reason=message)


def assessed(check, message, *evidence):
    return Outcome(check=check, status="assessed", reason=message, evidence=evidence)


def defect(check, kind, message, evidence):
    finding = Finding(
        defect=kind,
        explanation=message,
        clauses=() if check == "QA01" else (FED_DENIAL,),
        evidence=evidence,
    )
    return Outcome(check=check, status="assessed", reason=message, findings=(finding,))


def omission(check, message, packet, content):
    if not can_prove_absence(packet, content):
        return review(
            check,
            (
                "The packet is incomplete or partly unreadable, or its decision is unclear, "
                "so a missing item cannot be proven absent."
            ),
        )
    return defect(check, "omission", message, page_refs(packet))


def action_check(check, packet, content):
    if content.ambiguous:
        return review(check, "The notice does not clearly mark a single decision.")
    action, action_span = content.actions[0]
    facts = packet.facts
    if check == "QA01" and action != facts.intended_action:
        return defect(
            check,
            "case_mismatch",
            "The selected action conflicts with the supplied decision.",
            (action_span, Fact(fact="intended_action")),
        )
    if action != "deny":
        return review(check, "The notice does not clearly mark a denial.")
    candidates = reasons(packet, content)
    if len(candidates) != 1 or not basis_types(candidates[0].quote):
        if check == "P02" and not candidates:
            # Unclassified prose or a reference to an enclosure can contain a paraphrase.
            residual = [
                s
                for s in content.lines
                if s.page[0] == action_span.page[0]
                and (s.page[1], s.start) > (action_span.page[1], action_span.start)
                and not (RIGHT.search(s.quote) or OFFICE.search(s.quote))
            ]
            other_explanation = any(
                (BASIS_CUE.search(s.quote) or basis_types(s.quote))
                for s in content.lines
                if s.page[0] != action_span.page[0]
                or (s.page[1], s.start) < (action_span.page[1], action_span.start)
            )
            if not residual and not other_explanation and BARE_DENIAL.fullmatch(action_span.quote):
                return omission(
                    check, "No explanation accompanies the selected denial.", packet, content
                )
        return review(
            check, "The wording of the explanation needs judgment beyond the rules engine."
        )
    reason = candidates[0]
    if (
        len(basis_types(reason.quote)) != 1
        or QUALIFIED_BASIS.search(reason.quote)
        or packet.complete_inventory is not True
        or any(
            a.role == "notice" and (a.error or any(not (p or "").strip() for p in a.pages))
            for a in packet.artifacts
        )
    ):
        return review(
            check,
            (
                "The rules engine needs exactly one clear reason in a complete packet; "
                "this notice does not meet that bar."
            ),
        )
    if check == "P02":
        return assessed(check, "A concrete basis appears in the selected explanation.", reason)
    expected, stated = basis_types(facts.decision_basis), basis_types(reason.quote)
    if len(expected) != 1 or len(stated) != 1:
        return review(check, "The rules engine cannot compare this reason with the case record.")
    evidence = (reason, Fact(fact="decision_basis"))
    if stated != expected:
        return defect(
            check,
            "case_mismatch",
            "The stated reason differs from the supplied case basis.",
            evidence,
        )
    return assessed(
        check,
        "Selected action and identified basis agree with the case facts.",
        action_span,
        *evidence,
    )


def packet_check(check, packet, content):
    # If the action is unresolved, only an independent rights sheet can supply positive evidence.
    lines = [
        s
        for s in content.lines
        if not content.ambiguous or packet.artifacts[s.page[0] - 1].role == "rights"
    ]
    if check == "P04":
        hearing = [s for s in lines if RIGHT.search(s.quote)]
        denied = [s for s in hearing if DENIED_RIGHT.search(s.quote)]
        offered = [
            s
            for s in hearing
            if OFFER.search(s.quote)
            and not re.search(r"\b(?:no|not|never|cannot|can't)\b", s.quote, re.I)
        ]
        if denied and offered:
            return review(check, "The hearing instructions contradict each other.")
        if denied:
            return defect(
                check,
                "denied_right",
                "The passage expressly denies the hearing right.",
                (denied[0],),
            )
        if offered:
            return assessed(check, "Located the right to request a fair hearing.", offered[0])
        if hearing or any(re.search(r"\b(?:hearing|appeal)\b", s.quote, re.I) for s in lines):
            return review(check, "Hearing or appeal wording is present but needs interpretation.")
        return omission(check, "No applicable fair-hearing right was located.", packet, content)
    for span in lines:
        if (
            OFFICE.search(span.quote)
            and PHONE.search(span.quote)
            and not re.search(r"\b(?:fax|hearing|conference|record access)\b", span.quote, re.I)
        ):
            return assessed(check, "Located a phone number associated with the SNAP office.", span)
    if any(
        PHONE.search(s.quote)
        and (
            OFFICE.search(s.quote)
            or not re.search(r"\b(?:hearing|conference|fax)\b", s.quote, re.I)
        )
        for s in lines
    ):
        return review(
            check,
            "A phone number is present, but it is unclear whether it reaches the SNAP office.",
        )
    return omission(check, "No SNAP office telephone number was located.", packet, content)


def validate_finding(finding, rule, registry, packet: Packet, content: Content):
    if rule.status != "active" or finding.defect not in DEFECTS.get(rule.id, set()):
        raise ValueError("Unsupported finding")
    required = (FED_DENIAL,) if rule.kind == "legal_obligation" else ()
    if finding.clauses != required or not set(required) <= set(rule.references):
        raise ValueError("Invalid authority")
    for ref in required:
        if registry.resolve(ref.split(":")[0]).authority_type != "regulation":
            raise ValueError("Invalid source type")
    evidence = finding.evidence
    if finding.defect == "omission":
        if not can_prove_absence(packet, content) or evidence != page_refs(packet):
            raise ValueError("Invalid omission search")
        return
    if finding.defect == "case_mismatch":
        if len(evidence) != 2 or not isinstance(evidence[1], Fact):
            raise ValueError("Case mismatch requires a passage and a case fact")
        if evidence[1].fact not in ("intended_action", "decision_basis"):
            raise ValueError("Unrelated case fact")
    elif len(evidence) != 1:
        raise ValueError("A denial of rights requires its passage")
    span = evidence[0]
    if not isinstance(span, Span) or span not in content.lines:
        raise ValueError("Invalid passage coordinates or selection")
    i, j = span.page
    text = packet.artifacts[i - 1].pages[j - 1]
    if (
        not text
        or not 0 <= span.start < span.end <= len(text)
        or text[span.start : span.end] != span.quote
    ):
        raise ValueError("Invalid evidence slice")
    if finding.defect == "denied_right" and not DENIED_RIGHT.search(span.quote):
        raise ValueError("Passage does not expressly deny the right")
    if finding.defect == "case_mismatch":
        if evidence[1].fact == "intended_action":
            if not any(
                s == span and action != packet.facts.intended_action
                for action, s in content.actions
            ):
                raise ValueError("Passage does not conflict with the intended action")
        elif span not in reasons(packet, content):
            raise ValueError("Passage is not an operative explanation")


def audit(packet: Packet) -> AuditRun:
    contract, registry = policy_pack()
    rules = {r.id: r for r in contract.requirements}
    gate = rules["P02"].applicability(packet.facts.scope)
    scope = "in_scope" if gate == "applicable" else gate
    if scope == "in_scope" and packet.facts.intended_action != "deny":
        scope = "needs_review"
    content = read_content(packet) if scope == "in_scope" else Content([], [], True)
    outcomes = []
    for rule in rules.values():
        status = rule.assessment_gate(packet.facts.scope, budget_based=packet.facts.budget_based)
        if scope == "needs_review" and rule.status == "active":
            outcome = review(rule.id, "Required case facts are unknown or inconsistent.")
        elif status != "applicable":
            outcome = Outcome(
                check=rule.id,
                status=status,
                reason=rule.coverage if status == "deferred" else "Does not apply to this case.",
            )
        elif "deterministic" not in rule.methods:
            outcome = Outcome(
                check=rule.id, status="skipped", reason="Only the AI reviewer can judge this check."
            )
        else:
            handler = {
                "QA01": action_check,
                "P02": action_check,
                "P04": packet_check,
                "P06": packet_check,
            }[rule.id]
            outcome = handler(rule.id, packet, content)
            try:
                for finding in outcome.findings:
                    validate_finding(finding, rule, registry, packet, content)
            except (KeyError, ValueError):
                outcome = Outcome(
                    check=rule.id,
                    status="validation_error",
                    reason="Generated finding failed authority or evidence validation.",
                )
        outcomes.append(outcome.model_copy(update={"references": rule.references}))
    outcomes.extend(
        Outcome(check=limit.id, status=limit.status, reason=limit.reason)
        for limit in contract.limits
    )
    predicate = rules["P07"].applicability(
        packet.facts.scope, budget_based=packet.facts.budget_based
    )
    if scope == "needs_review":
        predicate = "needs_review"
    budget = tuple(
        s
        for s in content.lines
        if predicate == "applicable"
        and re.search(r"\b(?:income|resources?|budget)\b", s.quote, re.I)
        and len(re.findall(r"\$[\d,]+", s.quote)) >= 2
        and re.search(r"=|\bless\b|\bminus\b", s.quote, re.I)
    )
    if any(a.role == "budget" for a in packet.artifacts):
        enclosure = "present"
    elif packet.complete_inventory is not True:
        enclosure = "unknown"
    elif any(
        re.search(r"\b(?:attached|enclosed) (?:budget|calculation|worksheet)\b", s.quote, re.I)
        for s in content.lines
    ):
        enclosure = "confirmed_absent"
    else:
        enclosure = "not_referenced"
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
        budget_context=BudgetContext(predicate=predicate, evidence=budget, enclosure=enclosure),
    )
