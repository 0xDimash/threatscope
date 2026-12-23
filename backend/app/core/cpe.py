"""CPE 2.3 names: NVD's ids for products, version included."""

from __future__ import annotations

import re


def split_cpe(cpe: str) -> list[str]:
    """Fields of a CPE 2.3 name; an escaped colon (``\\:``) does not separate."""
    return re.split(r"(?<!\\):", cpe)


def valid_cpe(cpe: str) -> bool:
    parts = split_cpe(cpe)
    return len(parts) == 13 and parts[:2] == ["cpe", "2.3"] and parts[2] in {"a", "o", "h"}
