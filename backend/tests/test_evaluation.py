"""Tests for the parser classification evaluation harness (``app.services.evaluation``)."""

from __future__ import annotations

import csv
import json
from pathlib import Path

import pytest

from app.services import evaluation


def test_default_corpus_covers_all_four_sources_record_kinds_and_outcomes() -> None:
    version, cases = evaluation.load_corpus()
    assert version == "2.0"

    # Every case must carry provenance metadata.
    for case in cases:
        assert case.origin
        assert case.licence
        assert case.label_source

    # All four sources must cover attacks, harmless records, and malformed lines.
    for source in evaluation.SOURCE_ORDER:
        source_cases = [c for c in cases if c.source == source]
        kinds = {c.record_kind for c in source_cases}
        assert kinds == {"attack", "benign", "malformed"}, source

    report = evaluation.run_evaluation()

    sources = [row.label for row in report.by_source]
    assert sources == ["zeek", "suricata", "syslog", "win_evtx"]
    assert report.overall.cases == sum(row.cases for row in report.by_source)
    assert report.overall.cases >= 70

    # Honest benchmark: exercises correct detections, misses, wrong_type, false positives,
    # true negatives, and severity mismatches.
    assert report.overall.correct > 0
    assert report.overall.missed > 0
    assert report.overall.wrong_type > 0
    assert report.overall.wrongly_flagged > 0
    assert report.overall.benign_ok > 0
    assert report.overall.severity_expected > 0
    assert report.overall.severity_hits < report.overall.severity_expected

    # All malformed records must produce no threat event (true_negative).
    malformed_results = [c for c in report.cases if c.record_kind == "malformed"]
    assert len(malformed_results) >= 12
    assert all(c.outcome == "true_negative" for c in malformed_results)
    # Malformed Windows Event XML raises ValueError and is captured cleanly as parse_error.
    assert any(c.source == "win_evtx" and c.parse_error for c in malformed_results)

    # Per-source counts reconcile with overall totals.
    assert report.overall.correct == sum(row.correct for row in report.by_source)
    assert report.overall.missed == sum(row.missed for row in report.by_source)
    assert report.overall.wrong_type == sum(row.wrong_type for row in report.by_source)
    assert report.overall.wrongly_flagged == sum(
        row.wrongly_flagged for row in report.by_source
    )
    assert report.overall.benign_ok == sum(row.benign_ok for row in report.by_source)
    assert report.overall.severity_hits == sum(row.severity_hits for row in report.by_source)
    assert report.overall.severity_expected == sum(
        row.severity_expected for row in report.by_source
    )


def test_outputs_are_byte_for_byte_deterministic(tmp_path: Path) -> None:
    report = evaluation.run_evaluation()
    dir_a = tmp_path / "run_a"
    dir_b = tmp_path / "run_b"

    files_a = evaluation.write_outputs(report, dir_a)
    files_b = evaluation.write_outputs(report, dir_b)

    assert set(files_a) == set(files_b)
    for key in files_a:
        assert files_a[key].read_bytes() == files_b[key].read_bytes(), key


def test_is_flagged_treats_info_and_other_as_context_only() -> None:
    assert evaluation.is_flagged({"type": "port_scan", "severity": "medium"}) is True
    assert evaluation.is_flagged({"type": "credential_attack", "severity": "low"}) is True
    assert evaluation.is_flagged({"type": "other", "severity": "info"}) is False
    assert evaluation.is_flagged({"type": "anomaly", "severity": "info"}) is False
    assert evaluation.is_flagged({"type": "other", "severity": "high"}) is False


