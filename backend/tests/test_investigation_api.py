"""Device details, CVE status, attack path and analysis over HTTP, on the shipped inventory."""

from __future__ import annotations

import json
from typing import Any

import pytest

from app.api import vulnerabilities
from app.core.config import REPO_ROOT, settings
from app.core.seed import load_inventory, seed_cves, seed_inventory
from app.services import analysis, cves

DEMO = {
    event["id"]: event
    for event in json.loads(
        (REPO_ROOT / "simulator" / "demo" / "defence-demo.json").read_text(encoding="utf-8")
    )["events"]
}


@pytest.fixture
def city(client, session):
    """The real demo data, so the tests also prove the shipped files fit together."""
    seed_inventory(session, load_inventory(REPO_ROOT / "data" / "assets.json"))
    assert seed_cves(session, REPO_ROOT / "data" / "cves.json") > 0
    return client


def investigate(client: Any, event: dict[str, Any]) -> dict[str, Any]:
    response = client.post("/api/investigations", json=event)
    assert response.status_code == 200, response.text
    return response.json()


def test_every_shipped_cve_record_belongs_to_a_device() -> None:
    assets = load_inventory(REPO_ROOT / "data" / "assets.json")["assets"]
    keys = {cves.product_key(asset)[0] for asset in assets} - {None}
    payload = json.loads((REPO_ROOT / "data" / "cves.json").read_text(encoding="utf-8"))

    assert {record["key"] for record in payload["records"]} == keys


def test_every_demo_event_has_a_route_on_both_layers(city) -> None:
    for event in DEMO.values():
        result = investigate(city, event)
        assert result["logical"]["status"] == "routed", event["id"]
        assert result["physical"]["status"] == "routed", event["id"]


def test_demo_events_show_vulnerable_and_patched(city) -> None:
    def status(event_id: str) -> list[tuple[str, str]]:
        return [(c["id"], c["status"]) for c in investigate(city, DEMO[event_id])["cves"]]

    assert status("demo-0005") == [("CVE-2021-41773", "vulnerable")]
    assert status("demo-0017") == [("CVE-2021-21972", "patched")]
    # The camera's firmware is not recorded, so nobody can claim it is vulnerable.
    assert status("demo-0021") == [("CVE-2021-36260", "possible")]


def test_interface_addresses_map_to_their_device(city) -> None:
    event = {**DEMO["demo-0001"], "dst": {"ip": "10.10.2.10", "host": None, "asset_id": None}}

    assert investigate(city, event)["logical"]["hops"][-1] == "asset-municipal-dc"


def test_marking_a_cve_as_patched_changes_the_answer(city) -> None:
    url = "/api/assets/asset-open-data-portal/cves"
    before = city.get(url).json()

    after = city.put(f"{url}/CVE-2021-41773", json={"patched": True}).json()

    assert after["open"] == before["open"] - 1
    assert investigate(city, DEMO["demo-0005"])["cves"][0]["status"] == "patched"
    city.put(f"{url}/CVE-2021-41773", json={"patched": False})
    assert investigate(city, DEMO["demo-0005"])["cves"][0]["status"] == "vulnerable"
    assert city.put(f"{url}/nonsense", json={"patched": True}).status_code == 422


def test_overview_lists_checked_devices(city) -> None:
    rows = {row["asset_id"]: row for row in city.get("/api/vulnerabilities").json()["assets"]}

    assert "CVE-2021-41773" in rows["asset-open-data-portal"]["known"]
    assert rows["asset-municipal-dc"]["patched"] == ["CVE-2021-21972"]
    assert rows["asset-core-switch"]["match"] == "name"


def test_updating_firmware_requires_a_new_check(city) -> None:
    url = "/api/assets/asset-city-perimeter-fw"
    asset = city.patch(url, json={"firmware": "7.0.14"}).json()

    assert asset["cpe"].split(":")[5] == "7.0.14"
    assert asset["vendor"] == "Fortinet"
    assert city.get(f"{url}/cves").json()["status"] == "not_checked"


@pytest.mark.parametrize(
    "change",
    [
        {"vendor": "Other"},
        {"model": "Other"},
        {"firmware": "8.0"},
        {"cpe": "cpe:2.3:a:vmware:vcenter_server:8.0:-:*:*:*:*:*:*"},
    ],
)
def test_changing_the_product_drops_its_patch_marks(city, change) -> None:
    url = "/api/assets/asset-municipal-dc"
    assert city.patch(url, json=change).status_code == 200

    assert not any(item["patched"] for item in city.get(f"{url}/cves").json()["items"])
    assert investigate(city, DEMO["demo-0017"])["cves"][0]["status"] != "patched"


def test_other_edits_keep_the_patch_marks(city) -> None:
    url = "/api/assets/asset-municipal-dc"
    # The form sends every field, changed or not.
    asset = next(a for a in city.get("/api/assets").json()["assets"] if a["id"] == url[12:])
    same = {key: asset[key] for key in ("vendor", "model", "firmware", "cpe")}
    assert city.patch(url, json={**same, "redundancy_group": "dc"}).status_code == 200

    assert investigate(city, DEMO["demo-0017"])["cves"][0]["status"] == "patched"


