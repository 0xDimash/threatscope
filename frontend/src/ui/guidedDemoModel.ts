/**
 * Pure data and state machine for the optional guided micro-demos: five short, illustrative
 * walkthroughs that explain how a ThreatScope surface works. No DOM, no clock, no network, so the
 * whole step/playback contract is covered by `guidedDemo.test.ts`.
 *
 * Nothing here touches user data, backend state or saved preferences. Copy is looked up from the
 * isolated EN/RU/KK `guideMessages` dictionaries for the requested/active locale (default
 * `getLocale()`). The `city` topic links to the real #/city route; its three steps stay
 * illustrative and describe the fictional campus without claiming observed traffic.
 */
import { getLocale, type Locale } from '../i18n';
import { guideText, type GuideMessageKey } from './guideMessages';

export type GuidedDemoTopic = 'workspace' | 'building' | 'city' | 'logs' | 'replay';

export const GUIDED_DEMO_TOPICS: readonly GuidedDemoTopic[] = ['workspace', 'building', 'city', 'logs', 'replay'];

/** One Play tick advances one step: long enough to read the caption before the next frame. */
export const GUIDED_DEMO_STEP_MS = 2400;

export interface GuidedDemoStep {
  /** Short user instruction shown under the preview. */
  readonly caption: string;
  /** Text alternative for the illustrative frame at this step. */
  readonly visual: string;
}

export interface GuidedDemoLink {
  readonly href: string;
  readonly label: string;
}

export interface GuidedDemoTopicDef {
  readonly id: GuidedDemoTopic;
  readonly label: string;
  /** Provenance marker shown in the module header ("Illustrative" or "Concept only"). */
  readonly badge: string;
  /** One-line honesty note under the controls. */
  readonly note: string;
  readonly steps: readonly GuidedDemoStep[];
  /** Existing route link, or null when there is nothing real to open. */
  readonly link: GuidedDemoLink | null;
}

interface GuidedDemoStepKeys {
  readonly caption: GuideMessageKey;
  readonly visual: GuideMessageKey;
}

interface GuidedDemoLinkMeta {
  readonly href: string;
  readonly labelKey: GuideMessageKey;
}

interface GuidedDemoTopicMeta {
  readonly labelKey: GuideMessageKey;
  readonly badgeKey: GuideMessageKey;
  readonly noteKey: GuideMessageKey;
  readonly link: GuidedDemoLinkMeta | null;
  readonly steps: readonly GuidedDemoStepKeys[];
}

const TOPIC_META: Record<GuidedDemoTopic, GuidedDemoTopicMeta> = {
  workspace: {
    labelKey: 'gd.topic.workspace',
    badgeKey: 'gd.badge.illustrative',
    noteKey: 'gd.topic.workspace.note',
    link: { href: '#/', labelKey: 'gd.topic.workspace.link' },
    steps: [
      { caption: 'gd.topic.workspace.step1.caption', visual: 'gd.topic.workspace.step1.visual' },
      { caption: 'gd.topic.workspace.step2.caption', visual: 'gd.topic.workspace.step2.visual' },
      { caption: 'gd.topic.workspace.step3.caption', visual: 'gd.topic.workspace.step3.visual' },
    ],
  },
  building: {
    labelKey: 'gd.topic.building',
    badgeKey: 'gd.badge.illustrative',
    noteKey: 'gd.topic.building.note',
    link: { href: '#/building', labelKey: 'gd.topic.building.link' },
    steps: [
      { caption: 'gd.topic.building.step1.caption', visual: 'gd.topic.building.step1.visual' },
      { caption: 'gd.topic.building.step2.caption', visual: 'gd.topic.building.step2.visual' },
      { caption: 'gd.topic.building.step3.caption', visual: 'gd.topic.building.step3.visual' },
    ],
  },
  city: {
    labelKey: 'gd.topic.city',
    badgeKey: 'gd.badge.illustrative',
    noteKey: 'gd.topic.city.note',
    link: { href: '#/city', labelKey: 'gd.topic.city.link' },
    steps: [
      { caption: 'gd.topic.city.step1.caption', visual: 'gd.topic.city.step1.visual' },
      { caption: 'gd.topic.city.step2.caption', visual: 'gd.topic.city.step2.visual' },
      { caption: 'gd.topic.city.step3.caption', visual: 'gd.topic.city.step3.visual' },
    ],
  },
  logs: {
    labelKey: 'gd.topic.logs',
    badgeKey: 'gd.badge.illustrative',
    noteKey: 'gd.topic.logs.note',
    link: { href: '#/logs', labelKey: 'gd.topic.logs.link' },
    steps: [
      { caption: 'gd.topic.logs.step1.caption', visual: 'gd.topic.logs.step1.visual' },
      { caption: 'gd.topic.logs.step2.caption', visual: 'gd.topic.logs.step2.visual' },
      { caption: 'gd.topic.logs.step3.caption', visual: 'gd.topic.logs.step3.visual' },
    ],
  },
  replay: {
    labelKey: 'gd.topic.replay',
    badgeKey: 'gd.badge.illustrative',
    noteKey: 'gd.topic.replay.note',
    link: { href: '?replay=demo&at=32#/space/room', labelKey: 'gd.topic.replay.link' },
    steps: [
      { caption: 'gd.topic.replay.step1.caption', visual: 'gd.topic.replay.step1.visual' },
      { caption: 'gd.topic.replay.step2.caption', visual: 'gd.topic.replay.step2.visual' },
      { caption: 'gd.topic.replay.step3.caption', visual: 'gd.topic.replay.step3.visual' },
    ],
  },
};

