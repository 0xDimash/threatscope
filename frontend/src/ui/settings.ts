/**
 * Settings modal. Values persist in localStorage and are applied when a scene
 * is (re)created — changing one rebuilds the current space, which is cheap.
 * The language row switches the UI locale live without calling onChange(), so an open
 * room/building is not rebuilt and unsaved state is left alone.
 */
import type { FigureTools } from './figures';
import { defaultEasy } from './uiMode';
import { appVersion, renderWhatsNew } from './whatsNew';
import { focusOpener, restoreFocus, trapFocus } from './dom';
import { subscribeLocale, t, type MessageKey } from '../i18n';
import { mountLanguageSwitcher } from './languageSwitcher';
import { readWorkspaceAppearance, setWorkspaceAppearance, type WorkspaceAppearance } from './appearance';
import {
  DESIGN_NAMES,
  DESIGN_VARIANTS,
  designChoiceCopy,
  getDesignVariant,
  setDesignVariant,
  type DesignVariant,
} from './designChoice';

export type SettingsKey = 'bloom' | 'labels' | 'easy';

const PREFIX = 'ts.settings';

export function readSetting(key: SettingsKey, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(`${PREFIX}.${key}`);
    if (raw === null) {
      return fallback;
    }
    return raw === 'true';
  } catch {
    return fallback;
  }
}

const APPEARANCE_OPTIONS: Array<{ value: WorkspaceAppearance; labelKey: MessageKey }> = [
  { value: 'light', labelKey: 'settings.appearanceLight' },
  { value: 'dark', labelKey: 'settings.appearanceDark' },
  { value: 'system', labelKey: 'settings.appearanceSystem' },
];

function writeSetting(key: SettingsKey, value: boolean): void {
  try {
    window.localStorage.setItem(`${PREFIX}.${key}`, value ? 'true' : 'false');
  } catch {
    /* storage can be disabled; the in-memory appearance toggle still applies via onChange */
  }
}

export interface SettingsCallbacks {
  onChange(): void;
  onClose(): void;
}

const ROWS: Array<{ key: SettingsKey; titleKey: MessageKey; descKey: MessageKey }> = [
  { key: 'bloom', titleKey: 'settings.bloom', descKey: 'settings.bloomDesc' },
  { key: 'labels', titleKey: 'settings.labels', descKey: 'settings.labelsDesc' },
  { key: 'easy', titleKey: 'settings.easy', descKey: 'settings.easyDesc' },
];

interface FigureSectionHandle {
  applyLocale(): void;
}

type FigureStatus =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'saved'; item: string }
  | { kind: 'error'; message: string }
  | { kind: 'cancelled' }
  | { kind: 'confirm' };

