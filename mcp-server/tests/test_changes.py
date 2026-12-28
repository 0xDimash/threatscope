from __future__ import annotations

import json
import os
import stat

import anyio
import httpx
import pytest
from conftest import call, data, ok, text
from samples import ASSETS, CPE, CVES, GATEWAY, PORTAL

from threatscope_mcp.change_tools import Changer
from threatscope_mcp.changelog import ChangeLog

pytestmark = pytest.mark.anyio

READ_TOOLS = {
    "get_overview",
    "search_events",
    "get_device",
    "investigate_event",
    "assess_event",
}
CHANGE_TOOLS = {"update_device", "set_cve_patched", "check_device_cves"}
PORTAL_URL = "/api/assets/asset-egov-portal"
EXPOSURE = {
    "asset_id": "asset-egov-portal",
    "match": "exact",
    "known": ["CVE-2021-23017"],
    "patched": ["CVE-2023-44487"],
}
UPGRADE = {"device": "Egov Portal", "firmware": "1.25.3", "reason": "Upgraded today"}


async def change(fake, tool, args, **settings):
    return await call(fake, tool, args, allow_changes=True, **settings)


@pytest.fixture(autouse=True)
def routes(fake):
    fake.routes["GET", "/api/assets"] = ok(ASSETS)
    fake.routes["GET", f"{PORTAL_URL}/cves"] = ok(CVES)
    fake.routes["GET", "/api/vulnerabilities"] = ok({"assets": [EXPOSURE]})

    def patch(request: httpx.Request) -> httpx.Response:
        updated = {**PORTAL, **json.loads(request.content), "cpe": None}
        fake.routes["GET", "/api/assets"] = ok({"assets": [GATEWAY, updated], "links": []})
        fake.routes["GET", f"{PORTAL_URL}/cves"] = ok({**CVES, "status": "not_checked"})
        return httpx.Response(200, json=updated)

    def put(request: httpx.Request) -> httpx.Response:
        cve_id = request.url.path.rsplit("/", 1)[1]
        patched = set(EXPOSURE["patched"]) - {cve_id}
        if json.loads(request.content)["patched"]:
            patched.add(cve_id)
        row = {**EXPOSURE, "patched": sorted(patched)}
        fake.routes["GET", "/api/vulnerabilities"] = ok({"assets": [row]})
        return httpx.Response(200, json=CVES)

    fake.routes["PATCH", PORTAL_URL] = patch
    for cve_id in ("CVE-2021-23017", "CVE-2023-44487"):
        fake.routes["PUT", f"{PORTAL_URL}/cves/{cve_id}"] = put


async def test_change_tools_hidden_by_default(fake):
    async with fake.client() as client:
        assert {tool.name for tool in (await client.list_tools()).tools} == READ_TOOLS
    async with fake.client(allow_changes=True) as client:
        tools = {tool.name: tool for tool in (await client.list_tools()).tools}
    assert set(tools) == READ_TOOLS | CHANGE_TOOLS
    for name in CHANGE_TOOLS:
        assert tools[name].annotations.read_only_hint is False
        assert "Only when the user asks" in tools[name].description
    for name in ("update_device", "set_cve_patched"):
        assert "make seed" in tools[name].description
    assert "NVD" in tools["check_device_cves"].description


async def test_update_device(fake):
    result = data(await change(fake, "update_device", UPGRADE))
    assert json.loads(fake.sent("PATCH")[0].content) == {"firmware": "1.25.3"}
    before = {
        "vendor": "F5",
        "model": "nginx",
        "firmware": "1.20.0",
        "cpe": CPE,
        "cve_status": "checked",
        "patch_marks": ["CVE-2023-44487"],
    }
    after = {**before, "firmware": "1.25.3", "cpe": None, "cve_status": "not_checked"}
    assert (result["before"], result["after"]) == (before, after)
    assert "check_device_cves" in result["next_step"]
    started, done = fake.log()
    assert started.pop("time").endswith("Z") and done.pop("time").endswith("Z")
    assert started["change_id"] == done["change_id"]
    assert started == {
        "change_id": started["change_id"],
        "tool": "update_device",
        "device": "asset-egov-portal",
        "before": before,
        "reason": "Upgraded today",
        "result": "started",
    }
    assert done == {**started, "after": after, "result": "ok"}


async def test_old_patch_marks_are_pointed_out(fake):
    # The mark was made for the old version, and could hide a weakness in the new one.
    result = data(await change(fake, "update_device", UPGRADE))
    assert "CVE-2023-44487" in result["next_step"]
    assert "still marked as patched" in result["next_step"]


async def test_log_is_private(fake):
    data(await change(fake, "update_device", UPGRADE))
    assert stat.S_IMODE(fake.change_log.stat().st_mode) == 0o600
    assert stat.S_IMODE(fake.change_log.parent.stat().st_mode) == 0o700


