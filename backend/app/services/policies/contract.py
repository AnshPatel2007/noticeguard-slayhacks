"""Versioned coverage and assessment prerequisites. These functions never inspect notice text."""

from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool

from app.services.policies.registry import REGISTRY_PATH, SourceRegistry, load_registry

# The frozen v1 pilot contract (evaluation v1 pins it). The application runs the active contract.
CONTRACT_PATH = REGISTRY_PATH.with_name("contract.json")
ACTIVE_CONTRACT_PATH = CONTRACT_PATH.parents[1] / "v2/contract.json"
Version = Annotated[str, Field(pattern=r"^[0-9]+\.[0-9]+\.[0-9]+$")]
Status = Literal["active", "deferred", "unsupported"]
Applicability = Literal["applicable", "inapplicable", "out_of_scope", "needs_review"]
Selection = Literal["selected", "linked_to_selection", "unselected", "ambiguous", "shared"]


class ContractRecord(BaseModel):
    model_config = ConfigDict(
        frozen=True, extra="forbid", str_strip_whitespace=True, str_min_length=1
    )


class ScopeFacts(ContractRecord):
    """Positive declarations from the case record. None means unknown."""

    synthetic: StrictBool | None = None
    english: StrictBool | None = None
    new_york: StrictBool | None = None
    outside_nyc: StrictBool | None = None
    snap_only: StrictBool | None = None
    initial_application_denial: StrictBool | None = None
    manual_ldss_3152: StrictBool | None = None


class Requirement(ContractRecord):
    id: Annotated[str, Field(pattern=r"^(P|QA)[0-9]{2}$")]
    kind: Literal["legal_obligation", "case_consistency"]
    status: Status
    obligation: str
    coverage: str
    predicate: Literal["in_scope", "budget_based"]
    methods: Annotated[tuple[Literal["deterministic", "semantic"], ...], Field(min_length=1)]
    evidence_scope: Literal["action_context", "whole_packet"]
    evidence: str
    references: tuple[str, ...]
    # Scope declarations this contract requires; set by the loader, never by the JSON file.
    scope_fields: tuple[str, ...] | None = None

    def applicability(
        self, scope: ScopeFacts, *, budget_based: bool | None = None
    ) -> Applicability:
        declared = scope.model_dump()
        facts = [declared[k] for k in (self.scope_fields or declared)]
        if False in facts:
            return "out_of_scope"
        if None in facts:
            return "needs_review"
        if self.predicate == "budget_based":
            if budget_based is None:
                return "needs_review"
            if budget_based is False:
                return "inapplicable"
            if budget_based is not True:
                raise ValueError("budget_based must be True, False or None")
        return "applicable"

    def assessment_gate(
        self, scope: ScopeFacts, *, budget_based: bool | None = None
    ) -> Applicability | Literal["deferred", "unsupported"]:
        if self.status != "active":
            return self.status
        return self.applicability(scope, budget_based=budget_based)

    def passage_gate(self, selection: Selection) -> Literal["eligible", "ignore", "needs_review"]:
        """Selection is relative to this passage. Shared material can include enclosures."""
        if selection == "ambiguous":
            return "needs_review"
        if selection == "unselected" or (
            self.evidence_scope == "action_context" and selection == "shared"
        ):
            return "ignore"
        if selection not in ("selected", "linked_to_selection", "shared"):
            raise ValueError("Unknown selection")
        return "eligible"


class PacketSearch(ContractRecord):
    """Evidence prerequisites for absence, including expected enclosures."""

    complete_inventory: StrictBool | None
    all_relevant_pages_readable: StrictBool | None
    searched_all_relevant_pages: StrictBool | None
    applicable_content_identified: StrictBool | None

    def omission_gate(self) -> Literal["eligible", "needs_review"]:
        return "eligible" if all(self.model_dump().values()) else "needs_review"


class CoverageLimit(ContractRecord):
    id: Annotated[str, Field(pattern=r"^L[0-9]{2}$")]
    status: Literal["deferred", "unsupported"]
    coverage: str
    reason: str


class PolicyContract(ContractRecord):
    version: Version
    registry_version: Version
    scope_facts: tuple[str, ...] | None = None
    requirements: Annotated[tuple[Requirement, ...], Field(min_length=1)]
    limits: tuple[CoverageLimit, ...]
    omission_evidence: str
    system_validation: str


