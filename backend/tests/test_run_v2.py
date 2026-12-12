"""The evaluation runner verifies the intended count and stops on any boundary refusal."""

import json
from types import SimpleNamespace

import pytest

from app.services.audit import gemini
from evaluation import run_v2
from evaluation.score_v2 import score


@pytest.fixture
def transport(monkeypatch, tmp_path):
    monkeypatch.setattr(gemini, "DATABASE", tmp_path / "ledger.sqlite")
    monkeypatch.setattr(gemini, "recorded", lambda *_: None)
    monkeypatch.setattr(run_v2, "recorded", lambda *_: None)
    monkeypatch.setattr(gemini, "live_enabled", lambda *_: True)
    monkeypatch.setattr(gemini, "live_settings", lambda: {"GEMINI_API_KEY": "test-only"})
    monkeypatch.setattr(gemini, "MIN_INTERVAL_S", 0.0)
    calls = []

    class Client:
        fail = False
        text = '{"rows": []}'

        def __init__(self, **_):
            pass

        def __enter__(self):
            return SimpleNamespace(models=SimpleNamespace(generate_content=self.generate))

        def __exit__(self, *_):
            pass

        def generate(self, **kw):
            calls.append(kw["contents"])
            if Client.fail:
                raise TimeoutError("transport")
            return SimpleNamespace(text=Client.text, model_version="t", usage_metadata=None)

    monkeypatch.setattr(gemini.genai, "Client", Client)
    return calls, Client


def test_only_named_families_are_sent(transport):
    calls, _ = transport
    gemini.open_batch(8, "test")
    run_v2.run("development", "combined", "live", families=["F1"], max_requests=8)
    assert len(calls) == 8 and all("Marlowe Ridge" in c for c in calls)


def test_count_mismatch_refuses_before_sending(transport):
    calls, _ = transport
    gemini.open_batch(20, "test")
    with pytest.raises(SystemExit, match="Refusing"):
        run_v2.run("development", "combined", "live", families=["F1"], max_requests=3)
    gemini.close_batch()
    gemini.open_batch(3, "test")
    with pytest.raises(SystemExit, match="Refusing"):
        run_v2.run("development", "combined", "live", families=["F1"], max_requests=8)
    assert calls == []


def test_failure_stops_the_run(transport):
    calls, client = transport
    client.fail = True
    gemini.open_batch(16, "test")
    with pytest.raises(SystemExit, match="failed"):
        run_v2.run("development", "combined", "live", families=["F1", "F2"], max_requests=16)
    assert len(calls) == 1 and gemini.batch_status()["status"] == "halted"


def test_baseline_arm_scores_live_replies(transport):
    """The baseline's reply-to-outcome path runs end to end, including omissions.

    Before this test, a reply reporting any omission crashed the run after transmission:
    page-search evidence used a Search class the replay Finding does not accept.
    """
    calls, client = transport
    client.text = json.dumps(
        {
            "defects": [
                {"check": "P06", "type": "omission", "quotes": []},
                {"check": "P02", "type": "vague_basis", "quotes": ["not quoted from the notice"]},
            ],
            "uncertain": [{"check": "QA01"}],
        }
    )
    gemini.open_batch(8, "test")
    replay, receipts = run_v2.run("development", "baseline", "live", ["F1"], max_requests=8)
    assert len(calls) == 8
    sent = {k: r for k, r in receipts.items() if k.startswith("F1-")}
    assert len(sent) == 8 and {r["status"] for r in sent.values()} == {"validated"}
    outcome = replay.outcomes[next(iter(sent))]
    (omission,) = outcome["P06"].findings
    assert outcome["P06"].status == "assessed" and omission.evidence
    assert all(hasattr(e, "searched") for e in omission.evidence)
    assert outcome["P02"].findings[0].defect == "vague_basis"
    assert outcome["QA01"].status == "abstained"
    assert score(replay)["all_checks"]
