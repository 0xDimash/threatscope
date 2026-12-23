"""Events as an agent sees them: text an attacker may have written is kept apart."""

from __future__ import annotations

import json
from typing import Any

from mcp.server.mcpserver.exceptions import ToolError

from threatscope_mcp.api import ThreatScopeApi

PAGE_SIZE = 1000  # the most the API returns at once
MAX_PAGES = 5
MAX_DESCRIPTION = 500
MAX_META = 2000


def event_view(event: dict[str, Any]) -> dict[str, Any]:
    src, dst = event["src"], event["dst"]
    return {
        **{key: event[key] for key in ("id", "ts", "type", "severity")},
        "src": {"ip": src["ip"], "asset_id": src["asset_id"]},
        "dst": {"ip": dst["ip"], "asset_id": dst["asset_id"]},
        "mitre": event["mitre"],
        "raw_source": event["raw_source"],
        "untrusted": {
            "description": _cut(event["description"]),
            "src_host": _cut(src["host"]),
            "dst_host": _cut(dst["host"]),
            "meta": _cut_meta(event["meta"]),
        },
    }


def _cut(value: str | None) -> str | None:
    if value is None or len(value) <= MAX_DESCRIPTION:
        return value
    return value[:MAX_DESCRIPTION] + "… [cut]"


def _cut_meta(meta: dict[str, Any]) -> dict[str, Any]:
    raw = json.dumps(meta)
    return meta if len(raw) <= MAX_META else {"cut": raw[:MAX_META]}


async def find_event(api: ThreatScopeApi, event_id: str) -> dict[str, Any]:
    """The raw event. The API has no lookup by id, so recent pages are searched."""
    params: dict[str, Any] = {"limit": PAGE_SIZE}
    for _ in range(MAX_PAGES):
        page = await api.get("/api/events", params)
        for event in page["events"]:
            if event["id"] == event_id:
                return event
        if page["next_cursor"] is None:
            break
        params = {"limit": PAGE_SIZE, "cursor": page["next_cursor"]}
    raise ToolError(
        f"Event {event_id!r} is not among the latest {PAGE_SIZE * MAX_PAGES:,} events. It may be "
        "older, or come from the recorded demo replay, whose events are never stored."
    )
