"""Known CVEs per device, and which of them are already patched."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, HTTPException, Path

from app.api.deps import SessionDep
from app.models import Asset
from app.schemas.api import AssetCves, CvePatchRequest, VulnerabilitiesResponse
from app.services import cves

router = APIRouter()

CveId = Annotated[str, Path(pattern=r"^CVE-\d{4}-\d{4,7}$")]


def _asset(session: SessionDep, asset_id: str) -> Asset:
    asset = session.get(Asset, asset_id)
    if asset is None:
        raise HTTPException(status_code=404, detail=f"unknown asset: {asset_id}")
    return asset


@router.get("/vulnerabilities", response_model=VulnerabilitiesResponse)
def list_vulnerabilities(session: SessionDep) -> VulnerabilitiesResponse:
    """Known and patched ids for every checked device, for map badges and event labels."""
    return VulnerabilitiesResponse.model_validate({"assets": cves.overview(session)})


@router.get("/assets/{asset_id}/cves", response_model=AssetCves)
def asset_cves(asset_id: str, session: SessionDep) -> AssetCves:
    """The stored result. Never contacts NVD."""
    return AssetCves.model_validate(cves.asset_cves(session, _asset(session, asset_id)))


@router.post("/assets/{asset_id}/cves/check", response_model=AssetCves)
def check_asset_cves(asset_id: str, session: SessionDep) -> AssetCves:
    """Ask NVD now and store the answer. On failure the previous result stays."""
    asset = _asset(session, asset_id)
    details = asset.as_contract()
    key, _match = cves.product_key(details)
    if key is None:
        raise HTTPException(status_code=422, detail="add a vendor and model first")
    session.rollback()  # do not hold a read transaction open while waiting for the network
    try:
        items = cves.lookup(details)
    except cves.LookupFailed as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    cves.save(session, key, items)
    session.commit()
    return AssetCves.model_validate(cves.asset_cves(session, _asset(session, asset_id)))


@router.put("/assets/{asset_id}/cves/{cve_id}", response_model=AssetCves)
def mark_cve(
    asset_id: str, cve_id: CveId, request: CvePatchRequest, session: SessionDep
) -> AssetCves:
    """Record that a CVE is fixed on this device, or take that back."""
    asset = _asset(session, asset_id)
    patched = set(asset.patched_cves or [])
    if request.patched:
        patched.add(cve_id)
    else:
        patched.discard(cve_id)
    asset.patched_cves = sorted(patched)
    session.commit()
    return AssetCves.model_validate(cves.asset_cves(session, asset))
