"""Allowlisted synthetic catalog. Identifiers resolve server-side and never reach the detector."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Literal

from app.models.synthetic_notice import InputRecord, NoticeInput
from app.services.documents.packet import Packet, extract, from_notice, object_hash

DATA = Path(__file__).resolve().parents[3] / "data/synthetic"
CATALOG_PATH = DATA / "v1/notices.jsonl"


class CatalogEntry(InputRecord):
    id: str
    input: NoticeInput


class FileVersion(InputRecord):
    case_id: str
    version_id: str
    facts_from: str
    role: Literal["notice"]
    path: str
    format: Literal["text", "pdf"]
    complete_inventory: bool


class Manifest(InputRecord):
    cases: dict[str, tuple[str, ...]]
    files: tuple[FileVersion, ...]


@lru_cache(maxsize=1)
def catalog() -> dict[tuple[str, str], Packet]:
    manifest = Manifest.model_validate_json((DATA / "catalog.json").read_bytes())
    inputs = {}
    for line in CATALOG_PATH.read_text(encoding="utf-8").splitlines():
        entry = CatalogEntry.model_validate(json.loads(line))
        if entry.id in inputs:
            raise ValueError("Duplicate catalog version")
        inputs[entry.id] = entry.input
    result = {}
    for case, versions in manifest.cases.items():
        for version in versions:
            result[case, version] = from_notice(inputs.pop(version))
    if inputs:
        raise ValueError("Unassigned catalog versions")
    directory = (DATA / "manual").resolve()
    for file in manifest.files:
        path = (directory / file.path).resolve()
        key = file.case_id, file.version_id
        if not path.is_relative_to(directory) or key in result:
            raise ValueError("Invalid catalog file entry")
        result[key] = Packet(
            facts=result[file.case_id, file.facts_from].facts,
            complete_inventory=file.complete_inventory,
            artifacts=(extract(path.read_bytes(), file.role, file.format),),
        )
    return result


@lru_cache(maxsize=1)
def approved_packets() -> dict[str, Packet]:
    """Every committed synthetic packet, keyed by its canonical digest.

    Only these packets, or packets derived from them server-side, may be sent to a provider.
    """
    return {object_hash(packet.model_dump()): packet for packet in catalog().values()}


class CaseDisplay(InputRecord):
    name: str
    template: str
    decision: str
    split: Literal["development", "held_out", "demonstration"]


class Scenario(InputRecord):
    id: str
    title: str
    question: str
    case_id: str
    baseline: str
    candidate: str


class Display(InputRecord):
    """Reviewer-facing names. Served to the browser only; the audit never reads this file."""

    cases: dict[str, CaseDisplay]
    versions: dict[str, str]
    scenarios: tuple[Scenario, ...]


@lru_cache(maxsize=1)
def display() -> Display:
    result = Display.model_validate_json((DATA / "display.json").read_bytes())
    keys = set(catalog())
    if {c for c, _ in keys} != set(result.cases) or {v for _, v in keys} != set(result.versions):
        raise ValueError("Display labels must cover exactly the catalog")
    for s in result.scenarios:
        if {(s.case_id, s.baseline), (s.case_id, s.candidate)} - keys or s.baseline == s.candidate:
            raise ValueError(f"Scenario {s.id} must compare two catalog versions of one case")
    return result
