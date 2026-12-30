/**
 * Shared layout variant state and first-session chooser.
 *
 * Four actual UI/UX layouts (Atlas, Plain, Field, Desk), not colour themes. Atlas is the canonical
 * current UI and the default; the other three layouts are scoped by `html[data-design='...']` in
 * their own stylesheets. Switching a layout only changes that attribute and the local preference:
 * routes, scene, selection, replay and settings state are never rebuilt.
 *
 * The first browser session in a tab offers a native modal chooser; sessionStorage (with an
 * in-memory fallback) prevents a second prompt after Continue, Escape or later dismissal.
 */
import { getLocale, subscribeLocale, type Locale } from '../i18n';
import { openDialog } from './dom';

export type DesignVariant = 'atlas' | 'plain' | 'field' | 'desk';

export const DESIGN_VARIANTS: readonly DesignVariant[] = ['atlas', 'plain', 'field', 'desk'];
export const DESIGN_NAMES: Readonly<Record<DesignVariant, string>> = {
  atlas: 'Atlas',
  plain: 'Plain',
  field: 'Field',
  desk: 'Desk',
};
export const DEFAULT_DESIGN: DesignVariant = 'atlas';
export const DESIGN_STORAGE_KEY = 'ts.ui.design';
export const DESIGN_SESSION_KEY = 'ts.ui.designPrompted';
export const DESIGN_PREVIEW_BASE = '/assets/design-previews-v0220';

/** Stable names in every locale; only the one-line meanings and chrome are localized. */
export interface DesignChoiceCopy {
  readonly title: string;
  readonly intro: string;
  readonly close: string;
  readonly later: string;
  readonly continue: string;
  readonly settingsTitle: string;
  readonly settingsDesc: string;
  readonly descriptions: Readonly<Record<DesignVariant, string>>;
}

const COPY: Readonly<Record<Locale, DesignChoiceCopy>> = {
  en: {
    title: 'Choose your layout',
    intro: 'A different layout, not a colour theme. Change it anytime in Settings.',
    close: 'Close layout choice',
    later: 'Later',
    continue: 'Continue',
    settingsTitle: 'Interface layout',
    settingsDesc: 'Layout only — active work stays on screen.',
    descriptions: {
      atlas: 'Calm reference dashboard',
      plain: 'Minimalist tasks',
      field: 'Visual spatial immersion',
      desk: 'Compact analyst desk',
    },
  },
  ru: {
    title: 'Выберите макет',
    intro: 'Другая компоновка, а не цветовая тема. Сменить можно в настройках.',
    close: 'Закрыть выбор макета',
    later: 'Позже',
    continue: 'Продолжить',
    settingsTitle: 'Макет интерфейса',
    settingsDesc: 'Только компоновка — текущая работа не прерывается.',
    descriptions: {
      atlas: 'Спокойная справочная панель',
      plain: 'Минималистичные задачи',
      field: 'Визуальное погружение',
      desk: 'Компактный стол аналитика',
    },
  },
  kk: {
    title: 'Орналасуды таңдаңыз',
    intro: 'Түс тақырыбы емес, басқа орналасу. Параметрлерде кез келген уақытта өзгертіңіз.',
    close: 'Орналасу таңдауын жабу',
    later: 'Кейінірек',
    continue: 'Жалғастыру',
    settingsTitle: 'Интерфейс орналасуы',
    settingsDesc: 'Тек компоновка — ағымдағы жұмыс үзілмейді.',
    descriptions: {
      atlas: 'Тыныш анықтамалық тақта',
      plain: 'Минималистік міндеттер',
      field: 'Кеңістікке визуалды батыру',
      desk: 'Аналитиктің ықшам үстелі',
    },
  },
};

export function designChoiceCopy(locale: Locale = getLocale()): DesignChoiceCopy {
  return COPY[locale] ?? COPY.en;
}

