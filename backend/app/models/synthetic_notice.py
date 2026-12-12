"""Allowlisted inputs shared by offline experiments and future notice checks."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool

from app.services.policies.contract import ScopeFacts


class InputRecord(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class CaseFacts(InputRecord):
    scope: ScopeFacts
    intended_action: Literal["deny", "approve"]
    decision_basis: Annotated[str, Field(min_length=1)]
    budget_based: StrictBool | None


class Artifact(InputRecord):
    role: Literal["notice", "rights", "budget"]
    # One-based page order. None represents an unreadable page.
    pages: Annotated[tuple[str | None, ...], Field(min_length=1)]


class NoticeInput(InputRecord):
    facts: CaseFacts
    complete_inventory: StrictBool | None
    artifacts: Annotated[tuple[Artifact, ...], Field(min_length=1)]
