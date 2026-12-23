"""Known vulnerabilities (CVEs) per device, from the public NVD database.

The network is used only by :func:`lookup`, and only when someone asks for a check. Results are
stored in ``cve_records``, so pages, events and the defence demo work offline afterwards.

Two kinds of match, and the difference matters:

- ``exact``: the asset has a CPE (NVD's product id, including the version). NVD answers for
  that version, so "vulnerable" is a fair claim.
- ``name``: only the product is known, from vendor and model or from a CPE without a version. The
  version was not compared, so a hit is reported as "possible", never "vulnerable".
"""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Iterable
from datetime import datetime, timezone
from typing import Any, Callable, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.cpe import names_version, split_cpe
from app.core.types import format_iso
from app.models import Asset, CveRecord

NVD_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0"
PAGE_SIZE = 2000
#: Details kept per product, highest score first. Every id is kept, so exposure stays correct.
MAX_DETAILS = 50
MAX_RESULTS = 20_000

Fetch = Callable[[dict[str, str]], dict[str, Any]]


class LookupFailed(RuntimeError):
    """NVD could not be reached or refused; the stored result is left as it was."""


def reconcile_cpe(before: dict[str, Any], after: dict[str, Any]) -> Optional[str]:
    """CPE to store after an edit. A CPE names one exact version, so it must not outlive it.

    A new CPE always wins. When only the firmware changed and the CPE carried the old one, its
    version moves along; any other change of product clears it, and the match becomes ``name``.

    A suffixed version such as ``2.4.49-ubuntu1`` clears it too. NVD does not list
    CVE-2021-41773 for that spelling, so an exact match would wrongly say "not affected".
    """
    cpe = after.get("cpe")
    changed = {key for key in ("vendor", "model", "firmware") if before.get(key) != after.get(key)}
    if not cpe or cpe != before.get("cpe") or not changed:
        return cpe
    parts = split_cpe(cpe)
    firmware = str(after.get("firmware") or "")
    if (
        changed == {"firmware"}
        and parts[5].lower() == str(before.get("firmware") or "").lower()
        and re.fullmatch(r"[A-Za-z0-9._]+", firmware)
    ):
        parts[5] = firmware.lower()
        return ":".join(parts)
    return None


def product_key(asset: dict[str, Any]) -> tuple[Optional[str], Optional[str]]:
    """``(key, match)`` under which results are stored; ``(None, None)`` without a product."""
    if asset.get("cpe"):
        return asset["cpe"], "exact" if names_version(asset["cpe"]) else "name"
    if asset.get("vendor") and asset.get("model"):
        return f"name:{asset['vendor']} {asset['model']}".lower(), "name"
    return None, None


