/**
 * Pure data and state machine for the optional guided micro-demos: five short, illustrative
 * walkthroughs that explain how a ThreatScope surface works. No DOM, no clock, no network, so the
 * whole step/playback contract is covered by `guidedDemo.test.ts`.
 *
 * Nothing here touches user data, backend state or saved preferences. The `city` topic is a
 * concept only and deliberately has no route link until a city view exists.
 */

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

const TOPICS: Record<GuidedDemoTopic, GuidedDemoTopicDef> = {
  workspace: {
    id: 'workspace',
    label: 'Workspace',
    badge: 'Illustrative',
    note: 'Example only — your rooms keep their own names.',
    link: { href: '#/', label: 'Open workspace' },
    steps: [
      {
        caption: 'Workspace lists your rooms and saved layouts.',
        visual: 'A room list with Built-in room and Room B beside an empty preview pane.',
      },
      {
        caption: 'Select a room row to open it.',
        visual: 'A pointer selects Built-in room; the row is highlighted and the room opens in the preview pane.',
      },
      {
        caption: 'Choose New space to add your own room.',
        visual: 'A pointer clicks New space and a new room row appears in the list.',
      },
    ],
  },
  building: {
    id: 'building',
    label: 'Building',
    badge: 'Illustrative',
    note: 'Synthetic office — fictional tower, not a real facility.',
    link: { href: '#/building', label: 'Open synthetic office' },
    steps: [
      {
        caption: 'Open Building to view the fictional office tower.',
        visual: 'A fictional four-floor tower beside an empty floor bar and floor view.',
      },
      {
        caption: 'Pick a floor in the floor bar beside the scene.',
        visual: 'A pointer picks Floor 2; the Floor 2 button and the second tower floor are highlighted.',
      },
      {
        caption: 'Click a room on that floor to inspect it.',
        visual: 'A pointer selects Room 2A; the selected readout names Floor 2 and Room 2A.',
      },
    ],
  },
  city: {
    id: 'city',
    label: 'City',
    badge: 'Concept only',
    note: 'Concept preview — the city view is not in this build, so there is no link.',
    link: null,
    steps: [
      {
        caption: 'Concept: the city view maps sites as buildings and events as links.',
        visual: 'Three sites drawn as buildings with dashed event links between them.',
      },
      {
        caption: 'Concept: selecting a link would highlight that event and both sites.',
        visual: 'A pointer selects the dashed link between Site A and Site B; the link and both sites highlight.',
      },
      {
        caption: 'Concept: a readout would name the event link and both endpoints.',
        visual: 'A selected-link readout names Site A and Site B while their link stays highlighted.',
      },
    ],
  },
  logs: {
    id: 'logs',
    label: 'Logs',
    badge: 'Illustrative',
    note: 'Example only — synthetic preview in browser memory; nothing is sent or saved.',
    link: { href: '#/logs', label: 'Open local log preview' },
    steps: [
      {
        caption: 'Open Logs and choose the synthetic sample or a local file.',
        visual: 'A pointer clicks Load sample beside an empty local preview pane.',
      },
      {
        caption: 'Preview rows in browser memory; filter by type or severity.',
        visual: 'Three preview rows appear and a pointer selects the severity filter.',
      },
      {
        caption: 'Nothing uploads; the scene and risk scores stay unchanged.',
        visual: 'The preview is marked local only and a lock bar says nothing is uploaded.',
      },
    ],
  },
  replay: {
    id: 'replay',
    label: 'Replay',
    badge: 'Illustrative',
    note: 'Example only — bundled recorded fixture, not live traffic.',
    link: { href: '?replay=demo&at=32#/space/room', label: 'Open paused at 32 s' },
    steps: [
      {
        caption: 'Open the recorded Demo in the built-in room.',
        visual: 'A pointer selects Demo in the replay mode bar beside a simulated-demo badge.',
      },
      {
        caption: 'Press Play or Pause to step through its events.',
        visual: 'Play is active; the playhead moves along the recorded timeline to 00:12.',
      },
      {
        caption: 'Drag the scrub bar to any point, for example 32 s.',
        visual: 'A pointer drags the scrub handle to 32 s and the time label reads 00:32 / 00:59.',
      },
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

export function topicDef(topic: GuidedDemoTopic): GuidedDemoTopicDef {
  return TOPICS[topic] ?? TOPICS.workspace;
}

export function stepCount(topic: GuidedDemoTopic): number {
  return topicDef(topic).steps.length;
}

export function stepAt(topic: GuidedDemoTopic, step: number): GuidedDemoStep {
  const def = topicDef(topic);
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
