"""Reproducible parser classification benchmark for ThreatScope 3D.

ThreatScope does not inspect raw network traffic: Zeek, Suricata, syslog and Windows Event
Log produce records and ThreatScope's ingestion adapters classify and normalise them into
``SecurityEvent`` objects. This module measures how accurately raw records become the right
``SecurityEvent`` (type, severity and MITRE ATT&CK technique, or no event), NOT how well the
upstream sensors detect attacks.

Detection rule (matches ``docs/threat-model.md``):
    An emitted ``SecurityEvent`` counts as a flagged threat event when ``type != "other"``
    and ``severity != "info"`` (equivalently ``risk_delta > 0``). Skipped lines, parser
    rejection errors on malformed input, and ``other`` / ``info`` context records count as
    "no event" (not flagged).

Usage (from ``backend/``)::

    python3 -m app.services.evaluation
    python3 -m app.services.evaluation --out-dir ../simulator/evaluation/results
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

Outcome = Literal["correct", "missed", "wrong_type", "true_negative", "wrongly_flagged"]
RecordKind = Literal["attack", "benign", "malformed"]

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
VALID_RECORD_KINDS: frozenset[str] = frozenset({"attack", "benign", "malformed"})


@dataclass(frozen=True)
class EvaluationCase:
    """One labelled ground-truth raw record sample."""

    id: str
    source: str
    raw: str
    record_kind: RecordKind = "attack"
    expected_type: Optional[str] = None
    expected_severity: Optional[str] = None
    expected_mitre: Optional[str] = None
    origin: str = "handwritten"
    licence: str = "repo-internal (synthetic)"
    synthetic: bool = True
    label_source: str = ""
    notes: str = ""


@dataclass(frozen=True)
class CaseResult:
    """Outcome of running the source adapter on a single ``EvaluationCase``."""

    id: str
    source: str
    record_kind: RecordKind
    expected_type: Optional[str]
    predicted_type: Optional[str]
    expected_severity: Optional[str]
    predicted_severity: Optional[str]
    severity_matched: Optional[bool]
    expected_mitre: Optional[str]
    predicted_mitre: Optional[str]
    mitre_matched: Optional[bool]
    outcome: Outcome
    emitted_count: int
    flagged_count: int
    parse_error: Optional[str] = None
    origin: str = "handwritten"
    licence: str = "repo-internal (synthetic)"
    synthetic: bool = True
    notes: str = ""


@dataclass(frozen=True)
class MetricsRow:
    """Confusion counts and derived classification metrics for one slice."""

    label: str
    cases: int
    correct: int
    missed: int
    wrong_type: int
    wrongly_flagged: int
    benign_ok: int
    precision: float
    recall: float
    f1: float
    fpr: float
    severity_hits: int
    severity_expected: int
    mitre_hits: int
    mitre_expected: int

    @property
    def severity_accuracy(self) -> float:
        return _ratio(self.severity_hits, self.severity_expected)

    @property
    def mitre_accuracy(self) -> float:
        return _ratio(self.mitre_hits, self.mitre_expected)


@dataclass(frozen=True)
class EvaluationReport:
    """Full evaluation output ready for tables, CSV export, and JSON serialisation."""

    corpus_version: str
    overall: MetricsRow
    by_source: tuple[MetricsRow, ...]
    by_event_type: tuple[MetricsRow, ...]
    cases: tuple[CaseResult, ...]


def is_flagged(event: dict[str, Any]) -> bool:
    """Return True when ``event`` represents a threat event rather than context.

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
        expected_severity = item.get("expected_severity")
        expected_mitre = item.get("expected_mitre")
        raw_kind = str(
            item.get("record_kind") or ("attack" if expected_type else "benign")
        ).strip().lower()
        if raw_kind not in VALID_RECORD_KINDS:
            raise ValueError(f"unknown record_kind {raw_kind!r} in case {case_id!r}")

        cases.append(
            EvaluationCase(
                id=case_id,
                source=source,
                raw=str(item["raw"]),
                record_kind=raw_kind,  # type: ignore[arg-type]
                expected_type=str(expected_type).strip().lower() if expected_type else None,
                expected_severity=(
                    str(expected_severity).strip().lower() if expected_severity else None
                ),
                expected_mitre=str(expected_mitre).strip() if expected_mitre else None,
                origin=str(item.get("origin") or "handwritten").strip(),
                licence=str(item.get("licence") or "repo-internal (synthetic)").strip(),
                synthetic=bool(item.get("synthetic", True)),
                label_source=str(item.get("label_source") or "").strip(),
                notes=str(item.get("notes") or "").strip(),
            )
        )
    return version, cases


