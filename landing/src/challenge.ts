/** The project's question as a puzzle: the same eight events, first as a log and then as a map. */
import { ASSETS, EVENTS, assetName, clock } from './data';
import { button, choice, el, svgEl } from './dom';

export function initChallenge(): void {
  const root = document.querySelector<HTMLElement>('[data-challenge]')!;
  const events = EVENTS.filter((e) => e.type === 'ransomware');
  const byId = new Map(ASSETS.map((a) => [a.id, a]));
  const ip = (id: string | null, fallback: string | null): string => (id && byId.get(id)?.ip) || fallback || '';
  const sent = new Map<string, number>();
  for (const e of events) if (e.srcAsset) sent.set(e.srcAsset, (sent.get(e.srcAsset) ?? 0) + 1);
  const answer = [...sent].sort((a, b) => b[1] - a[1])[0][0];

  // ---- The log ----
  const log = el('ol', 'c-log');
  for (const e of events) {
    log.append(el('li', '', el('time', '', clock(e.t)), el('span', '', `ransomware  ${ip(e.srcAsset, e.srcIp)} > ${ip(e.dstAsset, null)}`)));
  }

  // ---- The map ----
  const ids = [...new Set(events.flatMap((e) => (e.srcAsset ? [e.srcAsset, e.dstAsset] : [e.dstAsset])))];
  const at = (id: string): [number, number] => {
    const a = byId.get(id)!;
    return [250 + a.x * 8.6, 150 + a.z * 7.2];
  };
  const map = svgEl('svg', { viewBox: '10 -88 480 326', class: 'c-map', role: 'img', 'aria-label': `Map: seven arcs leave ${assetName(answer)}` });
  const outside: [number, number] = [250, -44];
  for (const e of events) {
    const [x1, y1] = e.srcAsset ? at(e.srcAsset) : outside;
    const [x2, y2] = at(e.dstAsset);
    map.append(svgEl('path', {
      d: `M${x1} ${y1}Q${(x1 + x2) / 2 + (y2 - y1) * 0.16} ${(y1 + y2) / 2 - 26} ${x2} ${y2}`,
      class: `c-arc${e.srcAsset ? '' : ' in'}`,
    }));
  }
  /** Labels sit on the side facing away from the source, clear of the arcs. */
  const [, sourceY] = at(answer);
  const dot = (x: number, y: number, name: string, source: boolean): void => {
    const above = y < sourceY - 40 && name !== 'Transit (ONAY)';
    const label = svgEl('text', { class: 'a-text bright', x: name === 'Transit (ONAY)' ? x + 6 : x, y: above ? y - 14 : y + 25, 'text-anchor': name === 'Transit (ONAY)' ? 'end' : 'middle' });
    label.textContent = name;
    map.append(svgEl('circle', { cx: x, cy: y, r: source ? 9 : 6, class: source ? 'c-dot source' : 'c-dot' }), label);
  };
  dot(...outside, 'Outside', false);
  ids.forEach((id) => dot(...at(id), assetName(id), id === answer));

  // ---- Question ----
  const stage = el('div', 'c-stage', log);
  const view = choice<'log' | 'map'>('View', [['log', 'As a log'], ['map', 'As a map']], 'log', (v) => stage.replaceChildren(v === 'log' ? log : map));
  const result = el('p', 'c-result');
  result.setAttribute('aria-live', 'polite');
  const options = [answer, 'asset-citizen-registry-db', 'asset-akimat-portal', 'asset-egov-gateway'].sort((a, b) => assetName(a).localeCompare(assetName(b)));
  const answers = el('div', 'c-answers');
  const buttons = options.map((id) => {
    const b = button('', () => {
      const right = id === answer;
      b.classList.add(right ? 'right' : 'wrong');
      if (!right) {
        result.textContent = `${assetName(id)} was hit, not attacking. Try the map.`;
        return;
      }
      buttons.forEach((other) => (other.disabled = true));
      view.querySelector<HTMLButtonElement>('[data-value="map"]')!.click();
      result.textContent = `Yes. ${assetName(answer)} sent ${sent.get(answer)} of these ${events.length} attacks.`;
    });
    b.append(assetName(id), el('small', '', ip(id, null)));
    return b;
  });
  answers.append(...buttons);
  root.append(el('div', 'c-top', el('h3', '', 'Which device is spreading the ransomware?'), view), stage, answers, result);
}
