"""A local record of every change an agent made or tried to make."""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


class ChangeLog:
    """One JSON object per line. Raises ``OSError`` when the file cannot be written."""

    def __init__(self, path: Path) -> None:
        self.path = path

    def check(self) -> None:
        """Fail now if a later ``write`` would fail."""
        self._append("")

    def write(self, entry: dict[str, Any]) -> None:
        time = datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        self._append(json.dumps({"time": time, **entry}, ensure_ascii=False) + "\n")

    def _append(self, line: str) -> None:
        self.path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        descriptor = os.open(self.path, os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o600)
        with os.fdopen(descriptor, "a", encoding="utf-8") as file:
            file.write(line)