def evaluate_case(case: EvaluationCase) -> CaseResult:
    """Run the real adapter for ``case.source`` and score the outcome."""
    adapter = ADAPTERS[case.source]
    parse_error: Optional[str] = None
    try:
        emitted = adapter(case.raw)
    except ValueError as exc:
        # Adapters such as win_evtx raise ValueError on malformed input (HTTP 400 at ingest).
        emitted = []
        parse_error = str(exc)

    flagged = [event for event in emitted if is_flagged(event)]

    if case.expected_type is not None:
        matched = [e for e in flagged if e.get("type") == case.expected_type]
        if matched:
            chosen = matched[0]
            predicted_severity = _severity(chosen)
            predicted_mitre = _mitre_id(chosen)
            sev_ok: Optional[bool] = (
                predicted_severity == case.expected_severity
                if case.expected_severity is not None
                else None
            )
            mitre_ok: Optional[bool] = (
                predicted_mitre == case.expected_mitre
                if case.expected_mitre is not None
                else None
            )
            return CaseResult(
                id=case.id,
                source=case.source,
                record_kind=case.record_kind,
                expected_type=case.expected_type,
                predicted_type=case.expected_type,
                expected_severity=case.expected_severity,
                predicted_severity=predicted_severity,
                severity_matched=sev_ok,
                expected_mitre=case.expected_mitre,
                predicted_mitre=predicted_mitre,
                mitre_matched=mitre_ok,
                outcome="correct",
                emitted_count=len(emitted),
                flagged_count=len(flagged),
                parse_error=parse_error,
                origin=case.origin,
                licence=case.licence,
                synthetic=case.synthetic,
                notes=case.notes,
            )

        if flagged:
            chosen = flagged[0]
            predicted_severity = _severity(chosen)
            predicted_mitre = _mitre_id(chosen)
            return CaseResult(
                id=case.id,
                source=case.source,
                record_kind=case.record_kind,
                expected_type=case.expected_type,
                predicted_type=str(chosen.get("type")),
                expected_severity=case.expected_severity,
                predicted_severity=predicted_severity,
                severity_matched=(
                    predicted_severity == case.expected_severity
                    if case.expected_severity is not None
                    else None
                ),
                expected_mitre=case.expected_mitre,
                predicted_mitre=predicted_mitre,
                mitre_matched=(
                    predicted_mitre == case.expected_mitre
                    if case.expected_mitre is not None
                    else None
                ),
                outcome="wrong_type",
                emitted_count=len(emitted),
                flagged_count=len(flagged),
                parse_error=parse_error,
                origin=case.origin,
                licence=case.licence,
                synthetic=case.synthetic,
                notes=case.notes,
            )

        return CaseResult(
            id=case.id,
            source=case.source,
            record_kind=case.record_kind,
            expected_type=case.expected_type,
            predicted_type=None,
            expected_severity=case.expected_severity,
            predicted_severity=None,
            severity_matched=False if case.expected_severity is not None else None,
            expected_mitre=case.expected_mitre,
            predicted_mitre=None,
            mitre_matched=False if case.expected_mitre is not None else None,
            outcome="missed",
            emitted_count=len(emitted),
            flagged_count=0,
            parse_error=parse_error,
            origin=case.origin,
            licence=case.licence,
            synthetic=case.synthetic,
            notes=case.notes,
        )

    # Benign or malformed ground truth ("no event": expected_type is None).
    if not flagged:
        return CaseResult(
            id=case.id,
            source=case.source,
            record_kind=case.record_kind,
            expected_type=None,
            predicted_type=None,
            expected_severity=None,
            predicted_severity=None,
            severity_matched=None,
            expected_mitre=None,
            predicted_mitre=None,
            mitre_matched=None,
            outcome="true_negative",
            emitted_count=len(emitted),
            flagged_count=0,
            parse_error=parse_error,
            origin=case.origin,
            licence=case.licence,
            synthetic=case.synthetic,
            notes=case.notes,
        )

    chosen = flagged[0]
    return CaseResult(
        id=case.id,
        source=case.source,
        record_kind=case.record_kind,
        expected_type=None,
        predicted_type=str(chosen.get("type")),
        expected_severity=None,
        predicted_severity=_severity(chosen),
        severity_matched=None,
        expected_mitre=None,
        predicted_mitre=_mitre_id(chosen),
        mitre_matched=None,
        outcome="wrongly_flagged",
        emitted_count=len(emitted),
        flagged_count=len(flagged),
        parse_error=parse_error,
        origin=case.origin,
        licence=case.licence,
        synthetic=case.synthetic,
        notes=case.notes,
    )


