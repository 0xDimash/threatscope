"""Contract-shaped sample data."""

EVENT = {
    "id": "evt-1",
    "ts": "2026-12-23T09:15:02.115Z",
    "type": "credential_attack",
    "severity": "high",
    "src": {"ip": "203.0.113.88", "host": None, "asset_id": None},
    "dst": {"ip": "10.10.4.21", "host": "egov-portal", "asset_id": "asset-egov-portal"},
    "description": "184 failed logins for admin in 60 seconds",
    "mitre": {
        "tactic": "credential-access",
        "technique_id": "T1110",
        "technique": "Brute Force",
    },
    "risk_delta": 6.0,
    "raw_source": "zeek",
    "meta": {"attempts": 184, "user": "admin"},
}


def asset(asset_id: str, name: str, **details) -> dict:
    return {
        "id": asset_id,
        "name": name,
        "kind": "server",
        "criticality": 3,
        "district": None,
        "position": {"x": 1.0, "y": 0.0, "z": 2.0},
        "ip": None,
        "tags": [],
        "vendor": None,
        "model": None,
        "firmware": None,
        "cpe": None,
        "interfaces": [],
        "redundancy_group": None,
        **details,
    }


CPE = "cpe:2.3:a:f5:nginx:1.20.0:*:*:*:*:*:*:*"
PORTAL = asset(
    "asset-egov-portal", "Egov Portal", vendor="F5", model="nginx", firmware="1.20.0", cpe=CPE
)
GATEWAY = asset("asset-egov-gateway", "Egov Gateway")
ASSETS = {"assets": [GATEWAY, PORTAL], "links": []}
RISK = {
    "asset_id": "asset-egov-portal",
    "risk": 24.5,
    "state": "elevated",
    "events_24h": 4,
    "last_event_ts": EVENT["ts"],
    "top_types": ["credential_attack"],
}
CVES = {
    "asset_id": "asset-egov-portal",
    "status": "checked",
    "match": "exact",
    "checked_at": "2026-12-23T09:04:23.440Z",
    "total": 2,
    "open": 1,
    "items": [
        {"id": "CVE-2021-23017", "severity": "high", "score": 7.7, "summary": "DNS resolver",
         "published": "2021-06-01", "patched": False},
        {"id": "CVE-2023-44487", "severity": "high", "score": 7.5, "summary": "Rapid reset",
         "published": "2023-10-10", "patched": True},
    ],
}  # fmt: skip
