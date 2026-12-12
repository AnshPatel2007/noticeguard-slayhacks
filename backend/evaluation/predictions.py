"""Offline replay format. Producers receive NoticeInput and return per-check outcomes."""

from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from app.models.synthetic_notice import InputRecord
from evaluation.references import Fact, Passage, Search


class Span(Passage):
    start: int
    end: int


class Finding(InputRecord):
    defect: Annotated[str, Field(min_length=1)]
    clauses: tuple[str, ...] = ()
    evidence: tuple[Span | Fact | Search, ...] = ()


class Outcome(InputRecord):
    status: Literal["assessed", "abstained", "not_run"]
    findings: tuple[Finding, ...] = ()

    @model_validator(mode="after")
    def checked_status(self) -> Self:
        if self.findings and self.status != "assessed":
            raise ValueError("Only assessed outcomes can have findings")
        return self


class Replay(InputRecord):
    mode: Literal["keyword", "deterministic", "semantic_only", "combined", "mock"]
    engine: Annotated[str, Field(min_length=1)]
    freeze_sha256: str
    split: Literal["development", "held_out"]
    # Identify the same saved genuine inference outputs for semantic-only and combined scoring.
    semantic_replay_sha256: Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")] | None = None
    model: str | None = None
    prompt_version: str | None = None
    settings: dict[str, str | int | float | bool] = Field(default_factory=dict)
    outcomes: dict[str, dict[str, Outcome]]

    @model_validator(mode="after")
    def semantic_provenance(self) -> Self:
        if self.mode in ("semantic_only", "combined") and not (
            self.model and self.prompt_version and self.semantic_replay_sha256
        ):
            raise ValueError("Semantic replay needs model, prompt and inference artifact digest")
        return self
