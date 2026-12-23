"""Events as an agent sees them: text an attacker may have written is kept apart."""

from __future__ import annotations

import json
from typing import Any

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
