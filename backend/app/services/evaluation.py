"""Reproducible detection evaluation benchmark for ThreatScope 3D.

Runs the real ingestion adapters (Zeek, Suricata, syslog, Windows Event XML) against a
labelled ground-truth corpus and reports what was detected, missed, misclassified and
wrongly flagged — overall, per source, and per attack type.

Detection rule (matches ``docs/threat-model.md``):
    An emitted ``SecurityEvent`` counts as a detection (positive verdict) when
    ``type != "other"`` and ``severity != "info"`` (equivalently ``risk_delta > 0``).
    Skipped lines and ``other`` / ``info`` context records count as not flagged.

Usage (from ``backend/``)::

    python3 -m app.services.evaluation
    python3 -m app.services.evaluation --out-dir /tmp/threatscope-eval
"""

from __future__ import annotations

import argparse
import csv
import json
from collections.abc import Callable, Iterable, Sequence
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Literal, Optional

from app.core.config import REPO_ROOT
from app.ingest import suricata, syslog, win_evtx, zeek

Outcome = Literal["detected", "missed", "misclassified", "true_negative", "false_positive"]

#: Default labelled corpus shipped in the repository.
DEFAULT_CORPUS_PATH = REPO_ROOT / "simulator" / "evaluation" / "corpus.json"

#: Adapters evaluated by this harness. Matches the registry in ``app.api.ingest``.
ADAPTERS: dict[str, Callable[[str], list[dict[str, Any]]]] = {
    "zeek": zeek.parse_notice_log,
    "suricata": suricata.parse_eve_json,
    "syslog": syslog.parse_syslog,
    "win_evtx": win_evtx.parse_event_xml,
}

#: Stable display order for sources in tables and CSVs.
SOURCE_ORDER: tuple[str, ...] = ("zeek", "suricata", "syslog", "win_evtx")


@dataclass(frozen=True)
class EvaluationCase:
    """One labelled ground-truth raw log sample."""

    id: str
    source: str
    raw: str
    expected_type: Optional[str] = None
    expected_mitre: Optional[str] = None
    notes: str = ""


@dataclass(frozen=True)
class CaseResult:
    """Outcome of running the source adapter on a single ``EvaluationCase``."""

    id: str
    source: str
    expected_type: Optional[str]
    predicted_type: Optional[str]
    expected_mitre: Optional[str]
    predicted_mitre: Optional[str]
    mitre_matched: Optional[bool]
    outcome: Outcome
    emitted_count: int
    flagged_count: int
    notes: str = ""


@dataclass(frozen=True)
class MetricsRow:
    """Confusion counts and derived classification metrics for one slice."""

    label: str
    cases: int
    tp: int
    fn: int
    fp: int
    tn: int
    misclassified: int
    precision: float
    recall: float
    f1: float
    fpr: float
    mitre_hits: int
    mitre_expected: int

    @property
    def mitre_accuracy(self) -> float:
        return _ratio(self.mitre_hits, self.mitre_expected)


@dataclass(frozen=True)
class EvaluationReport:
    """Full evaluation output ready for tables, CSV export, and JSON serialisation."""

    corpus_version: str
    overall: MetricsRow
    by_source: tuple[MetricsRow, ...]
    by_attack_type: tuple[MetricsRow, ...]
    cases: tuple[CaseResult, ...]


def is_flagged(event: dict[str, Any]) -> bool:
    """Return True when ``event`` represents a threat detection rather than context.

    Mirrors ``docs/threat-model.md``: ``info`` events (``risk_delta == 0.0``) and
    degraded ``other`` events are context, not verdicts.
    """
    event_type = str(event.get("type") or "other").strip().lower()
    severity = str(event.get("severity") or "info").strip().lower()
    return event_type != "other" and severity != "info"


def load_corpus(path: Path = DEFAULT_CORPUS_PATH) -> tuple[str, list[EvaluationCase]]:
    """Load and validate a JSON evaluation corpus from disk."""
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    version = str(payload.get("version") or "1.0")
    raw_cases = payload.get("cases")
    if not isinstance(raw_cases, list) or not raw_cases:
        raise ValueError(f"evaluation corpus has no cases: {path}")

    seen_ids: set[str] = set()
    cases: list[EvaluationCase] = []
    for item in raw_cases:
        case_id = str(item["id"]).strip()
        if not case_id or case_id in seen_ids:
            raise ValueError(f"duplicate or empty evaluation case id: {case_id!r}")
        seen_ids.add(case_id)

        source = str(item["source"]).strip().lower()
        if source not in ADAPTERS:
            raise ValueError(f"unknown source {source!r} in case {case_id!r}")

        expected_type = item.get("expected_type")
        expected_mitre = item.get("expected_mitre")
        cases.append(
            EvaluationCase(
                id=case_id,
                source=source,
                raw=str(item["raw"]),
                expected_type=str(expected_type).strip().lower() if expected_type else None,
                expected_mitre=str(expected_mitre).strip() if expected_mitre else None,
                notes=str(item.get("notes") or "").strip(),
            )
        )
    return version, cases