export interface GuidedDemoState {
  readonly topic: GuidedDemoTopic;
  /** Zero-based index of the visible step. */
  readonly step: number;
  readonly playing: boolean;
}

export function isGuidedDemoTopic(value: unknown): value is GuidedDemoTopic {
  return typeof value === 'string' && (GUIDED_DEMO_TOPICS as readonly string[]).includes(value);
}

/** Unknown or missing topics degrade to the first topic instead of throwing. */
export function parseTopic(value: unknown): GuidedDemoTopic {
  return isGuidedDemoTopic(value) ? value : GUIDED_DEMO_TOPICS[0];
}

/** Resolve one topic's copy for a locale (defaults to the active shell locale). */
export function topicDef(topic: GuidedDemoTopic, locale: Locale = getLocale()): GuidedDemoTopicDef {
  const id = isGuidedDemoTopic(topic) ? topic : 'workspace';
  const meta = TOPIC_META[id];
  return {
    id,
    label: guideText(meta.labelKey, locale),
    badge: guideText(meta.badgeKey, locale),
    note: guideText(meta.noteKey, locale),
    link: meta.link
      ? { href: meta.link.href, label: guideText(meta.link.labelKey, locale) }
      : null,
    steps: meta.steps.map((step) => ({
      caption: guideText(step.caption, locale),
      visual: guideText(step.visual, locale),
    })),
  };
}

export function stepCount(topic: GuidedDemoTopic): number {
  return TOPIC_META[isGuidedDemoTopic(topic) ? topic : 'workspace'].steps.length;
}

export function stepAt(topic: GuidedDemoTopic, step: number, locale: Locale = getLocale()): GuidedDemoStep {
  const def = topicDef(topic, locale);
  const requested = Math.trunc(Number(step));
  const index = Number.isNaN(requested) ? 0 : Math.max(0, Math.min(def.steps.length - 1, requested));
  return def.steps[index];
}

/** Starts paused on the first step: there is no autoplay. */
export function createState(topic: GuidedDemoTopic = 'workspace', playing = false): GuidedDemoState {
  return { topic: parseTopic(topic), step: 0, playing: playing === true };
}

export function isLastStep(state: GuidedDemoState): boolean {
  return state.step >= stepCount(state.topic) - 1;
}

export function canRestart(state: GuidedDemoState): boolean {
  return state.step > 0 || state.playing;
}

/** Switching topics always lands paused on step one of the new topic. */
export function selectTopic(state: GuidedDemoState, topic: GuidedDemoTopic): GuidedDemoState {
  const next = parseTopic(topic);
  if (state.topic === next && state.step === 0 && !state.playing) return state;
  return { topic: next, step: 0, playing: false };
}

/** Manual stepping pauses playback and clamps to the topic's step range. */
export function setStep(state: GuidedDemoState, step: number): GuidedDemoState {
  const max = stepCount(state.topic) - 1;
  const requested = Math.trunc(Number(step));
  const next = Number.isNaN(requested) ? 0 : Math.min(max, Math.max(0, requested));
  if (next === state.step && !state.playing) return state;
  return { ...state, step: next, playing: false };
}

export function nextStep(state: GuidedDemoState): GuidedDemoState {
  return setStep(state, state.step + 1);
}

export function prevStep(state: GuidedDemoState): GuidedDemoState {
  return setStep(state, state.step - 1);
}

/** Back to step one, paused. */
export function restart(state: GuidedDemoState): GuidedDemoState {
  if (state.step === 0 && !state.playing) return state;
  return { ...state, step: 0, playing: false };
}

export function pause(state: GuidedDemoState): GuidedDemoState {
  return state.playing ? { ...state, playing: false } : state;
}

/**
 * Play/Pause. Paused at any step -> play from there; paused on the last step -> replay from step
 * one. Playing always pauses first.
 */
export function togglePlay(state: GuidedDemoState): GuidedDemoState {
  if (state.playing) return { ...state, playing: false };
  const last = isLastStep(state);
  return { ...state, step: last ? 0 : state.step, playing: true };
}

/** One playback tick. Stops at the last step instead of looping. */
export function advance(state: GuidedDemoState): GuidedDemoState {
  if (!state.playing) return state;
  if (isLastStep(state)) return { ...state, playing: false };
  const step = state.step + 1;
  return { ...state, step, playing: step < stepCount(state.topic) - 1 };
}