function renderFigureSection(modal: HTMLElement, figures: FigureTools): FigureSectionHandle {
  const section = document.createElement('section');
  section.className = 'modal-section';

  const heading = document.createElement('h3');
  const modeLabel = document.createElement('label');
  modeLabel.className = 'modal-row';
  const modeText = document.createElement('span');
  modeText.className = 'modal-row-text';
  const modeStrong = document.createElement('strong');
  const modeDesc = document.createElement('span');
  modeText.append(modeStrong, modeDesc);
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.checked = figures.isFigureMode();
  const modeSwitch = document.createElement('span');
  modeSwitch.className = 'modal-switch';
  modeSwitch.setAttribute('aria-hidden', 'true');
  modeLabel.append(modeText, toggle, modeSwitch);
  toggle.addEventListener('change', () => figures.setFigureMode(toggle.checked));
  section.append(heading, modeLabel);

  const note = document.createElement('p');
  note.className = 'export-note';
  section.append(note);

  let syntheticNote: HTMLParagraphElement | null = null;
  if (figures.hasSyntheticTimeline()) {
    syntheticNote = document.createElement('p');
    syntheticNote.className = 'export-note export-note-synthetic';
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
  const actions: Array<{ button: HTMLButtonElement; labelKey: MessageKey }> = [];
  let busy = false;
  let stateButton: HTMLButtonElement | null = null;
  let confirmPanel: HTMLDivElement | null = null;
  let stateAction: (() => Promise<string>) | null = null;
  let statusState: FigureStatus = { kind: 'idle' };

  let confirmTitle: HTMLParagraphElement | null = null;
  let confirmBody: HTMLParagraphElement | null = null;
  let confirmOk: HTMLButtonElement | null = null;
  let confirmCancel: HTMLButtonElement | null = null;

  function paintStatus(): void {
    status.classList.toggle('error', statusState.kind === 'error');
    switch (statusState.kind) {
      case 'idle':
        status.textContent = '';
        break;
      case 'working':
        status.textContent = t('status.working');
        break;
      case 'saved':
        status.textContent = t('settings.statusSaved', { item: statusState.item });
        break;
      case 'error':
        status.textContent = statusState.message || t('settings.statusFailed');
        break;
      case 'cancelled':
        status.textContent = t('settings.stateCancelled');
        break;
      case 'confirm':
        status.textContent = t('settings.stateConfirmPrompt');
        break;
    }
  }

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
    statusState = { kind: 'working' };
    paintStatus();
    try {
      const item = await run();
      statusState = { kind: 'saved', item };
      paintStatus();
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : t('settings.statusFailed');
      statusState = { kind: 'error', message };
      paintStatus();
    } finally {
      busy = false;
      buttons.forEach((b) => (b.disabled = false));
      if (focusTarget?.isConnected) focusTarget.focus();
    }
  }

  function addAction(
    labelKey: MessageKey,
    run: () => Promise<string>,
    kind: 'normal' | 'state' = 'normal',
  ): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'export-btn';
    button.addEventListener('click', () => {
      if (busy) return;
      if (kind === 'state') {
        showStateConfirm();
        return;
      }
      hideStateConfirm(false);
      void runAction(run, button);
    });
    actions.push({ button, labelKey });
    buttons.push(button);
    grid.append(button);
    return button;
  }

  addAction('settings.scenePngWindow', () => figures.exportScene({ hud: false, size: 'viewport' }));
  addAction('settings.scenePngPrint', () => figures.exportScene({ hud: false, size: 'print' }));
  addAction('settings.sceneHudWindow', () => figures.exportScene({ hud: true, size: 'viewport' }));
  addAction('settings.sceneHudPrint', () => figures.exportScene({ hud: true, size: 'print' }));
  if (figures.hasTimeline()) {
    addAction('settings.timelineSvg', () => figures.exportTimelineSvg());
  }
  if (figures.hasSyntheticTimeline()) {
    addAction('settings.syntheticTimelineSvg', () => figures.exportSyntheticTimelineSvg());
  }
  stateAction = () => figures.exportState();
  stateButton = addAction('settings.stateJson', stateAction, 'state');
  stateButton.setAttribute('aria-expanded', 'false');
  stateButton.setAttribute('aria-controls', 'export-state-confirm');

  confirmPanel = document.createElement('div');
  confirmPanel.id = 'export-state-confirm';
  confirmPanel.className = 'export-confirm';
  confirmPanel.hidden = true;
  confirmPanel.tabIndex = -1;
  confirmPanel.setAttribute('role', 'group');
  confirmTitle = document.createElement('p');
  confirmTitle.className = 'export-confirm-title';
  confirmBody = document.createElement('p');
  confirmBody.className = 'export-confirm-text';
  const confirmActions = document.createElement('div');
  confirmActions.className = 'export-confirm-actions';
  confirmOk = document.createElement('button');
  confirmOk.type = 'button';
  confirmOk.className = 'btn-solid export-confirm-ok';
  confirmCancel = document.createElement('button');
  confirmCancel.type = 'button';
  confirmCancel.className = 'btn-ghost export-confirm-cancel';
  confirmOk.addEventListener('click', () => {
    if (busy || !stateAction) return;
    const focusTarget = stateButton;
    hideStateConfirm(false);
    void runAction(stateAction, focusTarget);
  });
  confirmCancel.addEventListener('click', () => {
    if (busy) return;
    hideStateConfirm(true);
    statusState = { kind: 'cancelled' };
    paintStatus();
  });
  confirmPanel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && confirmPanel && !confirmPanel.hidden) {
      event.preventDefault();
      event.stopPropagation();
      hideStateConfirm(true);
      statusState = { kind: 'cancelled' };
      paintStatus();
    }
  });
  confirmActions.append(confirmOk, confirmCancel);
  confirmPanel.append(confirmTitle, confirmBody, confirmActions);
  section.append(confirmPanel);

  function showStateConfirm(): void {
    if (!confirmPanel || !stateButton) return;
    confirmPanel.hidden = false;
    stateButton.setAttribute('aria-expanded', 'true');
    statusState = { kind: 'confirm' };
    paintStatus();
    confirmPanel.focus();
  }

  modal.querySelector('.modal-foot')?.before(section);

  return {
    applyLocale(): void {
      heading.textContent = t('settings.figures');
      modeStrong.textContent = t('settings.figureMode');
      modeDesc.textContent = t('settings.figureModeDesc');
      note.textContent = t('settings.figureNotice');
      if (syntheticNote) syntheticNote.textContent = t('settings.syntheticTimelineNote');
      for (const action of actions) action.button.textContent = t(action.labelKey);
      confirmPanel?.setAttribute('aria-label', t('settings.stateConfirmAria'));
      if (confirmTitle) confirmTitle.textContent = t('settings.stateConfirmTitle');
      if (confirmBody) confirmBody.textContent = t('settings.stateConfirmBody');
      if (confirmOk) confirmOk.textContent = t('settings.stateConfirmDownload');
      if (confirmCancel) confirmCancel.textContent = t('button.cancel');
      paintStatus();
    },
  };
}

