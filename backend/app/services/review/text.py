"""Sentence-level view of a canonical packet. Offsets always index the untouched page text.

Checkbox lines are split into option segments; unchecked options are dropped, and an unclear
mark makes the packet's selection ambiguous. Every remaining segment is split into sentences.
"""

import re
from dataclasses import dataclass

from app.models.audit import Span
from app.services.documents.packet import Packet

BOX = re.compile(r"\[ *[xX✓?]? *\]|[□☐☑☒■]")
SENTENCE_END = re.compile(r"(?<=[.!?])[\"”’)]?\s+(?=[\"“(\[]?[A-Z0-9])")


@dataclass(frozen=True)
class Sentence:
    span: Span
    role: str
    selected: bool  # an explicitly checked option on a checkbox line

    @property
    def text(self) -> str:
        return self.span.quote


@dataclass
class PacketText:
    sentences: list[Sentence]
    ambiguous_selection: bool
    complete: bool
    readable: bool

    def role(self, *roles: str) -> list[Sentence]:
        return [s for s in self.sentences if s.role in roles]


def _segments(line: str):
    """Yield (start, end, state) option segments of one line."""
    marks = list(BOX.finditer(line))
    if not marks:
        yield 0, len(line), "shared"
        return
    if line[: marks[0].start()].strip():
        yield 0, marks[0].start(), "shared"
    for k, mark in enumerate(marks):
        value = mark.group().strip("[] ").lower()
        state = "ambiguous" if value in ("?", "■") else "unchecked"
        if value not in ("", "☐", "□", "?", "■"):
            state = "selected"
        end = marks[k + 1].start() if k + 1 < len(marks) else len(line)
        yield mark.end(), end, state


def read_packet(packet: Packet) -> PacketText:
    sentences: list[Sentence] = []
    ambiguous = False
    readable = True
    for i, artifact in enumerate(packet.artifacts, 1):
        readable &= not artifact.error
        for j, text in enumerate(artifact.pages, 1):
            if j in artifact.uncertain_selection_pages:
                ambiguous = True
            if not (text or "").strip():
                readable = False
                continue
            offset = 0
            for raw in text.splitlines(keepends=True):
                line = raw.rstrip("\r\n")
                for start, end, state in _segments(line):
                    if state == "unchecked":
                        continue
                    if state == "ambiguous":
                        ambiguous = True
                        continue
                    segment = line[start:end]
                    pieces = [0, *(m.end() for m in SENTENCE_END.finditer(segment)), len(segment)]
                    for a, b in zip(pieces, pieces[1:], strict=False):
                        piece = segment[a:b]
                        quote = piece.strip()
                        if not quote or "(cid:" in quote or "�" in quote:
                            ambiguous |= bool(quote)
                            continue
                        begin = offset + start + a + len(piece) - len(piece.lstrip())
                        span = Span(page=(i, j), start=begin, end=begin + len(quote), quote=quote)
                        sentences.append(Sentence(span, artifact.role, state == "selected"))
                offset += len(raw)
    return PacketText(sentences, ambiguous, packet.complete_inventory is True, readable)
