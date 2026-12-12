"""Gemini transport, recorded playback and a restart-safe request ledger.

Every request belongs to a versioned specification (semantic configuration 1, semantic
configuration 2, or the evaluation baseline). `_transmit` is the only code that may call the
provider. Inside one locked ledger transaction it enforces, for every caller:
- an operator-opened batch allowance (no open batch, no request);
- the owner's cumulative cap;
- a minimum interval between transmissions across processes;
and a failed or rate-limited transmission halts the batch. The SDK makes exactly one attempt.
"""

import json
import os
import re
import sqlite3
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from dotenv import dotenv_values
from google import genai
from google.genai import types
from pydantic import ValidationError

from app.services.audit import semantic as v1
from app.services.audit.engine import audit as audit_v1
from app.services.catalog import approved_packets
from app.services.documents.packet import Packet
from app.services.replays import recorded

ROOT = Path(__file__).resolve().parents[4]
DATABASE = ROOT / "evals/results/m4-requests.sqlite3"
# Owner-authorized live requests across every configuration and every attempt, including the 32
# Milestone 4 attempts in the legacy table. Raised to 170 on 2026-12-11 after the owner verified
# the Free tier (15 RPM, 250k TPM, 500 RPD). A new owner decision is required to raise it again.
LIMIT = 170
# Owner instruction: no more than 6 requests per minute.
MIN_INTERVAL_S = 10.0
_LOCK = threading.Lock()


@dataclass(frozen=True)
class Spec:
    name: str
    model: str
    prompt: str
    settings: dict
    schema: Callable[[], dict]
    identity: Callable[[], str]
    digest: Callable[[str], str]
    receipt: type
    reply: type
    rebuild: Callable[[Packet], str | None]


def _rebuild_v1(packet: Packet):
    prepared = v1.prepare(audit_v1(packet))
    return prepared and prepared[1]


SEMANTIC_V1 = Spec(
    name="semantic-1",
    model=v1.MODEL,
    prompt=v1.PROMPT,
    settings=v1.SETTINGS,
    schema=v1.response_schema,
    identity=v1.request_identity,
    digest=v1.request_digest,
    receipt=v1.Receipt,
    reply=v1.Reply,
    rebuild=_rebuild_v1,
)


def connect():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DATABASE)
    db.execute("""CREATE TABLE IF NOT EXISTS attempts
        (packet TEXT, config TEXT, receipt TEXT, PRIMARY KEY(packet, config))""")
    db.execute("""CREATE TABLE IF NOT EXISTS requests
        (digest TEXT PRIMARY KEY, identity TEXT, packet TEXT, receipt TEXT, created TEXT)""")
    db.execute("""CREATE TABLE IF NOT EXISTS batches
        (id INTEGER PRIMARY KEY, purpose TEXT, allowed INTEGER, sent INTEGER, status TEXT,
         note TEXT, opened TEXT, closed TEXT)""")
    db.execute("""CREATE TABLE IF NOT EXISTS released
        (digest TEXT, identity TEXT, packet TEXT, receipt TEXT, created TEXT, released TEXT)""")
    return db


def open_batch(allowed: int, purpose: str) -> int:
    """Authorize at most `allowed` transmissions until the batch is closed or halted."""
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT id FROM batches WHERE status='open'").fetchone():
            raise ValueError("Another batch is already open.")
        if allowed < 1 or used(db) + allowed > LIMIT:
            raise ValueError(f"A batch of {allowed} would exceed the cap ({used(db)}/{LIMIT}).")
        cursor = db.execute(
            "INSERT INTO batches (purpose, allowed, sent, status, opened) VALUES (?,?,0,'open',?)",
            (purpose, allowed, datetime.now(UTC).isoformat()),
        )
        return cursor.lastrowid


