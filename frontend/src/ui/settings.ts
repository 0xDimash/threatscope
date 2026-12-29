/**
 * Settings modal. Values persist in localStorage and are applied when a scene
 * is (re)created — changing one rebuilds the current space, which is cheap.
 */
import type { FigureTools } from './figures';
import { defaultEasy } from './uiMode';
import { appVersion, renderWhatsNew } from './whatsNew';
import { focusOpener, restoreFocus, trapFocus } from './dom';

export type SettingsKey = 'bloom' | 'labels' | 'easy';

const PREFIX = 'ts.settings';

export function readSetting(key: SettingsKey, fallback: boolean): boolean {
  const raw = window.localStorage.getItem(`${PREFIX}.${key}`);
  if (raw === null) {
    return fallback;
  }
  return raw === 'true';
}

function writeSetting(key: SettingsKey, value: boolean): void {
  window.localStorage.setItem(`${PREFIX}.${key}`, value ? 'true' : 'false');
}

export interface SettingsCallbacks {
  onChange(): void;
  onClose(): void;
}

const ROWS: Array<{ key: SettingsKey; title: string; description: string }> = [
  { key: 'bloom', title: 'Bloom glow', description: 'Neon glow on emissive devices. Turn off for a flatter, quieter look.' },
  { key: 'labels', title: 'Device labels', description: 'Show the name above every device in the scene.' },
  {
    key: 'easy',
    title: 'Easy mode',
    description: 'Fewer buttons: Live and Demo only, no filters or speed controls. Turn off for the full set.',
  },
];

function renderFigureSection(modal: HTMLElement, figures: FigureTools): void {
  const section = document.createElement('section');
  section.className = 'modal-section';
  section.innerHTML = `
    <h3>Figures</h3>
    <label class="modal-row">
      <span class="modal-row-text">
        <strong>Figure mode</strong>
        <span>Light print look. Hides the cursor, hover highlights and debug controls. Off restores the live view.</span>
      </span>
      <input type="checkbox" ${figures.isFigureMode() ? 'checked' : ''} />
      <span class="modal-switch" aria-hidden="true"></span>
    </label>
    <div class="export-grid"></div>
    <p class="export-status" role="status" aria-live="polite"></p>
  `;
  const grid = section.querySelector<HTMLElement>('.export-grid')!;
  const status = section.querySelector<HTMLElement>('.export-status')!;

  const actions: Array<{ label: string; run: () => Promise<string> }> = [
    { label: 'Scene PNG · window', run: () => figures.exportScene({ hud: false, size: 'viewport' }) },
    { label: 'Scene PNG · 2400×1350', run: () => figures.exportScene({ hud: false, size: 'print' }) },
    { label: 'Scene + HUD PNG · window', run: () => figures.exportScene({ hud: true, size: 'viewport' }) },
    { label: 'Scene + HUD PNG · 2400×1350', run: () => figures.exportScene({ hud: true, size: 'print' }) },
  ];
  if (figures.hasTimeline()) {
    actions.push({ label: 'Timeline SVG', run: () => figures.exportTimelineSvg() });
  }
  if (figures.hasSyntheticTimeline()) {
    const note = document.createElement('p');
    note.className = 'modal-note';
    note.textContent = 'Fictional recorded demo · not observed telemetry. Exports the full bundled demo timeline; filters are not applied.';
    section.querySelector('.export-grid')?.before(note);
    actions.push({ label: 'Synthetic timeline SVG', run: () => figures.exportSyntheticTimelineSvg() });
  }
  actions.push({ label: 'State JSON', run: () => figures.exportState() });

  const buttons: HTMLButtonElement[] = [];
  for (const action of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'export-btn';
    button.textContent = action.label;
    button.addEventListener('click', async () => {
      buttons.forEach((b) => (b.disabled = true));
      status.textContent = 'Working…';
      status.classList.remove('error');
      try {
        status.textContent = `Saved ${await action.run()}`;
      } catch (error) {
        status.classList.add('error');
        status.textContent = error instanceof Error ? error.message : 'Export failed.';
      } finally {
        buttons.forEach((b) => (b.disabled = false));
      }
    });
    buttons.push(button);
    grid.append(button);
  }

  const toggle = section.querySelector<HTMLInputElement>('input')!;
  toggle.addEventListener('change', () => figures.setFigureMode(toggle.checked));
  modal.querySelector('.modal-foot')?.before(section);
}

export function openSettings(root: HTMLElement, callbacks: SettingsCallbacks, figures?: FigureTools): void {
  const opener = focusOpener();
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="Settings">
      <div class="modal-head">
        <h2>Settings</h2>
        <button type="button" class="modal-close" aria-label="Close">×</button>
      </div>
      <p class="modal-note">Applies immediately — the current space reloads with the new look.</p>
      <div class="modal-rows"></div>
      <p class="modal-foot"></p>
    </div>
  `;
  const foot = modal.querySelector<HTMLElement>('.modal-foot');
  if (foot) foot.textContent = `ThreatScope 3D ${appVersion()} · diploma prototype`;

  const rows = modal.querySelector<HTMLElement>('.modal-rows');
  if (rows) {
    for (const row of ROWS) {
      const enabled = readSetting(row.key, row.key === 'easy' ? defaultEasy() : true);
      const label = document.createElement('label');
      label.className = 'modal-row';
      label.innerHTML = `
        <span class="modal-row-text">
          <strong>${row.title}</strong>
          <span>${row.description}</span>
        </span>
        <input type="checkbox" ${enabled ? 'checked' : ''} />
        <span class="modal-switch" aria-hidden="true"></span>
      `;
      const input = label.querySelector<HTMLInputElement>('input');
      input?.addEventListener('change', () => {
        writeSetting(row.key, input.checked);
        callbacks.onChange();
      });
      rows.append(label);
    }
  }

  if (figures) {
    renderFigureSection(modal, figures);
  }

  const whatsNew = document.createElement('section');
  whatsNew.className = 'modal-section';
  renderWhatsNew(whatsNew);
  modal.querySelector('.modal-foot')?.before(whatsNew);

  root.append(modal);
  const panel = modal.querySelector<HTMLElement>('.modal')!;
  const stopTrap = trapFocus(panel, close);

  function close(): void {
    stopTrap();
    modal.remove();
    restoreFocus(opener);
    callbacks.onClose();
  }
  modal.querySelector<HTMLButtonElement>('.modal-close')?.addEventListener('click', close);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) {
      close();
    }
  });
  modal.querySelector<HTMLButtonElement>('.modal-close')?.focus();
}
