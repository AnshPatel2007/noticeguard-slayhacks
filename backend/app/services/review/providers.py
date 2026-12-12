"""Transport specification for semantic configuration 2."""

from app.services.audit.gemini import Spec
from app.services.review import pipeline, semantic


def _rebuild(packet):
    prepared = semantic.prepare(pipeline.audit(packet))
    return prepared and prepared[1]


SEMANTIC_V2 = Spec(
    name=semantic.VERSION,
    model=semantic.MODEL,
    prompt=semantic.PROMPT,
    settings=semantic.SETTINGS,
    schema=semantic.response_schema,
    identity=semantic.request_identity,
    digest=semantic.request_digest,
    receipt=semantic.Receipt,
    reply=semantic.Reply,
    rebuild=_rebuild,
)
