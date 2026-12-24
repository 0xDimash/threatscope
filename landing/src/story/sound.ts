import { EVENTS } from '../data';
import { smooth } from './track';

// A slow D-major phrase over an open fifth. The third drops to F as the city darkens.
const phrase = [293.66, 440, 554.37, 659.25, 440, 369.99, 329.63, 220];
const signals = { info: 880, low: 659.25, medium: 440, high: 293.66, critical: 146.83 };

function score(context: AudioContext) {
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  const echo = context.createDelay();
  echo.delayTime.value = 0.39;
  const wet = context.createGain();
  wet.gain.value = 0.21;
  echo.connect(wet).connect(master);
  wet.connect(echo);

  function note(hz: number, volume: number, length: number, attack: number, end = hz) {
    const start = context.currentTime;
    const voice = context.createOscillator();
    const envelope = context.createGain();
    voice.frequency.setValueAtTime(hz, start);
    voice.frequency.exponentialRampToValueAtTime(end, start + length);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
    voice.connect(envelope);
    envelope.connect(master);
    envelope.connect(echo);
    voice.start(start);
    voice.stop(start + length);
  }

  let tension = 0;
  let step = 0;
  let next = 0;
  let lastCue = -1;
  let previous = -1;
  function tick() {
    if (context.state !== 'running' || context.currentTime < next) return;
    const pitch = phrase[step % phrase.length];
    const tone = pitch === 369.99 ? pitch - 20.76 * tension : pitch;
    if (step % 2 === 0) {
      note(tone, 0.048, 3.6, 0.045);
      note(tone * 2.003, 0.012, 1.4, 0.018);
    }
    if (step % 4 === 0) {
      note(146.83, 0.073, 7, 0.8);
      note(220, 0.042, 6, 0.65);
    }
    if (tension > 0.1) note(110, tension * 0.084, 0.55, 0.026, 65);
    step++;
    next = context.currentTime + 1.04 - tension * 0.51;
  }
  return {
    tick,
    fade(on: boolean) {
      master.gain.setTargetAtTime(on ? 0.68 : 0, context.currentTime, on ? 0.07 : 0.012);
    },
    update(s: number, clock: number) {
      tension = smooth(9, 47, clock);
      const from = previous;
      previous = clock;
      if (context.state !== 'running' || context.currentTime - lastCue < 0.22) return;
      // Only sound one crossing per frame, even when skipping through the replay.
      const event = EVENTS.find(e => e.t > Math.min(from, clock) && e.t <= Math.max(from, clock));
      if (!event || from < 0 || clock < 0 || Math.abs(clock - from) > 5) return;
      lastCue = context.currentTime;
      const hz = signals[event.severity];
      if (clock < from || (s >= 7 && s < 8)) note(hz, 0.043, 0.42, 0.29, hz * 2);
      else note(hz, 0.062, 0.52, 0.012);
    },
  };
}

export function initSound(button: HTMLButtonElement) {
  let context: AudioContext | undefined;
  let music: ReturnType<typeof score> | undefined;
  let enabled = false;
  let visible = true;
  let timer: number | undefined;
  let stop: number | undefined;
  button.hidden = !window.AudioContext;

  function sync() {
    button.setAttribute('aria-pressed', String(enabled));
    window.clearInterval(timer);
    window.clearTimeout(stop);
    if (!context || !music) return;
    const active = enabled && visible;
    music.fade(active);
    if (active) {
      void context.resume().then(music.tick).catch(unavailable);
      timer = window.setInterval(music.tick, 50);
    } else {
      stop = window.setTimeout(() => void context?.suspend(), 90);
    }
  }

  function unavailable() {
    enabled = false;
    sync();
    button.hidden = true;
  }

  button.addEventListener('click', () => {
    try {
      context ??= new AudioContext();
      music ??= score(context);
      enabled = !enabled;
      sync();
    } catch { unavailable(); }
  });

  return {
    update(s: number, clock: number) {
      if (enabled && visible) music?.update(s, clock);
    },
    setVisible(value: boolean) {
      visible = value;
      sync();
    },
  };
}
