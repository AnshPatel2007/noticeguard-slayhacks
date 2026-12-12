"""Catalog identifiers are resolved here and never passed to the detector."""

from typing import Literal

from fastapi import APIRouter, HTTPException

from app.models.audit import AuditRun, Outcome
from app.models.synthetic_notice import InputRecord
from app.services.audit.comparison import Difference, compare
from app.services.audit.engine import audit
from app.services.audit.gemini import RecordedProvider
from app.services.audit.semantic import MockProvider, Receipt, assess, combine, fingerprint
from app.services.catalog import DATA, Scenario, catalog, display  # noqa: F401

AiMode = Literal["off", "recorded"]

router = APIRouter()


class Selection(InputRecord):
    case_id: str
    version_id: str


class Rejection(InputRecord):
    check: str
    reason: str


class CatalogRun(InputRecord):
    selection: Selection
    run: AuditRun
    semantic: Receipt
    semantic_outcomes: tuple[Outcome, ...]
    semantic_rejections: tuple[Rejection, ...] = ()
    semantic_checks_used: tuple[str, ...]
    semantic_configuration: str


@router.get("/fixtures")
def fixtures() -> list[Selection]:
    return [Selection(case_id=case, version_id=version) for case, version in catalog()]


class VersionEntry(InputRecord):
    id: str
    label: str


class CaseEntry(InputRecord):
    id: str
    name: str
    template: str
    decision: str
    split: str
    versions: tuple[VersionEntry, ...]


class CatalogView(InputRecord):
    cases: tuple[CaseEntry, ...]
    scenarios: tuple[Scenario, ...]


@router.get("/catalog")
def catalog_view() -> CatalogView:
    names = display()
    cases = {}
    for case, version in catalog():
        cases.setdefault(case, []).append(VersionEntry(id=version, label=names.versions[version]))
    return CatalogView(
        cases=tuple(
            CaseEntry(id=case, versions=tuple(versions), **names.cases[case].model_dump())
            for case, versions in cases.items()
        ),
        scenarios=names.scenarios,
    )


def mode(ai: AiMode | None, saved_semantic: bool) -> AiMode:
    return ai or ("recorded" if saved_semantic else "off")


@router.post("/audit")
def run_audit(
    selection: Selection, saved_semantic: bool = False, ai: AiMode | None = None
) -> CatalogRun:
    notice = catalog().get((selection.case_id, selection.version_id))
    if notice is None:
        raise HTTPException(404, "Unknown synthetic case/version pair")
    base = audit(notice)
    provider = RecordedProvider() if mode(ai, saved_semantic) == "recorded" else MockProvider()
    receipt, rows, rejected = assess(base, provider)
    outcomes = combine(base, rows)
    used = tuple(
        new.check for new, old in zip(outcomes, base.outcomes, strict=True) if new is not old
    )
    updates = {"outcomes": outcomes}
    if provider.name == "gemini":
        updates.update(
            configuration_hash=fingerprint(),
            provider="gemini_replay",
            engine=base.engine + "+semantic-1",
        )
    return CatalogRun(
        selection=selection,
        run=base.model_copy(update=updates),
        semantic=receipt.model_copy(update={"reply": None}),
        semantic_outcomes=tuple(rows.values()),
        semantic_rejections=tuple(Rejection(check=c, reason=r) for c, r in rejected.items()),
        semantic_checks_used=used,
        semantic_configuration=fingerprint(),
    )


class ComparisonRequest(InputRecord):
    baseline: Selection
    candidate: Selection


class Comparison(InputRecord):
    baseline: CatalogRun
    candidate: CatalogRun
    differences: tuple[Difference, ...]


@router.post("/compare")
def compare_versions(
    request: ComparisonRequest, saved_semantic: bool = False, ai: AiMode | None = None
) -> Comparison:
    if request.baseline.case_id != request.candidate.case_id:
        raise HTTPException(422, "Select two versions of the same case")
    baseline = run_audit(request.baseline, ai=mode(ai, saved_semantic))
    candidate = run_audit(request.candidate, ai=mode(ai, saved_semantic))
    try:
        differences = compare(baseline.run, candidate.run)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return Comparison(baseline=baseline, candidate=candidate, differences=differences)
