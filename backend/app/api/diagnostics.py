"""Local diagnostics: the sealed corpus v2 notices, for one frozen on-device model run.

Off unless the backend's environment sets NOTICEGUARD_SEALED_DIAGNOSTIC=1 (for example with
`scripts/dev.ps1 -SealedDiagnostic`). The deployment configuration never sets it. The notices are
synthetic and committed; labels are never served, and keys carry no hint of a version's defect.
"""

import os

from fastapi import APIRouter, HTTPException

from app.models.synthetic_notice import InputRecord, NoticeInput

router = APIRouter(prefix="/diagnostics")
FLAG = "NOTICEGUARD_SEALED_DIAGNOSTIC"


class SealedNotice(InputRecord):
    key: str
    notice: NoticeInput


@router.get("/sealed-notices")
def sealed_notices() -> tuple[SealedNotice, ...]:
    if os.environ.get(FLAG) != "1":
        raise HTTPException(404, "Not found")
    from evaluation.corpus_v2 import load_corpus_v2  # local diagnostics only

    inputs, _, _ = load_corpus_v2("sealed")
    return tuple(SealedNotice(key=key, notice=notice) for key, notice in inputs.items())
