"""Offline citation metadata for the dated NY SNAP policy pack."""

from datetime import date
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator

REGISTRY_PATH = Path(__file__).resolve().parents[4] / "policies/ny-snap/v1/sources.json"
ACTIVE_REGISTRY_PATH = REGISTRY_PATH.parents[1] / "v2/sources.json"


class Citation(BaseModel):
    model_config = ConfigDict(
        frozen=True, extra="forbid", str_strip_whitespace=True, str_min_length=1
    )

    url: HttpUrl
    pinpoint: str


class PolicySource(Citation):
    id: Annotated[str, Field(pattern=r"^[A-Z][A-Z0-9_]*$")]
    title: str
    authority: str
    authority_type: Literal["regulation", "agency_guidance", "form_specimen"]
    jurisdiction: str
    retrieved_on: date
    edition: str | None = None
    provenance: str
    supporting_citations: tuple[Citation, ...] = ()


class SourceRegistry(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    version: Annotated[str, Field(pattern=r"^[0-9]+\.[0-9]+\.[0-9]+$")]
    sources: Annotated[tuple[PolicySource, ...], Field(min_length=1)]

    @model_validator(mode="after")
    def unique_source_ids(self) -> Self:
        seen = set()
        for source in self.sources:
            if source.id in seen:
                raise ValueError(f"Duplicate source ID: {source.id}")
            seen.add(source.id)
        return self

    def resolve(self, source_id: str) -> PolicySource:
        for source in self.sources:
            if source.id == source_id:
                return source
        raise KeyError(source_id)


def load_registry(path: Path = REGISTRY_PATH) -> SourceRegistry:
    return SourceRegistry.model_validate_json(path.read_bytes())
