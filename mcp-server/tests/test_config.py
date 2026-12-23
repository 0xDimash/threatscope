from __future__ import annotations

from pathlib import Path

import pytest

from threatscope_mcp.config import ConfigError, load_settings


def test_defaults():
    settings = load_settings({})
    assert (settings.api_url, settings.allow_changes) == ("http://127.0.0.1:8000", False)
    assert settings.change_log == Path.home() / ".threatscope" / "agent-changes.jsonl"


def test_change_log_can_be_moved(tmp_path):
    path = tmp_path / "changes.jsonl"
    assert load_settings({"THREATSCOPE_CHANGE_LOG": str(path)}).change_log == path


@pytest.mark.parametrize(
    ("value", "expected"),
    [("true", True), ("TRUE", True), ("1", False), ("yes", False), ("", False)],
)
def test_only_true_turns_changes_on(value, expected):
    assert load_settings({"THREATSCOPE_ALLOW_CHANGES": value}).allow_changes is expected


@pytest.mark.parametrize(
    "url", ["http://localhost:8000", "http://127.0.0.1:8000", "http://[::1]:8000"]
)
def test_changes_allowed_on_local_address(url):
    env = {"THREATSCOPE_API_URL": url, "THREATSCOPE_ALLOW_CHANGES": "true"}
    assert load_settings(env).allow_changes


@pytest.mark.parametrize(
    "url",
    [
        "https://app.example.org",
        "http://localhost@evil.example",
        "http://localhost.evil.example",
        "http://0.0.0.0:8000",
    ],
)
def test_changes_refused_elsewhere(url):
    with pytest.raises(ConfigError, match="only work with ThreatScope on this computer"):
        load_settings({"THREATSCOPE_API_URL": url, "THREATSCOPE_ALLOW_CHANGES": "true"})
    assert load_settings({"THREATSCOPE_API_URL": url}).allow_changes is False


@pytest.mark.parametrize("url", ["localhost:8000", "ftp://localhost", "http://", "http://[::1"])
def test_unusable_address_is_explained(url):
    with pytest.raises(ConfigError, match="THREATSCOPE_API_URL"):
        load_settings({"THREATSCOPE_API_URL": url})
