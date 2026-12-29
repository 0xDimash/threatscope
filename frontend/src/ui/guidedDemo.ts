/**
 * Optional guided micro-demos: short, replayable step-by-step illustrations for Workspace,
 * Building, City (concept only), Logs and Replay. Mounts into any host element and returns a
 * cleanup function; starts paused, makes no network, storage, telemetry or AI calls, and touches
 * no real workspace state.
 *
 * Copy follows the shell's active locale via `getLocale()` / `subscribeLocale()`: a locale change
 * updates labels, captions and the SVG frame in place while preserving the current topic, step,
 * play state and timer. Raw example record fields stay verbatim.
 *
 *   const stop = mountGuidedDemo(host, { initialTopic: 'logs' });
 *   stop();
 */
import './guidedDemo.css';
import { getLocale, subscribeLocale, type Locale } from '../i18n';
import { guideText, type GuideMessageKey, type GuideParams } from './guideMessages';
import {
  GUIDED_DEMO_STEP_MS,
  GUIDED_DEMO_TOPICS,
  advance,
  canRestart,
  createState,
  isLastStep,
  nextStep,
  parseTopic,
  pause,
  prevStep,
  restart,
  selectTopic,
  stepAt,
  togglePlay,
  topicDef,
  type GuidedDemoState,
  type GuidedDemoTopic,
  type GuidedDemoTopicDef,
} from './guidedDemoModel';
import { guidedDemoScene } from './guidedDemoScenes';

export type { GuidedDemoTopic } from './guidedDemoModel';

export interface GuidedDemoOptions {
  /** Topic shown first; unknown values fall back to 'workspace'. */
  initialTopic?: GuidedDemoTopic;
}

let mountCount = 0;

function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function setAriaDisabled(button: HTMLButtonElement, disabled: boolean): void {
  if (disabled) button.setAttribute('aria-disabled', 'true');
  else button.removeAttribute('aria-disabled');
}

