"""Tools that only read. Always available."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from mcp.server import MCPServer
from mcp.types import ToolAnnotations
from pydantic import Field

from threatscope_mcp.api import ThreatScopeApi
from threatscope_mcp.events import event_view

READ_ONLY = ToolAnnotations(read_only_hint=True, open_world_hint=False)


def register_read_tools(server: MCPServer, api: ThreatScopeApi) -> None:
    @server.tool(annotations=READ_ONLY)
    async def get_overview() -> dict[str, Any]:
        """How bad is it now: threat level, compromised devices and kill-chain progress.

        The threat level and kill chain cover the last 24 hours. `counts` covers every stored
        event. Kill-chain values run from 0 to 1.
        """
        return await api.get("/api/state")

    @server.tool(annotations=READ_ONLY)
    async def search_events(
        severity: Literal["info", "low", "medium", "high", "critical"] | None = None,
        type: Annotated[
            str | None, Field(description="Event type, such as port_scan or ransomware")
        ] = None,
        device_id: Annotated[
            str | None, Field(description="Id of the device that was the target, not the source")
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
        filters = {
            "severity": severity,
            "type": type,
            "asset_id": device_id,
            "from": from_time,
            "to": to_time,
            "limit": limit,
            "cursor": cursor,
        }
        page = await api.get(
            "/api/events", {key: value for key, value in filters.items() if value is not None}
        )
        events = [event_view(event) for event in page["events"]]
        return {"events": events, "next_cursor": page["next_cursor"]}