def _fetch_nvd(params: dict[str, str]) -> dict[str, Any]:
    query = urllib.parse.urlencode(params)
    if "cpeName" in params:
        query += "&isVulnerable"  # a flag without a value, per the NVD API
    request = urllib.request.Request(f"{NVD_URL}?{query}", headers={"User-Agent": "ThreatScope"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        reason = "too many requests, wait 30 seconds" if exc.code in (403, 429) else exc.code
        raise LookupFailed(f"NVD refused the request: {reason}") from exc
    except (OSError, ValueError) as exc:
        raise LookupFailed("NVD could not be reached") from exc


def lookup(asset: dict[str, Any], fetch: Fetch = _fetch_nvd) -> list[dict[str, Any]]:
    """Ask NVD about the asset's product. Only the product name or CPE leaves this machine."""
    if asset.get("cpe"):
        params = {"cpeName": asset["cpe"]}
    else:
        params = {"keywordSearch": f"{asset['vendor']} {asset['model']}"}
    rows: list[dict[str, Any]] = []
    while len(rows) < MAX_RESULTS:
        page = fetch({**params, "resultsPerPage": str(PAGE_SIZE), "startIndex": str(len(rows))})
        batch = page.get("vulnerabilities") or []
        rows.extend(batch)
        if not batch or len(rows) >= int(page.get("totalResults") or 0):
            break
    return parse_nvd(rows)


def parse_nvd(rows: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """NVD records → ``{id, severity, score, summary, published}``, highest score first."""
    items: list[dict[str, Any]] = []
    for row in rows:
        cve = row.get("cve") or {}
        if not cve.get("id") or cve.get("vulnStatus") == "Rejected":
            continue
        score, severity = _score(cve.get("metrics") or {})
        text = next(
            (d.get("value", "") for d in cve.get("descriptions") or [] if d.get("lang") == "en"),
            "",
        )
        summary = " ".join(text.split())
        items.append(
            {
                "id": cve["id"],
                "severity": severity,
                "score": score,
                "summary": summary if len(summary) <= 280 else summary[:279].rstrip() + "…",
                "published": (cve.get("published") or "")[:10] or None,
            }
        )
    items.sort(key=lambda item: item["id"], reverse=True)
    items.sort(key=lambda item: item["score"] or 0.0, reverse=True)
    return items


def _score(metrics: dict[str, Any]) -> tuple[Optional[float], Optional[str]]:
    for version in ("cvssMetricV31", "cvssMetricV30", "cvssMetricV40", "cvssMetricV2"):
        entries = metrics.get(version) or []
        # NVD's own ("Primary") score first; vendors sometimes add theirs beside it.
        entries = sorted(entries, key=lambda entry: entry.get("type") != "Primary")
        for entry in entries:
            data = entry.get("cvssData") or {}
            if data.get("baseScore") is not None:
                severity = data.get("baseSeverity") or entry.get("baseSeverity")
                return float(data["baseScore"]), str(severity).lower() if severity else None
    return None, None


def exposure(
    cve_id: str, match: Optional[str], known: Iterable[str], patched: Iterable[str]
) -> str:
    """Does ``cve_id`` still work on this device?

    ``vulnerable`` | ``patched`` | ``possible`` | ``not_listed`` | ``unknown``. ``not_listed``
    needs an exact match: a text search that found nothing proves nothing.
    """
    if cve_id in patched:
        return "patched"
    if cve_id in known and match:
        return "vulnerable" if match == "exact" else "possible"
    return "not_listed" if match == "exact" else "unknown"


def save(session: Session, key: str, items: list[dict[str, Any]], checked_at: Any = None) -> None:
    session.merge(
        CveRecord(
            key=key,
            checked_at=checked_at or datetime.now(timezone.utc),
            known_ids=[item["id"] for item in items],
            items=items[:MAX_DETAILS],
        )
    )


def asset_cves(session: Session, asset: Asset) -> dict[str, Any]:
    """Stored result for one asset, never a network call."""
    key, match = product_key(asset.as_contract())
    record = session.get(CveRecord, key) if key else None
    patched = list(asset.patched_cves or [])
    status = "no_product" if key is None else "not_checked" if record is None else "checked"
    details = {item["id"]: item for item in (record.items if record else [])}
    # A CVE marked as patched stays visible even when it is outside the stored details.
    for cve_id in patched:
        details.setdefault(
            cve_id,
            {"id": cve_id, "severity": None, "score": None, "summary": None, "published": None},
        )
    known = record.known_ids if record else []
    return {
        "asset_id": asset.id,
        "status": status,
        "match": match,
        "checked_at": format_iso(record.checked_at) if record else None,
        "total": len(known),
        "open": len(set(known) - set(patched)),
        "items": [{**item, "patched": item["id"] in patched} for item in details.values()],
    }


def overview(session: Session) -> list[dict[str, Any]]:
    """Known and patched ids for every checked asset, so the UI can label events itself."""
    records = {record.key: record for record in session.scalars(select(CveRecord))}
    rows: list[dict[str, Any]] = []
    for asset in session.scalars(select(Asset).order_by(Asset.id)):
        key, match = product_key(asset.as_contract())
        record = records.get(key) if key else None
        patched = list(asset.patched_cves or [])
        if record is None and not patched:
            continue
        rows.append(
            {
                "asset_id": asset.id,
                "match": match if record else None,
                "known": list(record.known_ids) if record else [],
                "patched": patched,
            }
        )
    return rows


def event_exposure(
    session: Session, asset: Optional[Asset], cve_ids: list[str]
) -> list[dict[str, Any]]:
    """Each CVE an event names, with its status on the device that was attacked."""
    key, match = product_key(asset.as_contract()) if asset else (None, None)
    record = session.get(CveRecord, key) if key else None
    patched = list(asset.patched_cves or []) if asset else []
    known = record.known_ids if record else []
    details = {item["id"]: item for item in (record.items if record else [])}
    return [
        {
            "id": cve_id,
            "status": exposure(cve_id, match if record else None, known, patched),
            "score": details.get(cve_id, {}).get("score"),
            "summary": details.get(cve_id, {}).get("summary"),
        }
        for cve_id in cve_ids
    ]
