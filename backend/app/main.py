from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    assets,
    demo,
    events,
    health,
    ingest,
    investigations,
    spaces,
    state,
    vulnerabilities,
    ws,
)
from app.core.config import settings
from app.core.db import init_db
from app.core.seed import ensure_seed_spaces

logger = logging.getLogger(__name__)


def _require_ingest_auth_config() -> None:
    if settings.ingest_token:
        return
    if settings.demo_feed or settings.allow_unauthenticated_ingest:
        logger.warning(
            "INGEST_TOKEN is unset; ingest endpoints are unauthenticated because %s is enabled.",
            "DEMO_FEED" if settings.demo_feed else "ALLOW_UNAUTHENTICATED_INGEST",
        )
        return
    raise RuntimeError(
        "INGEST_TOKEN is required. Set INGEST_TOKEN, or for local demo only set "
        "DEMO_FEED=1 or ALLOW_UNAUTHENTICATED_INGEST=1."
    )


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    _require_ingest_auth_config()
    init_db()
    ensure_seed_spaces()
    yield


app = FastAPI(title="ThreatScope 3D API", version="0.21.11", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(assets.router, prefix="/api")
app.include_router(events.router, prefix="/api")
app.include_router(ingest.router, prefix="/api")
app.include_router(investigations.router, prefix="/api")
app.include_router(spaces.router, prefix="/api")
app.include_router(state.router, prefix="/api")
app.include_router(vulnerabilities.router, prefix="/api")
if settings.demo_feed:
    app.include_router(demo.router, prefix="/api")
app.include_router(ws.router)