def evaluate_case(case: EvaluationCase) -> CaseResult:
    """Run the real adapter for ``case.source`` and score the outcome."""
    adapter = ADAPTERS[case.source]
    emitted = adapter(case.raw)
    flagged = [event for event in emitted if is_flagged(event)]

    if case.expected_type is not None:
        matched = [e for e in flagged if e.get("type") == case.expected_type]
        if matched:
            chosen = matched[0]
            predicted_mitre = _mitre_id(chosen)
            mitre_ok: Optional[bool] = (
                predicted_mitre == case.expected_mitre if case.expected_mitre else None
            )
            return CaseResult(
                id=case.id,
                source=case.source,
                expected_type=case.expected_type,
                predicted_type=case.expected_type,
                expected_mitre=case.expected_mitre,
                predicted_mitre=predicted_mitre,
                mitre_matched=mitre_ok,
                outcome="detected",
                emitted_count=len(emitted),
                flagged_count=len(flagged),
                notes=case.notes,
            )

        if flagged:
            chosen = flagged[0]
            predicted_mitre = _mitre_id(chosen)
            return CaseResult(
                id=case.id,
                source=case.source,
                expected_type=case.expected_type,
                predicted_type=str(chosen.get("type")),
                expected_mitre=case.expected_mitre,
                predicted_mitre=predicted_mitre,
                mitre_matched=False if case.expected_mitre else None,
                outcome="misclassified",
                emitted_count=len(emitted),
                flagged_count=len(flagged),
                notes=case.notes,
            )

        return CaseResult(
            id=case.id,
            source=case.source,
            expected_type=case.expected_type,
            predicted_type=None,
            expected_mitre=case.expected_mitre,
            predicted_mitre=None,
            mitre_matched=False if case.expected_mitre else None,
            outcome="missed",
            emitted_count=len(emitted),
            flagged_count=0,
            notes=case.notes,
        )

    # Benign ground truth (expected_type is None).
    if not flagged:
        return CaseResult(
            id=case.id,
            source=case.source,
            expected_type=None,
            predicted_type=None,
            expected_mitre=None,
            predicted_mitre=None,
            mitre_matched=None,
            outcome="true_negative",
            emitted_count=len(emitted),
            flagged_count=0,
            notes=case.notes,
        )

    chosen = flagged[0]
    return CaseResult(
        id=case.id,
        source=case.source,
        expected_type=None,
        predicted_type=str(chosen.get("type")),
        expected_mitre=None,
        predicted_mitre=_mitre_id(chosen),
        mitre_matched=None,
        outcome="false_positive",
        emitted_count=len(emitted),
        flagged_count=len(flagged),
        notes=case.notes,
    )


def evaluate_corpus(
    cases: Sequence[EvaluationCase], *, corpus_version: str = "1.0"
) -> EvaluationReport:
    """Evaluate all cases and aggregate overall, per-source, and per-attack-type tables."""
    results = tuple(evaluate_case(case) for case in cases)

    overall = _summarise_slice("overall", results)

    present_sources = {r.source for r in results}
    ordered_sources = [s for s in SOURCE_ORDER if s in present_sources] + sorted(
        present_sources - set(SOURCE_ORDER)
    )
    by_source = tuple(
        _summarise_slice(source, [r for r in results if r.source == source])
        for source in ordered_sources
    )

    attack_types = sorted(
        {
            t
            for r in results
            for t in (r.expected_type, r.predicted_type)
            if t is not None
        }
    )
    by_attack_type = tuple(
        _summarise_attack_type(attack_type, results) for attack_type in attack_types
    )

    return EvaluationReport(
        corpus_version=corpus_version,
        overall=overall,
        by_source=by_source,
        by_attack_type=by_attack_type,
        cases=results,
    )


def run_evaluation(corpus_path: Path = DEFAULT_CORPUS_PATH) -> EvaluationReport:
    """Load the corpus at ``corpus_path`` and return its ``EvaluationReport``."""
    version, cases = load_corpus(corpus_path)
    return evaluate_corpus(cases, corpus_version=version)


