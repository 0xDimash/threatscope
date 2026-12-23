# Threat model & classification

**Status:** draft v0.3 — owned by Cyber A. Describes the *security meaning* of the data that
`docs/api-contract.md` only describes *structurally*. If the two disagree, the contract wins
and this file is wrong.

## Scope of this phase

Implemented: mapping a raw source event to a contract `type`, a `severity`, an optional MITRE
ATT&CK technique, and a `risk_delta` — for Zeek `notice.log`, Suricata `eve.json` alerts,
RFC 3164 / RFC 5424 syslog, and Windows Event XML. Also implemented: resolving event endpoints
to inventory assets including secondary interface addresses (`backend/app/services/mapping.py`),
accumulating events into a per-asset `RiskState` (`backend/app/services/risk.py`,
`risk_snapshots`), calculating likely attack paths across physical and logical topology layers
(`backend/app/services/topology.py`), tracking per-device CVE exposure from NVD
(`backend/app/ingest/cve.py`, `backend/app/services/cves.py`), and generating advisory event
assessments (`backend/app/services/analysis.py`).

Not implemented yet: correlation into incidents. Kill-chain progress is derived directly from
event types (below), but it does not yet group events into a single narrative incident.

## Severity scale

Severity answers "how much does this single event matter for the asset it hit". It is a
property of the event, not of the asset — criticality weighting happens in the risk engine.

| Severity | Meaning | `risk_delta` |
|---|---|---:|
| `info` | Context only: captured for the timeline, no defensive action implied. | 0.0 |
| `low` | Weak signal or a single failed attempt; expected background noise. | 1.0 |
| `medium` | Successful-looking or repeated activity against one target. | 4.0 |
| `high` | Credible attempt to gain access, execute code, or establish a channel. | 10.0 |
| `critical` | Confirmed compromise or destructive impact (ransomware, exfiltration). | 25.0 |

`risk_delta` is a contribution on the contract's 0..100 risk scale, before asset-criticality
weighting. Values are intentionally spaced so that a few `high` events cannot alone saturate an
asset, while a `critical` event is visible immediately.

## Risk model

Implemented in `backend/app/services/risk.py` (pure arithmetic, no database) and called once per
successful ingest batch by `repository.ingest_events`. Every destination asset touched by the
batch gets a new `risk_snapshots` row; assets that were not in the batch keep their previous
snapshot, so ingest cost does not grow with the size of the city.

### Formula

```
risk(asset) = min(100, Σ risk_delta × W(criticality) × D(age))
```

over the events whose destination is the asset and whose timestamp is inside the last 24 hours:

| Term | Definition | Values |
|---|---|---|
| `W(c)` | `0.5 + c / 5` | criticality 1 → 0.7, 3 → 1.1, 5 → 1.5 |
| `D(a)` | `0.5 ** (a / 6)` | age 0 h → 1.0, 6 h → 0.5, 12 h → 0.25, 24 h → 0.0625 |
| window | wall-clock time, 24 h | events older than 24 h are ignored entirely |
| clamp | `0..100` | the sum cannot exceed the contract's scale |

**Why these constants.** The weight makes the same event 2.1× as expensive on a criticality-5
asset as on a criticality-1 one, without letting criticality alone dominate: a `critical`
event on a crown jewel contributes 37.5, not 100. The six-hour half-life keeps a burst visible
for roughly one shift; a single critical event falls back below the `ok` boundary after about
5.5 quiet hours, while sustained activity keeps re-arming the score. A `medium` event on a
criticality-5 asset contributes 6.0, so background scanning alone needs repetition to matter.

A timestamp slightly in the future is treated as age zero, not as a bonus.

**`events_24h`** counts every event in the window, including `info` events that contribute
zero risk. **`top_types`** is the three most frequent event types in the window, ties broken
alphabetically, as a `list[str]`. The snapshot's `ts` is the moment the scoring pass ran.

### Asset states

| Score | `RiskState.state` | Meaning |
|---|---|---|
| `0 ≤ risk < 20` | `ok` | background noise or no recent events |
| `20 ≤ risk < 50` | `elevated` | something is happening; keep watching |
| `50 ≤ risk < 80` | `critical` | credible, sustained or high-impact activity |
| `80 ≤ risk ≤ 100` | `compromised` | the asset is effectively lost |

A `critical` event does **not** clamp the asset to `compromised`; it goes through accumulation
and decay like everything else, so the state can recover. That was the open question from the
previous phase — the answer is "accumulate, do not latch".

### City-wide threat level

