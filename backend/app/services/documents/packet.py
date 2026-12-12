"""Canonical packet construction for approved synthetic sources."""

import hashlib
import json
from io import BytesIO
from typing import Literal

import pdfplumber
from pdfminer.pdfexceptions import PSException
from pdfplumber.utils.exceptions import PdfminerException

from app.models.synthetic_notice import Artifact, CaseFacts, InputRecord, NoticeInput


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def object_hash(value) -> str:
    return sha256(
        json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    )


class CanonicalArtifact(Artifact):
    sha256: str
    format: Literal["pages", "text", "pdf"]
    error: str | None = None
    uncertain_selection_pages: tuple[int, ...] = ()


class Packet(InputRecord):
    facts: CaseFacts
    complete_inventory: bool | None
    artifacts: tuple[CanonicalArtifact, ...]


def from_notice(notice: NoticeInput) -> Packet:
    artifacts = tuple(
        CanonicalArtifact(**a.model_dump(), format="pages", sha256=object_hash(a.pages))
        for a in notice.artifacts
    )
    return Packet(
        facts=notice.facts, complete_inventory=notice.complete_inventory, artifacts=artifacts
    )


def extract(
    data: bytes, role: Literal["notice", "rights", "budget"], format: Literal["text", "pdf"]
) -> CanonicalArtifact:
    """Preserve UTF-8 text verbatim and PDF extraction order. No OCR or external calls."""
    pages = []
    uncertain_selection = []
    error = None
    if format == "text":
        try:
            pages.append(data.decode("utf-8-sig"))
        except UnicodeDecodeError:
            error = "invalid_utf8"
    elif format == "pdf":
        try:
            with pdfplumber.open(BytesIO(data)) as document:
                if document.doc.encryption:
                    raise ValueError("encrypted")
                for index, page in enumerate(document.pages, 1):
                    try:
                        if any(
                            4 <= rect["width"] <= 24
                            and 4 <= rect["height"] <= 24
                            and abs(rect["width"] - rect["height"]) <= 2
                            for rect in page.rects
                        ) or any(
                            getattr(a["data"].get("Subtype"), "name", None) == "Widget"
                            for a in page.annots
                        ):
                            uncertain_selection.append(index)
                        pages.append(page.extract_text() or None)
                    except (PSException, PdfminerException, ValueError, OSError):
                        pages.append(None)
        except (PSException, PdfminerException, ValueError, OSError):
            error = "unreadable_pdf"
    else:
        raise ValueError("Unsupported artifact format")
    if not pages or any(not (p or "").strip() for p in pages):
        error = error or "unreadable_page"
    return CanonicalArtifact(
        role=role,
        pages=tuple(pages or [None]),
        format=format,
        error=error,
        sha256=sha256(data),
        uncertain_selection_pages=tuple(uncertain_selection),
    )
