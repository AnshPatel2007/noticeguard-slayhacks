"""Visitor-supplied synthetic notices: live rules checks and verification of on-device AI.

Visitor text is processed in memory and never stored. It is never sent to an AI provider.
AI judgments for it can come only from a model running in the visitor's own browser (Chrome's
built-in Gemini Nano). The server plans focused questions for the checks the rules left open
(on-device configuration 2, `app/services/review/ondevice.py`); the browser runs them and returns
the raw answers, which are untrusted input: each is parsed and verified against the text here
before it is used.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, UploadFile
from pydantic import Field

from app.api.review import (
    MAX_EDIT_CHARS,
    MAX_PAGE_CHARS,
    Comparison,
    ReviewRun,
    Selection,
    review_with,
)
from app.models.audit import AuditRun
from app.models.synthetic_notice import InputRecord, NoticeInput
from app.services.audit.comparison import compare
from app.services.documents.packet import from_notice
from app.services.documents.upload import UnreadableDocument, read_upload
from app.services.review import ondevice, pipeline, semantic

router = APIRouter(prefix="/custom")

MAX_BASIS_CHARS = 1_000
MAX_DOCUMENTS = 3
MAX_PAGES = 5
LABEL = "on_device_ai"

Check = Literal["P02", "P04", "P05", "P06", "P08", "QA01", "QA02"]
RawAnswer = Annotated[str, Field(max_length=ondevice.MAX_REPLY_CHARS)]


class OnDeviceReplies(InputRecord):
    """Raw answers produced in the visitor's browser: per notice version, one per check asked."""

    model: Annotated[str, Field(min_length=1, max_length=80)]
    original: dict[Check, RawAnswer] | None = None
    revision: dict[Check, RawAnswer] | None = None


class CustomRequest(InputRecord):
    original: NoticeInput | None = None
    revision: NoticeInput
    ai: OnDeviceReplies | None = None


class PrepareRequest(InputRecord):
    notices: Annotated[tuple[NoticeInput, ...], Field(min_length=1, max_length=2)]


class Prepared(InputRecord):
    configuration: str
    prompt: str
    # Per notice: the questions to ask, or None when AI review would not be reliable.
    notices: tuple[tuple[ondevice.Question, ...] | None, ...]


def bounded(notice: NoticeInput) -> NoticeInput:
    """Enforce size and shape limits, and normalize line endings."""
    if len(notice.artifacts) > MAX_DOCUMENTS or any(
        len(a.pages) > MAX_PAGES for a in notice.artifacts
    ):
        raise HTTPException(422, f"Up to {MAX_DOCUMENTS} documents of {MAX_PAGES} pages each")
    if len(notice.facts.decision_basis) > MAX_BASIS_CHARS:
        raise HTTPException(422, f"The case record is limited to {MAX_BASIS_CHARS} characters")
    texts = [page or "" for a in notice.artifacts for page in a.pages]
    if any("\x00" in t for t in texts + [notice.facts.decision_basis]):
        raise HTTPException(422, "Text cannot contain NUL characters")
    if any(len(t) > MAX_PAGE_CHARS for t in texts) or sum(map(len, texts)) > MAX_EDIT_CHARS:
        raise HTTPException(
            422, f"Up to {MAX_PAGE_CHARS:,} characters per page and {MAX_EDIT_CHARS:,} in total"
        )

    def clean(page: str | None) -> str | None:
        return None if page is None else page.replace("\r\n", "\n").replace("\r", "\n")

    artifacts = tuple(
        a.model_copy(update={"pages": tuple(clean(p) for p in a.pages)}) for a in notice.artifacts
    )
    return notice.model_copy(update={"artifacts": artifacts})


class OnDevice:
    """Hands the browser's raw answers to the verifier. It never transmits anything."""

    name = "on_device"
    version = ondevice.VERSION

    def __init__(self, model: str, replies: dict[str, str] | None):
        self.model, self.replies = model, replies

    def identity(self) -> str:
        return f"{LABEL}:{self.model}:{ondevice.configuration()}"

    def assess(self, run: AuditRun):
        return ondevice.assess(run, self.model, self.replies)


def run(notice: NoticeInput, name: str, ai: OnDeviceReplies | None) -> ReviewRun:
    selection = Selection(case_id="custom", version_id=name)
    packet = from_notice(notice)
    if ai is None:
        return review_with(packet, selection, semantic.MockProvider(), None)
    return review_with(packet, selection, OnDevice(ai.model, getattr(ai, name)), LABEL)


@router.post("/audit")
def audit_custom(request: CustomRequest) -> ReviewRun:
    """Check one visitor notice: rules only, or with verified on-device AI judgments."""
    return run(bounded(request.revision), "revision", request.ai)


@router.post("/compare")
def compare_custom(request: CustomRequest) -> Comparison:
    """Compare two visitor notices for the same case: what the revision broke or fixed."""
    if request.original is None:
        raise HTTPException(422, "Comparing needs an original version")
    original, revision = bounded(request.original), bounded(request.revision)
    if original.facts != revision.facts:
        raise HTTPException(422, "Both versions must use the same case record")
    baseline = run(original, "original", request.ai)
    candidate = run(revision, "revision", request.ai)
    try:
        differences = compare(baseline.run, candidate.run)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return Comparison(baseline=baseline, candidate=candidate, differences=differences, edited=True)


class ExtractedDocument(InputRecord):
    format: str
    pages: tuple[str, ...]
    # "checkboxes": the PDF has form boxes whose ticks may not survive text extraction.
    warnings: tuple[str, ...]


@router.post("/extract")
async def extract_document(file: UploadFile) -> ExtractedDocument:
    """Read the text of an uploaded PDF, Word (.docx) or text file, in memory only.

    Nothing is stored or logged, and the text goes no further than this response. The visitor
    sees and can correct the text before it is checked.
    """
    data = await file.read()
    try:
        extracted = read_upload(file.filename or "", data)
    except UnreadableDocument as exc:
        raise HTTPException(422, str(exc)) from exc
    return ExtractedDocument(
        format=extracted.format, pages=tuple(extracted.pages), warnings=tuple(extracted.warnings)
    )


@router.post("/prepare")
def prepare_custom(request: PrepareRequest) -> Prepared:
    """What the visitor's browser needs to run the AI checks on its own device: a system prompt
    and, per notice, one focused question for each check the rules left open."""
    return Prepared(
        configuration=ondevice.configuration(),
        prompt=ondevice.SYSTEM,
        notices=tuple(
            ondevice.plan(pipeline.audit(from_notice(bounded(n)))) for n in request.notices
        ),
    )