`GET /api/state.threat_level` is derived from the **highest latest asset score**, not from the
worst event severity in the window. It can therefore go back down after a quiet period.

| Peak latest score | `threat_level` |
|---|---|
| `0 ≤ peak < 20` | `low` |
| `20 ≤ peak < 40` | `guarded` |
| `40 ≤ peak < 60` | `elevated` |
| `60 ≤ peak < 80` | `high` |
| `80 ≤ peak ≤ 100` | `severe` |

`counts` remains a plain severity fold over the whole event store. `compromised_assets` counts
assets whose latest snapshot is `compromised`.

### Per-batch behaviour

- Scoring runs after the batch is stored and flushed, before the transaction commits.
- Only assets named in the batch's `dst.asset_id` are rescored. Events are scored by their
  destination, which is what the contract's `RiskState` describes.
- A batch costs a constant number of queries — criticalities, events in the window, previous
  snapshots — never one query per event.
- Duplicate event ids are skipped and do not trigger a rescore.
- The WebSocket layer emits one throttled `{"kind": "risk", "data": RiskState}` frame per asset
  whose score changed, using the same ~1/s gate as the `state` frame.
- The window is anchored at wall-clock "now". Replaying a capture older than 24 hours is stored
  and visible in the timeline, but scores zero until it is replayed with fresh timestamps. The
  simulator emits `now`, so a live demo is unaffected.

## Kill-chain progress

`GET /api/state.kill_chain` is no longer a placeholder. `backend/app/services/kill_chain.py`
maps each contract event **type** to one stage and reports progress as
`min(1, count_in_stage / 5)`, rounded to two decimals. The count uses the same 24-hour
wall-clock window as the risk model, so the meters describe what is happening now and can fall
again — an old capture does not leave the chain permanently "complete".

| Stage | Contract event types |
|---|---|
| `reconnaissance` | `recon`, `port_scan` |
| `initial_access` | `phishing`, `credential_attack`, `web_attack` |
| `c2` | `malware`, `c2_beacon` |
| `exploitation` | `exploitation`, `ransomware` |
| `lateral_movement` | `lateral_movement` |
| `impact` | `ddos`, `defacement`, `data_exfiltration`, `scada_intrusion` |

Five events in a stage take its meter to 1.0; one event reads 0.2. Stages with no matching
events are still present with `0.0`, so the API shape never changes. Unknown or missing types
are ignored — a type we cannot interpret must not advance the chain. This is a *progress
indicator*, not an incident: it does not claim that five recon events are one coherent attack.

## Zeek `notice.log` mapping

Implemented in `backend/app/ingest/zeek.py` (`NOTICE_RULES`). Matching is by **prefix**,
longest prefix first, so `HTTP::SQL_Injection_Victim` matches `HTTP::SQL_Injection`.

| Zeek notice prefix | Contract `type` | Severity | ATT&CK | Tactic |
|---|---|---|---|---|
| `Scan::Port_Scan` | `port_scan` | medium | T1046 Network Service Discovery | discovery |
| `Scan::VulnerabilityScan` | `recon` | medium | T1595 Active Scanning | reconnaissance |
| `Scan::Address_Scan` | `recon` | low | T1595 Active Scanning | reconnaissance |
| `SSH::Password_Guessing` | `credential_attack` | high | T1110 Brute Force | credential-access |
| `SSH::Bruteforce` | `credential_attack` | high | T1110 Brute Force | credential-access |
| `HTTP::SQL_Injection` | `web_attack` | high | T1190 Exploit Public-Facing Application | initial-access |
| `HTTP::Directory_Traversal` | `web_attack` | medium | T1083 File and Directory Discovery | discovery |
| `C2::` | `c2_beacon` | high | T1071 Application Layer Protocol | command-and-control |
| `DNS::Tunnel` | `c2_beacon` | high | T1071 Application Layer Protocol | command-and-control |
| `Policy::` | `policy_violation` | low | — | — |
| `Weird::` | `anomaly` | low | — | — |
| `CaptureLoss::` | `anomaly` | info | — | — |

Unmapped notices become `type: "other"`, `severity: "info"`, `mitre: null`, `risk_delta: 0.0`.
Rationale: an unrecognised notice must never inflate an asset's risk, and the frontend is
required to render `other` gracefully. Add a row here and in `NOTICE_RULES` together.

## Suricata `eve.json` mapping

Implemented in `backend/app/ingest/suricata.py`. Suricata writes NDJSON, one record per line;
only records with an `alert` object become events. `flow`, `dns`, `http` and `stats` records
describe traffic rather than a detection, so they are skipped — mapping them would flood the
timeline with noise.

