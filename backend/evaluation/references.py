from typing import Annotated, Literal

from pydantic import Field

from app.models.synthetic_notice import InputRecord

Page = tuple[Annotated[int, Field(strict=True, gt=0)], Annotated[int, Field(strict=True, gt=0)]]


class Passage(InputRecord):
    page: Page
    quote: Annotated[str, Field(min_length=1)]


class Fact(InputRecord):
    fact: Literal["decision_basis", "intended_action", "budget_based"]


class Search(InputRecord):
    searched: Page