def evaluate_corpus(
    cases: Sequence[EvaluationCase], *, corpus_version: str = "2.0"
) -> EvaluationReport:
    """Evaluate all cases and aggregate overall, per-source, and per-event-type tables."""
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

    event_types = sorted(
        {
            t
            for r in results
            for t in (r.expected_type, r.predicted_type)
            if t is not None
        }
    )
    by_event_type = tuple(
        _summarise_event_type(event_type, results) for event_type in event_types
    )

    return EvaluationReport(
        corpus_version=corpus_version,
        overall=overall,
        by_source=by_source,
        by_event_type=by_event_type,
        cases=results,
    )


def run_evaluation(corpus_path: Path = DEFAULT_CORPUS_PATH) -> EvaluationReport:
    """Load the corpus at ``corpus_path`` and return its ``EvaluationReport``."""
    version, cases = load_corpus(corpus_path)
    return evaluate_corpus(cases, corpus_version=version)


def render_markdown(report: EvaluationReport) -> str:
    """Render deterministic thesis-ready Markdown tables for the evaluation report."""
    attack_n = sum(1 for c in report.cases if c.record_kind == "attack")
    benign_n = sum(1 for c in report.cases if c.record_kind == "benign")
    malformed_n = sum(1 for c in report.cases if c.record_kind == "malformed")

    lines: list[str] = [
        f"# ThreatScope 3D — Parser Classification Evaluation (corpus v{report.corpus_version})",
        "",
        f"Samples: **{report.overall.cases}** total "
        f"({attack_n} attacks, {benign_n} harmless, {malformed_n} malformed).",
        "",
        "Precision = `correct / (correct + wrongly_flagged + wrong_type)`; "
        "Recall = `correct / (correct + missed + wrong_type)`. "
        "Severity and MITRE accuracy are measured over correctly typed detections.",
        "",
        "## Overall",
        "",
        "| Slice | Samples | Correct | Missed | Wrong type | Wrongly flagged "
        "| Benign/malformed OK | Precision | Recall | F1 | Severity acc. | MITRE acc. |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        _md_row(report.overall),
        "",
        "## By source",
        "",
        "| Source | Samples | Correct | Missed | Wrong type | Wrongly flagged "
        "| Benign/malformed OK | Precision | Recall | F1 | Severity acc. | MITRE acc. |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        *(_md_row(row) for row in report.by_source),
        "",
        "## By event type",
        "",
        "| Event type | Samples | Correct | Missed | Wrong type | Wrongly flagged "
        "| Precision | Recall | F1 | Severity acc. | MITRE acc. |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        *(_md_event_type_row(row) for row in report.by_event_type),
    ]

    issues = [
        c
        for c in report.cases
        if c.outcome in {"missed", "wrong_type", "wrongly_flagged"}
        or c.severity_matched is False
        or c.mitre_matched is False
    ]
    lines.extend(["", "## Discrepancies (missed, wrong type, wrongly flagged, severity/MITRE)", ""])
    if not issues:
        lines.append("None.")
    else:
        lines.extend(
            [
                "| Case ID | Source | Kind | Outcome | Expected (type/sev/MITRE) "
                "| Predicted (type/sev/MITRE) | Notes |",
                "|---|---|---|---|---|---|---|",
                *(
                    f"| `{c.id}` | `{c.source}` | `{c.record_kind}` | `{c.outcome}` "
                    f"| `{_fmt_triple(c.expected_type, c.expected_severity, c.expected_mitre)}` "
                    f"| `{_fmt_triple(c.predicted_type, c.predicted_severity, c.predicted_mitre)}` "
                    f"| {c.notes or '—'} |"
                    for c in issues
                ),
            ]
        )

    return "\n".join(lines) + "\n"


