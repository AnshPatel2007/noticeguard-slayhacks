"""Rules for contract 2.0.0.

Rules decide only what wording patterns establish reliably: whether a hearing right is offered
or expressly denied, whether a conference is offered, whether a SNAP office phone number is
present in context, what time limit is given for a hearing request, and whether the stated
decision conflicts with the case record. Absence is claimed only for a complete, readable packet.
Whether a reason is adequate, whether it matches the case, and most contradictions are left
unresolved for the AI reviewer or a person.
"""

import re

from app.models.audit import Finding, Outcome, Search
from app.services.review.text import PacketText, Sentence

PHONE = re.compile(r"(?<!\d)(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]\d{4}(?!\d)")
HEARING = re.compile(r"\bhearings?\b", re.I)
APPEAL = re.compile(r"\bappeal", re.I)
NEGATED_RIGHT = re.compile(
    r"\b(?:cannot|can't|can not|may not|are not (?:able|allowed|permitted) to|not eligible to|"
    r"not entitled to)\s+(?:\w+\s+){0,2}?(?:request|ask|appeal|have|get|receive)\b|"
    r"\b(?:do|does) not have (?:the |a |any )?right\b|\bno right\b|\bnot (?:be )?available\b|"
    r"\bunavailable\b",
    re.I,
)
OFFER = re.compile(
    r"\b(?:right to|entitled to|you (?:may|can|could) (?:also )?(?:ask|request|have|get|call|"
    r"write)|(?:ask|request|apply) for (?:an? |the )?(?:state )?(?:fair )?hearing|(?:hearing|"
    r"conference) is available|may be requested|can be requested|how to (?:ask|request)|"
    r"to (?:ask|request) (?:for )?(?:an? |the )?(?:state )?(?:fair )?(?:hearing|conference)|"
    r"you (?:must|should) (?:ask|request))\b",
    re.I,
)
CONFERENCE = re.compile(r"\bconferences?\b", re.I)
INFORMAL_REVIEW = re.compile(
    r"\binformal (?:meeting|review)\b|\bmeet(?:ing)? with a supervisor\b", re.I
)
NO_CONFERENCE = re.compile(
    r"\bno (?:agency )?conference\b|\bconference (?:is )?not available\b|"
    r"\b(?:cannot|may not) (?:request|ask for) (?:a|an) (?:agency )?conference\b",
    re.I,
)
OFFICE = re.compile(
    r"\b(?:SNAP|food stamp|food assistance)\s+(?:office|unit|division|program unit|center|"
    r"eligibility unit)\b|\b(?:our|the local|local|county|district) (?:office|agency)\b|"
    r"\bcall us\b|\bsocial services\b|\bcaseworker\b|\bquestions?\b",
    re.I,
)
OTHER_NUMBER = re.compile(
    r"\bfax\b|\bhearings?\b|\blegal\b|\baid\b|\badministrative\b|\bUSDA\b|"
    r"\bDepartment of Agriculture\b|\bOTDA\b|\bappeals?\b|\bstate\b",
    re.I,
)
WORD_DAYS = {
    "ten": 10,
    "fifteen": 15,
    "twenty": 20,
    "thirty": 30,
    "forty-five": 45,
    "sixty": 60,
    "ninety": 90,
    "one hundred twenty": 120,
}
DAYS = re.compile(
    r"\b(\d{1,3}|ten|fifteen|twenty|thirty|forty-five|sixty|ninety|one hundred twenty)\s*"
    r"(?:\((\d{1,3})\)\s*)?(?:calendar\s+|business\s+)?days?\b",
    re.I,
)
REQUEST = re.compile(r"\b(?:request|ask)\b", re.I)
DEADLINE_QUESTION = re.compile(
    r"\b(?:how long|deadline|time limit|when (?:to|must|should))\b", re.I
)
OTHER_PROGRAM = re.compile(r"\b(?:cash assistance|temporary assistance|medicaid|HEAP)\b", re.I)
DENY = re.compile(
    r"\b(?:application|request|household|case)\b[^.]{0,80}?\b(?:is|was|has been|have been|are|"
    r"were)\s+(?:being\s+)?denied\b|\bwe\s+(?:have\s+)?denied\b|\b(?:decision|action|"
    r"disposition|determination)\b[^.]{0,40}?\bdenied\b|\bDENIED\b",
)
APPROVE = re.compile(
    r"\b(?:application|request|household|case)\b[^.]{0,80}?\b(?:is|was|has been|have been|are|"
    r"were)\s+(?:being\s+)?approved\b|\bwe\s+(?:have\s+)?approved\b|\b(?:decision|action|"
    r"disposition|determination)\b[^.]{0,40}?\bapproved\b|\bAPPROVED\b",
)
CONDITIONAL = re.compile(
    r"\b(?:if|unless|not|never|whether)\b[^.]{0,30}\b(?:denied|approved)\b", re.I
)
REASON_CUE = re.compile(r"\b(?:because|reason|due to|basis|why we|since|based on)\b", re.I)


