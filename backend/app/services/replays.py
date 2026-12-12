"""Committed recordings of provider replies, keyed by the digest of the exact request.

A recording is reused only for a byte-identical request (prompt, schema, model, settings and
payload), so unrelated code changes cannot invalidate it and a changed request cannot reuse it.
Replies are revalidated against the current packet every time they are loaded.
"""

from functools import lru_cache
from pathlib import Path

from app.models.synthetic_notice import InputRecord

STORE = Path(__file__).resolve().parents[3] / "evals/replays/semantic-requests.jsonl"


class ReplayRecord(InputRecord):
    request: str
    identity: str
    packet: str
    # Validated against the matching configuration's receipt model at playback.
    receipt: dict


@lru_cache(maxsize=1)
def load_store() -> dict[str, tuple[ReplayRecord, ...]]:
    """Request digest -> recordings. Distinct packets can share a payload, and the pilot
    sometimes sent the same request more than once; each observation is kept."""
    if not STORE.exists():
        return {}
    records: dict[str, list[ReplayRecord]] = {}
    seen = set()
    for line in STORE.read_text(encoding="utf-8").splitlines():
        record = ReplayRecord.model_validate_json(line)
        if (record.request, record.packet) in seen or not record.receipt.get("reply"):
            raise ValueError("Replay store entries must be unique recorded replies")
        seen.add((record.request, record.packet))
        records.setdefault(record.request, []).append(record)
    return {k: tuple(v) for k, v in records.items()}


def recorded(request: str, packet: str | None = None) -> dict | None:
    """Prefer the recording made for this packet, else any recording of the same request."""
    records = load_store().get(request, ())
    for record in records:
        if record.packet == packet:
            return record.receipt
    return records[0].receipt if records else None