@pytest.mark.parametrize(
    ("args", "why"),
    [
        ({"device": "Egov Portal", "reason": "x"}, "vendor, model or firmware"),
        ({**UPGRADE, "firmware": "  "}, "firmware must not be blank"),
        ({**UPGRADE, "reason": " "}, "reason must not be blank"),
    ],
)
async def test_update_device_refusals(fake, args, why):
    result = await change(fake, "update_device", args)
    assert result.is_error
    assert why in text(result)
    assert fake.sent("PATCH") == []


def cve_args(cve_id: str, patched: bool) -> dict:
    return {
        "device": "Egov Portal",
        "cve_id": cve_id,
        "patched": patched,
        "reason": "Installed the fix",
    }


async def test_mark_cve_patched(fake):
    result = data(await change(fake, "set_cve_patched", cve_args("cve-2021-23017", True)))
    assert json.loads(fake.sent("PUT")[0].content) == {"patched": True}
    assert result["before"] == {"cve_id": "CVE-2021-23017", "patched": False}
    assert result["after"] == {"cve_id": "CVE-2021-23017", "patched": True}
    assert [e["result"] for e in fake.log()] == ["started", "ok"]


@pytest.mark.parametrize("cve_id", ["CVE-2024-1234", "../../../demo/feed"])
async def test_unlisted_cve_is_refused(fake, cve_id):
    result = await change(fake, "set_cve_patched", cve_args(cve_id, True))
    assert result.is_error
    assert "does not list" in text(result)
    assert fake.sent("PUT") == []
    assert [e["result"] for e in fake.log()] == ["refused"]


async def test_device_without_known_cves_is_refused(fake):
    fake.routes["GET", "/api/vulnerabilities"] = ok({"assets": []})
    result = await change(fake, "set_cve_patched", cve_args("CVE-2021-23017", True))
    assert result.is_error
    assert "does not list" in text(result)
    assert fake.sent("PUT") == []


async def test_patch_mark_can_always_be_taken_back(fake):
    # CVE-2023-44487 is marked as patched but is not in the known list.
    result = data(await change(fake, "set_cve_patched", cve_args("CVE-2023-44487", False)))
    assert json.loads(fake.sent("PUT")[0].content) == {"patched": False}
    assert result["after"]["patched"] is False