def test_update_validates_interfaces_and_keeps_unsent_fields(city) -> None:
    url = "/api/assets/asset-municipal-dc"
    interface = {"name": "eth0", "ip": "10.1.0.5", "subnet": "10.1.0.0/24", "vlan": 7}

    assert city.patch(url, json={"interfaces": [interface]}).json()["interfaces"] == [interface]
    for bad in ({"ip": "10.2.0.5"}, {"ip": "x"}, {"vlan": 5000}, {"subnet": "10.1.0.0/99"}):
        body = {"interfaces": [{**interface, **bad}]}
        assert city.patch(url, json=body).status_code == 422, bad
    assert city.patch(url, json={"cpe": "fortios 7"}).status_code == 422
    wildcard = "cpe:2.3:a:apache:http_server:*:*:*:*:*:*:*:*"
    assert city.patch(url, json={"cpe": wildcard}).status_code == 422
    assert city.patch(url, json={"name": "x"}).status_code == 422
    assert city.patch("/api/assets/nope", json={}).status_code == 404
    assert city.get("/api/assets").json()["assets"]


def test_check_stores_the_answer_and_keeps_it_when_nvd_fails(city, monkeypatch) -> None:
    url = "/api/assets/asset-egov-portal/cves"
    item = {"id": "CVE-2024-1", "severity": "high", "score": 8.0, "summary": "x", "published": None}
    monkeypatch.setattr(vulnerabilities.cves, "lookup", lambda asset: [item])
    assert [i["id"] for i in city.post(f"{url}/check").json()["items"]] == ["CVE-2024-1"]

    def fail(asset: Any) -> Any:
        raise cves.LookupFailed("NVD could not be reached")

    monkeypatch.setattr(vulnerabilities.cves, "lookup", fail)
    assert city.post(f"{url}/check").status_code == 502
    assert city.get(url).json()["total"] == 1


def test_check_needs_a_product(city) -> None:
    assert city.post("/api/assets/asset-112-emergency/cves/check").status_code == 422
    assert city.get("/api/assets/asset-112-emergency/cves").json()["status"] == "no_product"


def analyse(client: Any, event: dict[str, Any]) -> dict[str, Any]:
    response = client.post("/api/analyses", json=event)
    assert response.status_code == 200, response.text
    return response.json()


def test_rules_raise_danger_for_an_open_cve(city) -> None:
    opened = analyse(city, DEMO["demo-0005"])

    assert opened["source"] == "rules"
    assert opened["danger"] == "high"  # medium event, still vulnerable
    assert opened["actions"][0] == "Patch CVE-2021-41773 on Open Data Portal"


def test_a_patch_mark_never_lowers_danger(city) -> None:
    """The mark is a checkbox someone ticked, not proof that the attack failed."""
    event = {**DEMO["demo-0005"], "type": "lateral_movement", "severity": "high"}
    city.put("/api/assets/asset-open-data-portal/cves/CVE-2021-41773", json={"patched": True})

    result = analyse(city, event)

    assert result["danger"] == "high"
    assert "recorded as patched" in result["summary"]
    assert "Confirm that the patch for CVE-2021-41773 is active" in result["actions"][0]
    # A high event on the most critical device stays critical.
    assert analyse(city, DEMO["demo-0017"])["danger"] == "critical"


def test_a_critical_device_does_not_raise_an_info_event(city) -> None:
    """``info`` is context only, however important the device is."""
    event = {**DEMO["demo-0017"], "type": "other", "description": "x", "meta": {}}

    assert analyse(city, {**event, "severity": "info"})["danger"] == "low"
    assert analyse(city, {**event, "severity": "low"})["danger"] == "medium"


@pytest.mark.parametrize("kind", ["defacement", "exploitation", "policy_violation", "anomaly"])
def test_event_types_have_their_own_playbook(kind: str) -> None:
    assert analysis.PLAYBOOK[kind] != analysis.DEFAULT_PLAY


def test_ai_answer_is_used_cached_and_labelled(city, monkeypatch) -> None:
    calls: list[str] = []

    def ask(content: str) -> dict[str, Any]:
        calls.append(content)
        return {"danger": "low", "summary": "s", "actions": ["a"], "model": "claude-opus-5-6"}

    monkeypatch.setattr(settings, "ai_analysis", True)
    monkeypatch.setattr(analysis, "_ask_claude", ask)
    analysis._cache.clear()

    first, second = analyse(city, DEMO["demo-0005"]), analyse(city, DEMO["demo-0005"])

    assert first == second
    assert first["source"] == "ai"
    assert len(calls) == 1


def test_ai_failure_falls_back_to_rules_with_a_note(city, monkeypatch) -> None:
    def fail(content: str) -> dict[str, Any]:
        raise analysis.AiUnavailable("the service could not be reached.")

    monkeypatch.setattr(settings, "ai_analysis", True)
    monkeypatch.setattr(analysis, "_ask_claude", fail)
    analysis._cache.clear()

    result = analyse(city, DEMO["demo-0005"])

    assert result["source"] == "rules"
    assert "could not be reached" in result["note"]


def test_ai_calls_are_limited(monkeypatch) -> None:
    monkeypatch.setattr(analysis, "_ask_claude", lambda content: {"danger": "low"})
    monkeypatch.setattr(analysis, "_context", lambda event, found, assets: event)
    analysis._cache.clear()
    analysis._calls.clear()

    for number in range(analysis.CALLS_PER_MINUTE):
        analysis.by_ai({"n": number}, {}, {})
    with pytest.raises(analysis.AiUnavailable):
        analysis.by_ai({"n": "one more"}, {}, {})
    analysis._calls.clear()
    analysis._cache.clear()
