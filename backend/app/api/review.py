"""Reviewer API for contract 2.0.0: catalog, single-version check and ordered comparison.

Catalog identifiers resolve server-side to committed synthetic packets. Display names and
scenarios are served to the browser only; the review pipeline never sees them.
"""

import json
from functools import cache, lru_cache
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import Field

from app.models.audit import AuditRun, Outcome
from app.models.synthetic_notice import InputRecord, NoticeInput
from app.services.audit.comparison import Difference, compare
from app.services.audit.gemini import RecordedProvider
from app.services.documents.packet import Packet, from_notice, object_hash
from app.services.review import pipeline, semantic
from app.services.review.providers import SEMANTIC_V2

router = APIRouter()
DATA = Path(__file__).resolve().parents[3] / "data/synthetic/v2"
AiMode = Literal["off", "recorded"]


class Selection(InputRecord):
    case_id: str
    version_id: str


class Version(InputRecord):
    id: str
    label: str
    note: str


class Family(InputRecord):
    id: str
    name: str
    template: str
    decision: str
    split: str
    versions: tuple[Version, ...]


class Scenario(InputRecord):
    id: str
    title: str
    question: str
    case_id: str
    baseline: str
    candidate: str


class CatalogView(InputRecord):
    cases: tuple[Family, ...]
    scenarios: tuple[Scenario, ...]


class Status(InputRecord):
    provider: Literal["mock", "gemini", "on_device"]
    status: Literal["mock", "validated", "skipped", "unavailable", "failed", "invalid"]
    model: str | None = None
    note: str | None = None


class Rejection(InputRecord):
    check: str
    reason: str


class ReviewRun(InputRecord):
    selection: Selection
    run: AuditRun
    semantic: Status
    semantic_outcomes: tuple[Outcome, ...]
    semantic_rejections: tuple[Rejection, ...]
    # Answers an unevaluated model gave that no text can confirm; the check stays with a person.
    semantic_deferred: tuple[Rejection, ...] = ()
    semantic_checks_used: tuple[str, ...]
    semantic_configuration: str


class ComparisonRequest(InputRecord):
    baseline: Selection
    candidate: Selection


class Comparison(InputRecord):
    baseline: ReviewRun
    candidate: ReviewRun
    differences: tuple[Difference, ...]
    # True when the revision is a visitor's edit: both sides were checked by rules only.
    edited: bool = False


MAX_PAGE_CHARS = 20_000
MAX_EDIT_CHARS = 60_000


class EditRequest(InputRecord):
    """A catalog revision with visitor-edited page text, same artifacts and pages."""

    baseline: Selection
    candidate: Selection
    pages: tuple[tuple[Annotated[str, Field(max_length=MAX_PAGE_CHARS)], ...], ...]


@lru_cache(maxsize=1)
def catalog() -> dict:
    return json.loads((DATA / "catalog.json").read_text(encoding="utf-8"))["families"]


@lru_cache(maxsize=1)
def display() -> dict:
    return json.loads((DATA / "display.json").read_text(encoding="utf-8"))


@cache
def notice_input(case_id: str, version_id: str) -> NoticeInput:
    family = catalog().get(case_id)
    version = (
        next((v for v in family["versions"] if v["id"] == version_id), None) if family else None
    )
    if version is None:
        raise HTTPException(404, "Unknown synthetic notice or version")
    return NoticeInput.model_validate(version["input"])


@cache
def packet(case_id: str, version_id: str) -> Packet:
    return from_notice(notice_input(case_id, version_id))


@router.get("/catalog")
def catalog_view() -> CatalogView:
    names = display()
    cases = tuple(
        Family(
            id=key,
            name=names["families"][key]["name"],
            template=names["families"][key]["template"],
            decision=family["decision_basis"],
            split="development",
            versions=tuple(
                Version(id=v["id"], label=v["title"], note=v["edit_note"])
                for v in family["versions"]
            ),
        )
        for key, family in catalog().items()
    )
    return CatalogView(cases=cases, scenarios=tuple(Scenario(**s) for s in names["scenarios"]))


def review(packet_: Packet, selection: Selection, ai: AiMode) -> ReviewRun:
    if ai == "recorded":
        return review_with(packet_, selection, RecordedProvider(SEMANTIC_V2), "gemini_replay")
    return review_with(packet_, selection, semantic.MockProvider(), None)


def review_with(packet_: Packet, selection: Selection, provider, label: str | None) -> ReviewRun:
    """Rules, then the provider's AI judgments, each verified before use. `label` names the
    AI source on the run ("gemini_replay" or "on_device_ai"); None means rules only."""
    base = pipeline.audit(packet_)
    if hasattr(provider, "assess"):  # on-device answers have their own verification flow
        receipt, rows, rejected, deferred = provider.assess(base)
        source, version = provider.identity(), provider.version
    else:
        receipt, rows, rejected = semantic.assess(base, provider)
        deferred = {}
        source = (
            semantic.request_identity() if label == "gemini_replay" else f"{label}:{receipt.model}"
        )
        version = semantic.VERSION
    outcomes = semantic.combine(base, rows)
    used = tuple(n.check for n, o in zip(outcomes, base.outcomes, strict=True) if n is not o)
    configuration = object_hash([base.configuration_hash, source])
    run = base.model_copy(
        update={"outcomes": outcomes}
        | (
            {
                "provider": label,
                "configuration_hash": configuration,
                "engine": f"{base.engine}+{version}",
            }
            if label
            else {}
        )
    )
    return ReviewRun(
        selection=selection,
        run=run,
        semantic=Status(**receipt.model_dump(include={"provider", "status", "model", "note"})),
        semantic_outcomes=tuple(rows.values()),
        semantic_rejections=tuple(Rejection(check=c, reason=r) for c, r in rejected.items()),
        semantic_deferred=tuple(Rejection(check=c, reason=r) for c, r in deferred.items()),
        semantic_checks_used=used,
        semantic_configuration=configuration,
    )


