from __future__ import annotations

import json

import httpx
import pytest
from conftest import call, data, ok, text
from samples import ASSETS, EVENT

from threatscope_mcp.events import event_view

pytestmark = pytest.mark.anyio


def path(layer: str) -> dict:
    return {
        "layer": layer,
        "status": "routed",
        "from_outside": True,
        "hops": ["asset-egov-gateway", "asset-egov-portal"],
        "alternates": [],
        "exposed": [{"asset_id": "asset-gone", "via": "asset-egov-gateway"}],
    }


INVESTIGATION = {
    "event_id": "evt-1",
    "physical": path("physical"),
    "logical": path("logical"),
    "cves": [],
}
ANALYSIS = {
    "event_id": "evt-1",
    "source": "rules",
    "model": None,
    "danger": "high",
    "summary": "Someone is trying to log in with guessed or stolen passwords.",
    "actions": ["Lock the account and reset it"],
    "note": None,
}


@pytest.fixture(autouse=True)
def routes(fake):
    fake.routes["GET", "/api/events"] = ok({"events": [EVENT], "next_cursor": None})
    fake.routes["GET", "/api/assets"] = ok(ASSETS)
    fake.routes["POST", "/api/investigations"] = ok(INVESTIGATION)
    fake.routes["POST", "/api/analyses"] = ok(ANALYSIS)


async def test_finds_event_on_a_later_page(fake):
    def pages(request: httpx.Request) -> httpx.Response:
        if "cursor" in request.url.params:
            return httpx.Response(200, json={"events": [EVENT], "next_cursor": None})
        other = {**EVENT, "id": "evt-0"}
        return httpx.Response(200, json={"events": [other], "next_cursor": "p2"})

    fake.routes["GET", "/api/events"] = pages
    data(await call(fake, "investigate_event", {"event_id": "evt-1"}))
    queries = [dict(r.url.params) for r in fake.requests if r.url.path == "/api/events"]
    assert queries == [{"limit": "1000"}, {"limit": "1000", "cursor": "p2"}]
    assert json.loads(fake.sent("POST")[0].content) == EVENT


async def test_stops_after_5000_events(fake):
    other = {**EVENT, "id": "evt-0"}
    fake.routes["GET", "/api/events"] = ok({"events": [other], "next_cursor": "more"})
    result = await call(fake, "investigate_event", {"event_id": "evt-1"})
    assert result.is_error
    assert len(fake.requests) == 5
    assert "latest 5,000 events" in text(result) and "demo replay" in text(result)


async def test_investigation_shape(fake):
    result = data(await call(fake, "investigate_event", {"event_id": "evt-1"}))
    assert result == {
        "event": event_view(EVENT),
        "physical": INVESTIGATION["physical"],
        "logical": INVESTIGATION["logical"],
        "cves": [],
        "device_names": {
            "asset-egov-gateway": "Egov Gateway",
            "asset-egov-portal": "Egov Portal",
            "asset-gone": "asset-gone",
        },
        "note": "Paths are calculated from the network map, not observed. Call them likely.",
    }


async def test_assessment_shape(fake):
    result = data(await call(fake, "assess_event", {"event_id": "evt-1"}))
    assert result == {**ANALYSIS, "advisory": True}


async def test_assessment_warns_about_outside_ai(fake):
    async with fake.client() as client:
        tools = {tool.name: tool for tool in (await client.list_tools()).tools}
    assert "may cost money" in tools["assess_event"].description
    assert tools["assess_event"].annotations.open_world_hint is True