**Rule level → severity.** Suricata's numeric `alert.severity` is 1 (most severe) to 255:

| `alert.severity` | Contract severity | Rationale |
|---|---|---|
| 1 | `high` | The rule author's worst level, but one IDS alert is not a confirmed compromise — never promoted to `critical` by the adapter. |
| 2 | `medium` | |
| 3 | `low` | |
| ≥ 4, absent, unparseable | `info` | Context only; must not inflate risk. |

**Category → type.** Matching is case-insensitive on `alert.category`; anything unknown
degrades to `other`.

| `alert.category` | Contract `type` |
|---|---|
| Detection of a Network Scan | `port_scan` |
| Attempted Recon | `recon` |
| Web Application Attack, Exploit Kit Activity Detected | `web_attack` |
| Attempted / Successful Administrator Privilege Gain | `credential_attack` |
| Attempted / Successful User Privilege Gain | `credential_attack` |
| Attempted Credential Theft, Credential Theft | `credential_attack` |
| Attempted / Denial of Service | `ddos` |
| A Network Trojan was Detected, Targeted Malicious Activity was Detected | `malware` |
| Command and Control, Malware Command and Control Activity Detected | `c2_beacon` |
| Attempted Information Leak, Information Leak | `data_exfiltration` |
| Potential Corporate Privacy Violation | `policy_violation` |
| Misc activity, Potentially Bad Traffic, Generic Protocol Command Decode, Unusual Client Port, Unknown Traffic | `anomaly` |

**ATT&CK attribution.** The rule's own `alert.metadata` wins when present: `mitre_technique_id`,
`mitre_technique_name` and `mitre_tactic_name` (Suricata ships these as single-element lists).
Tactic names are normalised to the contract's kebab-case (`"Initial Access"` →
`initial-access`). Without rule metadata the type's default applies:

| Type | Technique | Tactic |
|---|---|---|
| `port_scan` | T1046 Network Service Discovery | discovery |
| `recon` | T1595 Active Scanning | reconnaissance |
| `credential_attack` | T1110 Brute Force | credential-access |
| `web_attack` | T1190 Exploit Public-Facing Application | initial-access |
| `c2_beacon` | T1071 Application Layer Protocol | command-and-control |
| `data_exfiltration` | T1041 Exfiltration Over C2 Channel | exfiltration |
| `malware` | T1204 User Execution | execution |
| `ddos` | T1498 Network Denial of Service | impact |

A rule that names a technique but no tactic gets `mitre: null`: the contract's MITRE object
requires all three fields, and inventing a tactic would be a false claim.

## Asset mapping

Implemented in `backend/app/services/mapping.py`, applied once in
`repository.add_events` before insert. Adapters stay pure: they emit IPs and host names, the
lookup turns them into `asset_id`s.

| Step | Rule |
|---|---|
| 1 | Exact `ip` match against an asset's `ip` wins. |
| 2 | Otherwise, `ip` inside a CIDR-valued asset (`10.30.0.0/16`). Exact matches are checked first, so a host address always beats a range. |
| 3 | Otherwise, `host` matched (case-insensitively, trailing dot ignored) against the asset id, the id without its `asset-` prefix, the display name, and the slugified display name — `egov-portal`, `Egov Portal`, `asset-egov-portal` all resolve to `asset-egov-portal`. |
| — | Unknown endpoints stay `null`. A guessed asset would draw the arc on the wrong building. |
| — | An `asset_id` already set by the adapter or the simulator is never overwritten: the producer knows more than the lookup does. |
| — | Duplicate IPs resolve deterministically to the lowest asset id, so two runs of the same capture agree. |

No fuzzy matching, no DNS: a wrong arc is worse than a missing one. If a source only knows
host names that the inventory does not carry, the fix is an inventory alias, not a heuristic.

## Syslog mapping

Implemented in `backend/app/ingest/syslog.py` (`parse_syslog`). The parser accepts RFC 3164
(no year) and RFC 5424 timestamps and normalises both to ISO-8601 UTC. Lines that do not match
a known pattern, or that cannot be parsed, are skipped and never raise.

| Syslog pattern | Contract `type` | Severity | ATT&CK | Tactic |
|---|---|---|---|---|
| sshd `Failed password` / `Invalid user` | `credential_attack` | high | T1110 Brute Force | credential-access |
| sshd `Accepted password` / `Accepted publickey` after prior failure from same IP (same batch) | `credential_attack` | high | T1110 Brute Force | credential-access |
| iptables / ufw `BLOCK` or `DROP` lines, many destination ports from one source | `port_scan` | medium | T1046 Network Service Discovery | discovery |
| sudo / su authentication failure | `credential_attack` | low | T1110 Brute Force | credential-access |