@router.post("/audit")
def audit_version(selection: Selection, ai: AiMode = "recorded") -> ReviewRun:
    return review(packet(selection.case_id, selection.version_id), selection, ai)


@router.post("/compare")
def compare_versions(request: ComparisonRequest, ai: AiMode = "recorded") -> Comparison:
    if request.baseline.case_id != request.candidate.case_id:
        raise HTTPException(422, "Select two versions of the same notice")
    baseline = audit_version(request.baseline, ai)
    candidate = audit_version(request.candidate, ai)
    try:
        differences = compare(baseline.run, candidate.run)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return Comparison(baseline=baseline, candidate=candidate, differences=differences)


def edited_input(request: EditRequest) -> NoticeInput:
    """Rebuild the candidate with the visitor's page text, enforcing shape and size limits."""
    original = notice_input(request.candidate.case_id, request.candidate.version_id)
    shape = [len(a.pages) for a in original.artifacts]
    if [len(p) for p in request.pages] != shape:
        raise HTTPException(422, "Edits must keep the same documents and pages")
    texts = [t.replace("\r\n", "\n").replace("\r", "\n") for p in request.pages for t in p]
    if any("\x00" in t for t in texts):
        raise HTTPException(422, "Edited text cannot contain NUL characters")
    if sum(len(t) for t in texts) > MAX_EDIT_CHARS:
        raise HTTPException(422, f"Edited text is limited to {MAX_EDIT_CHARS:,} characters")
    pages = iter(texts)
    artifacts = []
    for artifact in original.artifacts:
        new_pages = []
        for old in artifact.pages:
            new = next(pages)
            # An unreadable page stays unreadable unless the visitor typed text into it.
            new_pages.append(None if old is None and not new else new)
        artifacts.append(artifact.model_copy(update={"pages": tuple(new_pages)}))
    return original.model_copy(update={"artifacts": tuple(artifacts)})


@router.post("/compare-edit")
def compare_edit(request: EditRequest, ai: AiMode = "recorded") -> Comparison:
    """Compare a catalog original with a visitor's edit of a catalog revision.

    Unchanged text is the normal comparison. Edited text is checked by rules only, on both
    sides, so the comparison stays like for like. It is never sent to an AI provider: recorded
    judgments exist only for the exact catalog text, and live review accepts catalog text only.
    """
    pair = ComparisonRequest(baseline=request.baseline, candidate=request.candidate)
    if request.baseline.case_id != request.candidate.case_id:
        raise HTTPException(422, "Select two versions of the same notice")
    edited = edited_input(request)
    if edited == notice_input(request.candidate.case_id, request.candidate.version_id):
        return compare_versions(pair, ai)
    baseline = audit_version(request.baseline, "off")
    candidate = review(from_notice(edited), request.candidate, "off")
    try:
        differences = compare(baseline.run, candidate.run)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return Comparison(baseline=baseline, candidate=candidate, differences=differences, edited=True)


class Cell(InputRecord):
    status: Literal["pass", "problem", "review", "not_covered"]
    defects: tuple[str, ...] = ()
    by: Literal["rules", "ai", "none"] = "none"
    change: Literal["new", "fixed", "same", "unknown"] = "same"


class SuiteRow(InputRecord):
    version: Version
    cells: dict[str, Cell]


class Suite(InputRecord):
    family: Family
    checks: tuple[str, ...]
    rows: tuple[SuiteRow, ...]
    ai: Status


SUITE_CHECKS = ("P02", "P04", "P05", "P06", "P08", "QA01", "QA02")


def _cell(result: ReviewRun, check: str) -> Cell:
    row = next(r for r in result.run.outcomes if r.check == check)
    by = "ai" if check in result.semantic_checks_used else "rules"
    if row.status == "assessed":
        defects = tuple(f.defect for f in row.findings)
        return Cell(status="problem" if defects else "pass", defects=defects, by=by)
    if row.status in ("deferred", "unsupported"):
        return Cell(status="not_covered")
    return Cell(status="review")


@router.get("/suite/{case_id}")
def suite(case_id: str, ai: AiMode = "recorded") -> Suite:
    """Run every version of one template and mark what each revision changed versus v1."""
    family = next((f for f in catalog_view().cases if f.id == case_id), None)
    if family is None:
        raise HTTPException(404, "Unknown synthetic notice")
    results = [
        review(packet(case_id, v.id), Selection(case_id=case_id, version_id=v.id), ai)
        for v in family.versions
    ]
    original = {c: _cell(results[0], c) for c in SUITE_CHECKS}
    rows = []
    for version, result in zip(family.versions, results, strict=True):
        cells = {}
        for check in SUITE_CHECKS:
            cell = _cell(result, check)
            base = original[check]
            if "review" in (cell.status, base.status):
                change = "unknown"
            elif cell.status == "problem" and base.status == "pass":
                change = "new"
            elif cell.status == "pass" and base.status == "problem":
                change = "fixed"
            else:
                change = "same"
            cells[check] = cell.model_copy(update={"change": change})
        rows.append(SuiteRow(version=version, cells=cells))
    statuses = {r.semantic.status for r in results}
    ai_status = (
        results[0].semantic
        if len(statuses) == 1
        else Status(
            provider="gemini",
            status="unavailable",
            note="Recorded AI results exist for only some versions of this template.",
        )
    )
    return Suite(family=family, checks=SUITE_CHECKS, rows=tuple(rows), ai=ai_status)
