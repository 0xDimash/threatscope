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
FIELDS = {"last_event_ts", "patch_marks"}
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
    assert named - FIELDS and named <= TOOLS | FIELDS
    if name != "threatscope-record-fix":
        assert not named & CHANGE_TOOLS


def test_record_fix_matches_what_the_server_accepts():
    body = read("threatscope-record-fix")[1]
    assert "no longer lists needs no mark" in body
    assert "patch_marks" in body  # marks made for the old version or unit
    assert "was empty" in body  # cannot be undone here


def test_triage_does_not_trust_old_scores():
    assert "last_event_ts" in read("threatscope-triage")[1]