Notes:

- "Many destination ports" uses a threshold of 5 distinct destination ports per
  `(src_ip, dst_ip)` pair within the parsed batch; one `port_scan` event is emitted when the
  threshold is crossed.
- A successful sshd login with no prior failure from the same IP in the batch is not emitted as
  a threat event.
- RFC 3164 timestamps have no year; the parser assigns the current UTC year and rolls back one
  year if the result would be more than a day in the future.

## Windows Event XML mapping

Implemented in `backend/app/ingest/win_evtx.py` (`parse_event_xml`). It reads the XML text
produced by Event Viewer ("Save All Events As XML") and by
`wevtutil qe <channel> /f:xml`; it does **not** read the binary `.evtx` container. Both an
`<Event>` root (one record copied from the details pane) and an `<Events>` root (a saved
export) are accepted. Records without a parseable `System/TimeCreated` are skipped; malformed
XML or a root that is neither `<Event>` nor `<Events>` raises `ValueError`, because that is an
input-format error rather than bad telemetry.

Classification is by **provider family + event id**, never by event id alone. The provider
name (`Microsoft-Windows-Security-Auditing`, `Microsoft-Windows-Sysmon`) selects the family,
with the channel (`Security`, `Microsoft-Windows-Sysmon/Operational`) as the fallback when the
provider element is missing. Security 4625 and Sysmon 4625 are different events, so an id is
not interpreted without its family. Unknown providers, families and ids degrade to
`other` / `info` / `mitre: null` / `risk_delta: 0.0`.

**Security-Auditing (`Security` channel).**

| Event ID | Meaning | Contract `type` | Severity | ATT&CK | Tactic |
|---|---|---|---|---|---|
| 4624 | Successful logon | `other` | info | — | — |
| 4625 | Failed logon | `credential_attack` | low | T1110 Brute Force | credential-access |
| 4648 | Explicit credential logon | `lateral_movement` | medium | T1550 Use Alternate Authentication Material | lateral-movement |
| 4688 | Process created | `other` | info | — | — |
| 4698 | Scheduled task created | `anomaly` | medium | T1053.005 Scheduled Task | persistence |
| 4720 | User account created | `anomaly` | medium | T1136.001 Local Account | persistence |
| 4728 | Member added to a global security group | `credential_attack` | high | T1098 Account Manipulation | persistence |
| 4732 | Member added to a local security group | `credential_attack` | high | T1098 Account Manipulation | persistence |
| 4756 | Member added to a universal security group | `credential_attack` | high | T1098 Account Manipulation | persistence |
| 1102 | Audit log cleared | `anomaly` | high | T1070 Indicator Removal | defense-evasion |

**Sysmon (`Microsoft-Windows-Sysmon/Operational` channel).**

| Event ID | Meaning | Contract `type` | Severity | ATT&CK | Tactic |
|---|---|---|---|---|---|
| 1 | Process created | `other` | info | — | — |
| 3 | Network connection | `other` | info | — | — |
| 8 | CreateRemoteThread | `malware` | high | T1055 Process Injection | defense-evasion |
| 10 | ProcessAccess | `malware` | high | T1055 Process Injection | defense-evasion |
| 11 | File created | `other` | info | — | — |
| 22 | DNS query | `other` | info | — | — |
| 25 | ProcessTampering | `malware` | high | T1055 Process Injection | defense-evasion |

Notes:

- A single 4625 is `low`, not `high`: Windows records every mistyped password, so one row is
  weak signal. Repetition accumulates through the risk engine; the adapter does not promote a
  lone failure to a credible attack.
- Process, file and DNS records are **context**, not verdicts. Mapping every process start or
  DNS lookup to an attack type would flood the timeline and inflate risk, so only the
  injection-flavoured Sysmon events (8, 10, 25) carry one.
- `System/Computer` becomes `dst.host`. Logon events put `EventData/IpAddress` and
  `WorkstationName` in `src`; Sysmon 3 uses `SourceIp` / `DestinationIp` and their hostnames.
  Only valid IP strings are copied, never `-`.
- `meta` keeps `event_id`, `provider`, `channel`, `computer`, `record_id`, `user`,
  `logon_type`, `process`, `command_line` and `target` so an analyst can pivot back to the
  source record.
- `SystemTime` is normalised to ISO-8601 UTC milliseconds. Windows writes 100 ns fractions
  (seven digits); the parser truncates them to microseconds before formatting.

