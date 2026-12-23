from __future__ import annotations

import subprocess
import sys

import pytest
from conftest import call, data, ok

pytestmark = pytest.mark.anyio

STATE = {
    "threat_level": "elevated",
    "counts": {"info": 0, "low": 2, "medium": 1, "high": 3, "critical": 0},
    "compromised_assets": 0,
    "kill_chain": {"reconnaissance": 0.4, "initial_access": 0.6},
    "top_types": [{"type": "port_scan", "count": 2}],
}


async def test_overview(fake):
    fake.routes["GET", "/api/state"] = ok(STATE)
    result = data(await call(fake, "get_overview"))
    assert "can be out of date" in result.pop("note")
    assert result == STATE


async def test_read_tools_are_marked_read_only(fake):
    async with fake.client() as client:
        tools = (await client.list_tools()).tools
    assert tools
    assert all(tool.annotations.read_only_hint is True for tool in tools)


async def test_instructions_warn_about_untrusted_text(fake):
    async with fake.client() as client:
        assert "untrusted" in client.instructions
        assert "only when the user asks" in client.instructions


def test_bad_settings_stop_the_server_with_a_reason():
    env = {"THREATSCOPE_API_URL": "https://x.example", "THREATSCOPE_ALLOW_CHANGES": "true"}
    run = subprocess.run(
        [sys.executable, "-m", "threatscope_mcp"], env=env, capture_output=True, text=True
    )
    assert run.returncode == 2
    assert "only work with ThreatScope on this computer" in run.stderr
    assert run.stdout == ""
