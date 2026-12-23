from __future__ import annotations

import re
from pathlib import Path

import pytest

SKILLS = Path(__file__).resolve().parents[1] / "skills"
NAMES = {
    "threatscope-triage",
    "threatscope-investigate",
    "threatscope-report",
    "threatscope-record-fix",
}
CHANGE_TOOLS = {"update_device", "set_cve_patched", "check_device_cves"}
TOOLS = CHANGE_TOOLS | {
    "get_overview",
    "search_events",
    "get_device",
    "investigate_event",
    "assess_event",
}


def read(name: str) -> tuple[dict[str, str], str]:
    _, front, body = (SKILLS / name / "SKILL.md").read_text("utf-8").split("---\n", 2)
    return dict(line.split(": ", 1) for line in front.strip().splitlines()), body


def test_the_four_skills_exist():
    assert {path.parent.name for path in SKILLS.glob("*/SKILL.md")} == NAMES


@pytest.mark.parametrize("name", sorted(NAMES))
def test_skill_is_usable(name):
    front, body = read(name)
    assert front["name"] == name
    assert "Use when" in front["description"]
    assert len(body.splitlines()) < 60
    for phrase in ("untrusted", "likely", "event id"):
        assert phrase in body


@pytest.mark.parametrize("name", sorted(NAMES))
def test_skill_names_only_real_tools(name):
    named = set(re.findall(r"`([a-z]+(?:_[a-z]+)+)`", read(name)[1]))
    assert named and named <= TOOLS
    if name != "threatscope-record-fix":
        assert not named & CHANGE_TOOLS