def render_markdown(report: EvaluationReport) -> str:
    """Render thesis-ready Markdown tables for the evaluation report."""
    lines: list[str] = [
        f"# ThreatScope 3D — Detection Evaluation (corpus v{report.corpus_version})",
        "",
        "## Overall",
        "",
        "| Slice | Cases | Detected (TP) | Missed (FN) | Misclassified | Wrongly flagged (FP) "
        "| Benign OK (TN) | Precision | Recall | F1 | FPR | ATT&CK match |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        _md_row(report.overall),
        "",
        "## By source",
        "",
        "| Source | Cases | Detected (TP) | Missed (FN) | Misclassified | Wrongly flagged (FP) "
        "| Benign OK (TN) | Precision | Recall | F1 | FPR | ATT&CK match |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        *(_md_row(row) for row in report.by_source),
        "",
        "## By attack type",
        "",
        "| Attack type | Support | Detected (TP) | Missed (FN) | Wrongly flagged (FP) "
        "| Precision | Recall | F1 | ATT&CK match |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
        *(_md_attack_row(row) for row in report.by_attack_type),
    ]

    issues = [
        c for c in report.cases if c.outcome in {"missed", "misclassified", "false_positive"}
    ]
    lines.extend(["", "## Missed, misclassified and wrongly flagged cases", ""])
    if not issues:
        lines.append("None.")
    else:
        lines.extend(
            [
                "| Case ID | Source | Outcome | Expected | Predicted | Notes |",
                "|---|---|---|---|---|---|",
                *(
                    f"| `{c.id}` | `{c.source}` | `{c.outcome}` "
                    f"| `{c.expected_type or 'benign'}` | `{c.predicted_type or 'none'}` "
                    f"| {c.notes or '—'} |"
                    for c in issues
                ),
            ]
        )

    return "\n".join(lines) + "\n"


def write_outputs(report: EvaluationReport, out_dir: Path) -> dict[str, Path]:
    """Write Markdown tables, chart-ready CSV files, and JSON summary to ``out_dir``."""
    target = Path(out_dir)
    target.mkdir(parents=True, exist_ok=True)

    summary_md = target / "summary.md"
    summary_md.write_text(render_markdown(report), encoding="utf-8")

    by_source_csv = target / "by_source.csv"
    _write_metrics_csv(
        by_source_csv,
        label_header="source",
        rows=(*report.by_source, report.overall),
        include_tn_fpr=True,
    )

    by_attack_csv = target / "by_attack_type.csv"
    _write_metrics_csv(
        by_attack_csv,
        label_header="attack_type",
        rows=report.by_attack_type,
        include_tn_fpr=False,
    )

    cases_csv = target / "cases.csv"
    with cases_csv.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(
            [
                "id",
                "source",
                "outcome",
                "expected_type",
                "predicted_type",
                "expected_mitre",
                "predicted_mitre",
                "mitre_matched",
                "emitted_count",
                "flagged_count",
                "notes",
            ]
        )
        for case in report.cases:
            writer.writerow(
                [
                    case.id,
                    case.source,
                    case.outcome,
                    case.expected_type or "",
                    case.predicted_type or "",
                    case.expected_mitre or "",
                    case.predicted_mitre or "",
                    "" if case.mitre_matched is None else str(case.mitre_matched).lower(),
                    case.emitted_count,
                    case.flagged_count,
                    case.notes,
                ]
            )

    summary_json = target / "summary.json"
    payload = {
        "corpus_version": report.corpus_version,
        "overall": asdict(report.overall),
        "by_source": [asdict(row) for row in report.by_source],
        "by_attack_type": [asdict(row) for row in report.by_attack_type],
        "cases": [asdict(case) for case in report.cases],
    }
    summary_json.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    return {
        "summary_md": summary_md,
        "by_source_csv": by_source_csv,
        "by_attack_type_csv": by_attack_csv,
        "cases_csv": cases_csv,
        "summary_json": summary_json,
    }


def _summarise_slice(label: str, results: Iterable[CaseResult]) -> MetricsRow:
    items = list(results)
    tp = sum(1 for r in items if r.outcome == "detected")
    misclassified = sum(1 for r in items if r.outcome == "misclassified")
    fn = sum(1 for r in items if r.outcome in {"missed", "misclassified"})
    fp = sum(1 for r in items if r.outcome in {"false_positive", "misclassified"})
    tn = sum(1 for r in items if r.outcome == "true_negative")
    mitre_expected = sum(
        1 for r in items if r.outcome == "detected" and r.expected_mitre is not None
    )
    mitre_hits = sum(
        1 for r in items if r.outcome == "detected" and r.mitre_matched is True
    )
    return _build_metrics_row(
        label=label,
        cases=len(items),
        tp=tp,
        fn=fn,
        fp=fp,
        tn=tn,
        misclassified=misclassified,
        mitre_hits=mitre_hits,
        mitre_expected=mitre_expected,
    )


