import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.types import ASGIApp, Receive, Scope, Send

from app.api.audits import router as pilot_router
from app.api.custom import router as custom_router
from app.api.diagnostics import router as diagnostics_router
from app.api.review import router

MAX_BODY_BYTES = 512_000
# Uploaded documents (PDF or Word) may be larger than a JSON request; they are read in memory only.
PATH_LIMITS = {"/custom/extract": 5_000_000}


class BodyLimit:
    """Reject request bodies over the limit for their path before they are buffered in memory.

    Counts streamed bytes too, so a missing or false Content-Length cannot get around it.
    """

    def __init__(self, app: ASGIApp, limit: int = MAX_BODY_BYTES):
        self.app, self.limit = app, limit

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        limit = PATH_LIMITS.get(scope.get("path", ""), self.limit)
        declared = dict(scope.get("headers") or []).get(b"content-length")
        if declared and declared.isdigit() and int(declared) > limit:
            return await self.reject(send)
        seen = 0

        async def limited():
            nonlocal seen
            message = await receive()
            seen += len(message.get("body", b""))
            if seen > limit:
                raise OverflowError
            return message

        try:
            await self.app(scope, limited, send)
        except OverflowError:
            await self.reject(send)

    @staticmethod
    async def reject(send: Send):
        await send({"type": "http.response.start", "status": 413, "headers": []})
        await send({"type": "http.response.body", "body": b"Request body too large"})


app = FastAPI(
    title="NoticeGuard API",
    description="Regression testing for public-benefit denial notices.",
    version="0.3.0",
)
app.include_router(router)
app.include_router(custom_router)
app.include_router(diagnostics_router)
# The frozen v1 pilot (contract 1.0.0) stays reachable for evaluation reproduction.
app.include_router(pilot_router, prefix="/v1")

# Deployed frontends are added with ALLOWED_ORIGINS (comma-separated, exact origins).
extra_origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", *extra_origins],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
app.add_middleware(BodyLimit)


@app.get("/")
def root():
    return {"name": "NoticeGuard", "version": app.version, "status": "running"}


@app.get("/health")
def health():
    return {"status": "healthy", "service": "noticeguard-api"}
