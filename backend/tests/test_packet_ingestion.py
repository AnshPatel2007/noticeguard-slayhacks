from app.models.synthetic_notice import CaseFacts
from app.services.documents.packet import Packet, extract, sha256
from app.services.documents.selection import read_content


def pdf(*lines, graphics=b""):
    # Minimal text-bearing PDF with a real page tree, streams and xref.
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    kids = []
    for line in lines:
        number = len(objects) + 1
        kids.append(f"{number} 0 R")
        stream = graphics + f"BT /F1 12 Tf 30 40 Td ({line}) Tj ET".encode()
        objects += [
            (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] "
                f"/Resources << /Font << /F1 3 0 R >> >> /Contents {number + 1} 0 R >>"
            ).encode(),
            f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream",
        ]
    objects[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>".encode()
    data = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(data))
        data.extend(f"{i} 0 obj\n".encode() + obj + b"\nendobj\n")
    start = len(data)
    data.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode())
    for n in offsets[1:]:
        data.extend(f"{n:010d} 00000 n \n".encode())
    data.extend(
        f"trailer << /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode()
    )
    return bytes(data)


def test_extract_pages_and_bad_inputs():
    data = pdf("Page one", "", "Page three")
    result = extract(data, "notice", "pdf")
    assert result.pages == ("Page one", None, "Page three")
    assert result.sha256 == sha256(data)
    assert result.error == "unreadable_page"
    for data, fmt in [(b"invalid", "pdf"), (b"\xff", "text")]:
        assert extract(data, "notice", fmt).pages == (None,)


def test_graphical_checkbox_is_not_a_text_selection():
    source = pdf("Decision: Approved", graphics=b"10 40 10 10 re S\n")
    artifact = extract(source, "notice", "pdf")
    assert artifact.pages == ("Decision: Approved",)
    assert artifact.uncertain_selection_pages == (1,)


def test_checkbox_coordinates_and_unknown_inventory():
    text = "📄\r\n[ ] Approved\nOnly this unchecked branch\n[X] Denied\nReason: missing document"
    artifact = extract(text.encode(), "notice", "text")
    packet = Packet(
        facts=CaseFacts(
            scope={}, intended_action="deny", decision_basis="verification", budget_based=False
        ),
        complete_inventory=None,
        artifacts=[artifact],
    )
    assert artifact.pages == (text,)
    content = read_content(packet)
    assert not content.ambiguous
    assert [action for action, _ in content.actions] == ["deny"]
    assert all("unchecked branch" not in s.quote for s in content.lines)
    for s in content.lines:
        assert text[s.start : s.end] == s.quote