def _summarise_attack_type(attack_type: str, results: Sequence[CaseResult]) -> MetricsRow:
    tp = sum(
        1 for r in results if r.expected_type == attack_type and r.outcome == "detected"
    )
    fn = sum(
        1
        for r in results
        if r.expected_type == attack_type and r.outcome in {"missed", "misclassified"}
    )
    misclassified = sum(
        1 for r in results if r.expected_type == attack_type and r.outcome == "misclassified"
    )
    fp = sum(
        1
        for r in results
        if r.predicted_type == attack_type and r.outcome in {"false_positive", "misclassified"}
    )
    tn = len(results) - tp - fn - fp
    mitre_expected = sum(
        1
        for r in results
        if r.expected_type == attack_type
        and r.outcome == "detected"
        and r.expected_mitre is not None
    )
    mitre_hits = sum(
        1
        for r in results
        if r.expected_type == attack_type
        and r.outcome == "detected"
        and r.mitre_matched is True
    )
    return _build_metrics_row(
        label=attack_type,
        cases=tp + fn,
        tp=tp,
        fn=fn,
        fp=fp,
        tn=max(0, tn),
        misclassified=misclassified,
        mitre_hits=mitre_hits,
        mitre_expected=mitre_expected,
    )


def _build_metrics_row(
    *,
    label: str,
    cases: int,
    tp: int,
    fn: int,
    fp: int,
    tn: int,
    misclassified: int,
    mitre_hits: int,
    mitre_expected: int,
) -> MetricsRow:
    precision = _ratio(tp, tp + fp)
    recall = _ratio(tp, tp + fn)
    f1 = _ratio(2 * tp, 2 * tp + fp + fn)
    fpr = _ratio(fp, fp + tn)
    return MetricsRow(
        label=label,
        cases=cases,
        tp=tp,
        fn=fn,
        fp=fp,
        tn=tn,
        misclassified=misclassified,
        precision=precision,
        recall=recall,
        f1=f1,
        fpr=fpr,
        mitre_hits=mitre_hits,
        mitre_expected=mitre_expected,
    )


def _write_metrics_csv(
    path: Path,
    *,
    label_header: str,
    rows: Iterable[MetricsRow],
    include_tn_fpr: bool,
) -> None:
    headers = [label_header, "cases" if include_tn_fpr else "support", "tp", "fn", "fp"]
    if include_tn_fpr:
        headers.extend(["tn", "misclassified"])
    headers.extend(["precision", "recall", "f1"])
    if include_tn_fpr:
        headers.append("fpr")
    headers.extend(["mitre_hits", "mitre_expected", "mitre_accuracy"])

    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(headers)
        for row in rows:
            values: list[Any] = [row.label, row.cases, row.tp, row.fn, row.fp]
            if include_tn_fpr:
                values.extend([row.tn, row.misclassified])
            values.extend([f"{row.precision:.4f}", f"{row.recall:.4f}", f"{row.f1:.4f}"])
            if include_tn_fpr:
                values.append(f"{row.fpr:.4f}")
            values.extend(
                [row.mitre_hits, row.mitre_expected, f"{row.mitre_accuracy:.4f}"]
            )
            writer.writerow(values)


def _md_row(row: MetricsRow) -> str:
    mitre = f"{row.mitre_hits}/{row.mitre_expected}" if row.mitre_expected else "—"
    return (
        f"| `{row.label}` | {row.cases} | {row.tp} | {row.fn} | {row.misclassified} "
        f"| {row.fp} | {row.tn} | {_pct(row.precision)} | {_pct(row.recall)} "
        f"| {_pct(row.f1)} | {_pct(row.fpr)} | {mitre} |"
    )


def _md_attack_row(row: MetricsRow) -> str:
    mitre = f"{row.mitre_hits}/{row.mitre_expected}" if row.mitre_expected else "—"
    return (
        f"| `{row.label}` | {row.cases} | {row.tp} | {row.fn} | {row.fp} "
        f"| {_pct(row.precision)} | {_pct(row.recall)} | {_pct(row.f1)} | {mitre} |"
    )


def _mitre_id(event: dict[str, Any]) -> Optional[str]:
    mitre = event.get("mitre")
    if isinstance(mitre, dict):
        technique_id = mitre.get("technique_id")
        return str(technique_id) if technique_id else None
    return None


def _ratio(numerator: int, denominator: int) -> float:
    return round(numerator / denominator, 4) if denominator > 0 else 0.0


def _pct(value: float) -> str:
    return f"{value * 100:.1f}%"


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Run the ThreatScope 3D detection evaluation benchmark."
    )
    parser.add_argument(
        "--corpus",
        type=Path,
        default=DEFAULT_CORPUS_PATH,
        help="Path to a labelled JSON corpus (default: simulator/evaluation/corpus.json).",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help=(
            "If set, write summary.md, by_source.csv, by_attack_type.csv, "
            "cases.csv and summary.json here."
        ),
    )
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = _build_parser().parse_args(argv)
    report = run_evaluation(args.corpus)
    print(render_markdown(report))
    if args.out_dir is not None:
        written = write_outputs(report, args.out_dir)
        for name, file_path in written.items():
            print(f"wrote {name}: {file_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
