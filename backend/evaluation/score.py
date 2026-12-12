"""Run a frozen split through the keyword comparator or score a saved offline replay."""

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

from app.services.policies.contract import load_contract
from app.services.policies.registry import load_registry
from evaluation import keyword
from evaluation.corpus import DIRECTORY, digest, load_corpus, page_map
from evaluation.predictions import Replay, Span
from evaluation.references import Fact, Passage, Search


def citation_ok(finding, rule, regulations):
    refs = set(finding.clauses)
    if rule.kind == "case_consistency":
        return not refs
    return refs <= set(rule.references) and any(
        ref.partition(":")[0] in regulations for ref in refs
    )


def evidence_ok(finding, packet, pages):
    if finding.defect == "omission":
        return (
            packet.complete_inventory is True
            and None not in pages.values()
            and all(isinstance(item, Search) for item in finding.evidence)
            and {item.searched for item in finding.evidence} == pages.keys()
        )
    for ref in finding.evidence:
        if isinstance(ref, Span):
            text = pages.get(ref.page)
            if (
                text is None
                or not 0 <= ref.start < ref.end <= len(text)
                or text[ref.start : ref.end] != ref.quote
            ):
                return False
        elif not isinstance(ref, Fact) or getattr(packet.facts, ref.fact) is None:
            return False
    return bool(finding.evidence)


def matches(prediction, expected):
    if prediction.defect != expected.defect or not set(expected.clauses) <= set(prediction.clauses):
        return False
    anchors = {
        Passage(page=ref.page, quote=ref.quote) if isinstance(ref, Span) else ref
        for ref in prediction.evidence
    }
    return anchors == set(expected.evidence)


def match_count(candidates):
    """Maximum one-to-one matching, independent of prediction order."""
    assigned = {}

    def assign(index, seen):
        for label in candidates[index]:
            if label in seen:
                continue
            seen.add(label)
            if label not in assigned or assign(assigned[label], seen):
                assigned[label] = index
                return True
        return False

    for i in range(len(candidates)):
        assign(i, set())
    return len(assigned)


def score_check(outcome, labels, rule, packet, regulations):
    counts = Counter(predictions=len(outcome.findings), expected=len(labels))
    candidates = []
    pages = page_map(packet)
    for finding in outcome.findings:
        cites = citation_ok(finding, rule, regulations)
        evidence = evidence_ok(finding, packet, pages)
        if rule.kind == "legal_obligation":
            counts["policy_predictions"] += 1
            counts["valid_policy_citations"] += int(cites)
        counts["invalid_citations"] += int(not cites)
        counts["invalid_evidence"] += int(not evidence)
        counts["rejected"] += int(not (cites and evidence))
        candidates.append(
            [i for i, label in enumerate(labels) if matches(finding, label)]
            if cites and evidence
            else []
        )
    tp = match_count(candidates)
    counts.update(
        tp=tp,
        fp=len(candidates) - tp,
        fn=len(labels) - tp,
        duplicates=sum(bool(options) for options in candidates) - tp,
    )
    return counts


def ratio(numerator, denominator):
    return numerator / denominator if denominator else None


def metrics(counts):
    tp, fp, fn = (counts[key] for key in ("tp", "fp", "fn"))
    names = (
        "expected",
        "predictions",
        "tp",
        "fp",
        "fn",
        "duplicates",
        "invalid_citations",
        "invalid_evidence",
        "rejected",
        "applicable",
        "assessed",
        "abstained",
        "not_run",
        "review_required",
        "assessed_despite_uncertainty",
        "disputed",
        "boundary_assessed",
        "policy_predictions",
        "valid_policy_citations",
    )
    return {
        **{key: counts[key] for key in names},
        "precision": ratio(tp, tp + fp),
        "recall": ratio(tp, tp + fn),
        "f1": ratio(2 * tp, 2 * tp + fp + fn),
        "coverage": ratio(counts["assessed"], counts["applicable"]),
        "policy_citation_integrity": ratio(
            counts["valid_policy_citations"], counts["policy_predictions"]
        ),
    }