## Data hygiene rules

- One malformed row must never drop a capture: rows with an unparseable `ts` are skipped.
- Zeek's `-` (unset) and `(empty)` tokens become `null`, never `""`.
- `src`/`dst` prefer the notice's own columns and fall back to the flow endpoints
  (`id.orig_h`/`id.resp_h`), because notice types differ in which columns they populate.
- Raw adapter extras (`note`, `uid`, `sub`, `proto`) go into `meta`, never into typed fields.
- Truncated or non-JSON `eve.json` lines are skipped, never raised: a bound capture can end
  mid-line, and that must not lose the alerts before it.
- Suricata `flow_id`, `signature_id`, `category`, `rev`, `proto`, `app_proto` go into `meta`
  so an analyst can pivot back to the raw record.
- Windows Event `EventData/Data` values are read by their `Name`, not by position; empty or
  missing fields become `null`. The provider family decides the mapping, so an unknown
  provider cannot inherit the Security table by coincidence of id.

## Demo scenario

`simulator/scenarios/ransomware-municipal.json` is a recorded, deterministic attack for
demos and thesis defence. It plays 40 events over 180 seconds (3m00s) against the eight
assets visible in the built-in room:

`asset-municipal-dc`, `asset-egov-gateway`, `asset-egov-portal`, `asset-akimat-portal`,
`asset-open-data-portal`, `asset-citizen-registry-db`, `asset-cctv-network`,
`asset-transit-onay`.

The story walks the kill chain in contract order
(`reconnaissance → initial_access → c2 → exploitation → lateral_movement → impact`).
Every stage has at least five events, so the kill-chain meter reaches 1.0 for each stage
(`STAGE_SATURATION = 5` in `backend/app/services/kill_chain.py`).

| Stage | Time | Events | What it proves |
|---|---:|---:|---|
| reconnaissance | 2–34s | 12 | External `203.0.113.0/24` hosts run active scanning and focused port scans across the public/perimeter surface (T1595, T1046). |
| initial_access | 40–72s | 7 | Phishing lures reach portal operators, then password spraying / credential stuffing and a web exploit land on `asset-egov-portal` (T1566, T1110, T1190). |
| c2 | 78–102s | 5 | The compromised portal (`src.asset_id = asset-egov-portal`) beacons over HTTPS through the gateway (T1071), proving internal-source arcs. |
| exploitation | 108–124s | 5 | Ransomware is deployed on the portal, gateway, municipal DC and transit management host (T1486), mapped to the `exploitation` kill-chain stage. |
| lateral_movement | 130–150s | 6 | The attacker pivots portal → gateway → municipal DC, then reaches the citizen registry, CCTV segment and open data portal via remote services (T1021). |
| impact | 156–180s | 5 | Citizen records are staged and exfiltrated from `asset-citizen-registry-db` (T1041), while a DDoS hits the open data portal (T1498). |

### Timeline data

The drill-down timeline (Design) reads the same scenario. It draws one row per stage in
`KILL_CHAIN_STAGES` order and a detail row from `mitre.technique_id` + `mitre.technique`; an
explicit `null` `mitre` is rendered as a dash. The event-type → stage mapping is exactly
`STAGE_BY_TYPE` in `backend/app/services/kill_chain.py`, so the two must change together:

| Stage | Event types | `raw_source` values in the recorded scenario |
|---|---|---|
| `reconnaissance` | `recon`, `port_scan` | `zeek`, `suricata` |
| `initial_access` | `phishing`, `credential_attack`, `web_attack` | `syslog`, `win_evtx`, `suricata` |
| `c2` | `malware`, `c2_beacon` | `zeek`, `suricata` |
| `exploitation` | `exploitation`, `ransomware` | `win_evtx` |
| `lateral_movement` | `lateral_movement` | `win_evtx`, `syslog` |
| `impact` | `ddos`, `defacement`, `data_exfiltration`, `scada_intrusion` | `suricata`, `syslog` |

Each step in the scenario carries a `source` (`zeek`, `suricata`, `syslog` or `win_evtx`), and
`simulator/simulate.py` copies it to `raw_source`, so a replay shows mixed provenance instead
of forty identical simulator rows. Every step carries a complete `mitre` object; a step with
`mitre: null` remains valid and the timeline shows a dash.

Run it deterministically:

```bash
make reset-db
# terminal 1
make dev-backend
# terminal 2
python3 simulator/simulate.py --scenario ransomware-municipal --speed 4
```