/** Real screenshot path; the actual PNGs are generated from the real variants before publication. */
export function designPreviewSrc(variant: DesignVariant): string {
  return `${DESIGN_PREVIEW_BASE}/${variant}.png`;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DocumentLike {
  documentElement?: { dataset?: Record<string, string> } | null;
}

export interface DesignDeps {
  storage?: StorageLike | null;
  sessionStorage?: StorageLike | null;
  document?: DocumentLike | null;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

function defaultSessionStorage(): StorageLike | null {
  try {
    return typeof globalThis.sessionStorage === 'undefined' ? null : globalThis.sessionStorage;
  } catch {
    return null;
  }
}

function defaultDocument(): DocumentLike | null {
  return (globalThis as { document?: DocumentLike | null }).document ?? null;
}

export function isDesignVariant(value: unknown): value is DesignVariant {
  return DESIGN_VARIANTS.includes(value as DesignVariant);
}

/** Unknown, missing or corrupt values fall back to the canonical Atlas layout. */
export function normalizeDesignVariant(value: unknown): DesignVariant {
  return isDesignVariant(value) ? value : DEFAULT_DESIGN;
}

export function readDesignVariant(storage: StorageLike | null = defaultStorage()): DesignVariant {
  if (!storage) return DEFAULT_DESIGN;
  try {
    return normalizeDesignVariant(storage.getItem(DESIGN_STORAGE_KEY));
  } catch {
    return DEFAULT_DESIGN;
  }
}

export function writeDesignVariant(
  value: DesignVariant,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage || !isDesignVariant(value)) return;
  try {
    storage.setItem(DESIGN_STORAGE_KEY, value);
  } catch {
    /* storage may be disabled, private or full: keep the in-memory choice */
  }
}

export function readDesignPrompted(session: StorageLike | null = defaultSessionStorage()): boolean {
  if (!session) return false;
  try {
    return session.getItem(DESIGN_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeDesignPrompted(session: StorageLike | null = defaultSessionStorage()): void {
  if (!session) return;
  try {
    session.setItem(DESIGN_SESSION_KEY, '1');
  } catch {
    /* sessionStorage may be blocked: the in-memory flag still prevents repeats */
  }
}

let currentDesign: DesignVariant = DEFAULT_DESIGN;
let bound: { storage: StorageLike | null; sessionStorage: StorageLike | null; document: DocumentLike | null } = {
  storage: null,
  sessionStorage: null,
  document: null,
};
let promptedInMemory = false;

function paint(): void {
  const dataset = bound.document?.documentElement?.dataset;
  if (dataset) dataset.design = currentDesign;
}

/** True while the current browser session has not yet seen or dismissed the chooser. */
export function shouldOfferDesignChoice(): boolean {
  return !promptedInMemory && !readDesignPrompted(bound.sessionStorage);
}

/** Claim the one chooser offer for this session before opening it (safe on dismissal/failure). */
export function markDesignChoicePrompted(): void {
  promptedInMemory = true;
  writeDesignPrompted(bound.sessionStorage);
}

/** Read the stored choice, paint `html[data-design]` before any route renders, and report the offer. */
export function initDesign(deps: DesignDeps = {}): { design: DesignVariant; shouldOffer: boolean } {
  bound = {
    storage: deps.storage !== undefined ? deps.storage : defaultStorage(),
    sessionStorage: deps.sessionStorage !== undefined ? deps.sessionStorage : defaultSessionStorage(),
    document: deps.document !== undefined ? deps.document : defaultDocument(),
  };
  currentDesign = readDesignVariant(bound.storage);
  paint();
  return { design: currentDesign, shouldOffer: shouldOfferDesignChoice() };
}

export function getDesignVariant(): DesignVariant {
  return currentDesign;
}

/** Apply a layout immediately without touching routes, scenes or other preferences. */
export function setDesignVariant(
  value: DesignVariant,
  storage: StorageLike | null = bound.storage,
): DesignVariant {
  currentDesign = normalizeDesignVariant(value);
  writeDesignVariant(currentDesign, storage);
  paint();
  return currentDesign;
}

/**
 * Offer the native first-session chooser once. Escape, backdrop click and "Later" keep the current
 * layout and never re-prompt; "Continue" commits the selected layout. No nested modals are opened.
 */
export function openDesignChoice(root: HTMLElement): boolean {
  if (!shouldOfferDesignChoice()) return false;
  if (document.querySelector('dialog[open], .modal-backdrop')) return false;
  markDesignChoicePrompted();

  const copy = designChoiceCopy();
  const apply = (): void => {
    const next = designChoiceCopy();
    title.textContent = next.title;
    intro.textContent = next.intro;
    closeBtn.setAttribute('aria-label', next.close);
    laterBtn.textContent = next.later;
    continueBtn.textContent = next.continue;
    for (const entry of cards) entry.desc.textContent = next.descriptions[entry.variant];
  };

  const heading = document.createElement('div');
  heading.className = 'dc-head';
  const title = document.createElement('h2');
  title.id = 'design-choice-title';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close dc-close';
  closeBtn.textContent = '×';
  heading.append(title, closeBtn);
  const intro = document.createElement('p');
  intro.className = 'dc-intro';

  const grid = document.createElement('div');
  grid.className = 'dc-grid';
  grid.setAttribute('role', 'radiogroup');
  grid.setAttribute('aria-labelledby', 'design-choice-title');

  let pending: DesignVariant = currentDesign;
  const cards: Array<{ variant: DesignVariant; desc: HTMLElement; input: HTMLInputElement }> = [];
  for (const variant of DESIGN_VARIANTS) {
    const card = document.createElement('label');
    card.className = 'dc-card';
    const input = document.createElement('input');
    input.className = 'dc-input';
    input.type = 'radio';
    input.name = 'design-choice';
    input.value = variant;
    input.checked = variant === pending;
    input.addEventListener('change', () => {
      if (input.checked) pending = variant;
    });
    const body = document.createElement('span');
    body.className = 'dc-card-body';
    const preview = document.createElement('img');
    preview.className = 'dc-preview';
    preview.src = designPreviewSrc(variant);
    preview.alt = '';
    preview.width = 240;
    preview.height = 135;
    preview.loading = 'lazy';
    preview.decoding = 'async';
    const name = document.createElement('span');
    name.className = 'dc-name';
    name.textContent = DESIGN_NAMES[variant];
    const desc = document.createElement('span');
    desc.className = 'dc-desc';
    body.append(preview, name, desc);
    card.append(input, body);
    grid.append(card);
    cards.push({ variant, desc, input });
  }

  const actions = document.createElement('div');
  actions.className = 'dc-actions';
  const laterBtn = document.createElement('button');
  laterBtn.type = 'button';
  laterBtn.className = 'btn-ghost';
  const continueBtn = document.createElement('button');
  continueBtn.type = 'button';
  continueBtn.className = 'btn-solid';
  actions.append(laterBtn, continueBtn);

  const content = document.createElement('div');
  content.className = 'dc-content';
  content.append(heading, intro, grid, actions);
  apply();

  let stopLocale = (): void => {};
  let dialog: HTMLDialogElement;
  try {
    dialog = openDialog(root, 'modal design-choice', copy.title, () => stopLocale());
  } catch {
    return false;
  }
  dialog.setAttribute('aria-labelledby', 'design-choice-title');
  dialog.append(content);
  stopLocale = subscribeLocale(apply);

  closeBtn.addEventListener('click', () => dialog.close());
  laterBtn.addEventListener('click', () => dialog.close());
  continueBtn.addEventListener('click', () => {
    setDesignVariant(pending);
    dialog.close();
  });
  const checked = cards.find((card) => card.input.checked)?.input ?? cards[0].input;
  checked.focus({ preventScroll: true });
  return true;
}
