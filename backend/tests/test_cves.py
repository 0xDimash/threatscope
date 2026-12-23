"""CVE extraction, NVD parsing, and exposure rules. No test here touches the network."""

from __future__ import annotations

from typing import Any

import pytest

from app.core.cpe import valid_cpe
from app.ingest import suricata
from app.ingest.cve import extract_cves, with_cves
from app.services import cves

FORTI = "cpe:2.3:o:fortinet:fortios:7.0.11:*:*:*:*:*:*:*"


def test_extracts_and_normalises_ids() -> None:
    assert extract_cves("ET EXPLOIT cve_2021_41773 and CVE-2021-41773, CVE-2020-1472") == [
        "CVE-2020-1472",
        "CVE-2021-41773",
    ]
    assert extract_cves(None, 5, "no id", "CVE-21-1") == []


def test_with_cves_reads_description_and_meta_without_mutating() -> None:
    event = {"description": "x CVE-2021-41773", "meta": {"cves": ["CVE-2020-1472"], "n": 1}}

    result = with_cves(event)

    assert result["meta"]["cves"] == ["CVE-2020-1472", "CVE-2021-41773"]
    assert event["meta"]["cves"] == ["CVE-2020-1472"]
    assert "cves" not in with_cves({"description": "plain", "meta": {}})["meta"]


def test_suricata_keeps_the_rules_own_cve_tag() -> None:
    line = (
        '{"timestamp":"2026-11-10T09:14:22.481234+0000","event_type":"alert",'
        '"src_ip":"203.0.113.4","dest_ip":"10.10.4.24","alert":{"signature":"Path traversal",'
        '"category":"Web Application Attack","severity":1,'
        '"metadata":{"cve":["CVE_2021_41773"]}}}'
    )

    assert suricata.parse_eve_json(line)[0]["meta"]["cves"] == ["CVE-2021-41773"]


def nvd_item(cve_id: str, score: float, status: str = "Analyzed") -> dict[str, Any]:
    return {
        "cve": {
            "id": cve_id,
            "published": "2023-06-13T09:15:16.613",
            "vulnStatus": status,
            "descriptions": [
                {"lang": "es", "value": "hola"},
                {"lang": "en", "value": "Heap  overflow\n in SSL-VPN"},
            ],
            "metrics": {
                "cvssMetricV31": [
                    {"type": "Primary", "cvssData": {"baseScore": score, "baseSeverity": "HIGH"}}
                ]
            },
        }
    }


def test_parse_nvd_sorts_by_score_and_drops_rejected() -> None:
    items = cves.parse_nvd(
        [
            nvd_item("CVE-2023-1", 5.0),
            nvd_item("CVE-2023-2", 9.8),
            nvd_item("CVE-2023-3", 9.9, "Rejected"),
        ]
    )

    assert [item["id"] for item in items] == ["CVE-2023-2", "CVE-2023-1"]
    assert items[0]["summary"] == "Heap overflow in SSL-VPN"
    assert items[0]["score"] == 9.8


def test_lookup_pages_through_every_result() -> None:
    calls: list[dict[str, str]] = []

    def fetch(params: dict[str, str]) -> dict[str, Any]:
        calls.append(params)
        start = int(params["startIndex"])
        page = [nvd_item(f"CVE-2023-{start + n}", 5.0) for n in range(2)]
        return {"totalResults": 3, "vulnerabilities": page[: 3 - start]}

    found = cves.lookup({"cpe": FORTI}, fetch=fetch)

    assert len(found) == 3
    assert [call["startIndex"] for call in calls] == ["0", "2"]
    assert calls[0]["cpeName"] == FORTI


def test_lookup_without_a_cpe_searches_by_name() -> None:
    seen: list[dict[str, str]] = []

    def fetch(params: dict[str, str]) -> dict[str, Any]:
        seen.append(params)
        return {"totalResults": 0, "vulnerabilities": []}

    cves.lookup({"cpe": None, "vendor": "Hikvision", "model": "DS-2CD"}, fetch=fetch)

    assert seen[0]["keywordSearch"] == "Hikvision DS-2CD"


@pytest.mark.parametrize(
    ("match", "patched", "cve", "expected"),
    [
        ("exact", [], "CVE-1", "vulnerable"),
        ("exact", ["CVE-1"], "CVE-1", "patched"),
        ("name", [], "CVE-1", "possible"),
        ("name", ["CVE-1"], "CVE-1", "patched"),
        ("exact", [], "CVE-9", "not_listed"),
        ("name", [], "CVE-9", "unknown"),
        (None, [], "CVE-1", "unknown"),
        (None, ["CVE-1"], "CVE-1", "patched"),
    ],
)
def test_exposure(match: Any, patched: list[str], cve: str, expected: str) -> None:
    assert cves.exposure(cve, match, ["CVE-1"], patched) == expected


def test_changing_the_firmware_moves_the_cpe_with_it() -> None:
    before = {"vendor": "Fortinet", "model": "100F", "firmware": "7.0.11", "cpe": FORTI}

    moved = cves.reconcile_cpe(before, {**before, "firmware": "7.0.14"})
    assert moved == FORTI.replace("7.0.11", "7.0.14")
    # A different model is a different product: the old id would name the wrong thing.
    assert cves.reconcile_cpe(before, {**before, "model": "60F"}) is None
    assert cves.reconcile_cpe(before, dict(before)) == FORTI
    new = "cpe:2.3:o:fortinet:fortios:7.2.0:*:*:*:*:*:*:*"
    assert cves.reconcile_cpe(before, {**before, "model": "60F", "cpe": new}) == new


@pytest.mark.parametrize(
    ("product", "accepted"),
    [
        ("apache:http_server:2.4.49", True),
        ("apache:http_server:*", False),
        ("apache:http_server:", False),
        ("apache:*:2.4.49", False),
        ("-:http_server:2.4.49", False),
        # NVD's own spelling of "no version recorded"; accepted, but never an exact match.
        ("hikvision:ds-2cd2143g2-iu_firmware:-", True),
    ],
)
def test_a_cpe_must_name_a_product_and_no_wildcard_version(product: str, accepted: bool) -> None:
    assert valid_cpe(f"cpe:2.3:a:{product}:*:*:*:*:*:*:*") is accepted


@pytest.mark.parametrize("version", ["-", "*", ""])
def test_a_cpe_without_a_version_is_not_an_exact_match(version: str) -> None:
    cpe = f"cpe:2.3:o:hikvision:camera_firmware:{version}:*:*:*:*:*:*:*"

    assert cves.product_key({"cpe": cpe}) == (cpe, "name")
    assert cves.product_key({"cpe": FORTI}) == (FORTI, "exact")


def test_moving_the_cpe_ignores_the_case_of_the_old_firmware() -> None:
    before = {"vendor": "V", "model": "M", "firmware": "7.0.11B", "cpe": FORTI.replace("11", "11b")}

    assert cves.reconcile_cpe(before, {**before, "firmware": "7.0.14"}) == FORTI.replace("11", "14")


def test_a_suffixed_firmware_clears_the_cpe() -> None:
    """NVD drops CVE-2021-41773 for ``2.4.49-ubuntu1``: an exact match is a false all-clear."""
    before = {"vendor": "Fortinet", "model": "100F", "firmware": "7.0.11", "cpe": FORTI}

    assert cves.reconcile_cpe(before, {**before, "firmware": "7.0.14-rc1"}) is None