`--stdout` emits NDJSON without sleeping, so the same scenario can be saved as a replay file.
Event ids are `scn-<scenario>-<run epoch>-<step index>`, so replaying the scenario creates
fresh rows instead of being deduplicated by the repository.

## Likely attack path

Implemented in `backend/app/services/topology.py` (`attack_path`, pure graph calculation with no
database access) and exposed via `POST /api/investigations`.

### Calculated, not observed

Sensors (Zeek, Suricata, syslog, Windows Event Log) report who acted (`src`) and who was hit
(`dst`), not which intermediate switches, firewalls, or routers forwarded the traffic. ThreatScope
therefore **calculates** the path as the unweighted shortest route (breadth-first search) over the
recorded inventory links, breaking ties deterministically by asset id so the same event always
yields the same route. Every UI view and report must label this path as **likely**, never
observed.

### Physical and logical layers

Inventory links carry a `layer` field (`physical` or `logical`, defaulting to `logical`) because
cabling and IP reachability rarely match one-to-one:

- **`physical`:** cable connections between ports/interfaces as patched.
- **`logical`:** host-to-host reachability / communication links.

`POST /api/investigations` computes both layers independently and returns both `physical` and
`logical` results. Nodes with `kind` in `{"external", "district"}` are never used as
intermediate hops between internal hosts.

### Redundant pairs

Assets that form an HA pair share a `redundancy_group` string (for example, `perimeter-ha` on
the active and standby firewalls).

- On the **`logical`** layer, all members of a `redundancy_group` collapse into a single canonical
  graph node (lowest asset id) so the pair counts as one logical hop. When an event names a
  specific member as `src` or `dst`, that endpoint keeps its own asset id in `hops`.
- On the **`physical`** layer, members are not collapsed because each unit has its own cables.
- On both layers, other members of any `redundancy_group` touched by `hops` are listed in
  `alternates`, signalling that traffic may have crossed the standby/peer unit instead.

### Source, target, perimeter and exposed neighbours

| Case | Result `status` | Behaviour |
|---|---|---|
| Missing or unknown `dst.asset_id` | `target_unknown` | Stops immediately; never guesses a destination. |
| Unmapped internal IP, missing IP, or unparseable IP in `src` | `source_unknown` | Stops immediately; unmapped internal hosts are never guessed. |
| External `src` (`kind == "external"` or unmapped non-internal IP) | `routed` / `no_route` | Sets `from_outside: true` and starts BFS from the **perimeter** — all non-external/non-district assets linked to an `external` asset (collected across both layers). |
| Known internal `src` and `dst` with a connecting path | `routed` | Shortest path from `src` to `dst` on the requested layer. |
| Known endpoints with no path on the requested layer | `no_route` | Empty `hops`, `alternates`, and `exposed`. |

For a `routed` path, `exposed` lists every direct graph neighbour of each hop on that layer
(excluding nodes already in `hops` or `alternates`), recording `{"asset_id", "via"}` to show
adjacent devices reachable from the traversed path.

### Limits (plain words for the thesis)

- **Calculated heuristic, not packet telemetry:** a shortest path over inventory links cannot
  prove which device or active/standby firewall packets actually crossed.
- **No routing, ACL, or VLAN enforcement:** links are treated as undirected edges regardless of
  `link.kind` (`network`, `dependency`, `dataflow`), firewall policies, NAT, or VLAN isolation.
- **Inventory-dependent:** missing or outdated links produce wrong routes or `no_route`.
- **Outbound external targets:** events aimed at an unmapped public IP (such as outbound C2 or
  exfiltration with `dst.asset_id = null`) return `target_unknown` rather than tracing an
  egress path to the perimeter.

## CVE exposure

Implemented in `backend/app/ingest/cve.py` (extraction) and `backend/app/services/cves.py`
(NVD lookup, caching, and exposure evaluation), exposed via `/api/assets/{id}/cves*`,
`/api/vulnerabilities`, and `POST /api/investigations`.

### Extraction and matching

`with_cves()` scans an event's `description` and `meta` values (and Suricata's
`alert.metadata.cve`) for CVE identifiers (`CVE-YYYY-NNNN...`, normalizing `_` or spaces to `-`)
and stores the sorted unique list in `event.meta.cves` when at least one id is found.

Device vulnerability lookups use the public NVD 2.0 API only when explicitly triggered by
`POST /api/assets/{id}/cves/check`; all reads, investigations, and demos run offline against
stored `cve_records`. Two match modes exist and are never conflated:

- **`exact`:** the asset has a CPE 2.3 string (`asset.cpe`) identifying vendor, product, and
  version. NVD is queried with `cpeName=<cpe>&isVulnerable`, so a hit is tied to that version.
