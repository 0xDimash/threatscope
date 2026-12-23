"""What one event means: its likely route, what it could reach, and what to do first.

Both endpoints take the event itself rather than an id, so they also work for the recorded demo
scenario, whose events are never stored.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from app.api.deps import SessionDep
from app.ingest.cve import extract_cves, with_cves
from app.models import Asset
from app.schemas.api import Analysis, Investigation
from app.schemas.contract import SecurityEvent
from app.services import analysis, cves, repository, topology
from app.services.mapping import apply_mapping

router = APIRouter()


def _investigate(session: SessionDep, event: SecurityEvent) -> tuple[dict[str, Any], Any]:
    payload = apply_mapping(session, [with_cves(event.model_dump())])[0]
    assets, links = repository.list_assets(session)
    target_id = payload["dst"].get("asset_id")
    target = session.get(Asset, target_id) if target_id else None
    paths = {
        layer: topology.attack_path(assets, links, payload["src"], payload["dst"], layer)
        for layer in ("physical", "logical")
    }
    found = extract_cves(payload["meta"].get("cves"))
    return payload, {
        "event_id": event.id,
        **paths,
        "cves": cves.event_exposure(session, target, found),
    }


@router.post("/investigations", response_model=Investigation)
def investigate(event: SecurityEvent, session: SessionDep) -> Investigation:
    _payload, result = _investigate(session, event)
    return Investigation.model_validate(result)


@router.post("/analyses", response_model=Analysis)
def analyse(event: SecurityEvent, session: SessionDep) -> Analysis:
    """Danger, explanation and first actions. Advisory; nothing is executed."""
    payload, found = _investigate(session, event)
    assets, _links = repository.list_assets(session)
    by_id = {asset["id"]: asset for asset in assets}
    session.rollback()  # the AI call can take a while; release the database first
    return Analysis.model_validate(analysis.analyse(payload, found, by_id))
