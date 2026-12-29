/**
 * Settings modal. Values persist in localStorage and are applied when a scene
 * is (re)created — changing one rebuilds the current space, which is cheap.
 */
import type { FigureTools } from './figures';
import {
  FIGURE_EXPORT_NOTICE, FIGURE_STATE_CONFIRM_TEXT, SYNTHETIC_TIMELINE_EXPORT_NOTE,
} from './figureExportState';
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
  `;
  const toggle = section.querySelector<HTMLInputElement>('input')!;
  toggle.addEventListener('change', () => figures.setFigureMode(toggle.checked));

  const note = document.createElement('p');
  note.className = 'export-note';
  note.textContent = FIGURE_EXPORT_NOTICE;
  section.append(note);

  if (figures.hasSyntheticTimeline()) {
    const syntheticNote = document.createElement('p');
    syntheticNote.className = 'export-note export-note-synthetic';
    syntheticNote.textContent = SYNTHETIC_TIMELINE_EXPORT_NOTE;
    section.append(syntheticNote);
  }

  const grid = document.createElement('div');
  grid.className = 'export-grid';
  section.append(grid);

  const status = document.createElement('p');
  status.className = 'export-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  section.append(status);

  const buttons: HTMLButtonElement[] = [];
  let busy = false;
  let stateButton: HTMLButtonElement | null = null;
  let confirmPanel: HTMLDivElement | null = null;
  let stateAction: (() => Promise<string>) | null = null;

  function hideStateConfirm(returnFocus: boolean): void {
    if (!confirmPanel || confirmPanel.hidden) return;
    confirmPanel.hidden = true;
    stateButton?.setAttribute('aria-expanded', 'false');
    if (returnFocus) stateButton?.focus();
  }

  async function runAction(run: () => Promise<string>, focusTarget?: HTMLElement | null): Promise<void> {
    if (busy) return;
    busy = true;
    hideStateConfirm(false);
    buttons.forEach((b) => (b.disabled = true));
    status.classList.remove('error');
    status.textContent = 'Working…';
    try {
      status.textContent = `Saved ${await run()}`;
    } catch (error) {
      status.classList.add('error');
      status.textContent = error instanceof Error ? error.message : 'Export failed.';
    } finally {
      busy = false;
      buttons.forEach((b) => (b.disabled = false));
      if (focusTarget?.isConnected) focusTarget.focus();
    }
  }

  function addAction(label: string, run: () => Promise<string>, kind: 'normal' | 'state' = 'normal'): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'export-btn';
    button.textContent = label;
    button.addEventListener('click', () => {
      if (busy) return;
      if (kind === 'state') {
        showStateConfirm();
        return;
      }
      hideStateConfirm(false);
      void runAction(run, button);
    });
    buttons.push(button);
    grid.append(button);
    return button;
  }

  addAction('Scene PNG · window', () => figures.exportScene({ hud: false, size: 'viewport' }));
  addAction('Scene PNG · 2400×1350', () => figures.exportScene({ hud: false, size: 'print' }));
  addAction('Scene + HUD PNG · window (not redacted)', () => figures.exportScene({ hud: true, size: 'viewport' }));
  addAction('Scene + HUD PNG · 2400×1350 (not redacted)', () => figures.exportScene({ hud: true, size: 'print' }));
  if (figures.hasTimeline()) {
    addAction('Timeline SVG (on-screen, not redacted)', () => figures.exportTimelineSvg());
  }
  if (figures.hasSyntheticTimeline()) {
    addAction('Synthetic timeline SVG', () => figures.exportSyntheticTimelineSvg());
  }
  stateAction = () => figures.exportState();
  stateButton = addAction('State JSON (not redacted)…', stateAction, 'state');
  stateButton.setAttribute('aria-expanded', 'false');
  stateButton.setAttribute('aria-controls', 'export-state-confirm');

  confirmPanel = document.createElement('div');
  confirmPanel.id = 'export-state-confirm';
  confirmPanel.className = 'export-confirm';
  confirmPanel.hidden = true;
  confirmPanel.tabIndex = -1;
  confirmPanel.setAttribute('role', 'group');
  confirmPanel.setAttribute('aria-label', 'Confirm non-redacted State JSON download');
  const title = document.createElement('p');
  title.className = 'export-confirm-title';
  title.textContent = 'Download non-redacted State JSON?';
  const body = document.createElement('p');
  body.className = 'export-confirm-text';
  body.textContent = FIGURE_STATE_CONFIRM_TEXT;
  const actions = document.createElement('div');
  actions.className = 'export-confirm-actions';
  const confirmButton = document.createElement('button');
  confirmButton.type = 'button';
  confirmButton.className = 'btn-solid export-confirm-ok';
  confirmButton.textContent = 'Download State JSON';
  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.className = 'btn-ghost export-confirm-cancel';
  cancelButton.textContent = 'Cancel';
  confirmButton.addEventListener('click', () => {
    if (busy || !stateAction) return;
    const focusTarget = stateButton;
    hideStateConfirm(false);
    void runAction(stateAction, focusTarget);
  });
  cancelButton.addEventListener('click', () => {
    if (busy) return;
    hideStateConfirm(true);
    status.classList.remove('error');
    status.textContent = 'State JSON export cancelled. Nothing was downloaded.';
  });
  confirmPanel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && confirmPanel && !confirmPanel.hidden) {
      event.preventDefault();
      event.stopPropagation();
      hideStateConfirm(true);
      status.classList.remove('error');
      status.textContent = 'State JSON export cancelled. Nothing was downloaded.';
    }
  });
  actions.append(confirmButton, cancelButton);
  confirmPanel.append(title, body, actions);
  section.append(confirmPanel);

  function showStateConfirm(): void {
    if (!confirmPanel || !stateButton) return;
    confirmPanel.hidden = false;
    stateButton.setAttribute('aria-expanded', 'true');
    status.classList.remove('error');
    status.textContent = 'Confirm the non-redacted State JSON download below.';
    confirmPanel.focus();
  }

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