- **`name`:** the asset has `vendor` and `model` without a `cpe`. NVD is queried via
  `keywordSearch`, which ignores version numbers; hits are therefore labelled `possible`, never
  `vulnerable`.

Editing `firmware` moves the version component of a matching CPE automatically (marking the
device `not_checked` until NVD is queried again); changing `vendor` or `model` clears `cpe` so
an old product id is not reused.

### Status semantics

| Status | Meaning |
|---|---|
| `vulnerable` | Listed by NVD for this device's `exact` CPE and not marked patched. |
| `patched` | Marked as patched on this device (`PUT /api/assets/{id}/cves/{cve}`). |
| `possible` | Found by a `name` (keyword) search; device version is not confirmed. |
| `not_listed` | Checked with an `exact` CPE and NVD does not list this CVE for that version. |
| `unknown` | Device has never been checked, has no product details, or a `name` search did not return this CVE (absence in a text search proves nothing). |

### Limits (plain words for the thesis)

- **Freshness depends on the last check:** NVD is never queried during event reads or demos;
  results are only as current as `checked_at` (and if an NVD request fails with HTTP 502, the
  previous cached snapshot remains in place).
- **Manual patch tracking:** `patched` reflects what an operator recorded in ThreatScope, not
  live verification on the host.
- **NVD/CPE blind spots:** NVD does not know about zero-day vulnerabilities, vendor-backported
  security fixes that keep an older version string (common on enterprise Linux packages), or
  compensating controls such as WAF rules and network segmentation.
- **Imprecise name searches:** without a CPE, keyword search matches across versions and can
  either over-report (`possible`) or miss CVEs whose text does not contain the exact vendor +
  model string (`unknown`).

## Event analysis

Implemented in `backend/app/services/analysis.py` and exposed via `POST /api/analyses`.

### Danger level and built-in rules

The default analyser (`by_rules`) runs locally and offline, producing a `danger` level on a
four-step scale (`low`, `medium`, `high`, `critical`), a short plain-language `summary`, and a
list of first `actions`:

1. Start from the event's sensor `severity` (`info` maps to `low`, index 0).
2. If any CVE named by the event has status `vulnerable` on the target asset: **`+1` level**,
   explain why, and prepend a patch action.
3. Else if the event names at least one CVE and **all** of them have status `patched` on the
   target asset: **`-1` level**, noting that the referenced CVE is recorded as patched.
4. Else if the event names CVEs with unconfirmed statuses (`possible`, `unknown`, `not_listed`):
   keep the level unchanged and prepend a version-verification action.
5. If the target asset has `criticality >= 5`: **`+1` level**.
6. Clamp the final index to `low..critical`.

The explanation and base actions come from a built-in per-event-type `PLAYBOOK` table (falling
back to `DEFAULT_PLAY` for types not in the table), plus a reminder to inspect up to three
`exposed` neighbouring devices from the logical attack path.

### Advisory only, and optional AI mode

- **Advisory only:** ThreatScope never executes containment actions, blocks IPs, or disables
  accounts. Every recommendation is guidance for a human analyst.
- **Optional AI mode (`AI_ANALYSIS=true`):** **off by default.** When enabled (with the optional
  `anthropic` dependency and API credentials configured), ThreatScope sends a JSON summary of the
  event (`ts`, `type`, `severity`, `src`, `dst`, `description`, `mitre`), target device metadata
  (`name`, `kind`, `criticality`, `tags`, `vendor`, `model`, `firmware`), CVE statuses, and the
  calculated logical route to an external Anthropic Claude service (raw log files are not sent).
  Calls are rate-limited (10/minute) and cached in memory (256 entries); any AI error falls back
  to `by_rules` with a `note` explaining why. Every response labels `source` as `"rules"` or
  `"ai"`.

### Limits (plain words for the thesis)

- **Static heuristics, not exploit confirmation:** rules adjust danger from inventory metadata
  and CVE status without verifying whether an attack actually succeeded on the target host.
- **Manual patch downgrade risk:** lowering danger by one step when a CVE is marked `patched`
  relies on accurate manual bookkeeping and can under-score an incident if the patch was not
  effective or another attack vector succeeded.
- **Generic playbooks:** fixed first-step advice cannot replace organisation-specific incident
  response runbooks or safety procedures (especially for OT/SCADA and public-safety systems).
- **External AI trade-offs:** enabling AI mode shares internal network topology, device
  versions, and incident details with an outside cloud provider and introduces external
  availability, rate-limit, and wording-consistency risks; therefore it is disabled by default.

