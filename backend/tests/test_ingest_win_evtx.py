"""Fixture tests for the Windows Event XML adapter (raw XML -> SecurityEvent)."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any

import pytest

from app.ingest.base import CONTRACT_KEYS
from app.ingest.win_evtx import classify_event, parse_event_xml

FIXTURE = Path(__file__).parent / "fixtures" / "win_evtx" / "events.xml"

SECURITY_PROVIDER = "Microsoft-Windows-Security-Auditing"
SYSMON_PROVIDER = "Microsoft-Windows-Sysmon"


def fixture_text() -> str:
    return FIXTURE.read_text(encoding="utf-8")


def by_id(events: list[dict[str, Any]], event_id: int) -> dict[str, Any]:
    return next(event for event in events if event["meta"]["event_id"] == event_id)


def single_event(
    *,
    event_id: str = "4625",
    provider: str = SECURITY_PROVIDER,
    channel: str = "Security",
    timestamp: str = "2026-11-10T09:14:22.481Z",
    data: str = '<Data Name="TargetUserName">alice</Data>',
) -> str:
    return (
        '<Event xmlns="http://schemas.microsoft.com/win/2004/08/events/event">'
        "<System>"
        f'<Provider Name="{provider}"/>'
        f"<EventID>{event_id}</EventID>"
        f"<Channel>{channel}</Channel>"
        "<Computer>ws01.corp.local</Computer>"
        f'<TimeCreated SystemTime="{timestamp}"/>'
        "</System>"
        f"<EventData>{data}</EventData>"
        "</Event>"
    )


def test_parses_every_event_in_an_events_export() -> None:
    events = parse_event_xml(fixture_text())

    assert len(events) == 10
    assert {event["raw_source"] for event in events} == {"win_evtx"}


def test_events_carry_the_full_contract_shape() -> None:
    events = parse_event_xml(fixture_text())

    for event in events:
        assert tuple(event) == CONTRACT_KEYS
        assert set(event["src"]) == {"ip", "host", "asset_id"}
        assert set(event["dst"]) == {"ip", "host", "asset_id"}
        assert event["ts"].endswith("Z")
        datetime.fromisoformat(event["ts"].replace("Z", "+00:00"))
        assert len(event["id"]) == 26
        assert event["risk_delta"] is not None


def test_security_events_are_mapped_to_types_severity_and_attack() -> None:
    events = parse_event_xml(fixture_text())

    success = by_id(events, 4624)
    assert success["type"] == "other"
    assert success["severity"] == "info"
    assert success["mitre"] is None
    assert success["risk_delta"] == 0.0

    process = by_id(events, 4688)
    assert process["type"] == "other"
    assert process["severity"] == "info"
    assert process["mitre"] is None

    cleared = by_id(events, 1102)
    assert cleared["type"] == "anomaly"
    assert cleared["severity"] == "high"
    assert cleared["mitre"] == {
        "tactic": "defense-evasion",
        "technique_id": "T1070",
        "technique": "Indicator Removal",
    }

    account = by_id(events, 4720)
    assert account["type"] == "anomaly"
    assert account["severity"] == "medium"
    assert account["mitre"]["technique_id"] == "T1136.001"


def test_failed_logon_is_a_low_credential_attack_from_the_remote_ip() -> None:
    event = by_id(parse_event_xml(fixture_text()), 4625)

    assert event["type"] == "credential_attack"
    assert event["severity"] == "low"
    assert event["risk_delta"] == 1.0
    assert event["mitre"] == {
        "tactic": "credential-access",
        "technique_id": "T1110",
        "technique": "Brute Force",
    }
    assert event["src"] == {
        "ip": "203.0.113.44",
        "host": "KALI",
        "asset_id": None,
    }
    assert event["dst"] == {
        "ip": None,
        "host": "dc01.corp.local",
        "asset_id": None,
    }
    assert event["description"] == (
        "failed logon for alice from 203.0.113.44 on dc01.corp.local"
    )
    assert event["meta"] == {
        "event_id": 4625,
        "provider": SECURITY_PROVIDER,
        "channel": "Security",
        "computer": "dc01.corp.local",
        "record_id": 1001,
        "user": "alice",
        "logon_type": "3",
        "process": "C:\\Windows\\System32\\lsass.exe",
        "command_line": None,
        "target": None,
    }


def test_sysmon_context_events_do_not_inflate_risk() -> None:
    events = parse_event_xml(fixture_text())

    for event_id in (1, 3, 22):
        event = by_id(events, event_id)
        assert event["type"] == "other"
        assert event["severity"] == "info"
        assert event["mitre"] is None
        assert event["risk_delta"] == 0.0


def test_sysmon_injection_events_are_malware() -> None:
    event = by_id(parse_event_xml(fixture_text()), 8)

    assert event["type"] == "malware"
    assert event["severity"] == "high"
    assert event["risk_delta"] == 10.0
    assert event["mitre"] == {
        "tactic": "defense-evasion",
        "technique_id": "T1055",
        "technique": "Process Injection",
    }
    assert event["meta"]["target"] == "C:\\Windows\\System32\\lsass.exe"
    assert event["meta"]["process"] == "C:\\Users\\alice\\evil.exe"
    assert event["description"] == (
        "remote thread created: C:\\Windows\\System32\\lsass.exe on ws01.corp.local"
    )


def test_sysmon_dns_query_describes_the_name_not_the_image() -> None:
    event = by_id(parse_event_xml(fixture_text()), 22)

    assert event["meta"]["target"] == "cdn.evil.example"
    assert event["meta"]["process"] == "C:\\Windows\\System32\\powershell.exe"
    assert event["description"] == (
        "DNS query: cdn.evil.example by CORP\\alice on ws01.corp.local"
    )


def test_sysmon_file_create_describes_the_file_not_the_image() -> None:
    raw = single_event(
        event_id="11",
        provider=SYSMON_PROVIDER,
        channel="Microsoft-Windows-Sysmon/Operational",
        data=(
            '<Data Name="Image">C:\\Windows\\System32\\cmd.exe</Data>'
            '<Data Name="TargetFilename">C:\\Users\\alice\\payload.exe</Data>'
        ),
    )

    event = parse_event_xml(raw)[0]
    assert event["meta"]["target"] == "C:\\Users\\alice\\payload.exe"
    assert event["description"] == (
        "file created: C:\\Users\\alice\\payload.exe on ws01.corp.local"
    )


def test_sysmon_network_connection_keeps_both_ips_and_hosts() -> None:
    event = by_id(parse_event_xml(fixture_text()), 3)

    assert event["src"] == {
        "ip": "10.10.4.21",
        "host": "ws01.corp.local",
        "asset_id": None,
    }
    assert event["dst"] == {
        "ip": "192.0.2.88",
        "host": "cdn.evil.example",
        "asset_id": None,
    }
    assert event["meta"]["target"] == "192.0.2.88:4444"
    assert event["description"] == (
        "network connection: 192.0.2.88:4444 by CORP\\alice "
        "from 10.10.4.21 on ws01.corp.local"
    )


def test_unknown_event_degrades_to_other_info() -> None:
    event = by_id(parse_event_xml(fixture_text()), 9999)

    assert event["type"] == "other"
    assert event["severity"] == "info"
    assert event["mitre"] is None
    assert event["risk_delta"] == 0.0
    assert event["description"] == "Windows event 9999 on app01.corp.local"
    assert event["meta"]["provider"] == "Microsoft-Windows-Application-Experience"


def test_a_known_id_from_an_unknown_provider_stays_unmapped() -> None:
    raw = single_event(
        provider="Microsoft-Windows-Kernel-General",
        channel="System",
    )

    event = parse_event_xml(raw)[0]
    assert event["type"] == "other"
    assert event["severity"] == "info"
    assert event["mitre"] is None


def test_timestamps_are_normalised_to_utc_milliseconds() -> None:
    events = parse_event_xml(fixture_text())

    assert events[0]["ts"] == "2026-11-10T09:14:22.481Z"
    assert events[0]["meta"]["record_id"] == 1001


def test_seven_digit_fraction_and_offset_are_converted_to_utc() -> None:
    raw = single_event(timestamp="2026-11-10T12:14:22.4812345+03:00")

    assert parse_event_xml(raw)[0]["ts"] == "2026-11-10T09:14:22.481Z"


def test_single_event_document_without_a_namespace_is_accepted() -> None:
    raw = (
        "<Event>"
        "<System>"
        '<Provider Name="Microsoft-Windows-Sysmon"/>'
        "<EventID>1</EventID>"
        "<Channel>Microsoft-Windows-Sysmon/Operational</Channel>"
        "<Computer>ws01</Computer>"
        '<TimeCreated SystemTime="2026-11-10T09:14:22Z"/>'
        "</System>"
        "<EventData>"
        '<Data Name="Image">C:\\Windows\\System32\\cmd.exe</Data>'
        "</EventData>"
        "</Event>"
    )

    event = parse_event_xml(raw)[0]
    assert event["type"] == "other"
    assert event["meta"]["event_id"] == 1
    assert event["meta"]["provider"] == SYSMON_PROVIDER


def test_events_without_a_timestamp_are_skipped() -> None:
    raw = (
        "<Events>"
        "<Event><System><EventID>4625</EventID></System></Event>"
        f"{single_event()}"
        "</Events>"
    )

    events = parse_event_xml(raw)
    assert len(events) == 1
    assert events[0]["meta"]["event_id"] == 4625


def test_an_events_document_without_events_is_empty() -> None:
    assert parse_event_xml("<Events></Events>") == []


def test_empty_input_returns_an_empty_list() -> None:
    assert parse_event_xml("") == []
    assert parse_event_xml(" \n\t\n ") == []


def test_malformed_xml_raises_value_error() -> None:
    with pytest.raises(ValueError, match="not Windows Event XML"):
        parse_event_xml("this is not xml")


def test_a_xml_document_with_the_wrong_root_raises_value_error() -> None:
    with pytest.raises(ValueError, match="expected an <Event> or <Events> root"):
        parse_event_xml("<Log><Event/></Log>")


def test_raw_source_can_be_overridden() -> None:
    events = parse_event_xml(fixture_text(), raw_source="win-security")
    assert {event["raw_source"] for event in events} == {"win-security"}


def test_event_ids_are_unique_ulids() -> None:
    ids = [event["id"] for event in parse_event_xml(fixture_text())]
    assert len(set(ids)) == len(ids)
    for event_id in ids:
        assert set(event_id) <= set("0123456789ABCDEFGHJKMNPQRSTVWXYZ")


@pytest.mark.parametrize(
    ("event_id", "provider", "channel", "event_type"),
    [
        (4625, SECURITY_PROVIDER, "Security", "credential_attack"),
        (1102, SECURITY_PROVIDER, "Security", "anomaly"),
        (8, SYSMON_PROVIDER, "Microsoft-Windows-Sysmon/Operational", "malware"),
        (1, SYSMON_PROVIDER, "Microsoft-Windows-Sysmon/Operational", "other"),
        # The channel is the fallback when the provider is missing.
        (4625, None, "Security", "credential_attack"),
        # A known id from another family must not reuse the Security mapping.
        (4625, SYSMON_PROVIDER, "Microsoft-Windows-Sysmon/Operational", "other"),
        (4625, None, None, "other"),
        (4625, "Microsoft-Windows-Kernel-General", "System", "other"),
    ],
)
def test_classify_event_uses_the_provider_family(
    event_id: int,
    provider: str | None,
    channel: str | None,
    event_type: str,
) -> None:
    assert classify_event(event_id, provider, channel)[0] == event_type