def score(replay):
    inputs, annotations, families = load_corpus()
    contract = load_contract()
    rules = {r.id: r for r in contract.requirements if r.status == "active"}
    regs = {s.id for s in load_registry().sources if s.authority_type == "regulation"}
    expected_ids = {r.id for r in annotations.values() if families[r.family].split == replay.split}
    if (
        replay.freeze_sha256 != digest(DIRECTORY / "freeze.json")
        or replay.outcomes.keys() != expected_ids
    ):
        raise ValueError("Replay must cover the exact frozen split")
    totals = {key: Counter() for key in rules}
    clean_count = clean_fp = 0
    for key, outcomes in replay.outcomes.items():
        if outcomes.keys() != rules.keys():
            raise ValueError(f"{key}: report every active check, including checks not run")
        row = annotations[key]
        clean = row.scope == "in_scope" and not (row.expected or row.uncertain or row.disputed)
        clean_count += int(clean)
        for name, outcome in outcomes.items():
            counts = totals[name]
            method = {"semantic_only": "semantic", "deterministic": "deterministic"}.get(
                replay.mode
            )
            if method and method not in rules[name].methods and outcome.status != "not_run":
                raise ValueError(f"{name}: method outside contract coverage")
            if name in row.disputed:
                counts["disputed"] += 1
                continue
            labels = [label for label in row.expected if label.check == name]
            result = score_check(outcome, labels, rules[name], inputs[key], regs)
            counts.update(result)
            if clean:
                clean_fp += result["fp"]
            if row.scope != "in_scope":
                counts["boundary_assessed"] += int(outcome.status == "assessed")
                continue
            counts["applicable"] += 1
            counts[outcome.status] += 1
            if name in row.uncertain:
                counts["review_required"] += 1
                counts["assessed_despite_uncertainty"] += int(outcome.status == "assessed")
                counts["assessed"] -= int(outcome.status == "assessed")
    semantic = [name for name, r in rules.items() if "semantic" in r.methods]
    if replay.mode == "mock":
        return {
            "result_type": "integration_only",
            "versions": len(expected_ids),
            "provenance": replay.model_dump(exclude={"outcomes"}),
            "rejected_findings": sum(v["rejected"] for v in totals.values()),
        }
    return {
        "protocol": "1.0.0",
        "contract": contract.version,
        "registry": contract.registry_version,
        "provenance": replay.model_dump(exclude={"outcomes"}),
        "replay_sha256": hashlib.sha256(
            json.dumps(replay.model_dump(mode="json"), sort_keys=True).encode()
        ).hexdigest(),
        "versions": len(expected_ids),
        "families": sorted({annotations[k].family for k in expected_ids}),
        "all_checks": metrics(sum(totals.values(), Counter())),
        "semantic_capable_checks": metrics(sum((totals[k] for k in semantic), Counter())),
        "semantic_check_ids": semantic,
        "by_check": {k: metrics(v) for k, v in totals.items()},
        "clean_notices": clean_count,
        "false_positives_on_clean": clean_fp,
        "fp_per_clean_notice": ratio(clean_fp, clean_count),
        "deferred": [r.id for r in contract.requirements if r.status == "deferred"],
    }


def keyword_replay(split):
    inputs, annotations, families = load_corpus()
    rules = tuple(r for r in load_contract().requirements if r.status == "active")
    return Replay(
        mode="keyword",
        engine="keyword-v1/" + digest(Path(keyword.__file__)),
        freeze_sha256=digest(DIRECTORY / "freeze.json"),
        split=split,
        outcomes={
            key: keyword.predict(inputs[key], rules)
            for key, row in annotations.items()
            if families[row.family].split == split
        },
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--keyword", choices=("development", "held_out"))
    source.add_argument("--replay", type=Path)
    args = parser.parse_args()
    replay = (
        Replay.model_validate_json(args.replay.read_bytes())
        if args.replay
        else keyword_replay(args.keyword)
    )
    print(json.dumps(score(replay), indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
