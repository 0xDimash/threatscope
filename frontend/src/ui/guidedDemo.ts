/**
 * Optional guided micro-demos: short, replayable step-by-step illustrations for Workspace,
 * Building, City (concept only), Logs and Replay. Mounts into any host element and returns a
 * cleanup function; starts paused, makes no network, storage, telemetry or AI calls, and touches
 * no real workspace state.
 *
 *   const stop = mountGuidedDemo(host, { initialTopic: 'logs' });
 *   stop();
 */
import './guidedDemo.css';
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
  let sceneKey = '';
  let captionKey = '';
  let linkKey = '';
  let state: GuidedDemoState = createState(parseTopic(options?.initialTopic));

  const root = node('section', 'gd');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Guided micro-demo');

  const head = node('div', 'gd-head');
  const eyebrow = node('p', 'gd-eyebrow', 'Guided micro-demo');
  const badge = node('span', 'gd-badge');
  head.append(eyebrow, badge);

  const tablist = node('div', 'gd-tabs');
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', 'Micro-demo topics');
  const panelId = `${uid}-panel`;
  const tabs = new Map<GuidedDemoTopic, HTMLButtonElement>();
  for (const topic of GUIDED_DEMO_TOPICS) {
    const tab = node('button', 'gd-tab', topicDef(topic).label);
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
  const playBtn = node('button', 'gd-btn gd-play', 'Play');
  playBtn.type = 'button';
  const prevBtn = node('button', 'gd-btn gd-prev', 'Previous');
  prevBtn.type = 'button';
  prevBtn.setAttribute('aria-label', 'Previous step');
  const nextBtn = node('button', 'gd-btn gd-next', 'Next');
  nextBtn.type = 'button';
  nextBtn.setAttribute('aria-label', 'Next step');
  const restartBtn = node('button', 'gd-btn gd-restart', 'Restart');
  restartBtn.type = 'button';
  restartBtn.setAttribute('aria-label', 'Restart guided preview');
  const count = node('span', 'gd-count');
  controls.append(playBtn, prevBtn, nextBtn, restartBtn, count);

  const note = node('p', 'gd-note');
  const linkRow = node('div', 'gd-link-row');

  panel.append(frame, caption, controls, note, linkRow);
  root.append(head, tablist, panel);
  host.append(root);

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
    const key = def.link ? `${def.link.href}\n${def.link.label}` : '';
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
    const def = topicDef(state.topic);
    const total = def.steps.length;
    const safeStep = Math.min(total - 1, Math.max(0, state.step));
    const step = stepAt(state.topic, safeStep);
    const last = isLastStep(state);

    root.dataset.topic = state.topic;
    root.dataset.step = String(safeStep);
    badge.textContent = def.badge;

    for (const [topic, tab] of tabs) {
      const selected = topic === state.topic;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', `${uid}-tab-${state.topic}`);

    const nextSceneKey = `${state.topic}:${safeStep}`;
    if (nextSceneKey !== sceneKey) {
      sceneKey = nextSceneKey;
      stage.innerHTML = guidedDemoScene(state.topic, safeStep);
    }
    stage.setAttribute('aria-label', `${def.badge} preview, step ${safeStep + 1} of ${total}: ${step.visual}`);

    if (nextSceneKey !== captionKey) {
      captionKey = nextSceneKey;
      const sr = node('span', 'gd-sr', `Step ${safeStep + 1} of ${total}: `);
      caption.replaceChildren(sr, document.createTextNode(step.caption));
    }

    playBtn.textContent = state.playing ? 'Pause' : 'Play';
    playBtn.dataset.playing = String(state.playing);
    playBtn.setAttribute('aria-label', state.playing ? 'Pause guided preview' : 'Play guided preview');
    setAriaDisabled(prevBtn, safeStep === 0);
    setAriaDisabled(nextBtn, last);
    setAriaDisabled(restartBtn, !canRestart(state));
    count.textContent = `Step ${safeStep + 1} of ${total}`;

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
    controller.abort();
    root.remove();
  };
}
