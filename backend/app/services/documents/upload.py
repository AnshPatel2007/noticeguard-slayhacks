"""Read the text of a document a visitor uploads: PDF, Word (.docx) or plain text.

The bytes are read in memory and discarded; nothing is stored, logged or sent anywhere. There is
no OCR: a scanned PDF has no text to read, and the visitor is told so. Limits keep a hostile file
from costing much: the upload size is capped by the API, a PDF may have at most MAX_PAGES pages,
and a Word file's text part may expand to at most MAX_XML_BYTES.
"""

import zipfile
from dataclasses import dataclass, field
from io import BytesIO
from xml.etree import ElementTree

import pdfplumber

MAX_PAGES = 5
MAX_XML_BYTES = 5_000_000
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


class UnreadableDocument(ValueError):
    """The document cannot be read; the message is shown to the visitor as is."""


@dataclass
class Extracted:
    format: str
    pages: list[str]
    warnings: list[str] = field(default_factory=list)


def kind(name: str, data: bytes) -> str:
    lower = name.lower()
    if data.startswith(b"%PDF") or lower.endswith(".pdf"):
        return "pdf"
    if data.startswith(b"PK") or lower.endswith(".docx"):
        return "docx"
    if lower.endswith((".doc", ".rtf", ".odt", ".pages")):
        raise UnreadableDocument(
            "NoticeGuard reads PDF, Word (.docx) and text files. Save the document in one of "
            "those formats, or paste its text."
        )
    return "text"


def read_pdf(data: bytes) -> Extracted:
    pages, uncertain = [], False
    try:
        with pdfplumber.open(BytesIO(data)) as document:
            if document.doc.encryption:
                raise UnreadableDocument(
                    "This PDF is password-protected. Remove the protection, or paste its text."
                )
            if len(document.pages) > MAX_PAGES:
                raise UnreadableDocument(
                    f"This PDF has {len(document.pages)} pages. NoticeGuard checks documents of "
                    f"up to {MAX_PAGES} pages; upload the notice and its enclosures separately."
                )
            for page in document.pages:
                # Small square boxes or form widgets: the tick may not survive text extraction.
                uncertain |= any(
                    4 <= r["width"] <= 24
                    and 4 <= r["height"] <= 24
                    and abs(r["width"] - r["height"]) <= 2
                    for r in page.rects
                ) or any(
                    getattr(a["data"].get("Subtype"), "name", None) == "Widget" for a in page.annots
                )
                pages.append(page.extract_text() or "")
    except UnreadableDocument:
        raise
    except Exception as exc:  # a malformed PDF can fail anywhere inside the parser
        raise UnreadableDocument(
            "This PDF could not be read. Try saving it again, or paste its text."
        ) from exc
    warnings = ["checkboxes"] if uncertain else []
    return Extracted("pdf", pages, warnings)


def _paragraph(p) -> str:
    parts = []
    for node in p.iter():
        if node.tag == f"{W}t":
            parts.append(node.text or "")
        elif node.tag == f"{W}tab":
            parts.append("\t")
        elif node.tag in (f"{W}br", f"{W}cr"):
            parts.append("\n")
    return "".join(parts)


def read_docx(data: bytes) -> Extracted:
    try:
        with zipfile.ZipFile(BytesIO(data)) as archive:
            info = archive.getinfo("word/document.xml")
            if info.file_size > MAX_XML_BYTES:
                raise UnreadableDocument("This Word file is too large to check.")
            xml = archive.read(info)
        root = ElementTree.fromstring(xml)
    except UnreadableDocument:
        raise
    except Exception as exc:  # not a Word file, or a damaged one
        raise UnreadableDocument(
            "This Word file could not be read. Save it as .docx again, or paste its text."
        ) from exc
    body = root.find(f"{W}body")
    lines = []
    for block in list(body) if body is not None else []:
        if block.tag == f"{W}p":
            lines.append(_paragraph(block))
        elif block.tag == f"{W}tbl":
            # One line per table row, cells separated as forms show them: "Decision | Denied".
            for row in block.iter(f"{W}tr"):
                cells = [
                    " ".join(_paragraph(p) for p in cell.iter(f"{W}p")).strip()
                    for cell in row.iter(f"{W}tc")
                ]
                lines.append(" | ".join(cell for cell in cells if cell))
    return Extracted("docx", ["\n".join(lines)])


def read_text(data: bytes) -> Extracted:
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            return Extracted("text", [data.decode(encoding)])
        except UnicodeDecodeError:
            continue
    raise UnreadableDocument("This text file could not be read.")


def read_upload(name: str, data: bytes) -> Extracted:
    if not data:
        raise UnreadableDocument("The file is empty.")
    reader = {"pdf": read_pdf, "docx": read_docx, "text": read_text}[kind(name, data)]
    extracted = reader(data)
    extracted.pages = [
        p.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "") for p in extracted.pages
    ]
    if not any(p.strip() for p in extracted.pages):
        raise UnreadableDocument(
            "No text could be found in this document. If it is a scan or a photo, NoticeGuard "
            "cannot read it; paste the text instead."
        )
    return extracted
