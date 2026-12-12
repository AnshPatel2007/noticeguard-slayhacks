import json

import pytest
from pydantic import ValidationError

from app.services.policies.registry import REGISTRY_PATH, load_registry


def test_bundled_registry_resolves_handoff_keys(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    registry = load_registry()
    assert registry.version == "1.0.0"
    assert {source.id for source in registry.sources} == {"FED", "NY", "OTDA", "FORM"}
    for source_id, role, pinpoint in [
        ("FED", "regulation", "273.10(g)(1)(ii)"),
        ("NY", "regulation", "358-2.2(a)(1)"),
        ("OTDA", "agency_guidance", "8.F.1"),
        ("FORM", "form_specimen", "attachment 3"),
    ]:
        source = registry.resolve(source_id)
        assert source.authority_type == role
        assert pinpoint in source.pinpoint
    with pytest.raises(KeyError, match="UNKNOWN"):
        registry.resolve("UNKNOWN")


@pytest.fixture
def pack():
    return json.loads(REGISTRY_PATH.read_bytes())


def load_modified(tmp_path, pack):
    path = tmp_path / "sources.json"
    path.write_text(json.dumps(pack), encoding="utf-8")
    return load_registry(path)


def test_duplicate_ids_rejected(tmp_path, pack):
    pack["sources"].append(pack["sources"][0])
    with pytest.raises(ValidationError, match="Duplicate source ID: FED"):
        load_modified(tmp_path, pack)


@pytest.mark.parametrize(
    "field",
    [
        "id",
        "title",
        "authority",
        "authority_type",
        "jurisdiction",
        "url",
        "pinpoint",
        "retrieved_on",
        "provenance",
    ],
)
def test_incomplete_record_rejected(tmp_path, pack, field):
    del pack["sources"][0][field]
    with pytest.raises(ValidationError, match=field):
        load_modified(tmp_path, pack)


@pytest.mark.parametrize(
    ("field", "value"),
    [("title", "   "), ("url", "../source"), ("retrieved_on", "undated")],
)
def test_invalid_metadata_rejected(tmp_path, pack, field, value):
    pack["sources"][0][field] = value
    with pytest.raises(ValidationError, match=field):
        load_modified(tmp_path, pack)


def test_missing_version_rejected(tmp_path, pack):
    del pack["version"]
    with pytest.raises(ValidationError, match="version"):
        load_modified(tmp_path, pack)
