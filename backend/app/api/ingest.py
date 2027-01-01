"""Ingestion entry points.

Two ways in, both writing to the same event store:

- ``POST /api/ingest`` — raw text plus the name of a pure adapter (``backend/app/ingest``).
  This is the seam Cyber A plugs new sources into: the API only dispatches by name.
- ``POST /api/ingest/batch`` — already-normalised contract events. The simulator uses this.

Adapters never touch the database; persistence and de-duplication live in
``app.services.repository``. Both handlers broadcast to ``/ws/events`` after storing — the
fresh events, then throttled ``risk`` and ``state`` frames — which is why they are ``async``:
the database work runs in the threadpool, the fan-out stays on the event loop.
"""

from __future__ import annotations

import hmac
from typing import Annotated, Any, Callable, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from starlette.concurrency import run_in_threadpool

from app.api.deps import SessionDep
from app.api.ws import current_state, manager
from app.core.config import settings
from app.ingest import suricata, syslog, win_evtx, zeek
from app.ingest.cve import with_cves
from app.schemas.api import IngestBatchRequest, IngestRequest, IngestResponse
from app.services import repository


def require_ingest_auth(
    authorization: Annotated[Optional[str], Header()] = None,
) -> None:
    token = settings.ingest_token
    if not token:
        # Startup guard refuses this unless demo/explicit unauthenticated mode is enabled.
        return

    if authorization is None:
        raise HTTPException(
            status_code=401,
            detail="Missing Authorization header; expected 'Bearer <INGEST_TOKEN>'.",
        )

    scheme, _, credential = authorization.partition(" ")
    if scheme.lower() != "bearer" or not credential:
        raise HTTPException(
            status_code=401,
            detail="Invalid Authorization header; expected 'Bearer <INGEST_TOKEN>'.",
        )

    # Compare bytes: compare_digest raises on non-ASCII text. Starlette decodes headers as latin-1,
    # so encoding with it restores the bytes the client sent.
    if not hmac.compare_digest(credential.encode("latin-1"), token.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Invalid ingest token.")


router = APIRouter(dependencies=[Depends(require_ingest_auth)])

#: ``source`` -> adapter. Adapters are pure ``raw_text -> list[SecurityEvent]`` functions.
ADAPTERS: dict[str, Callable[[str], list[dict[str, Any]]]] = {
    "zeek": zeek.parse_notice_log,
    "suricata": suricata.parse_eve_json,
    "syslog": syslog.parse_syslog,
    "win_evtx": win_evtx.parse_event_xml,
}


async def _publish(events: list[dict[str, Any]], result: repository.IngestResult) -> None:
    """Fan fresh data out to WebSocket clients, then throttled risk and state frames."""
    if not result.stored:
        return
    await manager.broadcast_events(events)
    await manager.maybe_broadcast_risks(result.risks)
    await manager.maybe_broadcast_state(await run_in_threadpool(current_state))


@router.post("/ingest", response_model=IngestResponse)
async def ingest(request: IngestRequest, session: SessionDep) -> IngestResponse:
    """Parse raw text with the named adapter and store the resulting events."""
    source = request.source.strip().lower()
    adapter = ADAPTERS.get(source)
    if adapter is None:
        known = ", ".join(sorted(ADAPTERS))
        raise HTTPException(
            status_code=400, detail=f"unknown source {source!r}; supported: {known}"
        )

    try:
        events = [with_cves(event) for event in adapter(request.raw)]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    fresh = await run_in_threadpool(repository.ingest_events, session, events)
    stored = await run_in_threadpool(repository.count, session)
    await _publish(events, fresh)
    return IngestResponse(accepted=len(events), stored=stored)


@router.post("/ingest/batch", response_model=IngestResponse)
async def ingest_batch(batch: IngestBatchRequest, session: SessionDep) -> IngestResponse:
    """Accept already-normalised events; duplicates are silently skipped."""
    events = [with_cves(event.model_dump()) for event in batch.events]
    fresh = await run_in_threadpool(repository.ingest_events, session, events)
    stored = await run_in_threadpool(repository.count, session)
    await _publish(events, fresh)
    return IngestResponse(accepted=len(events), stored=stored)
