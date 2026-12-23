"""Find CVE ids in raw telemetry. Pure: no database, no network.

Sources spell the same id differently (``CVE-2021-41773`` in a signature, ``CVE_2021_41773`` in
Suricata rule metadata). Everything downstream compares the canonical form stored in
``meta.cves``.
"""

from __future__ import annotations

import re
from typing import Any

_CVE = re.compile(r"\bCVE[-_ ](\d{4})[-_](\d{4,7})(?!\d)", re.IGNORECASE)


def extract_cves(*values: Any) -> list[str]:
    """Canonical, sorted, unique ids found in any string or list of strings."""
    found: set[str] = set()
    for value in values:
        if isinstance(value, str):
            found.update(f"CVE-{year}-{number}" for year, number in _CVE.findall(value))
        elif isinstance(value, (list, tuple)):
            found.update(extract_cves(*value))
    return sorted(found)


def with_cves(event: dict[str, Any]) -> dict[str, Any]:
    """Copy of ``event`` with ``meta.cves`` filled when its text or metadata names a CVE."""
    meta = dict(event.get("meta") or {})
    found = extract_cves(event.get("description"), *meta.values())
    if found:
        meta["cves"] = found
    return {**event, "meta": meta}
