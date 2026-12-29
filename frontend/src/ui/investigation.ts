/** The side column of an investigated event: path, devices at risk, CVE status, first actions. */
import type { Analysis, Investigation } from '../data/api';
import type { LinkLayer, SecurityEvent } from '../types/contract';
import { describeFailure } from './apiMessages';
import { dstLabel, sensorLabel, type AssetIndex } from './assetInfo';
import { button, el } from './dom';
import {
  investigationCveStatusLabel,
  investigationPathProblem,
  investigationT,
} from './investigationUiMessages';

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
  const active = document.activeElement as HTMLElement | null;
  const focusedControl = active && host.contains(active) ? active.dataset.investigationControl ?? null : null;
  const device = (id: string, control: string): HTMLButtonElement => {
    const item = button('netmap-link', assets.get(id)?.name ?? id, () => view.selectDevice(id));
    item.dataset.investigationControl = control;
    return item;
  };

  const source = event.src.asset_id ? assets.get(event.src.asset_id)?.name : null;
  const from = source ?? event.src.host ?? event.src.ip;
  const target = dstLabel(event.dst, assets);
  const parts: HTMLElement[] = [
    el('h3', '', event.type.replace(/_/g, ' ')),
    el('p', 'netmap-note', `${event.severity} · ${new Date(event.ts).toLocaleString()}`),
    // Host logs often name no source, so the description is what says what happened.
    ...(event.description ? [el('p', '', event.description)] : []),
    el('p', 'netmap-note', from
      ? investigationT('investigation.fromTo', { from, target })
      : investigationT('investigation.on', { target })),
    el('p', 'netmap-note', investigationT('investigation.reportedBy', { sensor: sensorLabel(event.raw_source) })),
    el('h4', '', investigationT('investigation.likelyPath')),
  ];
  if (path.status === 'routed') {
    const steps = path.hops.map((id, index) => el('li', '', device(id, `hop:${index}`)));
    if (path.from_outside) {
      steps.unshift(el('li', '', event.src.ip
        ? investigationT('investigation.internetWithIp', { ip: event.src.ip })
        : investigationT('investigation.internet')));
    }
    parts.push(
      el('ol', 'netmap-list', ...steps),
      el('p', 'netmap-note', investigationT('investigation.pathCalculated')),
    );
    if (path.alternates.length) {
      parts.push(el('p', 'netmap-note', investigationT('investigation.alternates', {
        alternates: path.alternates.map((id) => assets.get(id)?.name ?? id).join(', '),
      })));
    }
    parts.push(el('h4', '', investigationT('investigation.couldBeAffected')));
    parts.push(
      path.exposed.length
        ? el('ul', 'netmap-list', ...path.exposed.map((item, index) => el(
          'li', '',
          device(item.asset_id, `exposed:${index}`),
          ` ${investigationT('investigation.nextTo', { device: assets.get(item.via)?.name ?? item.via })}`,
        )))
        : el('p', 'netmap-note', investigationT('investigation.noOtherDevice')),
    );
  } else {
    parts.push(el('p', 'netmap-note is-warning', investigationPathProblem(path.status)));
  }

  parts.push(el('h4', '', investigationT('investigation.vulnerabilityUsed')));
  if (found.cves.length) {
    for (const [index, cve] of found.cves.entries()) {
      parts.push(
        el('p', `netmap-cve is-${cve.status}`, el('strong', '', cve.id), ` ${investigationCveStatusLabel(cve.status)}`),
        ...(cve.summary ? [el('p', 'netmap-note', cve.summary)] : []),
      );
      if (found.logical.status === 'target_unknown') continue; // no device to mark
      const patched = cve.status === 'patched';
      const mark = button('export-btn', patched
        ? investigationT('investigation.notPatched')
        : investigationT('investigation.markPatched'), () => {
        mark.disabled = true;
        analyses.delete(event); // it was based on the old status
        view.markPatched(cve.id, !patched).catch((error) => {
          mark.disabled = false;
          mark.after(el('p', 'netmap-note is-warning', describeFailure(error, 'save the patch mark')));
        });
      });
      mark.dataset.investigationControl = `patch:${index}`;
      parts.push(mark);
    }
  } else {
    parts.push(el('p', 'netmap-note', investigationT('investigation.noCve')));
  }

  const answer = el('div', 'netmap-answer');
  answer.setAttribute('role', 'status');
  const known = analyses.get(event);
  if (known) paintAnalysis(answer, known);
  else {
    const ask = button('btn-solid', investigationT('investigation.analyse'), () => {
      ask.disabled = true;
      ask.textContent = investigationT('investigation.analysing');
      view.analyse().then(
        (analysis) => {
          analyses.set(event, analysis);
          paintAnalysis(answer, analysis);
        },
        (error) => {
          ask.disabled = false;
          ask.textContent = investigationT('investigation.analyse');
          answer.replaceChildren(ask, el('p', 'netmap-note is-warning', describeFailure(error, 'analyse the event')));
        },
      );
    });
    ask.dataset.investigationControl = 'analyse';
    answer.append(ask);
  }
  const download = button('export-btn', investigationT('investigation.downloadReport'), () => view.download(analyses.get(event) ?? null));
  download.dataset.investigationControl = 'download';
  parts.push(
    el('h4', '', investigationT('investigation.howDangerous')),
    answer,
    download,
  );
  host.replaceChildren(...parts);
  if (focusedControl) {
    host.querySelector<HTMLElement>(
      `[data-investigation-control="${CSS.escape(focusedControl)}"]`,
    )?.focus({ preventScroll: true });
  }
}

function paintAnalysis(host: HTMLElement, analysis: Analysis): void {
  host.replaceChildren(
    el('p', `netmap-danger is-${analysis.danger}`, investigationT('investigation.danger', { level: analysis.danger })),
    el('p', '', analysis.summary),
    el('ol', 'netmap-list', ...analysis.actions.map((action) => el('li', '', action))),
    el('p', 'netmap-note', analysis.source === 'ai'
      ? investigationT('investigation.aiWritten', {
        model: analysis.model ?? investigationT('investigation.unknownModel'),
      })
      : investigationT('investigation.rulesWritten')),
    ...(analysis.note ? [el('p', 'netmap-note is-warning', analysis.note)] : []),
  );
}
