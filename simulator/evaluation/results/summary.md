# ThreatScope 3D — Parser Classification Evaluation (corpus v2.0)

Samples: **73** total (41 attacks, 20 harmless, 12 malformed).

Precision = `correct / (correct + wrongly_flagged + wrong_type)`; Recall = `correct / (correct + missed + wrong_type)`. Severity and MITRE accuracy are measured over correctly typed detections.

## Overall

| Slice | Samples | Correct | Missed | Wrong type | Wrongly flagged | Benign/malformed OK | Precision | Recall | F1 | Severity acc. | MITRE acc. |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `overall` | 73 | 33 | 7 | 1 | 4 | 28 | 86.8% | 80.5% | 83.5% | 31/33 (93.9%) | 32/32 (100.0%) |

## By source

| Source | Samples | Correct | Missed | Wrong type | Wrongly flagged | Benign/malformed OK | Precision | Recall | F1 | Severity acc. | MITRE acc. |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `zeek` | 18 | 9 | 2 | 0 | 1 | 6 | 90.0% | 81.8% | 85.7% | 9/9 (100.0%) | 8/8 (100.0%) |
| `suricata` | 18 | 8 | 1 | 1 | 1 | 7 | 80.0% | 80.0% | 80.0% | 8/8 (100.0%) | 8/8 (100.0%) |
| `syslog` | 19 | 7 | 3 | 0 | 1 | 8 | 87.5% | 70.0% | 77.8% | 5/7 (71.4%) | 7/7 (100.0%) |
| `win_evtx` | 18 | 9 | 1 | 0 | 1 | 7 | 90.0% | 90.0% | 90.0% | 9/9 (100.0%) | 9/9 (100.0%) |

## By event type

| Event type | Samples | Correct | Missed | Wrong type | Wrongly flagged | Precision | Recall | F1 | Severity acc. | MITRE acc. |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `anomaly` | 3 | 3 | 0 | 0 | 2 | 60.0% | 100.0% | 75.0% | 3/3 (100.0%) | 3/3 (100.0%) |
| `c2_beacon` | 3 | 3 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% | 3/3 (100.0%) | 3/3 (100.0%) |
| `credential_attack` | 10 | 9 | 1 | 0 | 3 | 75.0% | 90.0% | 81.8% | 7/9 (77.8%) | 9/9 (100.0%) |
| `data_exfiltration` | 2 | 1 | 1 | 0 | 0 | 100.0% | 50.0% | 66.7% | 1/1 (100.0%) | 1/1 (100.0%) |
| `ddos` | 1 | 1 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% | 1/1 (100.0%) | 1/1 (100.0%) |
| `lateral_movement` | 2 | 1 | 1 | 0 | 0 | 100.0% | 50.0% | 66.7% | 1/1 (100.0%) | 1/1 (100.0%) |
| `malware` | 6 | 4 | 2 | 0 | 0 | 100.0% | 66.7% | 80.0% | 4/4 (100.0%) | 4/4 (100.0%) |
| `policy_violation` | 1 | 1 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% | 1/1 (100.0%) | — |
| `port_scan` | 5 | 4 | 1 | 0 | 0 | 100.0% | 80.0% | 88.9% | 4/4 (100.0%) | 4/4 (100.0%) |
| `recon` | 3 | 3 | 0 | 0 | 0 | 100.0% | 100.0% | 100.0% | 3/3 (100.0%) | 3/3 (100.0%) |
| `web_attack` | 5 | 3 | 1 | 1 | 0 | 100.0% | 60.0% | 75.0% | 3/3 (100.0%) | 3/3 (100.0%) |

## Discrepancies (missed, wrong type, wrongly flagged, severity/MITRE)

| Case ID | Source | Kind | Outcome | Expected (type/sev/MITRE) | Predicted (type/sev/MITRE) | Notes |
|---|---|---|---|---|---|---|
| `zeek-10-missed-exfil` | `zeek` | `attack` | `missed` | `data_exfiltration / high / T1041` | `no event` | Real parser limitation: Exfil:: notice prefix is unmapped and degrades to other/info. |
| `zeek-11-fp-weird-retrans` | `zeek` | `benign` | `wrongly_flagged` | `no event` | `anomaly / low / —` | Real parser limitation: benign TCP retransmission under Weird:: triggers blanket anomaly/low rule. |
| `zeek-15-missed-intel-notice` | `zeek` | `attack` | `missed` | `malware / high / T1204` | `no event` | Real parser limitation: standard Zeek Intel::Notice is not in NOTICE_RULES and degrades to other/info. |
| `suri-09-missed-lateral` | `suricata` | `attack` | `missed` | `lateral_movement / high / T1021` | `no event` | Real parser limitation: custom category 'Lateral Movement Detected' is not in CATEGORY_TO_TYPE and degrades to other. |
| `suri-10-wrong-type-admin-rce` | `suricata` | `attack` | `wrong_type` | `web_attack / high / T1190` | `credential_attack / high / T1190` | Real parser limitation (wrong type): RCE exploit tagged 'Attempted Administrator Privilege Gain' is mapped to credential_attack instead of web_attack. |
| `suri-11-fp-misc-probe` | `suricata` | `benign` | `wrongly_flagged` | `no event` | `anomaly / medium / —` | Real parser limitation: benign internal health probe triggers broad 'Misc activity' category at severity 2. |
| `syslog-01-sshd-failed-3164` | `syslog` | `attack` | `correct` | `credential_attack / low / T1110` | `credential_attack / high / T1110` | Real severity mismatch: single sshd Failed password is weak signal (low, like Win 4625), but syslog.py emits high. |
| `syslog-02-sshd-invalid-user` | `syslog` | `attack` | `correct` | `credential_attack / low / T1110` | `credential_attack / high / T1110` | Real severity mismatch: single Invalid user probe is weak signal (low), but syslog.py emits high. |
| `syslog-08-missed-stealth-4ports` | `syslog` | `attack` | `missed` | `port_scan / medium / T1046` | `no event` | Real parser limitation: targeted scan hitting 4 ports stays below _PORT_SCAN_THRESHOLD (5) and is missed. |
| `syslog-09-missed-nginx-sqli` | `syslog` | `attack` | `missed` | `web_attack / high / T1190` | `no event` | Real parser limitation: nginx web-attack log lines are not covered by current syslog rules. |
| `syslog-10-fp-sudo-typo` | `syslog` | `benign` | `wrongly_flagged` | `no event` | `credential_attack / low / T1110` | Real parser limitation: legitimate operator mistyping sudo password once still triggers credential_attack/low. |
| `syslog-15-missed-rfc5424-su-fail` | `syslog` | `attack` | `missed` | `credential_attack / low / T1110` | `no event` | Real parser bug: verbatim RFC 5424 Example 1 su failure is missed because _SU_FAIL only matches 'FAILED su' or 'authentication failure', not "'su root' failed for". |
| `win-10-missed-powershell-enc` | `win_evtx` | `attack` | `missed` | `malware / high / T1059` | `no event` | Real parser limitation: Sysmon 1 encoded PowerShell execution is treated as other/info because the adapter classifies by Event ID without command-line inspection. |
| `win-11-fp-admin-group-add` | `win_evtx` | `benign` | `wrongly_flagged` | `no event` | `credential_attack / high / T1098` | Real parser limitation: authorised IT helpdesk adding a new employee to a local group triggers Security 4732 (credential_attack/high). |