export function openSettings(root: HTMLElement, callbacks: SettingsCallbacks, figures?: FigureTools): void {
  const opener = focusOpener();
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.dataset.settingsModal = 'true';
  modal.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head">
        <h2></h2>
        <button type="button" class="modal-close">×</button>
      </div>
      <p class="modal-note"></p>
      <div class="modal-rows"></div>
      <p class="modal-foot"></p>
    </div>
  `;
  const panel = modal.querySelector<HTMLElement>('.modal')!;
  const heading = panel.querySelector<HTMLElement>('.modal-head h2')!;
  const closeBtn = panel.querySelector<HTMLButtonElement>('.modal-close')!;
  const note = panel.querySelector<HTMLElement>('.modal-note')!;
  const rows = panel.querySelector<HTMLElement>('.modal-rows')!;
  const foot = panel.querySelector<HTMLElement>('.modal-foot')!;

  const rowRefs: Array<{ row: (typeof ROWS)[number]; strong: HTMLElement; desc: HTMLElement }> = [];
  for (const row of ROWS) {
    const label = document.createElement('label');
    label.className = 'modal-row';
    const text = document.createElement('span');
    text.className = 'modal-row-text';
    const strong = document.createElement('strong');
    const desc = document.createElement('span');
    text.append(strong, desc);
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = readSetting(row.key, row.key === 'easy' ? defaultEasy() : true);
    input.addEventListener('change', () => {
      writeSetting(row.key, input.checked);
      callbacks.onChange();
    });
    const modeSwitch = document.createElement('span');
    modeSwitch.className = 'modal-switch';
    modeSwitch.setAttribute('aria-hidden', 'true');
    label.append(text, input, modeSwitch);
    rows.append(label);
    rowRefs.push({ row, strong, desc });
  }

  const appearanceRow = document.createElement('div');
  appearanceRow.className = 'modal-row modal-row-appearance';
  const appearanceText = document.createElement('span');
  appearanceText.className = 'modal-row-text';
  const appearanceTitle = document.createElement('strong');
  appearanceTitle.id = 'workspace-appearance-label';
  const appearanceDesc = document.createElement('span');
  appearanceText.append(appearanceTitle, appearanceDesc);
  const appearanceOptions = document.createElement('div');
  appearanceOptions.className = 'appearance-options';
  appearanceOptions.setAttribute('role', 'radiogroup');
  appearanceOptions.setAttribute('aria-labelledby', 'workspace-appearance-label');
  const currentAppearance = readWorkspaceAppearance();
  const appearanceInputs: Array<{ option: (typeof APPEARANCE_OPTIONS)[number]; label: HTMLSpanElement }> = [];
  for (const option of APPEARANCE_OPTIONS) {
    const optionLabel = document.createElement('label');
    optionLabel.className = 'appearance-option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'workspace-appearance';
    input.value = option.value;
    input.checked = option.value === currentAppearance;
    input.addEventListener('change', () => {
      if (input.checked) setWorkspaceAppearance(option.value);
    });
    const optionText = document.createElement('span');
    optionLabel.append(input, optionText);
    appearanceOptions.append(optionLabel);
    appearanceInputs.push({ option, label: optionText });
  }
  appearanceRow.append(appearanceText, appearanceOptions);
  rows.append(appearanceRow);

  // Layout variant: switches html[data-design] in place without calling back into route/scene rebuilds.
  const designRow = document.createElement('div');
  designRow.className = 'modal-row modal-row-design';
  const designText = document.createElement('span');
  designText.className = 'modal-row-text';
  const designTitle = document.createElement('strong');
  designTitle.id = 'workspace-design-label';
  const designDesc = document.createElement('span');
  designText.append(designTitle, designDesc);
  const designOptions = document.createElement('div');
  designOptions.className = 'design-options';
  designOptions.setAttribute('role', 'radiogroup');
  designOptions.setAttribute('aria-labelledby', 'workspace-design-label');
  const currentDesign = getDesignVariant();
  const designInputs: Array<{ variant: DesignVariant; label: HTMLSpanElement }> = [];
  for (const variant of DESIGN_VARIANTS) {
    const optionLabel = document.createElement('label');
    optionLabel.className = 'design-option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'workspace-design';
    input.value = variant;
    input.checked = variant === currentDesign;
    input.addEventListener('change', () => {
      if (input.checked) setDesignVariant(variant);
    });
    const optionText = document.createElement('span');
    optionText.textContent = DESIGN_NAMES[variant];
    optionLabel.append(input, optionText);
    designOptions.append(optionLabel);
    designInputs.push({ variant, label: optionText });
  }
  designRow.append(designText, designOptions);
  rows.append(designRow);

  const languageRow = document.createElement('div');
  languageRow.className = 'modal-row modal-row-language';
  const languageText = document.createElement('span');
  languageText.className = 'modal-row-text';
  const languageTitle = document.createElement('strong');
  const languageDesc = document.createElement('span');
  const languageKeep = document.createElement('span');
  languageText.append(languageTitle, languageDesc, languageKeep);
  const languageHost = document.createElement('div');
  languageHost.className = 'lang-host';
  languageRow.append(languageText, languageHost);
  rows.append(languageRow);
  const languageSwitcher = mountLanguageSwitcher(languageHost, { hideLabel: true });

  const figureSection = figures ? renderFigureSection(panel, figures) : null;

  const whatsNew = document.createElement('section');
  whatsNew.className = 'modal-section';
  renderWhatsNew(whatsNew);
  const whatsNewHeading = whatsNew.querySelector<HTMLElement>('h3');
  panel.querySelector('.modal-foot')?.before(whatsNew);

  function applyLocale(): void {
    panel.setAttribute('aria-label', t('settings.title'));
    heading.textContent = t('settings.title');
    closeBtn.setAttribute('aria-label', t('settings.close'));
    note.textContent = t('settings.note');
    foot.textContent = t('settings.footer', { version: appVersion() });
    for (const ref of rowRefs) {
      ref.strong.textContent = t(ref.row.titleKey);
      ref.desc.textContent = t(ref.row.descKey);
    }
    appearanceTitle.textContent = t('settings.appearance');
    appearanceDesc.textContent = t('settings.appearanceDesc');
    for (const entry of appearanceInputs) entry.label.textContent = t(entry.option.labelKey);
    const designCopy = designChoiceCopy();
    designTitle.textContent = designCopy.settingsTitle;
    designDesc.textContent = designCopy.settingsDesc;
    for (const entry of designInputs) entry.label.textContent = DESIGN_NAMES[entry.variant];
    languageTitle.textContent = t('settings.language');
    languageDesc.textContent = t('settings.languageDesc');
    languageKeep.textContent = t('settings.languageKeepNote');
    if (whatsNewHeading) whatsNewHeading.textContent = t('settings.whatsNew');
    figureSection?.applyLocale();
  }

  applyLocale();
  const stopLocale = subscribeLocale(applyLocale);
  root.append(modal);
  const stopTrap = trapFocus(panel, close);

  let closed = false;
  function close(): void {
    if (closed) return;
    closed = true;
    stopTrap();
    stopLocale();
    languageSwitcher.dispose();
    modal.remove();
    restoreFocus(opener);
    callbacks.onClose();
  }
  closeBtn.addEventListener('click', close);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) {
      close();
    }
  });
  closeBtn.focus();
}
