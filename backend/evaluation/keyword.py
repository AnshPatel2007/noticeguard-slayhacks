"""Untuned packet-wide lexical comparator for the offline evaluation."""

import re

from app.models.synthetic_notice import NoticeInput
from app.services.policies.contract import FED_DENIAL
from evaluation.predictions import Finding, Outcome, Search

PATTERNS = {
    "P02": re.compile(r"\b(reason|because|due to)\b", re.I),
    "P04": re.compile(r"\bfair hearing\b", re.I),
    "P06": re.compile(r"\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}"),
}


def predict(packet: NoticeInput, rules) -> dict[str, Outcome]:
    pages = {
        (i, j): text
        for i, doc in enumerate(packet.artifacts, 1)
        for j, text in enumerate(doc.pages, 1)
    }
    results = {}
    for rule in rules:
        if rule.assessment_gate(packet.facts.scope) != "applicable" or rule.id not in PATTERNS:
            results[rule.id] = Outcome(status="not_run")
        elif any(PATTERNS[rule.id].search(text or "") for text in pages.values()):
            results[rule.id] = Outcome(status="assessed")
        elif packet.complete_inventory is not True or None in pages.values():
            results[rule.id] = Outcome(status="abstained")
        else:
            finding = Finding(
                defect="omission",
                clauses=(FED_DENIAL,),
                evidence=tuple(Search(searched=page) for page in pages),
            )
            results[rule.id] = Outcome(status="assessed", findings=(finding,))
    return results
