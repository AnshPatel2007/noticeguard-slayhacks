"""Export recorded Gemini replies from the local request ledger into the committed replay store.

Each record is keyed by the digest of the exact request: prompt, response schema, model,
sampler settings and the synthetic payload. A recorded reply is therefore reused only for a
byte-identical request, independent of unrelated code edits. Failed transports carry no reply
and are not exported; they remain in the ledger history and the milestone archive.

Run from backend: .\\.venv\\Scripts\\python.exe -m scripts.export_replays
"""

import json
import sqlite3

from app.services.audit.engine import audit
from app.services.audit.semantic import prepare, request_digest, request_identity
from app.services.catalog import approved_packets
from app.services.replays import STORE, ReplayRecord
from evaluation.corpus import DIRECTORY

LEDGER = DIRECTORY.parents[0] / "results" / "m4-requests.sqlite3"
# The frozen Milestone 4 configuration. Earlier trial replies answered a different schema.
FINAL_M4 = "f7cb9af44b8cc17bed0b1fe2a50cc0acd3c01d85ab9a05e1dac73a01811c933f"


def ledger_rows(db):
    """Yield (request digest, identity, packet digest, receipt JSON) for every recorded reply."""
    packets = approved_packets()
    # Legacy rows predate request digests. The unchanged pipeline rebuilds byte-identical
    # payloads; tests/test_replays.py checks the store against the current pipeline.
    for packet_hash, raw in db.execute(
        "SELECT packet, receipt FROM attempts WHERE config=? AND receipt IS NOT NULL", (FINAL_M4,)
    ):
        prepared = packet_hash in packets and prepare(audit(packets[packet_hash]))
        if not prepared:
            raise ValueError("A recorded packet is no longer reproducible")
        yield request_digest(prepared[1]), request_identity(), packet_hash, raw
    if db.execute("SELECT name FROM sqlite_master WHERE name='requests'").fetchone():
        yield from db.execute(
            "SELECT digest, identity, packet, receipt FROM requests WHERE receipt IS NOT NULL"
        )


def main():
    records = {}
    if STORE.exists():
        for line in STORE.read_text(encoding="utf-8").splitlines():
            record = ReplayRecord.model_validate_json(line)
            records[record.request, record.packet] = record
    db = sqlite3.connect(f"file:{LEDGER.as_posix()}?mode=ro", uri=True)
    skipped = 0
    for digest, identity, packet_hash, raw in ledger_rows(db):
        receipt = json.loads(raw)
        if not receipt.get("reply"):
            skipped += 1
            continue
        record = ReplayRecord(
            request=digest, identity=identity, packet=packet_hash, receipt=receipt
        )
        key = record.request, record.packet
        if records.get(key, record) != record:
            raise ValueError("Conflicting recorded replies for one request")
        records[key] = record
    STORE.parent.mkdir(parents=True, exist_ok=True)
    STORE.write_text(
        "".join(records[k].model_dump_json() + "\n" for k in sorted(records)), encoding="utf-8"
    )
    print(json.dumps({"store": str(STORE), "records": len(records), "skipped": skipped}))


if __name__ == "__main__":
    main()