def close_batch(note: str = "") -> dict | None:
    with connect() as db:
        row = db.execute(
            "SELECT id, allowed, sent, status FROM batches WHERE status IN ('open','halted') "
            "ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if not row:
            return None
        db.execute(
            "UPDATE batches SET status='closed', closed=?, note=COALESCE(note,'') || ? WHERE id=?",
            (datetime.now(UTC).isoformat(), note, row[0]),
        )
        return {"id": row[0], "allowed": row[1], "sent": row[2], "status": row[3]}


def batch_status() -> dict | None:
    if not DATABASE.exists():
        return None
    with connect() as db:
        row = db.execute(
            "SELECT id, purpose, allowed, sent, status, note FROM batches ORDER BY id DESC LIMIT 1"
        ).fetchone()
        total = used(db)
    keys = ("id", "purpose", "allowed", "sent", "status", "note")
    return {**dict(zip(keys, row, strict=True)), "ledger_used": total} if row else None


def used(db) -> int:
    """Every transmission ever reserved, including failed attempts that were later released."""
    legacy = db.execute("SELECT COUNT(*) FROM attempts").fetchone()[0]
    released = db.execute("SELECT COUNT(*) FROM released").fetchone()[0]
    return legacy + released + db.execute("SELECT COUNT(*) FROM requests").fetchone()[0]


def release_failed(identity: str | None = None) -> list[str]:
    """Free transport-failed requests so each can be deliberately retried once more.

    Only receipts with status "failed" qualify: a received reply (validated or invalid) and an
    interrupted attempt are never released. The failed row moves to `released`, keeping its
    evidence and its place in the cumulative count. Refused while a batch is open.
    """
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT id FROM batches WHERE status='open'").fetchone():
            raise ValueError("Close the open batch before releasing failed requests.")
        rows = db.execute(
            "SELECT digest, identity, packet, receipt, created FROM requests"
        ).fetchall()
        failed = [
            r
            for r in rows
            if r[3]
            and json.loads(r[3]).get("status") == "failed"
            and (identity is None or r[1] == identity)
        ]
        now = datetime.now(UTC).isoformat()
        for row in failed:
            db.execute("INSERT INTO released VALUES (?,?,?,?,?,?)", (*row, now))
            db.execute("DELETE FROM requests WHERE digest=?", (row[0],))
        return [row[0] for row in failed]


def ledger_receipt(digest: str, receipt_type=v1.Receipt):
    """Read a reply this machine recorded for the exact request, without creating the ledger."""
    if not DATABASE.exists():
        return None
    db = sqlite3.connect(f"file:{DATABASE.as_posix()}?mode=ro", uri=True)
    try:
        row = db.execute("SELECT receipt FROM requests WHERE digest=?", (digest,)).fetchone()
    except sqlite3.OperationalError:
        return None
    finally:
        db.close()
    return receipt_type.model_validate_json(row[0]) if row and row[0] else None


def unavailable(spec: Spec, note: str):
    return spec.receipt(provider="gemini", model=spec.model, status="unavailable", note=note)


class RecordedProvider:
    """Plays back a recorded reply for a byte-identical request. Never transmits anything."""

    name = "gemini"

    def __init__(self, spec: Spec = SEMANTIC_V1):
        self.spec = spec

    def generate(self, packet_hash, payload):
        digest = self.spec.digest(payload)
        stored = recorded(digest, packet_hash)
        receipt = (
            self.spec.receipt.model_validate(stored)
            if stored is not None
            else ledger_receipt(digest, self.spec.receipt)
        )
        return receipt or unavailable(
            self.spec, "No recorded AI review exists for this exact notice."
        )


def live_settings() -> dict:
    return {**dotenv_values(ROOT / "backend/.env"), **os.environ}


def live_enabled(settings=None) -> bool:
    settings = live_settings() if settings is None else settings
    return (
        settings.get("AI_PROVIDER") == "gemini"
        and settings.get("AI_ENABLE_LIVE") == "true"
        and settings.get("AI_FREE_TIER_CONFIRMED") == "true"
        and bool(settings.get("GEMINI_API_KEY"))
    )


class GeminiProvider:
    """Live transport for allowlisted synthetic packets only.

    The payload is rebuilt server-side from an approved packet and must match byte for byte,
    so no caller-supplied text can reach the provider. A recorded reply is always reused.
    """

    name = "gemini"

    def __init__(self, spec: Spec = SEMANTIC_V1, approved=None):
        self.spec = spec
        self.approved = approved_packets if approved is None else approved

    def generate(self, packet_hash, payload):
        spec = self.spec
        digest = spec.digest(payload)
        stored = recorded(digest, packet_hash)
        if stored is not None:
            return spec.receipt.model_validate(stored)
        settings = live_settings()
        if not live_enabled(settings) or settings.get("GEMINI_MODEL", spec.model) != spec.model:
            return unavailable(spec, "Live AI review is disabled on this server.")
        packet = self.approved().get(packet_hash)
        if packet is None or spec.rebuild(packet) != payload:
            return unavailable(spec, "Only approved synthetic notices can be sent for live review.")
        return _transmit(spec, payload, packet_hash, digest, settings)


def _reserve(spec: Spec, packet_hash: str, digest: str):
    """Reserve one transmission inside a locked transaction, waiting out the minimum interval.

    Returns (batch id, None) when reserved, or (None, receipt) for a recorded or refused request.
    """
    while True:
        with connect() as db:
            db.execute("BEGIN IMMEDIATE")
            old = db.execute("SELECT receipt FROM requests WHERE digest=?", (digest,)).fetchone()
            if old:
                receipt = (
                    spec.receipt.model_validate_json(old[0])
                    if old[0]
                    else unavailable(spec, "An earlier attempt for this request was interrupted.")
                )
                return None, receipt
            batch = db.execute(
                "SELECT id, allowed, sent FROM batches WHERE status='open'"
            ).fetchone()
            if batch is None:
                return None, unavailable(spec, "No live batch is open; live requests are refused.")
            if batch[2] >= batch[1]:
                return None, unavailable(spec, "The open batch has used its allowance.")
            if used(db) >= LIMIT:
                return None, unavailable(spec, "The authorized live AI budget is exhausted.")
            last = db.execute(
                "SELECT MAX(created) FROM "
                "(SELECT created FROM requests UNION ALL SELECT created FROM released)"
            ).fetchone()[0]
            wait = 0.0
            if last:
                elapsed = (datetime.now(UTC) - datetime.fromisoformat(last)).total_seconds()
                wait = MIN_INTERVAL_S - elapsed
            if wait <= 0:
                db.execute(
                    "INSERT INTO requests VALUES (?,?,?,NULL,?)",
                    (digest, spec.identity(), packet_hash, datetime.now(UTC).isoformat()),
                )
                db.execute("UPDATE batches SET sent = sent + 1 WHERE id=?", (batch[0],))
                return batch[0], None
        time.sleep(min(wait, MIN_INTERVAL_S))


def _failure(exc: Exception) -> str:
    """Name a failed transmission by structured fields only (e.g. "ServerError 503 UNAVAILABLE").

    Free-text exception messages are never stored: receipts are committed, and provider error
    text can echo request content.
    """
    parts = [type(exc).__name__]
    if isinstance(code := getattr(exc, "code", None), int):
        parts.append(str(code))
    if isinstance(status := getattr(exc, "status", None), str) and re.fullmatch(
        r"[A-Z_]{1,40}", status
    ):
        parts.append(status)
    return " ".join(parts)


def _transmit(spec: Spec, payload: str, packet_hash: str, digest: str, settings: dict):
    """The only code that calls the provider. One attempt, recorded whatever the outcome."""
    with _LOCK:
        batch, refused = _reserve(spec, packet_hash, digest)
        if refused is not None:
            return refused
        start = time.monotonic()
        stats = {"model": spec.model, "requests": 1}
        halt = None
        try:
            with genai.Client(
                api_key=settings["GEMINI_API_KEY"],
                vertexai=False,
                http_options=types.HttpOptions(
                    base_url="https://generativelanguage.googleapis.com",
                    timeout=spec.settings["timeout_ms"],
                    retry_options=types.HttpRetryOptions(attempts=1),
                ),
            ) as client:
                response = client.models.generate_content(
                    model=spec.model,
                    contents=payload,
                    config=types.GenerateContentConfig(
                        system_instruction=spec.prompt,
                        response_mime_type="application/json",
                        response_json_schema=spec.schema(),
                        temperature=0,
                        max_output_tokens=spec.settings["max_output_tokens"],
                    ),
                )
            stats["model_version"] = response.model_version
            if usage := response.usage_metadata:
                stats.update(
                    input_tokens=usage.prompt_token_count,
                    output_tokens=usage.candidates_token_count,
                    total_tokens=usage.total_token_count,
                )
            reply = spec.reply.model_validate_json(response.text or "")
            receipt = spec.receipt(provider="gemini", status="validated", reply=reply, **stats)
        except ValidationError:
            receipt = spec.receipt(provider="gemini", status="invalid", **stats)
        except Exception as exc:  # noqa: BLE001 - every transport failure halts the batch
            receipt = spec.receipt(provider="gemini", status="failed", note=_failure(exc), **stats)
            halt = f"Halted after a failed transmission ({type(exc).__name__})."
        receipt = receipt.model_copy(
            update={"latency_ms": round((time.monotonic() - start) * 1000)}
        )
        with connect() as db:
            db.execute(
                "UPDATE requests SET receipt=? WHERE digest=?", (receipt.model_dump_json(), digest)
            )
            if halt:
                db.execute("UPDATE batches SET status='halted', note=? WHERE id=?", (halt, batch))
        return receipt