def write_outputs(report: EvaluationReport, out_dir: Path) -> dict[str, Path]:
    """Write deterministic Markdown tables, chart-ready CSV files, and JSON summary."""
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

    by_event_type_csv = target / "by_event_type.csv"
    _write_metrics_csv(
        by_event_type_csv,
        label_header="event_type",
        rows=report.by_event_type,
        include_tn_fpr=False,
    )

    cases_csv = target / "cases.csv"
    with cases_csv.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(
            [
                "id",
                "source",
                "record_kind",
                "synthetic",
                "outcome",
                "expected_type",
                "predicted_type",
                "expected_severity",
                "predicted_severity",
                "severity_matched",
                "expected_mitre",
                "predicted_mitre",
                "mitre_matched",
                "emitted_count",
                "flagged_count",
                "parse_error",
                "origin",
                "licence",
                "notes",
            ]
        )
        for case in report.cases:
            writer.writerow(
                [
                    case.id,
                    case.source,
                    case.record_kind,
                    str(case.synthetic).lower(),
                    case.outcome,
                    case.expected_type or "",
                    case.predicted_type or "",
                    case.expected_severity or "",
                    case.predicted_severity or "",
                    "" if case.severity_matched is None else str(case.severity_matched).lower(),
                    case.expected_mitre or "",
                    case.predicted_mitre or "",
                    "" if case.mitre_matched is None else str(case.mitre_matched).lower(),
                    case.emitted_count,
                    case.flagged_count,
                    case.parse_error or "",
                    case.origin,
                    case.licence,
                    case.notes,
                ]
            )

    summary_json = target / "summary.json"
    payload = {
        "corpus_version": report.corpus_version,
        "overall": asdict(report.overall),
        "by_source": [asdict(row) for row in report.by_source],
        "by_event_type": [asdict(row) for row in report.by_event_type],
        "cases": [asdict(case) for case in report.cases],
    }
    summary_json.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    return {
        "summary_md": summary_md,
        "by_source_csv": by_source_csv,
        "by_event_type_csv": by_event_type_csv,
        "cases_csv": cases_csv,
        "summary_json": summary_json,
    }


def _summarise_slice(label: str, results: Iterable[CaseResult]) -> MetricsRow:
    items = list(results)
    correct = sum(1 for r in items if r.outcome == "correct")
    missed = sum(1 for r in items if r.outcome == "missed")
    wrong_type = sum(1 for r in items if r.outcome == "wrong_type")
    wrongly_flagged = sum(1 for r in items if r.outcome == "wrongly_flagged")
    benign_ok = sum(1 for r in items if r.outcome == "true_negative")
    severity_expected = sum(
        1 for r in items if r.outcome == "correct" and r.expected_severity is not None
    )
    severity_hits = sum(
        1 for r in items if r.outcome == "correct" and r.severity_matched is True
    )
    mitre_expected = sum(
        1 for r in items if r.outcome == "correct" and r.expected_mitre is not None
    )
    mitre_hits = sum(
        1 for r in items if r.outcome == "correct" and r.mitre_matched is True
    )
    return _build_metrics_row(
        label=label,
        cases=len(items),
        correct=correct,
        missed=missed,
        wrong_type=wrong_type,
        wrongly_flagged=wrongly_flagged,
        benign_ok=benign_ok,
        severity_hits=severity_hits,
        severity_expected=severity_expected,
        mitre_hits=mitre_hits,
        mitre_expected=mitre_expected,
    )


def _summarise_event_type(event_type: str, results: Sequence[CaseResult]) -> MetricsRow:
    correct = sum(
        1 for r in results if r.expected_type == event_type and r.outcome == "correct"
    )
    missed = sum(
        1 for r in results if r.expected_type == event_type and r.outcome == "missed"
    )
    wrong_type = sum(
        1 for r in results if r.expected_type == event_type and r.outcome == "wrong_type"
    )
    wrongly_flagged = sum(
        1
        for r in results
        if r.predicted_type == event_type and r.outcome in {"wrongly_flagged", "wrong_type"}
    )
    benign_ok = max(0, len(results) - correct - missed - wrong_type - wrongly_flagged)
    severity_expected = sum(
        1
        for r in results
        if r.expected_type == event_type
        and r.outcome == "correct"
        and r.expected_severity is not None
    )
    severity_hits = sum(
        1
        for r in results
        if r.expected_type == event_type
        and r.outcome == "correct"
        and r.severity_matched is True
    )
    mitre_expected = sum(
        1
        for r in results
        if r.expected_type == event_type
        and r.outcome == "correct"
        and r.expected_mitre is not None
    )
    mitre_hits = sum(
        1
        for r in results
        if r.expected_type == event_type
        and r.outcome == "correct"
        and r.mitre_matched is True
    )
    return _build_metrics_row(
        label=event_type,
        cases=correct + missed + wrong_type,
        correct=correct,
        missed=missed,
        wrong_type=wrong_type,
        wrongly_flagged=wrongly_flagged,
        benign_ok=benign_ok,
        severity_hits=severity_hits,
        severity_expected=severity_expected,
        mitre_hits=mitre_hits,
        mitre_expected=mitre_expected,
        event_type_mode=True,
    )


