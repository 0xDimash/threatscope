"""Tools that only read. Always available."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from mcp.server import MCPServer
from mcp.types import ToolAnnotations
from pydantic import Field

from threatscope_mcp.api import ThreatScopeApi
from threatscope_mcp.devices import find_device
from threatscope_mcp.events import event_view, find_event

READ_ONLY = ToolAnnotations(read_only_hint=True, open_world_hint=False)
PATH_NOTE = "Paths are calculated from the network map, not observed. Call them likely."
RISK_NOTE = (
    "ThreatScope rescores a device only when a new event for it arrives, so risk, threat level "
    "and compromised count can be out of date. Check last_event_ts and recent events."
)


def register_read_tools(server: MCPServer, api: ThreatScopeApi) -> None:
    @server.tool(annotations=READ_ONLY)
    async def get_overview() -> dict[str, Any]:
        """How bad is it now: threat level, compromised devices and kill-chain progress.

        The kill chain covers the last 24 hours and runs from 0 to 1. `counts` covers every stored
        event. The threat level comes from device scores, which can be old: see `note`.
        """
        return {**await api.get("/api/state"), "note": RISK_NOTE}

    @server.tool(annotations=READ_ONLY)
    async def search_events(
        severity: Literal["info", "low", "medium", "high", "critical"] | None = None,
        type: Annotated[
            str | None, Field(description="Event type, such as port_scan or ransomware")
        ] = None,
        device: Annotated[
            str | None,
            Field(description="Id or exact name of the device that was the target, not the source"),
        ] = None,
        from_time: Annotated[str | None, Field(description="Earliest time, ISO-8601 UTC")] = None,
        to_time: Annotated[str | None, Field(description="Latest time, ISO-8601 UTC")] = None,
        limit: Annotated[int, Field(ge=1, le=100)] = 20,
        cursor: Annotated[
            str | None, Field(description="next_cursor from the previous page")
        ] = None,
    ) -> dict[str, Any]:
        """Search stored security events, newest first.

        Each filter takes one value, so search twice for two severities. `next_cursor` is null
        on the last page.
        """
        asset_id = (await find_device(api, device))["id"] if device else None
        filters = {
            "severity": severity,
            "type": type,
            "asset_id": asset_id,
            "from": from_time,
            "to": to_time,
            "limit": limit,
            "cursor": cursor,
        }
        page = await api.get(
            "/api/events", {key: value for key, value in filters.items() if value is not None}
        )
        events = [event_view(event) for event in page["events"]]
        result = {"events": events, "next_cursor": page["next_cursor"]}
        if type and not events:
            result["note"] = f"No events match. Check the spelling of the type {type!r} too."
        return result

    @server.tool(annotations=READ_ONLY)
    async def get_device(
        device: Annotated[str | None, Field(description="Device id or exact name")] = None,
    ) -> dict[str, Any]:
        """One device with its latest risk score and known CVEs, or the list of all devices.

        Risk runs from 0 to 100. A CVE matched by "exact" applies to this version; by "name" it
        is only possible. Status "not_checked" means nobody looked, not that there are no CVEs.
        """
        if device is None:
            assets = (await api.get("/api/assets"))["assets"]
            keys = ("id", "name", "kind", "criticality")
            return {"devices": [{key: asset[key] for key in keys} for asset in assets]}
        asset = await find_device(api, device)
        return {
            "device": {key: value for key, value in asset.items() if key != "position"},
            "risk": await api.get(f"/api/assets/{asset['id']}/risk"),
            "risk_note": RISK_NOTE,
            "cves": await api.get(f"/api/assets/{asset['id']}/cves"),
        }

    @server.tool(annotations=READ_ONLY)
    async def investigate_event(event_id: str) -> dict[str, Any]:
        """The likely path of one event, what else it could reach, and the CVEs it names.

        `physical` follows cables, `logical` follows addressing. `hops` is the likely path and
        `exposed` lists the neighbours it could have reached.
        """
        event = await find_event(api, event_id)
        found = await api.send("POST", "/api/investigations", json=event)
        names = {item["id"]: item["name"] for item in (await api.get("/api/assets"))["assets"]}
        ids: list[str] = []
        for path in (found["physical"], found["logical"]):
            exposed = [item["asset_id"] for item in path["exposed"]]
            ids += [*path["hops"], *path["alternates"], *exposed]
        return {
            "event": event_view(event),
            "physical": found["physical"],
            "logical": found["logical"],
            "cves": found["cves"],
            "device_names": {asset_id: names.get(asset_id, asset_id) for asset_id in ids},
            "note": PATH_NOTE,
        }

    @server.tool(annotations=ToolAnnotations(read_only_hint=True, open_world_hint=True))
    async def assess_event(event_id: str) -> dict[str, Any]:
        """How dangerous one event is and what to do first. Advice only: nothing is carried out.

        `source` says whether built-in rules or an AI model wrote it. If the backend has AI
        analysis on, this sends the event to Claude and may cost money.
        """
        event = await find_event(api, event_id)
        result = await api.send("POST", "/api/analyses", json=event, timeout=90.0)
        return {**result, "advisory": True}