def test_metric_calculation_for_correct_missed_wrong_type_fp_tn_severity_and_mitre() -> None:
    raw_scan = (
        '{"timestamp":"2026-11-10T09:14:22.000000+0000","flow_id":1,"event_type":"alert",'
        '"src_ip":"203.0.113.1","dest_ip":"10.10.4.21","proto":"TCP",'
        '"alert":{"signature_id":1,"rev":1,"signature":"Scan",'
        '"category":"Detection of a Network Scan","severity":2}}\n'
    )
    raw_recon = (
        '{"timestamp":"2026-11-10T09:14:40.000000+0000","flow_id":2,"event_type":"alert",'
        '"src_ip":"203.0.113.1","dest_ip":"10.10.4.21","proto":"TCP",'
        '"alert":{"signature_id":2,"rev":1,"signature":"Recon",'
        '"category":"Attempted Recon","severity":2}}\n'
    )
    raw_unmapped = (
        '{"timestamp":"2026-11-10T09:14:50.000000+0000","flow_id":3,"event_type":"alert",'
        '"src_ip":"203.0.113.1","dest_ip":"10.10.4.21","proto":"TCP",'
        '"alert":{"signature_id":3,"rev":1,"signature":"Custom",'
        '"category":"Unknown Custom","severity":1}}\n'
    )
    raw_benign_dns = (
        '{"timestamp":"2026-11-10T09:15:00.000000+0000","flow_id":4,"event_type":"dns",'
        '"src_ip":"10.10.4.21","dest_ip":"10.10.0.2","proto":"UDP"}\n'
    )

    cases = [
        # Correct type, severity match, MITRE match
        evaluation.EvaluationCase(
            id="t1-correct-exact",
            source="suricata",
            record_kind="attack",
            raw=raw_scan,
            expected_type="port_scan",
            expected_severity="medium",
            expected_mitre="T1046",
        ),
        # Correct type, severity mismatch (expected high, parser gives medium), MITRE mismatch
        evaluation.EvaluationCase(
            id="t2-correct-sev-mitre-miss",
            source="suricata",
            record_kind="attack",
            raw=raw_scan,
            expected_type="port_scan",
            expected_severity="high",
            expected_mitre="T1595",
        ),
        # Wrong type (expected port_scan, predicted recon)
        evaluation.EvaluationCase(
            id="t3-wrong-type",
            source="suricata",
            record_kind="attack",
            raw=raw_recon,
            expected_type="port_scan",
            expected_severity="medium",
            expected_mitre="T1046",
        ),
        # Missed attack (degrades to other)
        evaluation.EvaluationCase(
            id="t4-missed",
            source="suricata",
            record_kind="attack",
            raw=raw_unmapped,
            expected_type="lateral_movement",
            expected_severity="high",
            expected_mitre="T1021",
        ),
        # Wrongly flagged benign record
        evaluation.EvaluationCase(
            id="t5-fp",
            source="suricata",
            record_kind="benign",
            raw=raw_recon,
            expected_type=None,
        ),
        # True negative benign record
        evaluation.EvaluationCase(
            id="t6-tn",
            source="suricata",
            record_kind="benign",
            raw=raw_benign_dns,
            expected_type=None,
        ),
    ]

    report = evaluation.evaluate_corpus(cases, corpus_version="test")
    ov = report.overall

    assert ov.cases == 6
    assert ov.correct == 2
    assert ov.missed == 1
    assert ov.wrong_type == 1
    assert ov.wrongly_flagged == 1
    assert ov.benign_ok == 1
    # Precision = 2 / (2 + 1 + 1) = 0.5; Recall = 2 / (2 + 1 + 1) = 0.5; F1 = 0.5
    assert ov.precision == 0.5
    assert ov.recall == 0.5
    assert ov.f1 == 0.5
    assert ov.severity_hits == 1
    assert ov.severity_expected == 2
    assert ov.severity_accuracy == 0.5
    assert ov.mitre_hits == 1
    assert ov.mitre_expected == 2
    assert ov.mitre_accuracy == 0.5

    by_type = {row.label: row for row in report.by_event_type}
    assert by_type["port_scan"].cases == 3
    assert by_type["port_scan"].correct == 2
    assert by_type["port_scan"].wrong_type == 1
    assert by_type["port_scan"].wrongly_flagged == 0
    assert by_type["port_scan"].precision == 1.0
    assert by_type["port_scan"].recall == round(2 / 3, 4)

    assert by_type["recon"].cases == 0
    assert by_type["recon"].wrongly_flagged == 2  # t3-wrong-type + t5-fp
    assert by_type["lateral_movement"].missed == 1