def _build_metrics_row(
    *,
    label: str,
    cases: int,
    correct: int,
    missed: int,
    wrong_type: int,
    wrongly_flagged: int,
    benign_ok: int,
    severity_hits: int,
    severity_expected: int,
    mitre_hits: int,
    mitre_expected: int,
    event_type_mode: bool = False,
) -> MetricsRow:
    # In slice mode (overall / by source), wrong_type is both an expected miss (FN) and a
    # wrong positive prediction (FP). In per-event-type mode, wrongly_flagged already includes
    # wrong_type predictions targeting this event_type, while wrong_type counts expected cases
    # of this type misclassified as another type.
    fn_total = missed + wrong_type
    fp_total = wrongly_flagged if event_type_mode else (wrongly_flagged + wrong_type)
    precision = _ratio(correct, correct + fp_total)
    recall = _ratio(correct, correct + fn_total)
    f1 = _ratio(2 * correct, 2 * correct + fp_total + fn_total)
    fpr = _ratio(fp_total, fp_total + benign_ok)
    return MetricsRow(
        label=label,
        cases=cases,
        correct=correct,
        missed=missed,
        wrong_type=wrong_type,
        wrongly_flagged=wrongly_flagged,
        benign_ok=benign_ok,
        precision=precision,
        recall=recall,
        f1=f1,
        fpr=fpr,
        severity_hits=severity_hits,
        severity_expected=severity_expected,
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
    headers = [
        label_header,
        "samples",
        "correct",
        "missed",
        "wrong_type",
        "wrongly_flagged",
    ]
    if include_tn_fpr:
        headers.append("benign_ok")
    headers.extend(["precision", "recall", "f1"])
    if include_tn_fpr:
        headers.append("fpr")
    headers.extend(
        [
            "severity_hits",
            "severity_expected",
            "severity_accuracy",
            "mitre_hits",
            "mitre_expected",
            "mitre_accuracy",
        ]
    )

    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(headers)
        for row in rows:
            values: list[Any] = [
                row.label,
                row.cases,
                row.correct,
                row.missed,
                row.wrong_type,
                row.wrongly_flagged,
            ]
            if include_tn_fpr:
                values.append(row.benign_ok)
            values.extend([f"{row.precision:.4f}", f"{row.recall:.4f}", f"{row.f1:.4f}"])
            if include_tn_fpr:
                values.append(f"{row.fpr:.4f}")
            values.extend(
                [
                    row.severity_hits,
                    row.severity_expected,
                    f"{row.severity_accuracy:.4f}",
                    row.mitre_hits,
                    row.mitre_expected,
                    f"{row.mitre_accuracy:.4f}",
                ]
            )
            writer.writerow(values)


def _md_row(row: MetricsRow) -> str:
    sev = (
        f"{row.severity_hits}/{row.severity_expected} ({_pct(row.severity_accuracy)})"
        if row.severity_expected
        else "—"
    )
    mitre = (
        f"{row.mitre_hits}/{row.mitre_expected} ({_pct(row.mitre_accuracy)})"
        if row.mitre_expected
        else "—"
    )
    return (
        f"| `{row.label}` | {row.cases} | {row.correct} | {row.missed} | {row.wrong_type} "
        f"| {row.wrongly_flagged} | {row.benign_ok} | {_pct(row.precision)} | {_pct(row.recall)} "
        f"| {_pct(row.f1)} | {sev} | {mitre} |"
    )


def _md_event_type_row(row: MetricsRow) -> str:
    sev = (
        f"{row.severity_hits}/{row.severity_expected} ({_pct(row.severity_accuracy)})"
        if row.severity_expected
        else "—"
    )
    mitre = (
        f"{row.mitre_hits}/{row.mitre_expected} ({_pct(row.mitre_accuracy)})"
        if row.mitre_expected
        else "—"
    )
    return (
        f"| `{row.label}` | {row.cases} | {row.correct} | {row.missed} | {row.wrong_type} "
        f"| {row.wrongly_flagged} | {_pct(row.precision)} | {_pct(row.recall)} "
        f"| {_pct(row.f1)} | {sev} | {mitre} |"
    )


def _fmt_triple(
    event_type: Optional[str], severity: Optional[str], mitre: Optional[str]
) -> str:
    if event_type is None and severity is None and mitre is None:
        return "no event"
    return f"{event_type or 'none'} / {severity or '—'} / {mitre or '—'}"


def _severity(event: dict[str, Any]) -> Optional[str]:
    val = event.get("severity")
    return str(val).strip().lower() if val else None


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
        description="Run the ThreatScope 3D parser classification benchmark."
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
            "If set, write summary.md, by_source.csv, by_event_type.csv, "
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
