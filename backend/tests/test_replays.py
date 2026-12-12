from app.api.audits import Selection, run_audit
from app.services.audit import engine, gemini, semantic
from app.services.audit.engine import audit
from app.services.audit.semantic import prepare, request_digest, request_identity
from app.services.catalog import approved_packets
from app.services.replays import load_store


def test_store_matches_current_request_pipelines():
    """Payload drift would silently orphan recordings, so it must fail loudly here."""
    from app.services.documents.packet import from_notice, object_hash
    from app.services.review import pipeline as review_pipeline
    from app.services.review import semantic as v2
    from evaluation.corpus_v2 import load_corpus_v2

    v2_packets = {
        object_hash(from_notice(n).model_dump()): from_notice(n)
        for n in load_corpus_v2("development")[0].values()
    }
    store = load_store()
    counts = {"v1": 0, "v2": 0}
    for digest, records in store.items():
        for record in records:
            assert record.receipt["provider"] == "gemini" and record.receipt["reply"]
            if record.identity == request_identity():
                prepared = prepare(audit(approved_packets()[record.packet]))
                assert prepared and request_digest(prepared[1]) == digest
                counts["v1"] += 1
            else:
                assert record.identity == v2.request_identity()
                prepared = v2.prepare(review_pipeline.audit(v2_packets[record.packet]))
                assert prepared and v2.request_digest(prepared[1]) == digest
                counts["v2"] += 1
    # v2: all 40 development versions (F5-v6 and F5-v8 recovered on 2026-12-11).
    assert counts == {"v1": 21, "v2": 40}


def test_playback_survives_unrelated_code_changes(monkeypatch, tmp_path):
    monkeypatch.setattr(gemini, "DATABASE", tmp_path / "absent.sqlite")
    monkeypatch.setattr(engine, "configuration_hash", lambda: "edited-engine")
    monkeypatch.setattr(semantic, "fingerprint", lambda: "edited-semantic")
    result = run_audit(Selection(case_id="C52", version_id="N525"), saved_semantic=True)
    assert result.semantic.status == "validated"
    qa02 = next(r for r in result.run.outcomes if r.check == "QA02")
    assert qa02.findings[0].defect == "contradiction"
    assert not gemini.DATABASE.exists()


def test_unrecorded_request_is_reported_unavailable(monkeypatch, tmp_path):
    monkeypatch.setattr(gemini, "DATABASE", tmp_path / "absent.sqlite")
    result = run_audit(Selection(case_id="C18", version_id="M202"), saved_semantic=True)
    assert result.semantic.status == "unavailable" and result.semantic.note