def review(check, reason):
    return Outcome(check=check, status="needs_review", reason=reason)


def passed(check, reason, *evidence):
    return Outcome(check=check, status="assessed", reason=reason, evidence=evidence)


def finding(check, defect, explanation, clauses, evidence):
    return Outcome(
        check=check,
        status="assessed",
        reason=explanation,
        findings=(
            Finding(defect=defect, explanation=explanation, clauses=clauses, evidence=evidence),
        ),
    )


def searched(packet_text: PacketText, packet) -> tuple[Search, ...]:
    return tuple(
        Search(searched=(i, j))
        for i, a in enumerate(packet.artifacts, 1)
        for j in range(1, len(a.pages) + 1)
    )


def can_prove_absence(t: PacketText) -> bool:
    return t.complete and t.readable and not t.ambiguous_selection


def cited_offer(candidates: list[Sentence], offered: list[Sentence], subject: str) -> Sentence:
    """The sentence to cite for an offered right: one that asks for or requests the right itself
    ("You may ask for an agency conference") rather than one that only mentions it ("A conference
    does not take away your right to a fair hearing"). It changes the citation, never the result.
    """
    direct = re.compile(rf"\b(?:ask|request)\b[^.]{{0,40}}?\b{subject}", re.I)
    return next((s for s in candidates if direct.search(s.text)), offered[0])


def unproven(check: str, t: PacketText, item: str) -> Outcome:
    """Explain why an absence cannot be shown. The status is always needs_review."""
    if not t.complete:
        return review(
            check,
            f"Part of the packet was not supplied, so the absence of {item} cannot be proven. "
            "It may be in an enclosure that is missing.",
        )
    return review(check, "The packet is incomplete or unclear, so absence cannot be proven.")


def days(sentence: str) -> list[int]:
    values = []
    for m in DAYS.finditer(sentence):
        word = m.group(1).lower()
        values.append(
            int(m.group(2))
            if m.group(2)
            else WORD_DAYS.get(word, int(word) if word.isdigit() else 0)
        )
    return values


def actions(t: PacketText) -> dict[str, list[Sentence]]:
    found: dict[str, list[Sentence]] = {"deny": [], "approve": []}
    for s in t.role("notice"):
        if CONDITIONAL.search(s.text):
            continue
        if DENY.search(s.text) or (s.selected and re.search(r"\bden(?:y|ied|ial)\b", s.text, re.I)):
            found["deny"].append(s)
        if APPROVE.search(s.text) or (s.selected and re.search(r"\bapprov", s.text, re.I)):
            found["approve"].append(s)
    return found


def hearing_right(t: PacketText):
    """Return (offered sentences, denied sentences, any hearing or appeal mention)."""
    hearing = [s for s in t.sentences if HEARING.search(s.text)]
    denied = [s for s in hearing if NEGATED_RIGHT.search(s.text)]
    offered = [s for s in hearing if OFFER.search(s.text) and s not in denied]
    mention = bool(hearing) or any(APPEAL.search(s.text) for s in t.sentences)
    return offered, denied, mention


def deadline_sentences(t: PacketText) -> list[tuple[Sentence, int]]:
    found = []
    for k, s in enumerate(t.sentences):
        values = days(s.text)
        if len(values) != 1 or OTHER_PROGRAM.search(s.text):
            continue
        context = HEARING.search(s.text) or APPEAL.search(s.text)
        context = context or (REQUEST.search(s.text) and not CONFERENCE.search(s.text))
        previous = t.sentences[k - 1].text if k else ""
        context = context or (DEADLINE_QUESTION.search(previous) and HEARING.search(previous))
        if context:
            found.append((s, values[0]))
    return found


