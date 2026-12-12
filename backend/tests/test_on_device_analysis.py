"""Offline analysis of /nano-check exports, and the reach of the on-device configurations."""

import hashlib
import json
from pathlib import Path

from app.api.review import catalog, packet
from app.services.review import ondevice, pipeline, semantic
from evaluation.on_device import analyse

EVALS = Path(__file__).resolve().parents[2] / "evals/on-device"


def test_the_first_real_nano_run_is_reproduced_from_its_preserved_export():
    export = json.loads((EVALS / "nano-check-1-F1-2026-12-11.json").read_text(encoding="utf-8"))
    report = analyse(export)
    # Rules found 3 of the 7 labeled defects; Nano added none, and its accepted "clear" on a notice
    # with no reason hid one. Recorded Gemini Flash-Lite reaches all 7 on the same notices.
    assert report["outcomes"] == {"correct": 42, "to_person": 10, "missed": 1, "found": 3}
    assert report["gemini_outcomes_same_cells"] == {"correct": 48, "found": 7, "to_person": 1}
    missed = [c for c in report["cells"] if c["outcome"] == "missed"]
    assert [(c["key"], c["check"], c["ai"]) for c in missed] == [("F1-v2", "P02", "used")]


def sentence(key: str, fragment: str) -> int:
    family, version = key.split("-")
    text = semantic.prepare(pipeline.audit(packet(family, version)))[0]
    return next(n for n, s in enumerate(text.sentences, 1) if fragment in s.text)


def answer(sentences, choice):
    return json.dumps({"sentences": sentences, "answer": choice})


def test_an_ideal_model_is_not_blocked_by_the_verifier_under_configuration_3():
    """The verifier must not discard correct answers (it once did; see docs/DECISIONS.md)."""
    reason = "did not provide the verification of earned income"
    rows = []
    for v in range(1, 9):
        key = f"F1-v{v}"
        family, version = key.split("-")
        asked = [q.check for q in ondevice.plan(pipeline.audit(packet(family, version)))]
        assert asked == ["QA01"], key  # the only question the browser asks
        if v == 2:
            raw = answer([], "no_reason")
        elif v == 4:
            raw = answer([sentence(key, "gross monthly income is over the limit")], "different")
        elif v == 8:
            raw = answer([sentence(key, "For that reason")], "same")
        else:
            raw = answer([sentence(key, reason)], "same")
        rows.append({"key": key, "raw": {"QA01": raw}, "ms": 1, "error": None})
    report = analyse({"tool": "noticeguard nano-check 3", "model": "ideal (test)", "rows": rows})
    # Rules find 3 of the 7 F1 defects; the case-record question adds the swapped reason.
    assert report["outcomes"]["found"] == 4
    assert not {"missed", "false_problem", "settled_on_uncertain"} & set(report["outcomes"])


def export(name):
    return json.loads((EVALS / name).read_text(encoding="utf-8"))


def test_run_2_is_preserved_with_its_as_run_analysis():
    run = export("nano-check-2-dev-2026-12-11.json")
    report = export("nano-check-2-dev-2026-12-11.report.json")
    # Generated with the configuration that produced the answers, before configuration 3.
    assert report["verified_with"] == report["configuration"] == run["configuration"]
    assert report["outcomes"] == {
        "correct": 170,
        "to_person": 62,
        "false_problem": 18,  # all "conflict" answers pairing a decision with its reason
        "found": 19,
        "settled_on_uncertain": 4,
        "missed": 7,  # 3 vague reasons and 2 removed phones settled as met; 2 mis-cited
    }


def test_configuration_3_asks_the_same_question_run_2_answered():
    """Post-hoc re-scoring of run 2 under configuration 3 is valid only if the case-record question,
    its input and the system prompt are byte-identical to what Nano was asked."""
    parts = [ondevice.SYSTEM]
    for family, versions in catalog().items():
        for v in versions["versions"]:
            (q,) = ondevice.plan(pipeline.audit(packet(family, v["id"])))
            parts.append(q.prompt + json.dumps(q.response_schema, sort_keys=True))
    digest = hashlib.sha256("\x00".join(parts).encode()).hexdigest()
    assert digest == "75aee241ceeb7f60196f00bf7a61504d3228a177f51c448832025a1070b6a233"


def test_run_2_answers_under_configuration_3_post_hoc():
    """Development data, and configuration 3 was chosen after seeing it: not a measurement."""
    report = analyse(export("nano-check-2-dev-2026-12-11.json"))
    assert report["outcomes"] == {"to_person": 127, "correct": 132, "found": 21}
    found_by_ai = [
        c["key"] for c in report["cells"] if c["outcome"] == "found" and c["ai"] == "used"
    ]
    assert found_by_ai == ["F1-v4", "F2-v4", "F3-v3", "F4-v4", "F5-v4"]


MEASURED = "376935e79072d5e7a5fb32177dd4bc332396f13c63bf7a4b4d8e5747609c3c72"
# Since the sealed measurement, only rules.py changed: which sentence is cited when a hearing or
# conference right is met (2026-12-12). No verification decision depends on it; the next test
# reproduces the sealed analysis cell for cell under the shipped code.
SHIPPED = "30e187230cebe33660b3b5408eeeb5594e8608e55e6caa36b4d581727977d1dc"


def test_the_shipped_on_device_configuration_is_known():
    """Frozen before any on-device model saw a sealed notice, then measured once (2026-12-12).
    Any further change to the on-device code, the verifier, the rules or the text reader must be
    recorded here and shown not to change the measured behaviour (docs/DECISIONS.md)."""
    assert ondevice.configuration() == SHIPPED


def test_the_pre_registered_sealed_run_is_preserved_and_meets_its_criterion():
    run = export("nano-check-3-sealed-2026-12-12.json")
    report = export("nano-check-3-sealed-2026-12-12.report.json")
    assert report["verified_with"] == report["configuration"] == run["configuration"] == MEASURED
    assert report["tiers"] == ["sealed"] and report["notices"] == 40
    now = analyse(run)  # reproducible from the raw export under the shipped code, cell for cell
    assert {**now, "verified_with": MEASURED} == report
    qa01 = [c for c in report["cells"] if c["check"] == "QA01"]
    mismatches = [c for c in qa01 if c["label"] == "case_mismatch"]
    # Decision rule: at least half found, and no case-mismatch finding on a clean QA01 cell.
    assert len(mismatches) == 5 and all(c["outcome"] == "found" for c in mismatches)
    assert not [c for c in qa01 if c["label"] == "clean" and c["outcome"] != "to_person"]
    assert report["outcomes"] == {"to_person": 121, "correct": 139, "found": 20}
