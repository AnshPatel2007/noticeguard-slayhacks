"""Reading uploaded documents: PDF, Word (.docx) and text, in memory, with clear failures."""

import io
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def escape(text: str) -> str:
    """Escape a PDF literal string."""
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def pdf(pages: list[list[str]]) -> bytes:
    """A minimal, valid PDF with one Helvetica text line per string."""
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        None,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    kids = []
    for lines in pages:
        page_id, content_id = len(objects) + 1, len(objects) + 2
        kids.append(f"{page_id} 0 R")
        text = " ".join(f"({escape(line)}) Tj 0 -16 Td" for line in lines)
        stream = f"BT /F1 11 Tf 72 720 Td {text} ET" if lines else ""
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_id} 0 R >>"
        )
        objects.append(f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream")
    objects[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>"
    out, offsets = b"%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n{body}\nendobj\n".encode("latin-1")
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    out += "".join(f"{o:010d} 00000 n \n" for o in offsets).encode()
    out += (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    )
    return out


def docx(paragraphs: list[str], table: list[list[str]] = ()) -> bytes:
    ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    paras = "".join(f"<w:p><w:r><w:t>{p}</w:t></w:r></w:p>" for p in paragraphs)
    rows = "".join(
        "<w:tr>"
        + "".join(f"<w:tc><w:p><w:r><w:t>{c}</w:t></w:r></w:p></w:tc>" for c in row)
        + "</w:tr>"
        for row in table
    )
    content = f"<w:body>{paras}<w:tbl>{rows}</w:tbl></w:body>"
    body = f'<?xml version="1.0"?><w:document {ns}>{content}</w:document>'
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("word/document.xml", body)
    return buffer.getvalue()


def upload(name: str, data: bytes):
    return client.post("/custom/extract", files={"file": (name, data)})


def test_reads_the_text_of_a_pdf_page_by_page():
    body = upload(
        "notice.pdf",
        pdf(
            [
                ["Your application is denied because you did not provide pay stubs."],
                ["You have 90 days."],
            ]
        ),
    ).json()
    assert body["format"] == "pdf" and len(body["pages"]) == 2
    assert "did not provide pay stubs" in body["pages"][0] and "90 days" in body["pages"][1]
    assert body["warnings"] == []


def test_reads_word_paragraphs_and_table_rows():
    body = upload(
        "notice.docx",
        docx(
            ["NOTICE OF DECISION", "You have the right to a fair hearing."],
            [["Decision", "Denied"]],
        ),
    ).json()
    assert body["format"] == "docx"
    assert body["pages"] == [
        "NOTICE OF DECISION\nYou have the right to a fair hearing.\nDecision | Denied"
    ]


def test_reads_text_in_common_encodings():
    assert upload("a.txt", "Café notice\r\nLine two".encode("cp1252")).json()["pages"] == [
        "Café notice\nLine two"
    ]


@pytest.mark.parametrize(
    ("name", "data", "message"),
    [
        ("scan.pdf", pdf([[]]), "No text could be found"),
        ("long.pdf", pdf([["page"]] * 6), "6 pages"),
        ("old.doc", b"\xd0\xcf\x11\xe0 legacy word", "PDF, Word (.docx) and text"),
        ("broken.docx", b"PK\x03\x04 not really a zip", "Word file could not be read"),
        ("broken.pdf", b"%PDF-1.4 garbage", "PDF could not be read"),
        ("empty.txt", b"", "empty"),
    ],
)
def test_unreadable_documents_get_a_plain_explanation(name, data, message):
    response = upload(name, data)
    assert response.status_code == 422 and message in response.json()["detail"]


def test_uploads_may_be_larger_than_other_requests_but_are_still_capped():
    big_text = b"x" * 600_000
    assert upload("big.txt", big_text).status_code == 200
    assert client.post("/custom/audit", content=big_text).status_code == 413
    assert upload("huge.txt", b"x" * 5_100_000).status_code == 413


def test_a_notice_can_be_checked_without_the_reason_on_file():
    from tests.test_custom import NOTICE, notice

    body = client.post("/custom/audit", json={"revision": notice(NOTICE, decision_basis="")}).json()
    qa01 = next(o for o in body["run"]["outcomes"] if o["check"] == "QA01")
    assert qa01["status"] == "needs_review"
    assert next(o for o in body["run"]["outcomes"] if o["check"] == "P08")["status"] == "assessed"