def check_p04(t, packet, clauses):
    offered, denied, mention = hearing_right(t)
    if denied and offered:
        return review("P04", "The packet both offers and denies a fair hearing.")
    if denied:
        return finding(
            "P04",
            "denied_right",
            "The packet says a fair hearing cannot be requested.",
            clauses,
            tuple(d.span for d in denied[:3]),
        )
    if offered:
        candidates = [s for s in t.sentences if HEARING.search(s.text) and s not in denied]
        cited = cited_offer(candidates, offered, "hearing")
        return passed("P04", "The packet offers a fair hearing.", cited.span)
    if not can_prove_absence(t):
        return unproven("P04", t, "a fair hearing right")
    if mention:
        return review("P04", "Hearing or appeal wording is present but needs interpretation.")
    return finding(
        "P04",
        "omission",
        "No fair hearing right appears anywhere in the packet.",
        clauses,
        searched(t, packet),
    )


def check_p05(t, packet, clauses):
    mentions = [s for s in t.sentences if CONFERENCE.search(s.text)]
    refused = [s for s in mentions if NO_CONFERENCE.search(s.text)]
    offered = [s for s in mentions if OFFER.search(s.text) and s not in refused]
    if refused:
        return review("P05", "The packet suggests a conference is not available.")
    if offered:
        cited = cited_offer(mentions, offered, "conference")
        return passed("P05", "The packet offers an agency conference.", cited.span)
    if not can_prove_absence(t):
        return unproven("P05", t, "an agency conference")
    if mentions or any(INFORMAL_REVIEW.search(s.text) for s in t.sentences):
        return review("P05", "Conference or review wording is present but needs interpretation.")
    return finding(
        "P05",
        "omission",
        "No agency conference is offered anywhere in the packet.",
        clauses,
        searched(t, packet),
    )


def check_p06(t, packet, clauses):
    numbers = [s for s in t.sentences if PHONE.search(s.text)]
    office = [s for s in numbers if OFFICE.search(s.text) and not OTHER_NUMBER.search(s.text)]
    if office:
        return passed("P06", "A SNAP office phone number appears in context.", office[0].span)
    if numbers:
        return review(
            "P06", "Phone numbers appear, but it is unclear whether one reaches the SNAP office."
        )
    if not can_prove_absence(t):
        return unproven("P06", t, "a SNAP office phone number")
    return finding(
        "P06",
        "omission",
        "No phone number appears anywhere in the packet.",
        clauses,
        searched(t, packet),
    )


def check_p08(t, packet, clauses, p04: Outcome):
    stated = deadline_sentences(t)
    values = {v for _, v in stated}
    if len(values) > 1:
        return review("P08", "The packet gives more than one time limit for a hearing request.")
    if values == {90}:
        return passed("P08", "The packet states the 90-day time limit.", stated[0][0].span)
    if values:
        value = values.pop()
        return finding(
            "P08",
            "incorrect_deadline",
            f"The packet gives {value} days to request a fair hearing; SNAP allows 90.",
            clauses,
            (stated[0][0].span,),
        )
    if not can_prove_absence(t):
        return unproven("P08", t, "a hearing time limit")
    if p04.status != "assessed" or p04.findings:
        return review(
            "P08", "No time limit appears, and the hearing right itself is not clearly offered."
        )
    return finding(
        "P08",
        "omission",
        "The packet offers a fair hearing but gives no time limit to request it.",
        clauses,
        searched(t, packet),
    )


def check_qa01(t, intended):
    found = actions(t)
    kinds = [k for k, v in found.items() if v]
    if len(kinds) == 1 and kinds[0] != intended:
        return finding(
            "QA01",
            "case_mismatch",
            "The notice states a different decision from the case record.",
            (),
            (found[kinds[0]][0].span, _fact("intended_action")),
        )
    return review(
        "QA01",
        "Whether the stated reason matches the case record needs the AI reviewer or a person.",
    )


def check_qa02(t):
    stated = deadline_sentences(t)
    for i, (a, va) in enumerate(stated):
        for b, vb in stated[i + 1 :]:
            if va != vb:
                return finding(
                    "QA02",
                    "contradiction",
                    f"The packet gives two different hearing time limits ({va} and {vb} days).",
                    (),
                    (a.span, b.span),
                )
    found = actions(t)
    if found["deny"] and found["approve"]:
        return finding(
            "QA02",
            "contradiction",
            "The packet says the application was both denied and approved.",
            (),
            (found["deny"][0].span, found["approve"][0].span),
        )
    return review("QA02", "Other contradictions need the AI reviewer or a person.")


def check_p02(t):
    if not any(REASON_CUE.search(s.text) for s in t.role("notice")):
        return review(
            "P02",
            "No sentence looks like a stated reason; the AI reviewer or a person must confirm.",
        )
    return review("P02", "Whether the reason is specific needs the AI reviewer or a person.")


def _fact(name):
    from app.models.audit import Fact

    return Fact(fact=name)
