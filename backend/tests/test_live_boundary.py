"""Spending safeguards live at the transmission boundary, independent of any caller."""

import threading
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.services.audit import gemini
from app.services.documents.packet import from_notice, object_hash
from app.services.review import pipeline, semantic
from app.services.review.providers import SEMANTIC_V2
from evaluation.corpus_v2 import load_corpus_v2

PACKETS = {
    object_hash(from_notice(n).model_dump()): from_notice(n)
    for k, n in load_corpus_v2("development")[0].items()
    if k.startswith("F1-")
}


@pytest.fixture
def boundary(monkeypatch, tmp_path):
    monkeypatch.setattr(gemini, "DATABASE", tmp_path / "ledger.sqlite")
    monkeypatch.setattr(gemini, "recorded", lambda *_: None)
    monkeypatch.setattr(gemini, "live_enabled", lambda *_: True)
    monkeypatch.setattr(gemini, "live_settings", lambda: {"GEMINI_API_KEY": "test-only"})
    sleeps = []
    monkeypatch.setattr(gemini.time, "sleep", lambda s: sleeps.append(s))
    monkeypatch.setattr(gemini, "MIN_INTERVAL_S", 0.0)
    state = SimpleNamespace(calls=0, fail=False, sleeps=sleeps)

    class Client:
        def __init__(self, **kw):
            assert kw["http_options"].retry_options.attempts == 1

        def __enter__(self):
            return SimpleNamespace(models=SimpleNamespace(generate_content=self.generate))

        def __exit__(self, *_):
            pass

        def generate(self, **_):
            state.calls += 1
            if state.fail:
                error = ConnectionError("private diagnostic text")
                error.code, error.status = 503, "UNAVAILABLE"
                raise error
            return SimpleNamespace(text='{"rows": []}', model_version="t", usage_metadata=None)

    monkeypatch.setattr(gemini.genai, "Client", Client)
    return state


def send(n=0):
    provider = gemini.GeminiProvider(SEMANTIC_V2, approved=lambda: PACKETS)
    packet_hash = list(PACKETS)[n]
    payload = semantic.prepare(pipeline.audit(PACKETS[packet_hash]))[1]
    return provider.generate(packet_hash, payload)


def test_no_open_batch_means_no_request(boundary):
    receipt = send()
    assert receipt.status == "unavailable" and "No live batch" in receipt.note
    assert boundary.calls == 0


def test_batch_allowance_is_enforced(boundary):
    gemini.open_batch(2, "test")
    assert [send(i).status for i in range(3)] == ["invalid", "invalid", "unavailable"]
    assert boundary.calls == 2
    assert gemini.batch_status()["sent"] == 2


def test_failure_halts_the_batch(boundary):
    gemini.open_batch(5, "test")
    boundary.fail = True
    failed = send(0)
    assert failed.status == "failed"
    assert failed.note == "ConnectionError 503 UNAVAILABLE"  # structured fields, never the text
    boundary.fail = False
    assert send(1).status == "unavailable"
    assert boundary.calls == 1 and gemini.batch_status()["status"] == "halted"


def test_cap_counts_legacy_attempts(boundary):
    with gemini.connect() as db:
        db.executemany(
            "INSERT INTO attempts VALUES (?,?,?)",
            [(str(i), "old", "{}") for i in range(gemini.LIMIT - 1)],
        )
    with pytest.raises(ValueError, match="exceed the cap"):
        gemini.open_batch(2, "test")
    gemini.open_batch(1, "test")
    assert send(0).status == "invalid" and send(1).status == "unavailable"
    assert boundary.calls == 1


def test_pacing_waits_out_the_interval(boundary, monkeypatch):
    monkeypatch.setattr(gemini, "MIN_INTERVAL_S", 10.0)
    clock = [1000.0]
    real = gemini.datetime

    class Clock:
        @staticmethod
        def now(tz=None):
            return real.fromtimestamp(clock[0], tz)

        fromisoformat = staticmethod(real.fromisoformat)

    monkeypatch.setattr(gemini, "datetime", Clock)
    monkeypatch.setattr(
        gemini.time,
        "sleep",
        lambda s: (boundary.sleeps.append(s), clock.__setitem__(0, clock[0] + s)),
    )
    gemini.open_batch(2, "test")
    send(0)
    clock[0] += 3
    send(1)
    assert boundary.calls == 2 and boundary.sleeps and abs(boundary.sleeps[0] - 7.0) < 0.01


def test_concurrent_callers_cannot_exceed_the_allowance(boundary):
    gemini.open_batch(1, "test")
    threads = [threading.Thread(target=send, args=(i,)) for i in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert boundary.calls == 1 and gemini.batch_status()["sent"] == 1


def test_only_the_boundary_constructs_a_client():
    backend = Path(__file__).resolve().parents[1]
    owners = [
        p.relative_to(backend).as_posix()
        for p in [
            *(backend / "app").rglob("*.py"),
            *(backend / "evaluation").rglob("*.py"),
            *(backend / "scripts").rglob("*.py"),
        ]
        if "genai.Client" in p.read_text(encoding="utf-8")
    ]
    assert owners == ["app/services/audit/gemini.py"]
    source = (backend / "app/services/audit/gemini.py").read_text(encoding="utf-8")
    assert source.count("genai.Client(") == 1 and source.count("generate_content(") == 1


def test_released_failure_is_retried_once_and_still_counts(boundary):
    gemini.open_batch(5, "test")
    boundary.fail = True
    assert send(0).status == "failed"
    gemini.close_batch()
    boundary.fail = False
    with gemini.connect() as db:
        before = gemini.used(db)
    # A recorded failure is replayed, never re-sent on its own.
    gemini.open_batch(1, "test")
    assert send(0).status == "failed" and boundary.calls == 1
    with pytest.raises(ValueError, match="open batch"):
        gemini.release_failed()
    gemini.close_batch()
    assert gemini.release_failed(identity="another-configuration") == []
    assert len(gemini.release_failed(identity=SEMANTIC_V2.identity())) == 1
    with gemini.connect() as db:
        assert gemini.used(db) == before  # the failed attempt still counts toward the cap
    # The retry needs a batch allowance like any other request.
    assert send(0).status == "unavailable" and boundary.calls == 1
    gemini.open_batch(1, "test")
    assert send(0).status == "invalid" and boundary.calls == 2
    gemini.close_batch()
    with gemini.connect() as db:
        assert gemini.used(db) == before + 1
    # Only transport failures are released; a received reply never is.
    assert gemini.release_failed() == []
