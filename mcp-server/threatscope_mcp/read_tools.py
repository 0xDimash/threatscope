"""Tools that only read. Always available."""

from __future__ import annotations

from typing import Any

from mcp.server import MCPServer
from mcp.types import ToolAnnotations

from threatscope_mcp.api import ThreatScopeApi

READ_ONLY = ToolAnnotations(read_only_hint=True, open_world_hint=False)


def register_read_tools(server: MCPServer, api: ThreatScopeApi) -> None:
    @server.tool(annotations=READ_ONLY)
    async def get_overview() -> dict[str, Any]:
        """How bad is it now: threat level, compromised devices and kill-chain progress.

        The threat level and kill chain cover the last 24 hours. `counts` covers every stored
        event. Kill-chain values run from 0 to 1.
        """
        return await api.get("/api/state")
