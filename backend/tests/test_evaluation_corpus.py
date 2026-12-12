import pytest
from pydantic import ValidationError

from app.models.synthetic_notice import NoticeInput
from evaluation.corpus import check_split, load_corpus


def test_frozen_corpus_and_family_separation():
    inputs, rows, families = load_corpus()
    assert len(inputs) == len(rows) == 33
    assert {family.split for family in families.values()} == {"development", "held_out"}
    for field in ("case", "template"):
        bad = families.copy()
        bad["C"] = bad["C"].model_copy(update={field: getattr(bad["A"], field)})
        altered = [
            row.model_copy(update={field: getattr(bad["A"], field)}) if row.family == "C" else row
            for row in rows.values()
        ]
        with pytest.raises(ValueError, match="Split leakage"):
            check_split(altered, bad, inputs)
    copied = inputs | {"N527": inputs["N187"]}
    with pytest.raises(ValueError, match="Split leakage"):
        check_split(rows.values(), families, copied)


@pytest.mark.parametrize(
    ("location", "field"),
    [
        ("root", "expected"),
        ("facts", "mutation"),
        ("scope", "split"),
        ("artifact", "family"),
        ("root", "id"),
    ],
)
def test_runtime_schema_rejects_evaluator_metadata(location, field):
    inputs, _, _ = load_corpus()
    value = next(iter(inputs.values())).model_dump(mode="json")
    target = {
        "root": value,
        "facts": value["facts"],
        "scope": value["facts"]["scope"],
        "artifact": value["artifacts"][0],
    }[location]
    target[field] = "private evaluator metadata"
    with pytest.raises(ValidationError, match="Extra inputs"):
        NoticeInput.model_validate(value)
