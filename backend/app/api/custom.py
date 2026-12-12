"""Visitor-supplied synthetic notices: live rules checks and verification of on-device AI.

Visitor text is processed in memory and never stored. It is never sent to an AI provider.
AI judgments for it can come only from a model running in the visitor's own browser (Chrome's
built-in Gemini Nano). Such a reply is untrusted input: it is parsed, and every judgment is
verified against the text here, exactly like recorded Gemini judgments, before it is used.
"""

import json
from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import Field, ValidationError

from app.api.review import (
    MAX_EDIT_CHARS,
    MAX_PAGE_CHARS,
    Comparison,
    ReviewRun,
    Selection,
    review_with,
)
from app.models.synthetic_notice import InputRecord, NoticeInput
from app.services.audit.comparison import compare
from app.services.documents.packet import from_notice
from app.services.review import pipeline, semantic

router = APIRouter(prefix="/custom")

MAX_BASIS_CHARS = 1_000
MAX_REPLY_CHARS = 32_000
MAX_DOCUMENTS = 3
MAX_PAGES = 5
LABEL = "on_device_ai"

# A plain schema for the on-device model. Which result each check may take, and how many
# sentences it must cite, are enforced by the verifier rather than by the schema.
ON_DEVICE_SCHEMA = {
    "type": "object",
    "properties": {
        "rows": {
            "type": "array",
            "minItems": 1,
            "maxItems": len(semantic.CHECKS),
            "items": {
                "type": "object",
                "properties": {
                    "check": {"type": "string", "enum": list(semantic.CHECKS)},
                    "result": {
                        "type": "string",
                        "enum": [
                            "clear",
                            "review",
                            "omission",
                            "vague_basis",
                            "denied_right",
                            "incorrect_deadline",
                            "case_mismatch",
                            "contradiction",
                        ],
                    },
                    "passages": {
                        "type": "array",
                        "items": {"type": "integer", "minimum": 1},
                        "maxItems": 4,
                    },
                    "note": {"type": "string"},
                },
                "required": ["check", "result", "passages", "note"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["rows"],
    "additionalProperties": False,
}


class OnDeviceReplies(InputRecord):
    """Raw replies produced in the visitor's browser, one per notice version."""

    model: Annotated[str, Field(min_length=1, max_length=80)]
    original: Annotated[str, Field(max_length=MAX_REPLY_CHARS)] | None = None
    revision: Annotated[str, Field(max_length=MAX_REPLY_CHARS)] | None = None


class CustomRequest(InputRecord):
    original: NoticeInput | None = None
    revision: NoticeInput
    ai: OnDeviceReplies | None = None


class PrepareRequest(InputRecord):
    notices: Annotated[tuple[NoticeInput, ...], Field(min_length=1, max_length=2)]


class Prepared(InputRecord):
    prompt: str
    response_schema: dict
    payloads: tuple[str | None, ...]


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
    """Hands the browser's raw reply to the verifier. It never transmits anything."""

    name = "on_device"

    def __init__(self, model: str, raw: str | None):
        self.model, self.raw = model, raw

    def generate(self, _packet_hash, _payload):
        def receipt(status, note=None, reply=None):
            return semantic.Receipt(
                provider="on_device", status=status, model=self.model, note=note, reply=reply
            )

        if self.raw is None:
            return receipt("unavailable", "The on-device model was not run for this version.")
        try:
            data = json.loads(self.raw)
            for row in data.get("rows", []) if isinstance(data, dict) else []:
                if isinstance(row, dict) and isinstance(row.get("note"), str):
                    row["note"] = row["note"][:400]  # explanatory only; keep the judgment
            return receipt("validated", reply=semantic.Reply.model_validate(data))
        except (ValueError, ValidationError):
            return receipt("invalid", "The on-device model's reply did not match the format.")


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


@router.post("/prepare")
def prepare_custom(request: PrepareRequest) -> Prepared:
    """What the visitor's browser needs to run the AI checks on its own device.

    Each payload is the same numbered-sentence request the Gemini pipeline uses; None means
    AI review would not be reliable for that notice (out of scope, unreadable or empty).
    """
    payloads = []
    for notice in request.notices:
        prepared = semantic.prepare(pipeline.audit(from_notice(bounded(notice))))
        payloads.append(prepared[1] if prepared else None)
    return Prepared(
        prompt=semantic.PROMPT, response_schema=ON_DEVICE_SCHEMA, payloads=tuple(payloads)
    )
