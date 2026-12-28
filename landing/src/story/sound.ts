import cityUrl from '../audio/city.mp3';
import { cueTracker } from './cues';
import { smooth } from './track';

// Seconds in the stereo master. The loop has 50 ms of matching audio at either
// edge for MP3 encoding. The remaining sounds are isolated by silent guards.
const loopStart = 0.30;
const loopEnd = 30.30;
const clips = {
  switch: [31, 0.29],
  unfold: [31.5, 1.44],
  glass: [33, 2.62],
  keys: [36, 0.35],
  flow: [36.5, 1.24],
  bolt: [38, 1.95],
  wind: [40, 0.68],
  latch: [41, 0.265],
  ping: [41.4, 0.49],
} as const;

function score(ctx: AudioContext, buffer: AudioBuffer) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const mix = ctx.createDynamicsCompressor();
  mix.threshold.value = -13;
  mix.knee.value = 8;
  mix.ratio.value = 3;
  mix.attack.value = 0.006;
  mix.release.value = 0.18;
  mix.connect(master);

  const bed = ctx.createBufferSource();
  bed.buffer = buffer;
  bed.loop = true;
  bed.loopStart = loopStart;
  bed.loopEnd = loopEnd;
  const color = ctx.createBiquadFilter();
  color.type = 'lowpass';
  color.Q.value = -3;
  const level = ctx.createGain();
  level.gain.value = 0.36;
  bed.connect(color).connect(level).connect(mix);
  bed.start(0, loopStart);

  const active = new Set<AudioBufferSourceNode>();
  function play(name: keyof typeof clips, gain: number, rate = 1, pan = 0) {
    const [offset, duration] = clips[name];
    const sample = ctx.createBufferSource();
    sample.buffer = buffer;
    sample.playbackRate.value = rate;
    const at = ctx.currentTime + 0.008;
    const end = at + duration / rate;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(gain, at + 0.004);
    amp.gain.setValueAtTime(gain, end - 0.035);
    amp.gain.linearRampToValueAtTime(0, end);
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    sample.connect(amp).connect(stereo).connect(mix);
    active.add(sample);
    sample.onended = () => active.delete(sample);
    sample.start(at, offset, duration);
  }

  let track = cueTracker();
  let accent = 0;
  let previousTension = -1;
  let lastPick = -1;
  return {
    scrollToVolume(volume: number) {
      // Web Audio starts each new target at the current gain. A quick reversal
      // continues the fade from exactly where it was, even between frames.
      master.gain.setTargetAtTime(0.8 * volume, ctx.currentTime, 0.38);
    },
    mute() {
      for (const sample of active) sample.stop(ctx.currentTime + 0.075);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
    },
    reset() {
      track = cueTracker();
    },
    select() {
      if (ctx.currentTime - lastPick < 0.12) return;
      lastPick = ctx.currentTime;
      play('switch', 0.37);
    },
    update(s: number, clock: number) {
      // Darken the bed gradually and leave space for the lockdown and rewind.
      const tension = smooth(10, 48, clock);
      if (Math.abs(tension - previousTension) > 0.01) {
        color.frequency.setTargetAtTime(14000 * Math.pow(0.06, tension), ctx.currentTime, 0.22);
        level.gain.setTargetAtTime(0.36 - 0.105 * tension, ctx.currentTime, 0.28);
        previousTension = tension;
      }
      const cue = track({ s, clock }, ctx.currentTime);
      if (ctx.state !== 'running') return;
      switch (cue) {
        case 'reveal': play('switch', 0.39, 0.92); break;
        case 'rise': play('unfold', 0.54); break;
        case 'mail': play('glass', 0.47); break;
        case 'access': play('keys', 0.5); break;
        case 'hop': {
          const i = accent++ % 4;
          play('latch', 0.58, [1, 1.09, 0.94, 1.04][i], i % 2 ? 0.35 : -0.35);
          break;
        }
        case 'exit': play('flow', 0.56, 0.94, 0.2); break;
        case 'lock': play('bolt', 0.58); break;
        case 'rewind': play('wind', 0.61, 0.86); break;
        case 'return': play('ping', 0.52); break;
        case 'layer': play('latch', 0.45, 0.86 + (accent++ % 4) * 0.08); break;
      }
    },
  };
}

export function initSound(button: HTMLButtonElement) {
  let context: AudioContext | undefined;
  let music: ReturnType<typeof score> | undefined;
  let enabled = false;
  let visible = !document.hidden;
  let volume = 1;
  let position = 0;
  let time = -2;
  let stop: number | undefined;
  let loading: Promise<void> | undefined;
  button.hidden = !window.AudioContext;

  function disable() {
    enabled = false;
    button.setAttribute('aria-pressed', 'false');
    music = undefined;
    loading = undefined;
    void context?.close();
    context = undefined;
    button.removeAttribute('aria-busy');
  }

  async function load(ctx: AudioContext) {
    button.setAttribute('aria-busy', 'true');
    const response = await fetch(cityUrl);
    if (!response.ok) throw new Error('Audio unavailable');
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    if (context !== ctx) return;
    music = score(ctx, buffer);
    button.removeAttribute('aria-busy');
  }

  // Seven time constants leave the tail more than 60 dB below its starting level.
  // Leave the context running until then so re-entering the story is seamless.
  function suspendAfter(ms: number) {
    window.clearTimeout(stop);
    stop = window.setTimeout(() => {
      if (!enabled || !visible || volume === 0) void context?.suspend();
    }, ms);
  }

  function sync() {
    button.setAttribute('aria-pressed', String(enabled));
    window.clearTimeout(stop);
    if (!enabled || !visible) {
      music?.mute();
      suspendAfter(100);
      return;
    }
    try {
      // Resume during the gesture, before the first network request. Reuse the
      // decoded master on later clicks, even if a toggle happens during loading.
      const ctx = context ??= new AudioContext();
      const resumed = ctx.resume();
      loading ??= load(ctx);
      void Promise.all([resumed, loading]).then(() => {
        if (context !== ctx || !enabled || !visible) return;
        music?.reset();
        music?.scrollToVolume(volume);
        if (!volume) suspendAfter(2800);
        music?.update(position, time);
      }).catch(() => { if (context === ctx) disable(); });
    } catch { disable(); }
  }

  button.addEventListener('click', () => {
    enabled = !enabled;
    sync();
  });
  return {
    setVolume(value: number) {
      if (value === volume) return;
      const returning = volume === 0;
      volume = value;
      if (!enabled || !visible || !context) return;
      if (returning) sync();
      else {
        music?.scrollToVolume(volume);
        if (!volume) suspendAfter(2800);
      }
    },
    update(s: number, clock: number, jumping: boolean) {
      position = s;
      time = clock;
      if (!enabled || !visible || !volume) return;
      if (jumping) music?.reset();
      music?.update(s, clock);
    },
    select() {
      if (enabled && visible) music?.select();
    },
    setVisible(value: boolean) {
      if (value === visible) return;
      visible = value;
      sync();
    },
  };
}