def test_malformed_win_evtx_value_error_is_captured_as_no_event() -> None:
    case = evaluation.EvaluationCase(
        id="bad-xml",
        source="win_evtx",
        record_kind="malformed",
        raw="<Event><Unclosed>",
        expected_type=None,
    )
    result = evaluation.evaluate_case(case)

    assert result.outcome == "true_negative"
    assert result.emitted_count == 0
    assert result.flagged_count == 0
    assert result.parse_error is not None


def test_load_corpus_rejects_unknown_source_duplicate_id_and_bad_kind(tmp_path: Path) -> None:
    bad_source = tmp_path / "bad_source.json"
    bad_source.write_text(
        json.dumps({"cases": [{"id": "c1", "source": "unknown_siem", "raw": "x"}]}),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="unknown source"):
        evaluation.load_corpus(bad_source)

    dup_id = tmp_path / "dup.json"
    dup_id.write_text(
        json.dumps(
            {
                "cases": [
                    {"id": "dup", "source": "syslog", "raw": ""},
                    {"id": "dup", "source": "syslog", "raw": ""},
                ]
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="duplicate"):
        evaluation.load_corpus(dup_id)

    bad_kind = tmp_path / "bad_kind.json"
    bad_kind.write_text(
        json.dumps(
            {"cases": [{"id": "k1", "source": "syslog", "record_kind": "weird", "raw": ""}]}
        ),
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="unknown record_kind"):
        evaluation.load_corpus(bad_kind)


def test_write_outputs_and_cli_produce_tables_and_chart_ready_csvs(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    out_dir = tmp_path / "eval_out"
    exit_code = evaluation.main(["--out-dir", str(out_dir)])
    assert exit_code == 0

    stdout = capsys.readouterr().out
    assert "# ThreatScope 3D — Parser Classification Evaluation" in stdout
    assert "## By source" in stdout
    assert "## By event type" in stdout
    assert "Severity acc." in stdout
    assert "MITRE acc." in stdout

    by_source_csv = out_dir / "by_source.csv"
    by_event_type_csv = out_dir / "by_event_type.csv"
    cases_csv = out_dir / "cases.csv"
    summary_md = out_dir / "summary.md"
    summary_json = out_dir / "summary.json"

    for artifact in (by_source_csv, by_event_type_csv, cases_csv, summary_md, summary_json):
        assert artifact.is_file()
        assert artifact.stat().st_size > 0

    with by_source_csv.open(encoding="utf-8", newline="") as handle:
        source_rows = list(csv.DictReader(handle))
    assert [r["source"] for r in source_rows] == [
        "zeek",
        "suricata",
        "syslog",
        "win_evtx",
        "overall",
    ]
    for row in source_rows:
        assert int(row["samples"]) > 0
        assert 0.0 <= float(row["precision"]) <= 1.0
        assert 0.0 <= float(row["recall"]) <= 1.0
        assert 0.0 <= float(row["f1"]) <= 1.0
        assert 0.0 <= float(row["severity_accuracy"]) <= 1.0
        assert 0.0 <= float(row["mitre_accuracy"]) <= 1.0

    with by_event_type_csv.open(encoding="utf-8", newline="") as handle:
        type_rows = list(csv.DictReader(handle))
    assert len(type_rows) >= 8
    assert all(
        int(r["samples"]) == int(r["correct"]) + int(r["missed"]) + int(r["wrong_type"])
        for r in type_rows
    )

    with cases_csv.open(encoding="utf-8", newline="") as handle:
        case_rows = list(csv.DictReader(handle))
    summary = json.loads(summary_json.read_text(encoding="utf-8"))
    assert len(case_rows) == summary["overall"]["cases"]
    assert all("expected_severity" in r and "origin" in r and "licence" in r for r in case_rows)
