"""Likely route of an attack over the recorded links. Pure functions, no database.

Sensors report who attacked whom, not which devices the traffic crossed. The route here is
*calculated* as the shortest one over the inventory's links, so the UI must call it likely, never
observed. Two layers exist because cables and addressing rarely agree:

- ``physical``: cables, as patched.
- ``logical``: which hosts can talk to which. A redundant pair counts as one hop here.

Rules: an unmapped source on a public address enters through the perimeter (assets linked to an
``external`` one); an unmapped *internal* source is reported as unknown, never guessed.
"""

from __future__ import annotations

import ipaddress
from collections import deque
from collections.abc import Iterable
from typing import Any, Optional

#: Never a hop between two hosts: attackers are outside, districts are areas on a map.
_NOT_HOSTS = {"external", "district"}

#: Listed explicitly: ``ip_address.is_private`` also covers documentation ranges such as
#: 203.0.113.0/24, which the simulator uses for outside attackers.
_INTERNAL = [
    ipaddress.ip_network(block)
    for block in (
        "0.0.0.0/8",  # placeholder for "no address"
        "10.0.0.0/8",
        "100.64.0.0/10",  # carrier-grade NAT
        "172.16.0.0/12",
        "192.168.0.0/16",
        "127.0.0.0/8",
        "169.254.0.0/16",
        "fc00::/7",
        "fe80::/10",
        "::/128",
        "::1/128",
    )
]


def is_outside(value: Optional[str]) -> bool:
    """True for a valid address that is not internal, shared or a placeholder."""
    try:
        address = ipaddress.ip_address((value or "").strip())
    except ValueError:
        return False
    return not any(address.version == net.version and address in net for net in _INTERNAL)


def attack_path(
    assets: Iterable[dict[str, Any]],
    links: Iterable[dict[str, Any]],
    src: dict[str, Any],
    dst: dict[str, Any],
    layer: str,
) -> dict[str, Any]:
    """Route from ``src`` to ``dst`` on one layer, plus the devices next to it.

    ``exposed`` holds direct neighbours of every hop: what could be reached from a device the
    attack passed through. ``alternates`` holds the other members of redundant groups on the route,
    because traffic may have crossed those instead.
    """
    by_id = {asset["id"]: asset for asset in assets}
    links = list(links)
    groups: dict[str, list[str]] = {}
    for asset_id in sorted(by_id):
        group = by_id[asset_id].get("redundancy_group")
        if group:
            groups.setdefault(group, []).append(asset_id)

    def node(asset_id: str) -> str:
        group = by_id[asset_id].get("redundancy_group")
        return groups[group][0] if group and layer == "logical" else asset_id

    def members(key: str) -> list[str]:
        """Devices a node stands for: the whole redundant group on the logical layer."""
        group = by_id[key].get("redundancy_group")
        return groups[group] if group and layer == "logical" else [key]

    neighbours: dict[str, set[str]] = {}
    entries: set[str] = set()
    for item in links:
        ends = (item["source"], item["target"])
        if any(end not in by_id for end in ends):
            continue
        # The perimeter is a fact about the network, whichever layer recorded it.
        for one, other in (ends, ends[::-1]):
            if by_id[one]["kind"] == "external" and by_id[other]["kind"] not in _NOT_HOSTS:
                entries.add(node(other))
        if item.get("layer", "logical") != layer:
            continue
        if any(by_id[end]["kind"] in _NOT_HOSTS for end in ends):
            continue
        a, b = node(ends[0]), node(ends[1])
        if a != b:
            neighbours.setdefault(a, set()).add(b)
            neighbours.setdefault(b, set()).add(a)

    source_id, target_id = src.get("asset_id"), dst.get("asset_id")
    known_source = by_id.get(source_id) if source_id else None
    outside = known_source["kind"] == "external" if known_source else is_outside(src.get("ip"))

    def result(status: str, hops: Optional[list[str]] = None) -> dict[str, Any]:
        return {
            "layer": layer,
            "status": status,
            "from_outside": outside,
            "hops": hops or [],
            "alternates": [],
            "exposed": [],
        }

    if not target_id or target_id not in by_id:
        return result("target_unknown")
    if known_source is None and not outside:
        return result("source_unknown")

    starts = entries if outside else {node(source_id)}  # type: ignore[arg-type]
    route = _shortest(neighbours, starts, node(target_id))
    if route is None:
        return result("no_route")

    # Show the member the event named, not the one that stands for its group.
    hops = list(route)
    if not outside and source_id:
        hops[0] = source_id
    if not (len(hops) == 1 and not outside):
        hops[-1] = target_id

    found = result("routed", hops)
    alternates: set[str] = set()
    for hop in hops:
        group = by_id[hop].get("redundancy_group")
        alternates.update(groups.get(group, []) if group else [])
    found["alternates"] = sorted(alternates - set(hops))

    seen = set(route) | set(hops) | alternates
    for hop, key in zip(hops, route):
        for other in sorted(neighbours.get(key, ())):
            for member in members(other):
                if member not in seen:
                    seen.add(member)
                    found["exposed"].append({"asset_id": member, "via": hop})
    return found


def _shortest(
    neighbours: dict[str, set[str]], starts: set[str], target: str
) -> Optional[list[str]]:
    """Breadth-first search; ties resolve by id so the same event always draws the same route."""
    previous: dict[str, Optional[str]] = {start: None for start in sorted(starts)}
    queue = deque(previous)
    while queue:
        current = queue.popleft()
        if current == target:
            route = [current]
            while (step := previous[route[-1]]) is not None:
                route.append(step)
            return route[::-1]
        for other in sorted(neighbours.get(current, ())):
            if other not in previous:
                previous[other] = current
                queue.append(other)
    return None
