"""Tests for the detection evaluation harness (``app.services.evaluation``)."""

from __future__ import annotations

import csv
import json
from pathlib import Path

import pytest

from app.services import evaluation


def test_default_corpus_covers_all_four_sources_and_all_outcomes() -> None:
    report = evaluation.run_evaluation()

    sources = [row.label for row in report.by_source]
    assert sources == ["zeek", "suricata", "syslog", "win_evtx"]
    assert report.overall.cases == sum(row.cases for row in report.by_source)
    assert report.overall.cases >= 40

    # Honest benchmark: exercises detections, missed attacks, false positives, and benign traffic.
    assert report.overall.tp > 0
    assert report.overall.fn > 0
    assert report.overall.fp > 0
    assert report.overall.tn > 0

    for row in report.by_source:
        assert row.tp > 0, f"{row.label} should have detected cases"
        assert row.tn > 0, f"{row.label} should have benign true-negative cases"
        assert row.fn > 0, f"{row.label} should document at least one missed limitation"
        assert row.fp > 0, f"{row.label} should document at least one false-positive limitation"

    # Per-source sums reconcile with overall totals.
    assert report.overall.tp == sum(row.tp for row in report.by_source)
    assert report.overall.fn == sum(row.fn for row in report.by_source)
    assert report.overall.fp == sum(row.fp for row in report.by_source)
    assert report.overall.tn == sum(row.tn for row in report.by_source)


def test_default_corpus_is_deterministic() -> None:
    first = evaluation.run_evaluation()
    second = evaluation.run_evaluation()

    assert first.overall == second.overall
    assert first.by_source == second.by_source
    assert first.by_attack_type == second.by_attack_type
    assert first.cases == second.cases


def test_is_flagged_treats_info_and_other_as_context_only() -> None:
    assert evaluation.is_flagged({"type": "port_scan", "severity": "medium"}) is True
    assert evaluation.is_flagged({"type": "credential_attack", "severity": "low"}) is True
    assert evaluation.is_flagged({"type": "other", "severity": "info"}) is False
    assert evaluation.is_flagged({"type": "anomaly", "severity": "info"}) is False
    assert evaluation.is_flagged({"type": "other", "severity": "high"}) is False


def test_misclassification_counts_as_fn_for_expected_and_fp_for_predicted() -> None:
    # Suricata "Attempted Recon" classifies as "recon", not "port_scan".
    raw_recon = (
        '{"timestamp":"2026-11-10T09:14:40.000000+0000","flow_id":1,"event_type":"alert",'
        '"src_ip":"203.0.113.1","dest_ip":"10.10.4.21","proto":"TCP",'
        '"alert":{"signature_id":1,"rev":1,"signature":"Recon probe",'
        '"category":"Attempted Recon","severity":2}}\n'
    )
    case = evaluation.EvaluationCase(
        id="misclass-01",
        source="suricata",
        raw=raw_recon,
        expected_type="port_scan",
        expected_mitre="T1046",
    )
    report = evaluation.evaluate_corpus([case])

    assert report.cases[0].outcome == "misclassified"
    assert report.cases[0].predicted_type == "recon"
    assert report.cases[0].mitre_matched is False
    assert report.overall.tp == 0
    assert report.overall.fn == 1
    assert report.overall.fp == 1
    assert report.overall.misclassified == 1

    by_type = {row.label: row for row in report.by_attack_type}
    assert by_type["port_scan"].fn == 1
    assert by_type["port_scan"].fp == 0
    assert by_type["recon"].fn == 0
    assert by_type["recon"].fp == 1


def test_load_corpus_rejects_unknown_source_and_duplicate_id(tmp_path: Path) -> None:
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


def test_write_outputs_and_cli_produce_tables_and_chart_ready_csvs(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    out_dir = tmp_path / "eval_out"
    exit_code = evaluation.main(["--out-dir", str(out_dir)])
    assert exit_code == 0

    stdout = capsys.readouterr().out
    assert "# ThreatScope 3D — Detection Evaluation" in stdout
    assert "## By source" in stdout
    assert "## By attack type" in stdout
    assert "## Missed, misclassified and wrongly flagged cases" in stdout

    by_source_csv = out_dir / "by_source.csv"
    by_attack_csv = out_dir / "by_attack_type.csv"
    cases_csv = out_dir / "cases.csv"
    summary_md = out_dir / "summary.md"
    summary_json = out_dir / "summary.json"

    for artifact in (by_source_csv, by_attack_csv, cases_csv, summary_md, summary_json):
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
        assert 0.0 <= float(row["precision"]) <= 1.0
        assert 0.0 <= float(row["recall"]) <= 1.0
        assert 0.0 <= float(row["f1"]) <= 1.0
        assert 0.0 <= float(row["fpr"]) <= 1.0

    with by_attack_csv.open(encoding="utf-8", newline="") as handle:
        attack_rows = list(csv.DictReader(handle))
    assert len(attack_rows) >= 8
    assert all(int(r["support"]) == int(r["tp"]) + int(r["fn"]) for r in attack_rows)

    with cases_csv.open(encoding="utf-8", newline="") as handle:
        case_rows = list(csv.DictReader(handle))
    summary = json.loads(summary_json.read_text(encoding="utf-8"))
    assert len(case_rows) == summary["overall"]["cases"]
