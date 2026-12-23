# Parser Classification Evaluation (Thesis Write-Up)

> **What this measures — and what it does not.** ThreatScope 3D does **not** inspect raw network
> traffic or host memory. Upstream sensors (Zeek, Suricata, syslog daemons, and Windows Event
> Log / Sysmon) produce raw records, and ThreatScope's four ingestion parsers
> (`backend/app/ingest/{zeek,suricata,syslog,win_evtx}.py`) classify and normalise those records
> into contract `SecurityEvent` objects. This evaluation measures **how accurately raw sensor
> records become the right `SecurityEvent`** (event type, severity, MITRE ATT&CK technique, or
> no event) — **not** how well Zeek, Suricata, Linux, or Windows detect attacks on live traffic.

## 1. Method

- **Corpus (`simulator/evaluation/corpus.json`, v2.0):** **73** labelled raw records across all
  four supported sources — Zeek (18), Suricata (18), syslog (19), and Windows Event XML (18) —
  covering **41 attacks**, **20 harmless operational records**, and **12 malformed inputs** (bad
  timestamps, truncated lines/JSON, headerless Zeek TSV, unclosed XML, wrong XML root, missing
  `TimeCreated`).
- **No circular test data:** `simulator/scenarios/ransomware-municipal.json` is excluded because
  its events are already pre-classified `SecurityEvent` JSON.
- **Independent labelling & provenance:** Every expected label (`expected_type`,
  `expected_severity`, `expected_mitre`, or `"no event"`) was assigned from upstream source
  documentation (Zeek Notice/Intel/Weird docs, Suricata `classification.config` & EVE JSON docs,
  RFC 3164/5424 & OpenSSH/UFW/iptables docs, Microsoft Security Auditing & Sysmon docs) and
  ThreatScope's documented severity scale (`docs/threat-model.md`), never copied from parser
  output. Every record carries `origin`, `licence`, and `synthetic` metadata: two syslog cases
  (`syslog-15`, `syslog-16`) are verbatim public examples from RFC 5424 Section 6.5 (IETF Trust);
  the remaining 71 records follow documented public schemas (BSD-3-Clause, GPL-2.0, IETF RFC,
  CC-BY-4.0) with synthetic values and are explicitly marked `"synthetic": true`.
- **No parser tuning:** All 73 cases were executed against the unmodified parsers. Discrepancies
  are reported as findings rather than patched to inflate scores.
- **Scoring rules:** An emitted event is counted as flagged when `type != "other"` and
  `severity != "info"` (`risk_delta > 0`). Skipped lines, `other`/`info` context records, and
  `ValueError` rejections on malformed XML count as `"no event"`. A `wrong_type` result counts
  as both a miss (FN) for the expected type and a false alarm (FP) for the predicted type:
  `Precision = correct / (correct + wrongly_flagged + wrong_type)`,
  `Recall = correct / (correct + missed + wrong_type)`. Severity and MITRE accuracy are
  computed over correctly typed detections.

## 2. Results

Generated deterministically into `simulator/evaluation/results/` (`summary.md`,
`by_source.csv`, `by_event_type.csv`, `cases.csv`, `summary.json`):

| Source | Samples | Correct | Missed | Wrong type | Wrongly flagged | Benign/malformed OK | Precision | Recall | F1 | Severity acc. | MITRE acc. |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `zeek` | 18 | 9 | 2 | 0 | 1 | 6 | 90.0% | 81.8% | 85.7% | 9/9 (100.0%) | 8/8 (100.0%) |
| `suricata` | 18 | 8 | 1 | 1 | 1 | 7 | 80.0% | 80.0% | 80.0% | 8/8 (100.0%) | 8/8 (100.0%) |
| `syslog` | 19 | 7 | 3 | 0 | 1 | 8 | 87.5% | 70.0% | 77.8% | 5/7 (71.4%) | 7/7 (100.0%) |
| `win_evtx` | 18 | 9 | 1 | 0 | 1 | 7 | 90.0% | 90.0% | 90.0% | 9/9 (100.0%) | 9/9 (100.0%) |
| **`overall`** | **73** | **33** | **7** | **1** | **4** | **28** | **86.8%** | **80.5%** | **83.5%** | **31/33 (93.9%)** | **32/32 (100.0%)** |

All **12/12 malformed records** produced no threat event (Zeek, Suricata, and syslog skipped them
silently; `win_evtx` raised `ValueError` on broken/wrong-root XML, which `POST /api/ingest`
returns as HTTP 400, and silently skipped a record missing `TimeCreated`).

### Real parser bugs & classification limitations exposed

1. **Bug — RFC 5424 `su` failure missed (`syslog-15`):** `_SU_FAIL` in `syslog.py` only matches
   `FAILED su` or `authentication failure`, missing the standard BSD/RFC 5424 wording
   `'su root' failed for <user>`.
2. **Bug — Single failed SSH login over-scored (`syslog-01`, `syslog-02`):** `syslog.py` emits
   `high` for one failed `sshd` login or invalid user probe, contradicting the documented
   severity scale (`low` for a single failed attempt) and `win_evtx.py` (which scores a single
   Security 4625 as `low`).
3. **Bug — Suricata `Attempted Administrator Privilege Gain` misclassifies RCE (`suri-10`):**
   `CATEGORY_TO_TYPE` maps this category to `credential_attack`, so an Apache Log4j RCE alert
   (with rule MITRE `T1190`) becomes `credential_attack` instead of `web_attack`.
4. **Coverage gaps (missed attacks):** Zeek `Intel::Notice` (`zeek-15`) and `Exfil::`
   (`zeek-10`) are unmapped; Suricata custom `Lateral Movement Detected` (`suri-09`) is unmapped;
   syslog misses 4-port stealth scans below the fixed 5-port batch threshold (`syslog-08`) and
   web-server logs (`syslog-09`); `win_evtx` classifies by Event ID only, missing encoded
   PowerShell in Sysmon 1 (`win-10`).
5. **Blanket false positives:** Zeek `Weird::` (`zeek-11`), Suricata `Misc activity` at severity
   2 (`suri-11`), single legitimate `sudo` typos (`syslog-10`), and authorised IT group changes
   in Security 4732 (`win-11`) lack operational context and are wrongly flagged.

## 3. Limits

- **Small, mostly synthetic corpus (73 cases):** 71 of 73 samples are synthetic records authored
  against public schemas (2 verbatim RFC 5424 examples). Metrics show parser rule accuracy, not
  production base-rate false-positive volume where benign records outnumber attacks by orders of
  magnitude.
- **Single-record / small-batch evaluation:** Stateful behaviour across long streams (such as
  cross-batch SSH brute-force correlation or slow port scans across hours) is not captured.
- **No real sensor tuning:** Upstream rulesets (ET Open, Sigma, Zeek scripts) heavily influence
  real deployments and are outside the scope of ThreatScope's parsers.

## 4. Reproducing the Results

One command reproduces the Markdown tables and chart-ready CSVs byte-for-byte:

```bash
cd backend && python3 -m app.services.evaluation --out-dir ../simulator/evaluation/results
```

Suggested `Makefile` target (not added here because `Makefile` is shared across lanes):

```makefile
evaluate:
	cd backend && python3 -m app.services.evaluation --out-dir ../simulator/evaluation/results
```