async def test_timeout_is_reported_as_unknown(fake):
    def slow(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    fake.routes["PATCH", PORTAL_URL] = slow
    result = await change(fake, "update_device", UPGRADE)
    assert result.is_error
    assert "may have been applied" in text(result) and "get_device" in text(result)
    assert [e["result"] for e in fake.log()] == ["started", "unknown"]


async def test_failure_is_logged(fake):
    fake.routes["PUT", f"{PORTAL_URL}/cves/CVE-2021-23017"] = ok({"detail": "no"}, 422)
    assert (await change(fake, "set_cve_patched", cve_args("CVE-2021-23017", True))).is_error
    assert [e["result"] for e in fake.log()] == ["started", "failed"]


async def test_change_stands_when_the_check_after_it_fails(fake):
    def patch_then_break(_request: httpx.Request) -> httpx.Response:
        fake.routes["GET", "/api/assets"] = ok({}, 500)
        return httpx.Response(200, json=PORTAL)

    fake.routes["PATCH", PORTAL_URL] = patch_then_break
    result = data(await change(fake, "update_device", UPGRADE))
    assert result["after"] is None
    assert "get_device" in result["next_step"]
    assert [e["result"] for e in fake.log()] == ["started", "ok"]


async def test_no_change_without_a_log(fake, tmp_path):
    result = await change(fake, "update_device", UPGRADE, change_log=tmp_path)
    assert result.is_error
    assert "change log" in text(result)
    assert fake.sent("PATCH") == []


async def test_cve_check(fake):
    def check(request: httpx.Request) -> httpx.Response:
        assert request.extensions["timeout"]["read"] == 120.0
        fake.routes["GET", f"{PORTAL_URL}/cves"] = ok({**CVES, "total": 9, "open": 8})
        return httpx.Response(200, json=CVES)

    fake.routes["POST", f"{PORTAL_URL}/cves/check"] = check
    result = data(await change(fake, "check_device_cves", {"device": "Egov Portal"}))
    assert (result["before"]["total"], result["after"]["total"]) == (2, 9)
    assert fake.log()[0]["reason"] is None


async def test_cve_check_when_nvd_is_down(fake):
    fake.routes["POST", f"{PORTAL_URL}/cves/check"] = ok({"detail": "NVD did not answer"}, 502)
    result = await change(fake, "check_device_cves", {"device": "Egov Portal"})
    assert result.is_error
    assert "NVD did not answer" in text(result)
    assert "The earlier result was kept" in text(result)
    assert [e["result"] for e in fake.log()] == ["started", "failed"]


@pytest.mark.parametrize("tool", ["update_device", "check_device_cves"])
async def test_server_error_leaves_the_result_unknown(fake, tool):
    # The backend saves before it answers, so a 500 does not prove that nothing changed.
    fake.routes["PATCH", PORTAL_URL] = ok({}, 500)
    fake.routes["POST", f"{PORTAL_URL}/cves/check"] = ok({}, 500)
    args = UPGRADE if tool == "update_device" else {"device": "Egov Portal"}
    result = await change(fake, tool, args)
    assert result.is_error
    assert "may have been applied" in text(result)
    assert "kept" not in text(result)
    assert [e["result"] for e in fake.log()] == ["started", "unknown"]


async def test_change_stands_when_the_device_is_gone_afterwards(fake):
    def patch_then_vanish(_request: httpx.Request) -> httpx.Response:
        fake.routes["GET", "/api/assets"] = ok({"assets": [], "links": []})
        return httpx.Response(200, json=PORTAL)

    fake.routes["PATCH", PORTAL_URL] = patch_then_vanish
    result = data(await change(fake, "update_device", UPGRADE))
    assert result["after"] is None
    assert [e["result"] for e in fake.log()] == ["started", "ok"]


@pytest.mark.parametrize(("stop_in", "outcome"), [("send", "unknown"), ("read", "ok")])
async def test_cancelled_change_is_logged(tmp_path, stop_in, outcome):
    log = ChangeLog(tmp_path / "changes.jsonl")

    async def stall() -> dict:
        await anyio.sleep_forever()

    async def done() -> dict:
        return {}

    entry = {"tool": "update_device", "device": "d", "before": {}, "reason": "r"}
    send, read = (stall, done) if stop_in == "send" else (done, stall)
    with anyio.move_on_after(0.01):
        await Changer(log).apply(entry, send, read)
    lines = [json.loads(line) for line in log.path.read_text("utf-8").splitlines()]
    assert [line["result"] for line in lines] == ["started", outcome]


async def test_full_disk_stops_the_change(fake, monkeypatch):
    def full(_self, _entry):
        raise OSError(28, "No space left on device")

    monkeypatch.setattr(ChangeLog, "write", full)
    result = await change(fake, "update_device", UPGRADE)
    assert result.is_error
    assert "Nothing was changed" in text(result)
    assert fake.sent("PATCH") == []


async def test_warns_when_only_the_outcome_cannot_be_logged(fake, monkeypatch):
    write = ChangeLog.write

    def fills_up(self, entry):
        if entry["result"] != "started":
            raise OSError(28, "No space left on device")
        write(self, entry)

    monkeypatch.setattr(ChangeLog, "write", fills_up)
    assert "change log" in data(await change(fake, "update_device", UPGRADE))["warning"]
    assert len(fake.sent("PATCH")) == 1


def test_log_accepts_any_text(tmp_path):
    log = ChangeLog(tmp_path / "changes.jsonl")
    log.write({"reason": "обновил \ud800"})
    assert "обновил" in log.path.read_text("utf-8")


def test_existing_loose_log_is_made_private_on_append(tmp_path):
    path = tmp_path / "changes.jsonl"
    path.write_text('{"old": true}\n', encoding="utf-8")
    path.chmod(0o644)
    ChangeLog(path).write({"new": True})
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    lines = [json.loads(line) for line in path.read_text("utf-8").splitlines()]
    assert lines[0] == {"old": True}
    assert lines[1]["new"] is True


@pytest.mark.skipif(
    os.name != "posix" or not hasattr(os, "O_NOFOLLOW"), reason="POSIX symlink protection"
)
def test_symlink_log_is_refused_without_touching_target(tmp_path):
    target = tmp_path / "target"
    target.write_text("keep\n", encoding="utf-8")
    target.chmod(0o644)
    link = tmp_path / "changes.jsonl"
    link.symlink_to(target)
    with pytest.raises(OSError):
        ChangeLog(link).write({"x": 1})
    assert target.read_text("utf-8") == "keep\n"
    assert stat.S_IMODE(target.stat().st_mode) == 0o644


@pytest.mark.skipif(os.name != "posix", reason="POSIX files")
def test_non_regular_log_is_refused(tmp_path):
    path = tmp_path / "changes.jsonl"
    os.mkfifo(path)
    with pytest.raises(OSError):
        ChangeLog(path).write({"x": 1})


@pytest.mark.skipif(os.name != "posix", reason="POSIX ownership")
def test_log_not_owned_by_user_is_refused(tmp_path, monkeypatch):
    path = tmp_path / "changes.jsonl"
    path.write_text("keep\n", encoding="utf-8")
    path.chmod(0o644)
    current = os.geteuid()
    monkeypatch.setattr(os, "geteuid", lambda: current + 1)
    with pytest.raises(OSError):
        ChangeLog(path).write({"x": 1})
    assert path.read_text("utf-8") == "keep\n"
    assert stat.S_IMODE(path.stat().st_mode) == 0o644
