/**
 * One log line followed through the platform. The three samples come from backend/tests/fixtures and
 * every value below is what the platform's parsers, mapping and risk score return for them.
 */
import { button, choice, el } from './dom';
import { isPlaying } from './motion';

interface Sample {
  source: string; raw: string; type: string; severity: string; technique: string; asset: string; points: number; weight: string; score: string; arc: string;
}
const SAMPLES: Record<string, Sample> = {
  scan: {
    source: 'suricata', raw: 'ET SCAN NMAP -sS window 1024\n203.0.113.44 > 10.10.4.21:80',
    type: 'port_scan', severity: 'medium', technique: 'T1046', asset: 'Egov Portal', points: 4, weight: '1.3', score: '5.2', arc: 'dashed',
  },
  password: {
    source: 'zeek', raw: 'SSH::Password_Guessing\n198.51.100.7 failed 12 logins on egov-portal',
    type: 'credential_attack', severity: 'high', technique: 'T1110', asset: 'Egov Portal', points: 10, weight: '1.3', score: '13', arc: 'solid',
  },
  malware: {
    source: 'suricata', raw: 'ET TROJAN Possible Backdoor C2 Beacon\n192.0.2.88 > 10.20.0.5:4444',
    type: 'malware', severity: 'high', technique: 'T1204', asset: 'Water SCADA', points: 10, weight: '1.5', score: '15', arc: 'solid',
  },
};
const STAGES: Array<[string, string, (s: Sample) => string]> = [
  ['Log', 'A security tool writes a line.', (s) => s.raw],
  ['Ingest', 'The API picks the right parser.', (s) => `POST /api/ingest\nsource: ${s.source}`],
  ['Normalize', 'Every tool ends up in one format.', (s) => `type: ${s.type}\nseverity: ${s.severity}\ntechnique: ${s.technique}\nasset: ${s.asset}`],
  ['Risk', 'The device that was hit gains risk.', (s) => `${s.points} points x ${s.weight} importance\n= ${s.score} of 100`],
  ['Send', 'Open browsers get it over a WebSocket.', () => 'WS /ws/events\nkind: event'],
  ['Draw', 'It lands as an arc in 3D.', (s) => `arc: ${s.arc}\nto: ${s.asset}`],
];

export function initFlow(): void {
  const root = document.querySelector<HTMLElement>('[data-flow]')!;
  let sample = SAMPLES.scan;
  let stage = 0;
  let timer = 0;

  const pick = choice('Attack', [['scan', 'Port scan'], ['password', 'Password attack'], ['malware', 'Malware']], 'scan', (id) => {
    sample = SAMPLES[id];
    send();
  });

  const track = el('ol', 'flow-track');
  const steps = STAGES.map(([name], i) => {
    const b = button(name, () => {
      stop();
      show(i);
    });
    track.append(el('li', '', b));
    return b;
  });
  const packet = el('i', 'flow-packet');
  packet.setAttribute('aria-hidden', 'true');
  const text = el('p');
  const code = el('pre');
  const panel = el('div', 'flow-panel', text, code);
  const again = button('Send the log', () => send(), 'btn btn-primary');

  function show(i: number): void {
    stage = i;
    const [, note, output] = STAGES[i];
    steps.forEach((b, k) => {
      b.classList.toggle('past', k < i);
      if (k === i) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    track.style.setProperty('--at', String(i));
    text.textContent = note;
    code.textContent = output(sample);
    panel.classList.remove('in');
    void panel.offsetWidth; // restart the entry animation
    panel.classList.add('in');
  }
  function stop(): void {
    clearInterval(timer);
    timer = 0;
    panel.setAttribute('aria-live', 'polite');
  }
  function send(): void {
    stop();
    show(0);
    if (!isPlaying()) return; // without motion the reader steps through by hand
    panel.setAttribute('aria-live', 'off');
    timer = window.setInterval(() => {
      if (stage + 1 < STAGES.length) show(stage + 1);
      if (stage === STAGES.length - 1) stop();
    }, 1500);
  }

  track.append(packet);
  root.append(el('div', 'flow-top', pick, again), track, panel);
  stop();
  show(0);
  new IntersectionObserver((entries, o) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    o.disconnect();
    send();
  }, { threshold: 0.7 }).observe(root);
}
