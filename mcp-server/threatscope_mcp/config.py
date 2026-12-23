"""Settings, read from the environment once at startup."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


class ConfigError(ValueError):
    """The message is shown to the person starting the server."""


@dataclass(frozen=True)
class Settings:
    api_url: str
    allow_changes: bool
    change_log: Path


def load_settings(env: Mapping[str, str]) -> Settings:
    api_url = (env.get("THREATSCOPE_API_URL") or "http://127.0.0.1:8000").rstrip("/")
    try:
        parts = urlsplit(api_url)
        host = parts.hostname
    except ValueError:
        parts, host = None, None
    if parts is None or parts.scheme not in ("http", "https") or not host:
        raise ConfigError("THREATSCOPE_API_URL must look like http://127.0.0.1:8000")

    allow_changes = env.get("THREATSCOPE_ALLOW_CHANGES", "").strip().lower() == "true"
    if allow_changes and host not in LOCAL_HOSTS:
        # The write endpoints have no login, so they must not be driven over a network.
        raise ConfigError(
            "Changes only work with ThreatScope on this computer. Use a localhost address, "
            "or remove THREATSCOPE_ALLOW_CHANGES."
        )

    log = env.get("THREATSCOPE_CHANGE_LOG")
    default_log = Path.home() / ".threatscope" / "agent-changes.jsonl"
    return Settings(api_url, allow_changes, Path(log).expanduser() if log else default_log)
