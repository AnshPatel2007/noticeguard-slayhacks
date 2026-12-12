from typing import Literal

from app.models.audit import AuditRun, Finding, Outcome
from app.models.synthetic_notice import InputRecord


class Difference(InputRecord):
    check: str
    defect: str | None = None
    status: Literal["introduced", "resolved", "persistent", "ambiguous", "unassessed"]
    baseline: tuple[Finding, ...]
    candidate: tuple[Finding, ...]
    baseline_status: str
    candidate_status: str


def compare(baseline: AuditRun, candidate: AuditRun) -> tuple[Difference, ...]:
    for field in (
        "case_hash",
        "engine",
        "configuration_hash",
        "contract_version",
        "registry_version",
        "provider",
    ):
        if getattr(baseline, field) != getattr(candidate, field):
            raise ValueError(f"Incompatible runs: {field}")
    before = {row.check: row for row in baseline.outcomes}
    after = {row.check: row for row in candidate.outcomes}
    if before.keys() != after.keys():
        raise ValueError("Incompatible check sets")
    results = []
    for check, old in before.items():
        results.extend(check_differences(old, after[check]))
    return tuple(results)


def check_differences(old: Outcome, new: Outcome):
    def difference(status, kind, left, right):
        return Difference(
            check=old.check,
            defect=kind,
            status=status,
            baseline=left,
            candidate=right,
            baseline_status=old.status,
            candidate_status=new.status,
        )

    if old.status != "assessed" or new.status != "assessed":
        yield difference("unassessed", None, old.findings, new.findings)
        return
    for kind in sorted({f.defect for f in (*old.findings, *new.findings)}):
        left = tuple(f for f in old.findings if f.defect == kind)
        right = tuple(f for f in new.findings if f.defect == kind)
        if not left:
            for f in right:
                yield difference("introduced", kind, (), (f,))
        elif not right:
            for f in left:
                yield difference("resolved", kind, (f,), ())
        elif len(left) == len(right) == 1:
            yield difference("persistent", kind, left, right)
        else:
            yield difference("ambiguous", kind, left, right)
