from __future__ import annotations

import pytest
from conftest import call, data, ok, text
from samples import ASSETS, CVES, RISK, asset

pytestmark = pytest.mark.anyio


@pytest.fixture(autouse=True)
def routes(fake):
    fake.routes["GET", "/api/assets"] = ok(ASSETS)
    fake.routes["GET", "/api/assets/asset-egov-portal/risk"] = ok(RISK)
    fake.routes["GET", "/api/assets/asset-egov-portal/cves"] = ok(CVES)


@pytest.mark.parametrize("wanted", ["asset-egov-portal", "Egov Portal", " egov portal "])
async def test_found_by_id_or_name(fake, wanted):
    result = data(await call(fake, "get_device", {"device": wanted}))
    assert result["device"]["id"] == "asset-egov-portal"


async def test_device_details(fake):
    result = data(await call(fake, "get_device", {"device": "Egov Portal"}))
    assert result["device"]["firmware"] == "1.20.0"
    assert result["risk"] == RISK
    assert "can be out of date" in result["risk_note"]
    assert result["cves"] == CVES
    assert "position" not in result["device"]


async def test_shared_name_lists_both(fake):
    twins = [asset("asset-r1", "Router"), asset("asset-r2", "Router")]
    fake.routes["GET", "/api/assets"] = ok({"assets": twins, "links": []})
    result = await call(fake, "get_device", {"device": "Router"})
    assert result.is_error
    assert "asset-r1" in text(result) and "asset-r2" in text(result)


async def test_typo_gets_a_suggestion_not_a_match(fake):
    result = await call(fake, "get_device", {"device": "Egov Portl"})
    assert result.is_error
    assert "asset-egov-portal" in text(result)
    assert len(fake.requests) == 1


async def test_without_a_name_lists_devices(fake):
    result = data(await call(fake, "get_device"))
    assert result["devices"][1] == {
        "id": "asset-egov-portal",
        "name": "Egov Portal",
        "kind": "server",
        "criticality": 3,
    }
    assert len(result["devices"]) == 2
    assert len(fake.requests) == 1
