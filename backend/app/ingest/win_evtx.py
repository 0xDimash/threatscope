"""Windows Event adapter: XML exports -> normalised ``SecurityEvent`` objects.

Windows Event Log is exported as XML by Event Viewer ("Save All Events As XML") and by
``wevtutil qe <channel> /f:xml``. The export has either a single ``<Event>`` root (one
record copied from the details pane) or an ``<Events>`` root containing many ``<Event>``
children. This adapter reads that XML text; it does **not** parse the binary ``.evtx``
container.

Like every adapter this module is a pure function of its input: no database, no network,
no clock except for event ids and no configuration. A record without a parseable
``System/TimeCreated`` is skipped, and an unknown provider/event id degrades to
``other``/``info`` with no ATT&CK attribution — the contract requires both behaviours.

Classification is keyed by **provider family and event id**, not by event id alone:
Security event 4625 and a Sysmon event 4625 are different things. The provider name
(``Microsoft-Windows-Security-Auditing``, ``Microsoft-Windows-Sysmon``) decides the
family; the channel is used as a fallback when the provider element is missing.
"""

from __future__ import annotations

import ipaddress
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any, Optional

from app.ingest.base import Severity, iso_utc, make_event

#: ``(contract type, severity, ATT&CK, human label)``. Mirrored in
#: ``docs/threat-model.md``; keep both in sync.
Rule = tuple[str, Severity, Optional[dict[str, str]], str]

#: Security-Auditing events (channel ``Security``). A single failed logon is ``low``:
#: Windows records every mistyped password, so repetition through the risk engine — not one
#: row — is what makes a brute-force attempt visible.
SECURITY_RULES: dict[int, Rule] = {
    1102: (
        "anomaly",
        "high",
        {
            "tactic": "defense-evasion",
            "technique_id": "T1070",
            "technique": "Indicator Removal",
        },
        "audit log cleared",
    ),
    4624: ("other", "info", None, "successful logon"),
    4625: (
        "credential_attack",
        "low",
        {
            "tactic": "credential-access",
            "technique_id": "T1110",
            "technique": "Brute Force",
        },
        "failed logon",
    ),
    4648: (
        "lateral_movement",
        "medium",
        {
            "tactic": "lateral-movement",
            "technique_id": "T1550",
            "technique": "Use Alternate Authentication Material",
        },
        "explicit credential logon",
    ),
    4688: ("other", "info", None, "process created"),
    4698: (
        "anomaly",
        "medium",
        {
            "tactic": "persistence",
            "technique_id": "T1053.005",
            "technique": "Scheduled Task",
        },
        "scheduled task created",
    ),
    4720: (
        "anomaly",
        "medium",
        {
            "tactic": "persistence",
            "technique_id": "T1136.001",
            "technique": "Local Account",
        },
        "user account created",
    ),
    4728: (
        "credential_attack",
        "high",
        {
            "tactic": "persistence",
            "technique_id": "T1098",
            "technique": "Account Manipulation",
        },
        "member added to a global security group",
    ),
    4732: (
        "credential_attack",
        "high",
        {
            "tactic": "persistence",
            "technique_id": "T1098",
            "technique": "Account Manipulation",
        },
        "member added to a local security group",
    ),
    4756: (
        "credential_attack",
        "high",
        {
            "tactic": "persistence",
            "technique_id": "T1098",
            "technique": "Account Manipulation",
        },
        "member added to a universal security group",
    ),
}

#: Sysmon events (provider ``Microsoft-Windows-Sysmon``). Process/file/DNS records are
#: context, not verdicts: mapping every process start to an attack type would flood the
#: timeline and inflate risk. Injection-flavoured events are the ones that carry a verdict.
SYSMON_RULES: dict[int, Rule] = {
    1: ("other", "info", None, "process created"),
    3: ("other", "info", None, "network connection"),
    8: (
        "malware",
        "high",
        {
            "tactic": "defense-evasion",
            "technique_id": "T1055",
            "technique": "Process Injection",
        },
        "remote thread created",
    ),
    10: (
        "malware",
        "high",
        {
            "tactic": "defense-evasion",
            "technique_id": "T1055",
            "technique": "Process Injection",
        },
        "process memory accessed",
    ),
    11: ("other", "info", None, "file created"),
    22: ("other", "info", None, "DNS query"),
    25: (
        "malware",
        "high",
        {
            "tactic": "defense-evasion",
            "technique_id": "T1055",
            "technique": "Process Injection",
        },
        "process tampering detected",
    ),
}

DEFAULT_TYPE = "other"
DEFAULT_SEVERITY: Severity = "info"

#: Per-event description target. A Sysmon DNS record has both ``Image`` and
#: ``QueryName``; showing the image there would hide the domain that was resolved.
_TARGET_FIELDS_BY_EVENT: dict[int, tuple[str, ...]] = {
    1: ("Image",),
    8: ("TargetImage", "SourceImage"),
    10: ("TargetImage", "SourceImage"),
    11: ("TargetFilename",),
    22: ("QueryName",),
    4688: ("NewProcessName",),
    4698: ("TaskName",),
}

