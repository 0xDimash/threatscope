"""Rebuild ``data/cves.json`` from NVD for every product in ``data/assets.json``.

    cd backend && python ../data/refresh_cves.py

``make seed`` loads the file, so a fresh database shows CVEs without internet access. Only product
ids are sent to NVD. Patch marks already in the file are kept.
"""

from __future__ import annotations

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

DATA = Path(__file__).resolve().parent
sys.path.insert(0, str(DATA.parent / "backend"))

from app.core.types import format_iso
from app.services import cves

OUT = DATA / "cves.json"


def main() -> None:
    assets = json.loads((DATA / "assets.json").read_text(encoding="utf-8"))["assets"]
    products = {cves.product_key(asset)[0]: asset for asset in assets}
    products.pop(None, None)
    # Two at a time stays under NVD's limit for clients without a key (5 requests per 30 s).
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(cves.lookup, products.values()))
    records = [
        {"key": key, "known_ids": sorted(i["id"] for i in items), "items": items[: cves.MAX_DETAILS]}
        for key, items in zip(products, results)
    ]
    patched = json.loads(OUT.read_text(encoding="utf-8"))["patched"] if OUT.exists() else {}
    payload = {
        "source": "NVD (https://nvd.nist.gov)",
        "checked_at": format_iso(datetime.now(timezone.utc)),
        "patched": patched,
        "records": records,
    }
    OUT.write_text(json.dumps(payload, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    for record in records:
        print(f"{len(record['known_ids']):5d}  {record['key']}")


if __name__ == "__main__":
    main()
