"""Load the frozen pilot and check oracle references before scoring."""

import hashlib
import json
from pathlib import Path
from typing import Annotated, Literal

from pydantic import Field

from app.models.synthetic_notice import InputRecord, NoticeInput
from app.services.policies.contract import CONTRACT_PATH, load_contract
from app.services.policies.registry import REGISTRY_PATH
from evaluation.references import Fact, Passage, Search

ROOT = Path(__file__).resolve().parents[2]
DIRECTORY = ROOT / "evals/v1"
INPUTS = ROOT / "data/synthetic/v1/notices.jsonl"
FROZEN_FILES = (
    INPUTS,
    DIRECTORY / "oracle.jsonl",
    DIRECTORY / "families.json",
    CONTRACT_PATH,
    REGISTRY_PATH,
)


class Expected(InputRecord):
    check: str
    defect: str
    rationale: Annotated[str, Field(min_length=1)]
    clauses: tuple[str, ...]
    evidence: Annotated[tuple[Passage | Fact | Search, ...], Field(min_length=1)]


class Annotation(InputRecord):
    id: str
    family: str
    case: str
    template: str
    variant: str
    scope: Literal["in_scope", "out_of_scope", "needs_review"]
    uncertain: dict[str, str]
    disputed: dict[str, str] = Field(default_factory=dict)
    expected: tuple[Expected, ...]
    controls: tuple[str, ...]


class Family(InputRecord):
    case: str
    template: str
    description: str
    split: Literal["development", "held_out"]


class CatalogEntry(InputRecord):
    id: str
    input: NoticeInput


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def read_rows(path, model):
    rows = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        record = model.model_validate_json(line)
        if record.id in rows:
            raise ValueError(f"Duplicate ID {record.id}")
        rows[record.id] = record
    return rows


def page_map(packet):
    return {
        (i, j): text
        for i, artifact in enumerate(packet.artifacts, 1)
        for j, text in enumerate(artifact.pages, 1)
    }


def check_split(annotations, families, inputs):
    owners = {}
    for row in annotations:
        family = families[row.family]
        if (family.case, family.template) != (row.case, row.template):
            raise ValueError(f"Family assignment mismatch: {row.id}")
        content_hash = hashlib.sha256(inputs[row.id].model_dump_json().encode()).hexdigest()
        for key in (("case", row.case), ("template", row.template), ("input", content_hash)):
            if owners.setdefault(key, family.split) != family.split:
                raise ValueError(f"Split leakage: {key}")


def load_corpus():
    lock = json.loads((DIRECTORY / "freeze.json").read_text())
    hashes = {p.relative_to(ROOT).as_posix(): digest(p) for p in FROZEN_FILES}
    if hashes != lock["sha256"]:
        raise ValueError("Frozen corpus hash mismatch")
    inputs = {k: v.input for k, v in read_rows(INPUTS, CatalogEntry).items()}
    annotations = read_rows(DIRECTORY / "oracle.jsonl", Annotation)
    family_data = json.loads((DIRECTORY / "families.json").read_text(encoding="utf-8"))
    families = {k: Family(**v) for k, v in family_data.items()}
    if inputs.keys() != annotations.keys():
        raise ValueError("Input and oracle IDs differ")
    check_split(annotations.values(), families, inputs)
    rules = {r.id: r for r in load_contract().requirements if r.status == "active"}
    for key, row in annotations.items():
        packet = inputs[key]
        pages = page_map(packet)
        excluded = row.uncertain.keys() | row.disputed.keys()
        if excluded - rules.keys():
            raise ValueError(f"Unknown check in {key}")
        for label in row.expected:
            rule = rules[label.check]
            if (
                row.scope != "in_scope"
                or label.check in excluded
                or not set(label.clauses) <= set(rule.references)
                or (rule.kind == "legal_obligation" and not label.clauses)
            ):
                raise ValueError(f"Unsupported oracle finding in {key}")
            if label.defect == "omission":
                searched = {e.searched for e in label.evidence if isinstance(e, Search)}
                if (
                    packet.complete_inventory is not True
                    or None in pages.values()
                    or searched != pages.keys()
                ):
                    raise ValueError(f"Incomplete omission evidence in {key}")
            for ref in label.evidence:
                if isinstance(ref, Passage) and ref.quote not in (pages[ref.page] or ""):
                    raise ValueError(f"Unknown passage in {key}")
    return inputs, annotations, families