#: Fallback for events without a specific target rule.
_TARGET_FIELDS = (
    "NewProcessName",
    "Image",
    "TargetFilename",
    "QueryName",
    "SourceImage",
    "TaskName",
    "ServiceFileName",
)

#: EventData fields that hold the actor, in priority order.
_USER_FIELDS = ("TargetUserName", "SubjectUserName", "User")

# Windows SystemTime is often ``...4812345Z`` (100 ns ticks); datetime only needs
# microseconds, so trim anything after the sixth fractional digit.
_LONG_FRACTION = re.compile(r"^(?P<head>.*\.\d{6})\d+(?P<tail>.*)$")


def parse_event_xml(raw: str, *, raw_source: str = "win_evtx") -> list[dict[str, Any]]:
    """Parse a Windows Event XML export into ``SecurityEvent`` dicts.

    Empty or blank input yields an empty list. Text that is not XML, or XML whose root is
    neither ``<Event>`` nor ``<Events>``, raises ``ValueError``: that is a wrong input
    format, not a bad record inside an otherwise valid capture.
    """
    if not raw or not raw.strip():
        return []

    text = raw.lstrip("\ufeff")
    try:
        root = ET.fromstring(text)
    except ET.ParseError as exc:
        raise ValueError(f"not Windows Event XML: {exc}") from exc

    name = _local_name(root.tag)
    if name == "Event":
        nodes = [root]
    elif name == "Events":
        nodes = [child for child in root if _local_name(child.tag) == "Event"]
    else:
        raise ValueError(
            "not Windows Event XML: expected an <Event> or <Events> root, "
            f"got <{name or 'unknown'}>"
        )

    events: list[dict[str, Any]] = []
    for node in nodes:
        event = _event_to_security_event(node, raw_source=raw_source)
        if event is not None:
            events.append(event)
    return events


def classify_event(
    event_id: Optional[int],
    provider: Optional[str],
    channel: Optional[str],
) -> tuple[str, Severity, Optional[dict[str, Any]]]:
    """Map a Windows event to ``(type, severity, mitre)``.

    The provider family disambiguates the id: Security 4625 and Sysmon 4625 are not the
    same event. Unknown families, providers and ids degrade to ``other``/``info``/``None``.
    """
    rule = _rule_for(event_id, provider, channel)
    if rule is None:
        return DEFAULT_TYPE, DEFAULT_SEVERITY, None
    event_type, severity, mitre, _label = rule
    return event_type, severity, dict(mitre) if mitre is not None else None


def _event_to_security_event(
    node: ET.Element, *, raw_source: str
) -> Optional[dict[str, Any]]:
    """Convert one ``<Event>`` element to a ``SecurityEvent``, or ``None`` if unusable."""
    system = _child(node, "System")
    if system is None:
        return None

    event_id = _number(_child_text(system, "EventID"))
    numeric_id = event_id if isinstance(event_id, int) else None
    provider = _attribute(_child(system, "Provider"), "Name")
    channel = _child_text(system, "Channel")
    computer = _child_text(system, "Computer")
    record_id = _number(_child_text(system, "EventRecordID"))

    epoch = _epoch_from_system_time(_attribute(_child(system, "TimeCreated"), "SystemTime"))
    if epoch is None:
        return None

    data = _event_data(node)
    rule = _rule_for(numeric_id, provider, channel)
    if rule is None:
        event_type, severity, mitre, label = DEFAULT_TYPE, DEFAULT_SEVERITY, None, None
    else:
        event_type, severity, mitre, label = rule
        mitre = dict(mitre) if mitre is not None else None

    src, dst = _endpoints(numeric_id, provider, channel, data, computer)
    user = _first_text(data, _USER_FIELDS)
    process = _first_text(data, ("NewProcessName", "Image", "ProcessName", "SourceImage"))
    target = _target_for(numeric_id, data)
    description = _describe(label, event_id, user, target, src.get("ip"), computer)

    return make_event(
        event_type=event_type,
        severity=severity,
        ts=iso_utc(epoch),
        src=src,
        dst=dst,
        description=description,
        raw_source=raw_source,
        mitre=mitre,
        meta={
            "event_id": event_id,
            "provider": provider,
            "channel": channel,
            "computer": computer,
            "record_id": record_id,
            "user": user,
            "logon_type": _text(data.get("LogonType")),
            "process": process,
            "command_line": _text(data.get("CommandLine")),
            "target": target,
        },
    )


def _rule_for(
    event_id: Optional[int], provider: Optional[str], channel: Optional[str]
) -> Optional[Rule]:
    family = _provider_family(provider, channel)
    if family == "sysmon":
        return SYSMON_RULES.get(event_id) if event_id is not None else None
    if family == "security":
        return SECURITY_RULES.get(event_id) if event_id is not None else None
    return None