## Detection evaluation

ThreatScope does not inspect network traffic: Zeek, Suricata, syslog and Windows Event Log
produce raw records, and our adapters classify them into `SecurityEvent` objects.
`backend/app/services/evaluation.py` runs all four ingestion adapters (`zeek`, `suricata`,
`syslog`, `win_evtx`) against an independent labelled raw-log corpus
(`simulator/evaluation/corpus.json`, v2.0, 73 cases: 41 attacks, 20 harmless records, and
12 malformed inputs) to measure parser classification accuracy — not upstream sensor detection.
Full method, provenance/licences, real parser bugs found, and limits are documented in
`simulator/evaluation/README.md`.

### Verdict rule

Consistent with the severity scale above, an emitted `SecurityEvent` counts as a flagged event
only when `type != "other"` and `severity != "info"` (`risk_delta > 0`). Skipped lines,
`ValueError` rejections on malformed XML, and `other` / `info` context records count as "no
event".

- **Correct (TP):** an attack record produces a flagged event matching `expected_type`.
- **Missed (FN):** an attack record produces no flagged event.
- **Wrong type:** an attack record produces a flagged event with a different `type` (counts as
  FN for the expected type and FP for the predicted type).
- **Wrongly flagged (FP):** a harmless or malformed record produces a flagged event.
- **Benign/malformed OK (TN):** a harmless or malformed record produces no flagged event.
- **Severity & MITRE accuracy:** measured over correctly typed detections against labels taken
  from upstream source documentation and the severity scale above.

### Running the benchmark

One command prints the Markdown tables and writes deterministic chart-ready CSVs
(`by_source.csv`, `by_event_type.csv`, `cases.csv`), `summary.md` and `summary.json`:

```bash
cd backend && python3 -m app.services.evaluation --out-dir ../simulator/evaluation/results
```

### Baseline results (corpus v2.0)

| Source | Samples | Correct | Missed | Wrong type | Wrongly flagged | Benign/malformed OK | Precision | Recall | F1 | Severity acc. | MITRE acc. |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `zeek` | 18 | 9 | 2 | 0 | 1 | 6 | 90.0% | 81.8% | 85.7% | 9/9 (100.0%) | 8/8 (100.0%) |
| `suricata` | 18 | 8 | 1 | 1 | 1 | 7 | 80.0% | 80.0% | 80.0% | 8/8 (100.0%) | 8/8 (100.0%) |
| `syslog` | 19 | 7 | 3 | 0 | 1 | 8 | 87.5% | 70.0% | 77.8% | 5/7 (71.4%) | 7/7 (100.0%) |
| `win_evtx` | 18 | 9 | 1 | 0 | 1 | 7 | 90.0% | 90.0% | 90.0% | 9/9 (100.0%) | 9/9 (100.0%) |
| **`overall`** | **73** | **33** | **7** | **1** | **4** | **28** | **86.8%** | **80.5%** | **83.5%** | **31/33 (93.9%)** | **32/32 (100.0%)** |

The corpus deliberately reports unmodified parser behaviour rather than tuning to 100%,
exposing real bugs (RFC 5424 `'su root' failed for` missed by `syslog.py`, single `sshd` failed
logins over-scored as `high` instead of `low`, Suricata `Attempted Administrator Privilege
Gain` mapping Log4j RCE to `credential_attack` instead of `web_attack`) alongside known
rule-based limits (unmapped Zeek `Intel::Notice` / `Exfil::`, unmapped Suricata custom lateral
category, 4-port stealth scans below the 5-port syslog threshold, Sysmon 1 encoded PowerShell
without command-line inspection, and context-free false positives on `Weird::`, `Misc
activity`, single `sudo` typos, and authorised Security 4732 changes). All 12 malformed records
produced no threat event.

## Open questions

Resolved in earlier phases:

- *Suricata ATT&CK mapping (signature prefix vs category):* **Resolved** in
  `backend/app/ingest/suricata.py` — rule `alert.metadata.mitre_*` takes precedence when present
  (dropping partial records that lack a tactic rather than inventing one), falling back to
  `DEFAULT_MITRE` by `alert.category`.
- *Critical events latching asset state to `compromised`:* **Resolved** in
  `backend/app/services/risk.py` — critical events accumulate and decay with the 6-hour
  half-life rather than latching permanently.

Remaining open questions for future work:

- Multi-event incident correlation across sources (grouping related alerts into one narrative
  incident rather than independent events + 24 h kill-chain counts).
- Replacing manual `patched` checkboxes with verified host/package inventory or vulnerability
  scanner imports.
