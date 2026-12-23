"""Attack path over the recorded links: pure functions, no database."""

from __future__ import annotations

from typing import Any, Optional

import pytest

from app.services.topology import attack_path, is_outside


def asset(asset_id: str, kind: str = "server", group: Optional[str] = None) -> dict[str, Any]:
    return {"id": asset_id, "kind": kind, "redundancy_group": group}


def link(source: str, target: str, layer: str = "logical") -> dict[str, Any]:
    return {"source": source, "target": target, "layer": layer}


ASSETS = [
    asset("ext", "external"),
    asset("fw-a", "gateway", "fw"),
    asset("fw-b", "gateway", "fw"),
    asset("switch", "gateway"),
    asset("web"),
    asset("dc"),
    asset("db", "db"),
    asset("area", "district"),
    asset("island"),
]
LINKS = [
    link("ext", "fw-a"),
    link("fw-a", "web"),
    link("web", "dc"),
    link("dc", "db"),
    link("dc", "area"),
    link("fw-a", "switch", "physical"),
    link("fw-b", "switch", "physical"),
    link("switch", "web", "physical"),
    link("switch", "dc", "physical"),
    link("switch", "db", "physical"),
]
OUTSIDE = {"ip": "203.0.113.7", "host": None, "asset_id": None}


def path(src: dict[str, Any], dst: Optional[str], layer: str = "logical") -> dict[str, Any]:
    return attack_path(ASSETS, LINKS, src, {"asset_id": dst}, layer)


def test_outside_source_enters_through_the_perimeter() -> None:
    result = path(OUTSIDE, "db")

    assert result["status"] == "routed"
    assert result["from_outside"] is True
    assert result["hops"] == ["fw-a", "web", "dc", "db"]
    assert result["alternates"] == ["fw-b"]


def test_physical_and_logical_routes_differ() -> None:
    assert path(OUTSIDE, "db", "physical")["hops"] == ["fw-a", "switch", "db"]


def test_exposed_lists_neighbours_of_each_hop_but_not_areas_or_attackers() -> None:
    result = path(OUTSIDE, "web")

    assert result["hops"] == ["fw-a", "web"]
    assert result["exposed"] == [{"asset_id": "dc", "via": "web"}]
    physical = path(OUTSIDE, "web", "physical")
    assert {item["asset_id"] for item in physical["exposed"]} == {"dc", "db"}


def test_exposed_lists_every_member_of_a_redundant_neighbour() -> None:
    result = path({"asset_id": "web"}, "web")

    assert result["exposed"] == [
        {"asset_id": "dc", "via": "web"},
        {"asset_id": "fw-a", "via": "web"},
        {"asset_id": "fw-b", "via": "web"},
    ]


def test_internal_source_uses_its_own_asset() -> None:
    result = path({"ip": "10.0.0.5", "asset_id": "web"}, "db")

    assert result["from_outside"] is False
    assert result["hops"] == ["web", "dc", "db"]


def test_redundant_member_keeps_its_own_identity_as_an_endpoint() -> None:
    result = path({"asset_id": "fw-b"}, "web")

    assert result["hops"] == ["fw-b", "web"]
    assert result["alternates"] == ["fw-a"]


def test_unmapped_internal_source_is_never_guessed() -> None:
    result = path({"ip": "10.9.9.9", "asset_id": None}, "db")

    assert result["status"] == "source_unknown"
    assert result["hops"] == []


def test_missing_source_and_target_are_reported() -> None:
    assert path({"ip": None, "asset_id": None}, "db")["status"] == "source_unknown"
    assert path({"ip": "nonsense", "asset_id": None}, "db")["status"] == "source_unknown"
    assert path(OUTSIDE, None)["status"] == "target_unknown"
    assert path(OUTSIDE, "gone")["status"] == "target_unknown"


def test_no_route_when_the_target_has_no_links() -> None:
    assert path(OUTSIDE, "island")["status"] == "no_route"


def test_source_equal_to_target_is_a_single_hop() -> None:
    assert path({"asset_id": "dc"}, "dc")["hops"] == ["dc"]


def test_routes_do_not_pass_through_areas_or_attackers() -> None:
    assets = [asset("a"), asset("b"), asset("ext", "external"), asset("area", "district")]
    links = [link("a", "ext"), link("ext", "b"), link("a", "area"), link("area", "b")]

    result = attack_path(assets, links, {"asset_id": "a"}, {"asset_id": "b"}, "logical")

    assert result["status"] == "no_route"


@pytest.mark.parametrize(
    ("address", "outside"),
    [
        ("0.0.0.0", False),
        ("::", False),
        ("100.64.0.1", False),
        ("100.127.255.254", False),
        ("100.128.0.1", True),
        ("203.0.113.7", True),
        ("2001:db8::1", True),
    ],
)
def test_placeholder_and_carrier_addresses_are_not_outside(address: str, outside: bool) -> None:
    assert is_outside(address) is outside
