"""Finding the device a person means, without ever guessing."""

from __future__ import annotations

from difflib import get_close_matches
from typing import Any

from mcp.server.mcpserver.exceptions import ToolError

from threatscope_mcp.api import ThreatScopeApi


async def find_device(api: ThreatScopeApi, device: str) -> dict[str, Any]:
    """The asset with this id, or the only one with this name."""
    wanted = device.strip().lower()
    assets = (await api.get("/api/assets"))["assets"]
    for asset in assets:
        if asset["id"].lower() == wanted:
            return asset
    named = [asset for asset in assets if asset["name"].lower() == wanted]
    if len(named) == 1:
        return named[0]
    if named:
        ids = ", ".join(asset["id"] for asset in named)
        raise ToolError(f"Several devices are called {device!r}: {ids}. Use one of these ids.")

    names = {key.lower(): asset["id"] for asset in assets for key in (asset["id"], asset["name"])}
    close = dict.fromkeys(names[match] for match in get_close_matches(wanted, names))
    hint = f" Did you mean {', '.join(close)}?" if close else " Call get_device to list them."
    raise ToolError(f"No device is called {device!r}.{hint}")
