"""Corpus v2: independently authored template families (see evals/v2/protocol).

Two tiers:
- development (F1-F5): author-independent, but the reports were seen by the operator.
- sealed (S1-S5): author-independent, blind second labels, and unopened by the operator until
  the system under test is frozen.

Inputs and the oracle are built deterministically from the raw files. Nothing here edits an
author's text or labels; the second labeler can only add alternative evidence, mark a cell
disputed (excluded) or mark it uncertain (review required).
"""

import hashlib
import json
import re
from pathlib import Path
from typing import Literal

from app.models.synthetic_notice import InputRecord, NoticeInput
from evaluation.references import Passage, Search

ROOT = Path(__file__).resolve().parents[2] / "evals/v2"
CHECKS = ("P02", "P04", "P05", "P06", "P08", "QA01", "QA02")
FAMILIES = {"development": ("F1", "F2", "F3", "F4", "F5"), "sealed": ("S1", "S2", "S3", "S4", "S5")}
SCOPE = {
    "synthetic": True,
    "english": True,
    "new_york": True,
    "outside_nyc": True,
    "snap_only": True,
    "initial_application_denial": True,
}
Tier = Literal["development", "sealed"]


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


class Label(InputRecord):
    check: str
    defect: str
    evidence: tuple[Passage | Search, ...]
    alternatives: tuple[Passage, ...] = ()


class Annotation(InputRecord):
    id: str
    family: str
    tier: Tier
    title: str
    edit_note: str
    expected: tuple[Label, ...]
    uncertain: dict[str, str]
    disputed: dict[str, str]


def author_family(tier: Tier, family: str) -> dict:
    if tier == "development":
        text = (ROOT / "development/raw" / f"{family}-author.report.txt").read_text(
            encoding="utf-8"
        )
        return json.loads(re.search(r"```json\s*(\{.*\})\s*```", text, re.S).group(1))
    return json.loads((ROOT / "sealed" / f"{family}-author.json").read_bytes())


def second_labels(tier: Tier, family: str) -> dict | None:
    path = ROOT / "sealed/blind" / f"{family}-labels.json"
    if tier != "sealed":
        return None
    return {v["id"]: v for v in json.loads(path.read_bytes())["versions"]}


def notice_input(case: dict, version: dict) -> NoticeInput:
    return NoticeInput.model_validate(
        {
            "facts": {
                "scope": SCOPE,
                "intended_action": case["decision"],
                "decision_basis": case["decision_basis"],
                "budget_based": case["budget_based"],
            },
            "complete_inventory": version["complete_packet"],
            "artifacts": [{"role": d["role"], "pages": d["pages"]} for d in version["documents"]],
        }
    )


def locate(notice: NoticeInput, quote: str) -> Passage:
    for i, artifact in enumerate(notice.artifacts, 1):
        for j, page in enumerate(artifact.pages, 1):
            if page and quote in page:
                return Passage(page=(i, j), quote=quote)
    raise ValueError(f"Quote not found: {quote[:40]}")


def status(defects: list, uncertain: list, check: str) -> str:
    types = sorted(d["type"] for d in defects if d["check"] == check)
    if types:
        return "defect:" + ",".join(types)
    return "uncertain" if any(u["check"] == check for u in uncertain) else "clean"


def build(tier: Tier):
    inputs, annotations, families = {}, {}, {}
    for family in FAMILIES[tier]:
        data = author_family(tier, family)
        blind = second_labels(tier, family)
        families[family] = {
            "tier": tier,
            "district": data["district"],
            "template_style": data["template_style"],
            "decision_basis": data["case_record"]["decision_basis"],
        }
        for version in data["versions"]:
            key = f"{family}-{version['id']}"
            notice = notice_input(data["case_record"], version)
            pages = [
                (i, j)
                for i, a in enumerate(notice.artifacts, 1)
                for j in range(1, len(a.pages) + 1)
            ]
            uncertain = {u["check"]: u["why"] for u in version["uncertain"]}
            disputed = {}
            other = blind.get(version["id"], {"defects": [], "uncertain": []}) if blind else None
            expected = []
            for d in version["defects"]:
                evidence = (
                    tuple(Search(searched=p) for p in pages)
                    if d["type"] == "omission"
                    else tuple(locate(notice, q) for q in d["quotes"])
                )
                alternatives = ()
                if other:
                    alternatives = tuple(
                        locate(notice, q)
                        for o in other["defects"]
                        if o["check"] == d["check"] and o["type"] == d["type"]
                        for q in o.get("quotes", [])
                        if any(q in (p or "") for a in notice.artifacts for p in a.pages)
                    )
                expected.append(
                    Label(
                        check=d["check"],
                        defect=d["type"],
                        evidence=evidence,
                        alternatives=alternatives,
                    )
                )
            if other is not None:
                for check in CHECKS:
                    a = status(version["defects"], version["uncertain"], check)
                    b = status(other["defects"], other.get("uncertain", []), check)
                    if a == b:
                        continue
                    if a.startswith("defect") or b.startswith("defect"):
                        disputed[check] = f"author {a}; second labeler {b}"
                    else:
                        uncertain.setdefault(check, f"author {a}; second labeler {b}")
            expected = [e for e in expected if e.check not in disputed]
            inputs[key] = notice
            annotations[key] = Annotation(
                id=key,
                family=family,
                tier=tier,
                title=version["title"],
                edit_note=version["edit_note"],
                expected=tuple(expected),
                uncertain=uncertain,
                disputed=disputed,
            )
    return inputs, annotations, families


def raw_files(tier: Tier) -> list[Path]:
    if tier == "development":
        return [ROOT / "development/raw" / f"{f}-author.report.txt" for f in FAMILIES[tier]]
    return [
        *(ROOT / "sealed" / f"{f}-author.json" for f in FAMILIES[tier]),
        *(ROOT / "sealed/blind" / f"{f}-labels.json" for f in FAMILIES[tier]),
    ]


def load_corpus_v2(tier: Tier):
    """Build a tier after checking every raw file against the committed freeze."""
    freeze = json.loads((ROOT / "freeze.json").read_text(encoding="utf-8"))
    for path in raw_files(tier):
        key = path.relative_to(ROOT).as_posix()
        if freeze["sha256"].get(key) != digest(path):
            raise ValueError(f"Corpus v2 file changed after freeze: {key}")
    return build(tier)
