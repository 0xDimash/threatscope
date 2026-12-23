"""CPE 2.3 names: NVD's ids for products, version included."""

from __future__ import annotations

import re


def split_cpe(cpe: str) -> list[str]:
    """Fields of a CPE 2.3 name; an escaped colon (``\\:``) does not separate."""
    return re.split(r"(?<!\\):", cpe)


def valid_cpe(cpe: str) -> bool:
    """A full name for one product.

    A wildcard version is rejected: it would match every CVE the product ever had. ``-`` is allowed
    because NVD lists some products only that way; :func:`names_version` tells them apart.
    """
    parts = split_cpe(cpe)
    return (
        len(parts) == 13
        and parts[:2] == ["cpe", "2.3"]
        and parts[2] in {"a", "o", "h"}
        and not {"", "*", "-"} & set(parts[3:5])
        and parts[5] not in {"", "*"}
    )


def names_version(cpe: str) -> bool:
    """False when the version is missing (``-``), a wildcard or empty."""
    parts = split_cpe(cpe)
    return len(parts) > 5 and parts[5] not in {"", "*", "-"}
