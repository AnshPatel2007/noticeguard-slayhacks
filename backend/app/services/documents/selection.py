"""Line and checkbox contexts; offsets always index the untouched canonical page."""

import re
from dataclasses import dataclass

from app.models.audit import Span
from app.services.documents.packet import Packet

BOX = re.compile(r"\[ *[xX✓?]? *\]|[□☐☑☒■]")
ACTION = re.compile(r"\b(approved?|den(?:y|ied)|denial)\b", re.I)


@dataclass
class Content:
    lines: list[Span]
    actions: list[tuple[str, Span]]
    ambiguous: bool


def read_content(packet: Packet) -> Content:
    content = Content([], [], False)
    for i, artifact in enumerate(packet.artifacts, 1):
        branch = "shared"
        for j, text in enumerate(artifact.pages, 1):
            if j in artifact.uncertain_selection_pages:
                content.ambiguous = True
                continue
            if text is None:
                continue
            offset = 0
            for raw in text.splitlines(keepends=True):
                line = raw.rstrip("\r\n")
                marks = list(BOX.finditer(line))
                parts = []
                if marks:
                    if line[: marks[0].start()].strip():
                        parts.append((0, marks[0].start(), branch))
                    for k, mark in enumerate(marks):
                        value = mark.group().strip("[] ").lower()
                        if value in ("?", "■"):
                            branch = "ambiguous"
                            content.ambiguous = True
                        elif value in ("", "☐", "□"):
                            branch = "unchecked"
                        else:
                            branch = "selected"
                        end = marks[k + 1].start() if k + 1 < len(marks) else len(line)
                        parts.append((mark.end(), end, branch))
                    # An inline option list ends at this line. A following reason
                    # belongs to its selected disposition.
                    if len(marks) > 1 and branch == "unchecked":
                        branch = "inline_tail"
                else:
                    if re.match(
                        r"^(?:your rights|hearing rights|contact information)\s*:?\s*$", line, re.I
                    ):
                        branch = "shared"
                    elif branch == "inline_tail":
                        branch = "shared" if re.match(r"\s*reason\s*:", line, re.I) else "ambiguous"
                    parts.append((0, len(line), branch))
                for start, end, state in parts:
                    part = line[start:end]
                    if state == "unchecked" or not part.strip():
                        continue
                    if state == "ambiguous" or "(cid:" in part or "�" in part:
                        content.ambiguous = True
                        continue
                    begin = offset + start + len(part) - len(part.lstrip())
                    quote = part.strip()
                    if re.match(
                        r"(?:correspondence copied from applicant|applicant (?:quote|comment))\s*:",
                        quote,
                        re.I,
                    ):
                        continue
                    span = Span(page=(i, j), start=begin, end=begin + len(quote), quote=quote)
                    content.lines.append(span)
                    action = ACTION.search(quote)
                    if (
                        action
                        and artifact.role == "notice"
                        and (
                            (marks and state == "selected")
                            or re.search(
                                r"\b(decision|action|disposition)\s*(?:on [^:]+)?[:|]|"
                                r"\b(?:we (?:have )?|application (?:is|was) )"
                                r"(?:approved|denied)\b",
                                quote,
                                re.I,
                            )
                        )
                    ):
                        if re.search(
                            r"\b(?:not|never|if)\s+(?:been\s+)?(?:denied|approved)\b", quote, re.I
                        ):
                            content.ambiguous = True
                            continue
                        content.actions.append(
                            ("approve" if action[0].lower().startswith("approv") else "deny", span)
                        )
                offset += len(raw)
    if len({a for a, _ in content.actions}) != 1:
        content.ambiguous = True
    return content