def _provider_family(provider: Optional[str], channel: Optional[str]) -> Optional[str]:
    provider_l = (provider or "").strip().lower()
    channel_l = (channel or "").strip().lower()
    if "sysmon" in provider_l or "sysmon" in channel_l:
        return "sysmon"
    if "security-auditing" in provider_l or channel_l == "security":
        return "security"
    return None


def _endpoints(
    event_id: Optional[int],
    provider: Optional[str],
    channel: Optional[str],
    data: dict[str, Optional[str]],
    computer: Optional[str],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Pick source and destination for the event's own semantics.

    Logon events carry the remote ``IpAddress``/``WorkstationName`` in ``EventData``, so
    the source is the authenticating host. Sysmon network connections name both sides.
    Everything else happens *on* the computer and only sets ``dst.host``.
    """
    src: dict[str, Any] = {}
    dst: dict[str, Any] = {"host": computer}

    if _provider_family(provider, channel) == "sysmon" and event_id == 3:
        src["ip"] = _ip(data.get("SourceIp"))
        src["host"] = _text(data.get("SourceHostname"))
        dst["ip"] = _ip(data.get("DestinationIp"))
        dst["host"] = _text(data.get("DestinationHostname")) or computer
        return src, dst

    if event_id in {4624, 4625, 4648}:
        src["ip"] = _ip(data.get("IpAddress"))
        src["host"] = _text(data.get("WorkstationName"))
    return src, dst


def _describe(
    label: Optional[str],
    event_id: Any,
    user: Optional[str],
    target: Optional[str],
    source_ip: Optional[str],
    computer: Optional[str],
) -> str:
    parts: list[str] = [label or _fallback_label(event_id)]
    if target:
        parts[-1] += f": {target}"
    if user:
        parts.append(f"by {user}" if target else f"for {user}")
    if source_ip:
        parts.append(f"from {source_ip}")
    if computer:
        parts.append(f"on {computer}")
    return " ".join(parts)


def _fallback_label(event_id: Any) -> str:
    return f"Windows event {event_id}" if event_id is not None else "Windows event"


def _target_for(event_id: Optional[int], data: dict[str, Optional[str]]) -> Optional[str]:
    if event_id == 3:
        address = _text(data.get("DestinationIp"))
        port = _text(data.get("DestinationPort"))
        if address and port:
            return f"{address}:{port}"
        return address
    fields = _TARGET_FIELDS_BY_EVENT.get(event_id, _TARGET_FIELDS)
    return _first_text(data, fields)


def _event_data(node: ET.Element) -> dict[str, Optional[str]]:
    """Collect ``EventData/Data[@Name]`` as a name -> text mapping."""
    container = _child(node, "EventData")
    if container is None:
        return {}
    data: dict[str, Optional[str]] = {}
    for child in container:
        if _local_name(child.tag) != "Data":
            continue
        name = child.get("Name")
        if name:
            data[name] = _text(child.text)
    return data


def _epoch_from_system_time(value: Optional[str]) -> Optional[float]:
    """Parse ``System/TimeCreated/@SystemTime`` into a UTC epoch."""
    text = _text(value)
    if text is None:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    match = _LONG_FRACTION.match(text)
    if match:
        text = match.group("head") + match.group("tail")
    if len(text) >= 5 and text[-5] in "+-" and text[-4:].isdigit():
        text = f"{text[:-2]}:{text[-2:]}"
    try:
        moment = datetime.fromisoformat(text)
    except ValueError:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.timestamp()


def _child(element: Optional[ET.Element], name: str) -> Optional[ET.Element]:
    if element is None:
        return None
    for child in element:
        if _local_name(child.tag) == name:
            return child
    return None


def _child_text(element: Optional[ET.Element], name: str) -> Optional[str]:
    child = _child(element, name)
    return _text(child.text) if child is not None else None


def _attribute(element: Optional[ET.Element], name: str) -> Optional[str]:
    return _text(element.get(name)) if element is not None else None


def _local_name(tag: Any) -> str:
    if not isinstance(tag, str):
        return ""
    return tag.rsplit("}", 1)[-1]


def _first_text(
    data: dict[str, Optional[str]], names: tuple[str, ...]
) -> Optional[str]:
    for name in names:
        text = _text(data.get(name))
        if text is not None:
            return text
    return None


def _number(value: Any) -> Any:
    text = _text(value)
    if text is None:
        return None
    return int(text) if text.isdigit() else text


def _ip(value: Any) -> Optional[str]:
    text = _text(value)
    if text is None:
        return None
    try:
        ipaddress.ip_address(text)
    except ValueError:
        return None
    return text


def _text(value: Any) -> Optional[str]:
    if value is None:
        return None
    text = str(value).strip()
    return text or None