# Review decisions per contract version. An existing source ID alone cannot establish authority
# for a new clause, or make the same paragraph relevant to a different obligation.
FED_DENIAL = "FED:7 CFR 273.10(g)(1)(ii)"
NY_RIGHTS = "NY:18 NYCRR 358-2.2(a)(5)"
REVIEWED_REFERENCES = {
    "P01": {"NY:18 NYCRR 358-2.2(a)(1)", "OTDA:8.F.1.a"},
    "P02": {FED_DENIAL, "OTDA:8.F.1.c"},
    "P03": {"NY:18 NYCRR 358-2.2(a)(4)"},
    "P04": {FED_DENIAL},
    "P05": {NY_RIGHTS},
    "P06": {FED_DENIAL},
    "P07": {"NY:18 NYCRR 358-2.2(a)(14)", "OTDA:8-18 ABEL Budget Narratives"},
}
FEDERAL_COVERAGE = {"P02", "P04", "P06"}
REVIEWS = {
    "1.0.0": (REVIEWED_REFERENCES, FEDERAL_COVERAGE),
    # 2.0.0 adds state obligations read from Cornell LII on 2026-12-11 (see DECISIONS.md).
    "2.0.0": (
        REVIEWED_REFERENCES
        | {
            "P04": {FED_DENIAL, NY_RIGHTS},
            "P08": {"NY:18 NYCRR 358-2.2(a)(6)", "NYH:18 NYCRR 358-3.5(b)(2)"},
        },
        {"P02", "P04", "P05", "P06", "P08"},
    ),
}
# 2.0.1 is a citation-only revision (2026-12-11): P02 also cites the state's specific-reasons
# clause, and P08 also cites the federal 90-day rule. Outcomes are unchanged.
REVIEWS["2.0.1"] = (
    REVIEWS["2.0.0"][0]
    | {
        "P02": {FED_DENIAL, "OTDA:8.F.1.c", "NY:18 NYCRR 358-2.2(a)(3)"},
        "P08": {
            "NY:18 NYCRR 358-2.2(a)(6)",
            "NYH:18 NYCRR 358-3.5(b)(2)",
            "FEDH:7 CFR 273.15(g)",
        },
    },
    REVIEWS["2.0.0"][1],
)


def regulation_references(rule: Requirement, registry: SourceRegistry) -> tuple[str, ...]:
    """The regulatory clauses a finding under this obligation must cite."""
    return tuple(
        ref
        for ref in rule.references
        if registry.resolve(ref.partition(":")[0]).authority_type == "regulation"
    )


def load_contract(
    path: Path = CONTRACT_PATH, registry: SourceRegistry | None = None
) -> PolicyContract:
    if registry is None:
        sibling = path.with_name("sources.json")
        registry = load_registry(sibling if sibling.exists() else REGISTRY_PATH)
    contract = PolicyContract.model_validate_json(path.read_bytes())
    if registry.version != contract.registry_version:
        raise ValueError("Source registry version mismatch")
    if contract.version not in REVIEWS:
        raise ValueError("Unreviewed contract version")
    reviewed, activatable = REVIEWS[contract.version]
    if contract.scope_facts and not set(contract.scope_facts) <= set(ScopeFacts.model_fields):
        raise ValueError("Unknown scope declaration")

    ids = [record.id for record in (*contract.requirements, *contract.limits)]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate contract ID")
    if not reviewed.keys() <= set(ids):
        raise ValueError("Missing scoped policy ID")
    for rule in contract.requirements:
        references = set(rule.references)
        if (rule.id == "P07") != (rule.predicate == "budget_based"):
            raise ValueError(f"{rule.id}: incorrect applicability predicate")
        if rule.kind == "case_consistency":
            if not rule.id.startswith("QA") or references:
                raise ValueError(f"{rule.id}: case consistency needs a QA ID and case evidence")
            continue
        for ref in references:
            registry.resolve(ref.partition(":")[0])
        if references != reviewed.get(rule.id):
            raise ValueError(f"{rule.id}: unreviewed or missing clause reference")
        if rule.status == "active" and (
            rule.id not in activatable or not regulation_references(rule, registry)
        ):
            raise ValueError(f"{rule.id}: unresolved regulatory authority")
    if contract.scope_facts:
        scoped = [
            r.model_copy(update={"scope_fields": contract.scope_facts})
            for r in contract.requirements
        ]
        contract = contract.model_copy(update={"requirements": tuple(scoped)})
    return contract