export function mountGuidedDemo(host: HTMLElement, options: GuidedDemoOptions = {}): () => void {
  mountCount += 1;
  const uid = `gd-${mountCount}`;
  const controller = new AbortController();
  const { signal } = controller;
  let disposed = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let locale: Locale = getLocale();
  let sceneKey = '';
  let captionKey = '';
  let linkKey = '';
  let state: GuidedDemoState = createState(parseTopic(options?.initialTopic));

  const tr = (key: GuideMessageKey, params?: GuideParams): string => guideText(key, locale, params);

  const root = node('section', 'gd');
  root.setAttribute('role', 'group');

  const head = node('div', 'gd-head');
  const eyebrow = node('p', 'gd-eyebrow');
  const badge = node('span', 'gd-badge');
  head.append(eyebrow, badge);

  const tablist = node('div', 'gd-tabs');
  tablist.setAttribute('role', 'tablist');
  const panelId = `${uid}-panel`;
  const tabs = new Map<GuidedDemoTopic, HTMLButtonElement>();
  for (const topic of GUIDED_DEMO_TOPICS) {
    const tab = node('button', 'gd-tab', topicDef(topic, locale).label);
    tab.type = 'button';
    tab.id = `${uid}-tab-${topic}`;
    tab.dataset.topic = topic;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panelId);
    tabs.set(topic, tab);
    tablist.append(tab);
  }

  const panel = node('div', 'gd-panel');
  panel.id = panelId;
  panel.setAttribute('role', 'tabpanel');

  const frame = node('div', 'gd-frame');
  const stage = node('div', 'gd-stage');
  stage.setAttribute('role', 'img');
  frame.append(stage);

  const caption = node('p', 'gd-caption');
  caption.id = `${uid}-caption`;
  caption.setAttribute('aria-live', 'polite');
  caption.setAttribute('aria-atomic', 'true');

  const controls = node('div', 'gd-controls');
  const playBtn = node('button', 'gd-btn gd-play');
  playBtn.type = 'button';
  const prevBtn = node('button', 'gd-btn gd-prev');
  prevBtn.type = 'button';
  const nextBtn = node('button', 'gd-btn gd-next');
  nextBtn.type = 'button';
  const restartBtn = node('button', 'gd-btn gd-restart');
  restartBtn.type = 'button';
  const count = node('span', 'gd-count');
  controls.append(playBtn, prevBtn, nextBtn, restartBtn, count);

  const note = node('p', 'gd-note');
  const linkRow = node('div', 'gd-link-row');

  panel.append(frame, caption, controls, note, linkRow);
  root.append(head, tablist, panel);
  host.append(root);

  function syncStaticLabels(): void {
    root.dataset.locale = locale;
    root.setAttribute('aria-label', tr('gd.rootAria'));
    eyebrow.textContent = tr('gd.eyebrow');
    tablist.setAttribute('aria-label', tr('gd.tabsAria'));
    for (const [topic, tab] of tabs) {
      tab.textContent = topicDef(topic, locale).label;
    }
    prevBtn.textContent = tr('gd.previous');
    prevBtn.setAttribute('aria-label', tr('gd.previousAria'));
    nextBtn.textContent = tr('gd.next');
    nextBtn.setAttribute('aria-label', tr('gd.nextAria'));
    restartBtn.textContent = tr('gd.restart');
    restartBtn.setAttribute('aria-label', tr('gd.restartAria'));
  }

  function clearTimer(): void {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  function syncTimer(): void {
    if (disposed || !state.playing) {
      clearTimer();
      return;
    }
    if (timer !== null) return;
    timer = setInterval(() => {
      if (disposed) return;
      const next = advance(state);
      if (next === state) return;
      state = next;
      render();
    }, GUIDED_DEMO_STEP_MS);
  }

  function renderLink(def: GuidedDemoTopicDef): void {
    const key = def.link ? `${locale}\n${def.link.href}\n${def.link.label}` : '';
    if (key === linkKey) return;
    linkKey = key;
    linkRow.replaceChildren();
    if (!def.link) return;
    const link = node('a', 'gd-link', def.link.label);
    link.href = def.link.href;
    linkRow.append(link);
  }

  function render(): void {
    if (disposed) return;
    const def = topicDef(state.topic, locale);
    const total = def.steps.length;
    const safeStep = Math.min(total - 1, Math.max(0, state.step));
    const step = stepAt(state.topic, safeStep, locale);
    const last = isLastStep(state);

    syncStaticLabels();
    root.dataset.topic = state.topic;
    root.dataset.step = String(safeStep);
    badge.textContent = def.badge;

    for (const [topic, tab] of tabs) {
      const selected = topic === state.topic;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', `${uid}-tab-${state.topic}`);

    const nextSceneKey = `${locale}:${state.topic}:${safeStep}`;
    if (nextSceneKey !== sceneKey) {
      sceneKey = nextSceneKey;
      stage.innerHTML = guidedDemoScene(state.topic, safeStep, locale);
    }
    stage.setAttribute(
      'aria-label',
      tr('gd.stageAria', { badge: def.badge, step: safeStep + 1, total, visual: step.visual }),
    );

    if (nextSceneKey !== captionKey) {
      captionKey = nextSceneKey;
      const sr = node('span', 'gd-sr', tr('gd.stepPrefix', { step: safeStep + 1, total }));
      caption.replaceChildren(sr, document.createTextNode(step.caption));
    }

    playBtn.textContent = state.playing ? tr('gd.pause') : tr('gd.play');
    playBtn.dataset.playing = String(state.playing);
    playBtn.setAttribute('aria-label', state.playing ? tr('gd.pauseAria') : tr('gd.playAria'));
    setAriaDisabled(prevBtn, safeStep === 0);
    setAriaDisabled(nextBtn, last);
    setAriaDisabled(restartBtn, !canRestart(state));
    count.textContent = tr('gd.stepCount', { step: safeStep + 1, total });

    note.textContent = def.note;
    renderLink(def);
    syncTimer();
  }

  function update(next: GuidedDemoState): void {
    if (disposed || next === state) return;
    state = next;
    render();
  }

  function focusTab(topic: GuidedDemoTopic): void {
    tabs.get(topic)?.focus();
  }

  const stopLocale = subscribeLocale((next) => {
    if (disposed || next === locale) return;
    locale = next;
    render();
  });

  tablist.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.gd-tab') : null;
      if (!target) return;
      update(selectTopic(state, parseTopic(target.dataset.topic)));
    },
    { signal },
  );

  tablist.addEventListener(
    'keydown',
    (event) => {
      if (!(event.target instanceof HTMLButtonElement) || !event.target.classList.contains('gd-tab')) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const current = parseTopic(event.target.dataset.topic);
      const index = GUIDED_DEMO_TOPICS.indexOf(current);
      let nextIndex: number;
      switch (event.key) {
        case 'ArrowRight':
          nextIndex = (index + 1) % GUIDED_DEMO_TOPICS.length;
          break;
        case 'ArrowLeft':
          nextIndex = (index - 1 + GUIDED_DEMO_TOPICS.length) % GUIDED_DEMO_TOPICS.length;
          break;
        case 'Home':
          nextIndex = 0;
          break;
        case 'End':
          nextIndex = GUIDED_DEMO_TOPICS.length - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      const nextTopic = GUIDED_DEMO_TOPICS[nextIndex];
      update(selectTopic(state, nextTopic));
      focusTab(nextTopic);
    },
    { signal },
  );

  playBtn.addEventListener('click', () => update(togglePlay(state)), { signal });
  prevBtn.addEventListener('click', () => update(prevStep(state)), { signal });
  nextBtn.addEventListener('click', () => update(nextStep(state)), { signal });
  restartBtn.addEventListener('click', () => update(restart(state)), { signal });

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) update(pause(state));
    },
    { signal },
  );

  render();

  return () => {
    if (disposed) return;
    disposed = true;
    clearTimer();
    stopLocale();
    controller.abort();
    root.remove();
  };
}
