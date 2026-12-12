"""Score corpus v2 predictions (protocol 2.0.0).

Matching (per version and check, one-to-one): the defect type must equal the label's. An
omission needs no passage. Any other defect matches when its cited spans overlap the label's
quoted passage(s) on the same page; a contradiction must overlap both passages. The second
labeler's quotes are accepted as alternative evidence. Every cited span must be the exact
text at its offsets, otherwise the finding is invalid evidence and a false positive.

Cells the labelers disputed are excluded. A finding on a cell the oracle marks uncertain is
reported as assessed despite uncertainty, not as a false positive.
"""

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

from app.models.synthetic_notice import InputRecord
from evaluation.corpus import page_map
from evaluation.corpus_v2 import CHECKS, ROOT, Label, Tier, digest, load_corpus_v2
from evaluation.predictions import Outcome, Span
from evaluation.references import Passage

PROTOCOL = "2.0.0"


class ReplayV2(InputRecord):
    system: str
    tier: Tier
    freeze_sha256: str
    model: str | None = None
    configuration: str | None = None
    notes: str | None = None
    outcomes: dict[str, dict[str, Outcome]]


def overlaps(span: Span, passage: Passage, pages) -> bool:
    if span.page != passage.page:
        return False
    start = (pages[passage.page] or "").find(passage.quote)
    return start >= 0 and span.start < start + len(passage.quote) and start < span.end


def matches(finding, label: Label, pages) -> bool:
    if finding.defect != label.defect:
        return False
    if label.defect == "omission":
        return True
    spans = [e for e in finding.evidence if isinstance(e, Span)]
    for anchors in (label.evidence, label.alternatives):
        passages = [a for a in anchors if isinstance(a, Passage)]
        if passages and all(any(overlaps(s, p, pages) for s in spans) for p in passages):
            return True
    return False


def valid(finding, pages) -> bool:
    for e in finding.evidence:
        if isinstance(e, Span):
            text = pages.get(e.page)
            if text is None or not 0 <= e.start < e.end <= len(text):
                return False
            if text[e.start : e.end] != e.quote:
                return False
    return True


def match_count(candidates):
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


def ratio(a, b):
    return round(a / b, 3) if b else None


def metrics(c: Counter):
    tp, fp, fn = c["tp"], c["fp"], c["fn"]
    return {
        **{k: c[k] for k in ("expected", "predictions", "tp", "fp", "fn", "invalid_evidence")},
        **{k: c[k] for k in ("applicable", "assessed", "abstained", "not_run")},
        "review_required": c["review_required"],
        "assessed_despite_uncertainty": c["assessed_despite_uncertainty"],
        "findings_on_uncertain": c["findings_on_uncertain"],
        "precision": ratio(tp, tp + fp),
        "recall": ratio(tp, tp + fn),
        "f1": ratio(2 * tp, 2 * tp + fp + fn),
        "coverage": ratio(c["assessed"], c["applicable"]),
    }


def score(replay: ReplayV2) -> dict:
    freeze = digest(ROOT / "freeze.json")
    inputs, annotations, families = load_corpus_v2(replay.tier)
    if replay.freeze_sha256 != freeze or replay.outcomes.keys() != inputs.keys():
        raise ValueError("Replay must cover the exact frozen tier")
    by_check = {c: Counter() for c in CHECKS}
    by_defect = Counter()
    found_defect = Counter()
    clean = clean_fp = 0
    for key, outcomes in replay.outcomes.items():
        if set(outcomes) != set(CHECKS):
            raise ValueError(f"{key}: report every scored check")
        row = annotations[key]
        pages = page_map(inputs[key])
        is_clean = not row.expected and not row.uncertain and not row.disputed
        clean += is_clean
        for check in CHECKS:
            c = by_check[check]
            outcome = outcomes[check]
            if check in row.disputed:
                c["disputed"] += 1
                continue
            labels = [lab for lab in row.expected if lab.check == check]
            c["applicable"] += 1
            c[outcome.status] += 1
            c["expected"] += len(labels)
            c["predictions"] += len(outcome.findings)
            for lab in labels:
                by_defect[(check, lab.defect)] += 1
            if check in row.uncertain:
                c["review_required"] += 1
                if outcome.status == "assessed":
                    c["assessed_despite_uncertainty"] += 1
                    c["assessed"] -= 1
                c["findings_on_uncertain"] += len(outcome.findings)
                continue
            candidates = []
            for finding in outcome.findings:
                ok = valid(finding, pages)
                c["invalid_evidence"] += not ok
                candidates.append(
                    [i for i, lab in enumerate(labels) if ok and matches(finding, lab, pages)]
                )
            tp = match_count(candidates)
            c["tp"] += tp
            c["fp"] += len(candidates) - tp
            c["fn"] += len(labels) - tp
            if is_clean:
                clean_fp += len(candidates) - tp
            for i, lab in enumerate(labels):
                if any(i in cand for cand in candidates):
                    found_defect[(check, lab.defect)] += 1
    total = sum(by_check.values(), Counter())
    return {
        "protocol": PROTOCOL,
        "system": replay.system,
        "tier": replay.tier,
        "model": replay.model,
        "configuration": replay.configuration,
        "corpus_freeze_sha256": freeze,
        "replay_sha256": hashlib.sha256(
            json.dumps(replay.model_dump(mode="json"), sort_keys=True).encode()
        ).hexdigest(),
        "versions": len(inputs),
        "families": sorted(families),
        "all_checks": metrics(total),
        "by_check": {k: metrics(v) for k, v in by_check.items()},
        "recall_by_defect": {
            f"{c}:{d}": f"{found_defect[(c, d)]}/{n}" for (c, d), n in sorted(by_defect.items())
        },
        "clean_versions": clean,
        "false_positives_on_clean": clean_fp,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("replay", type=Path)
    args = parser.parse_args()
    replay = ReplayV2.model_validate_json(args.replay.read_bytes())
    print(json.dumps(score(replay), indent=2))


if __name__ == "__main__":
    main()
