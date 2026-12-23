/** The side column of an investigated event: path, devices at risk, CVE status, first actions. */
import type { Analysis, Investigation } from '../data/api';
import type { LinkLayer, SecurityEvent } from '../types/contract';
import { describeFailure } from './apiMessages';
import { dstLabel, sensorLabel, type AssetIndex } from './assetInfo';
import { button, el } from './dom';
import { PATH_PROBLEM } from './eventExport';
import { STATUS_TEXT } from './exposure';

export interface InvestigationView {
  event: SecurityEvent;
  found: Investigation;
  layer: LinkLayer;
  assets: AssetIndex;
  selectDevice(assetId: string): void;
  analyse(): Promise<Analysis>;
  /** Record that the attacked device is patched against a CVE, or take it back. */
  markPatched(cveId: string, patched: boolean): Promise<void>;
  download(analysis: Analysis | null): void;
}

/** Kept per event, so switching layers or devices does not ask again. */
const analyses = new WeakMap<SecurityEvent, Analysis>();

export function renderInvestigation(host: HTMLElement, view: InvestigationView): void {
  const { event, found, layer, assets } = view;
  const path = found[layer];
  const device = (id: string): HTMLElement =>
    button('netmap-link', assets.get(id)?.name ?? id, () => view.selectDevice(id));

  const source = event.src.asset_id ? assets.get(event.src.asset_id)?.name : null;
  const from = source ?? event.src.host ?? event.src.ip;
  const target = dstLabel(event.dst, assets);
  const parts: HTMLElement[] = [
    el('h3', '', event.type.replace(/_/g, ' ')),
    el('p', 'netmap-note', `${event.severity} · ${new Date(event.ts).toLocaleString()}`),
    // Host logs often name no source, so the description is what says what happened.
    ...(event.description ? [el('p', '', event.description)] : []),
    el('p', 'netmap-note', from ? `From ${from} to ${target}` : `On ${target}`),
    el('p', 'netmap-note', `Reported by ${sensorLabel(event.raw_source)}`),
    el('h4', '', 'Likely path'),
  ];
  if (path.status === 'routed') {
    const steps = path.hops.map((id) => el('li', '', device(id)));
    if (path.from_outside) steps.unshift(el('li', '', `Internet${event.src.ip ? ` (${event.src.ip})` : ''}`));
    parts.push(
      el('ol', 'netmap-list', ...steps),
      el('p', 'netmap-note', 'Calculated from the recorded links as the shortest route. Sensors did not see every step.'),
    );
    if (path.alternates.length) {
      parts.push(el('p', 'netmap-note', `Traffic may have used the redundant partner instead: ${path.alternates.map((id) => assets.get(id)?.name ?? id).join(', ')}.`));
    }
    parts.push(el('h4', '', 'Could also be affected'));
    parts.push(
      path.exposed.length
        ? el('ul', 'netmap-list', ...path.exposed.map((item) => el('li', '', device(item.asset_id), ` next to ${assets.get(item.via)?.name ?? item.via}`)))
        : el('p', 'netmap-note', 'No other device is linked to the path.'),
    );
  } else {
    parts.push(el('p', 'netmap-note is-warning', PATH_PROBLEM[path.status]));
  }

  parts.push(el('h4', '', 'Vulnerability used'));
  if (found.cves.length) {
    for (const cve of found.cves) {
      parts.push(
        el('p', `netmap-cve is-${cve.status}`, el('strong', '', cve.id), ` ${STATUS_TEXT[cve.status]}`),
        ...(cve.summary ? [el('p', 'netmap-note', cve.summary)] : []),
      );
      if (found.logical.status === 'target_unknown') continue; // no device to mark
      const patched = cve.status === 'patched';
      const mark = button('export-btn', patched ? 'Not patched after all' : 'Mark as patched on this device', () => {
        mark.disabled = true;
        analyses.delete(event); // it was based on the old status
        view.markPatched(cve.id, !patched).catch((error) => {
          mark.disabled = false;
          mark.after(el('p', 'netmap-note is-warning', describeFailure(error, 'save the patch mark')));
        });
      });
      parts.push(mark);
    }
  } else {
    parts.push(el('p', 'netmap-note', 'The event names no CVE.'));
  }

  const answer = el('div', 'netmap-answer');
  answer.setAttribute('role', 'status');
  const known = analyses.get(event);
  if (known) paintAnalysis(answer, known);
  else {
    const ask = button('btn-solid', 'Analyse', () => {
      ask.disabled = true;
      ask.textContent = 'Analysing…';
      view.analyse().then(
        (analysis) => {
          analyses.set(event, analysis);
          paintAnalysis(answer, analysis);
        },
        (error) => {
          ask.disabled = false;
          ask.textContent = 'Analyse';
          answer.replaceChildren(ask, el('p', 'netmap-note is-warning', describeFailure(error, 'analyse the event')));
        },
      );
    });
    answer.append(ask);
  }
  parts.push(
    el('h4', '', 'How dangerous, and what to do'),
    answer,
    button('export-btn', 'Download report', () => view.download(analyses.get(event) ?? null)),
  );
  host.replaceChildren(...parts);
}

function paintAnalysis(host: HTMLElement, analysis: Analysis): void {
  host.replaceChildren(
    el('p', `netmap-danger is-${analysis.danger}`, `Danger: ${analysis.danger}`),
    el('p', '', analysis.summary),
    el('ol', 'netmap-list', ...analysis.actions.map((action) => el('li', '', action))),
    el('p', 'netmap-note', analysis.source === 'ai'
      ? `Written by AI (${analysis.model ?? 'unknown model'}). Check before acting.`
      : 'From built-in rules, not AI.'),
    ...(analysis.note ? [el('p', 'netmap-note is-warning', analysis.note)] : []),
  );
}
