from typing import Literal

from app.models.synthetic_notice import InputRecord
from app.services.documents.packet import Packet
from app.services.policies.registry import PolicySource

Page = tuple[int, int]


class Span(InputRecord):
    page: Page
    start: int
    end: int
    quote: str


class Search(InputRecord):
    searched: Page


class Fact(InputRecord):
    fact: Literal["decision_basis", "intended_action", "budget_based"]


class Finding(InputRecord):
    defect: str
    explanation: str
    clauses: tuple[str, ...]
    evidence: tuple[Span | Search | Fact, ...]


class Outcome(InputRecord):
    check: str
    status: Literal[
        "assessed",
        "needs_review",
        "inapplicable",
        "out_of_scope",
        "deferred",
        "unsupported",
        "skipped",
        "validation_error",
    ]
    reason: str
    references: tuple[str, ...] = ()
    findings: tuple[Finding, ...] = ()
    evidence: tuple[Span | Fact, ...] = ()


class BudgetContext(InputRecord):
    predicate: Literal["applicable", "inapplicable", "out_of_scope", "needs_review"]
    evidence: tuple[Span, ...]
    enclosure: Literal["present", "confirmed_absent", "unknown", "not_referenced"]


class AuditRun(InputRecord):
    engine: str
    contract_version: str
    registry_version: str
    configuration_hash: str
    provider: Literal["deterministic_offline", "gemini_replay", "on_device_ai"] = (
        "deterministic_offline"
    )
    offset_unit: Literal["unicode_codepoint"] = "unicode_codepoint"
    case_hash: str
    packet_hash: str
    scope: Literal["in_scope", "out_of_scope", "needs_review"]
    packet: Packet
    budget_context: BudgetContext
    sources: tuple[PolicySource, ...]
    outcomes: tuple[Outcome, ...]
