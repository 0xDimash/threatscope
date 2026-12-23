"""``GET /api/assets`` and ``GET /api/assets/{id}/risk`` — the city and its risk state."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.api.deps import SessionDep
from app.models import Asset as AssetRow
from app.schemas.api import AssetsResponse, AssetUpdateRequest
from app.schemas.contract import Asset, RiskState
from app.services import repository
from app.services.cves import reconcile_cpe

router = APIRouter()


@router.get("/assets", response_model=AssetsResponse)
def list_assets(session: SessionDep) -> AssetsResponse:
    """Return the inventory exactly as seeded from ``data/assets.json``."""
    assets, links = repository.list_assets(session)
    return AssetsResponse(assets=assets, links=links)


@router.patch("/assets/{asset_id}", response_model=Asset)
def update_asset(asset_id: str, request: AssetUpdateRequest, session: SessionDep) -> Asset:
    """Change device details; keys that are not sent keep their value.

    Patch marks belong to one product and version, so changing either drops them.
    ``make seed`` replaces the inventory, so edits last until the next seed.
    """
    asset = session.get(AssetRow, asset_id)
    if asset is None:
        raise HTTPException(status_code=404, detail=f"unknown asset: {asset_id}")
    before = asset.as_contract()
    after = {**before, **request.model_dump(exclude_unset=True)}
    after["cpe"] = reconcile_cpe(before, after)
    for key in (*request.model_fields_set, "cpe"):
        setattr(asset, key, after[key])
    if any(before[key] != after[key] for key in ("vendor", "model", "firmware", "cpe")):
        asset.patched_cves = []
    session.commit()
    return Asset.model_validate(asset.as_contract())


@router.get("/assets/{asset_id}/risk", response_model=RiskState)
def asset_risk(asset_id: str, session: SessionDep) -> RiskState:
    """Latest risk snapshot for one asset.

    An asset that has never been scored returns a zero state; an unknown asset is a 404 so
    the UI can tell ``no data yet`` from ``no such thing``.
    """
    risk = repository.get_risk(session, asset_id)
    if risk is None:
        raise HTTPException(status_code=404, detail=f"unknown asset: {asset_id}")
    return RiskState.model_validate(risk)
