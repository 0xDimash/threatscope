import { cueTracker } from './cues';
import { smooth } from './track';

// D minor add9, with an open fifth in the daylight chapters.
const D = 146.83, E = 164.81, F = 174.61, A = 220, C = 261.63;
const chords = [[D, A, E * 2], [D, A, D * 2], [D, C, E * 2], [D, A, D * 2]];

function score(ctx: AudioContext) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const mix = ctx.createGain();
  // Leave headroom for the transient when a cue lands over a chord.
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -17;
  compressor.knee.value = 10;
  compressor.ratio.value = 3;
  compressor.attack.value = 0.009;
  compressor.release.value = 0.24;
  mix.connect(compressor).connect(master);

  // Short, diffuse stereo reflections. The dry signal stays clear on phone speakers.
  const room = ctx.createConvolver();
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.45), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let sample = 0;
    for (let i = Math.floor(ctx.sampleRate * 0.022); i < data.length; i++) {
      sample = 0.72 * sample + 0.28 * (2 * Math.random() - 1);
      data[i] = sample * (1 - i / data.length) ** 4;
    }
  }
  room.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.17;
  room.connect(wet).connect(mix);
  const felt = ctx.createPeriodicWave(new Float32Array(6), Float32Array.of(0, 1, 0.32, 0.14, 0.05, 0.025));

  function tone(at: number, hz: number, level: number, attack: number, duration: number,
                pan = 0, end = hz) {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(felt);
    osc.frequency.setValueAtTime(hz, at);
    if (hz !== end) osc.frequency.exponentialRampToValueAtTime(end, at + duration);
    const amp = ctx.createGain();
    const gain = amp.gain;
    gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(level, at + attack);
    if (duration >= 8) gain.linearRampToValueAtTime(level * 0.64, at + duration * 0.55);
    gain.exponentialRampToValueAtTime(level * 0.003, at + duration * 0.96);
    gain.linearRampToValueAtTime(0, at + duration);
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    osc.connect(amp).connect(stereo);
    stereo.connect(mix);
    stereo.connect(room);
    osc.start(at);
    osc.stop(at + duration);
  }

  // A soft mallet with a brief, slightly inharmonic glass overtone.
  function strike(at: number, hz: number, pan = 0, level = 0.075) {
    tone(at, hz, level, 0.009, 1.35, pan);
    tone(at, hz * 2.013, level * 0.23, 0.005, 0.23, pan);
  }

  let track = cueTracker();
  let tension = 0;
  let beat = 0;
  let next = 0;
  let movingUntil = 0;
  let previousClock: number | undefined;
  let accent = 0;
  function tick() {
    if (ctx.state !== 'running') return;
    // Schedule ahead on the audio timeline. Drop missed beats after a long frame.
    const now = ctx.currentTime;
    if (next < now) next = now + 0.012;
    if (next > now + 0.115) return;
    const at = next;
    const moving = at < movingUntil;
    if (beat % 8 === 0) {
      const chord = chords[(beat / 8) % chords.length];
      const top = tension > 0.6 ? F * 2 : chord[2];
      tone(at, chord[0], 0.085, 1.1, 10, -0.12);
      tone(at + 0.07, chord[1], 0.051, 1.25, 9.5, 0.26);
      tone(at + 0.21, top, 0.032, 1.6, 8, -0.34);
      tone(at + 0.26, top * 1.002, 0.018, 1.8, 8, 0.34);
    }
    if (moving && tension > 0.12 && beat % 2 === 0) {
      tone(at, D * 0.8, 0.12 * tension, 0.016, 0.53, 0, D / 2);
    }
    next += 0.75 - (moving ? 0.24 * tension : 0);
    beat++;
  }

  return {
    tick,
    fade(on: boolean) {
      track = cueTracker();
      movingUntil = 0;
      previousClock = undefined;
      master.gain.setTargetAtTime(on ? 0.78 : 0, ctx.currentTime, on ? 0.055 : 0.012);
      if (on) {
        next = ctx.currentTime + 0.015;
        strike(next + 0.06, D * 2, 0, 0.055);
      }
    },
    select() {
      strike(ctx.currentTime + 0.01, A * 2, 0, 0.047);
    },
    update(s: number, clock: number) {
      tension = smooth(9, 47, clock);
      const now = ctx.currentTime;
      if (previousClock !== undefined && clock !== previousClock) movingUntil = now + 0.65;
      previousClock = clock;
      const at = now + 0.012;
      const cue = track({ s, clock }, now);
      if (ctx.state !== 'running') return;
      switch (cue) {
        case 'reveal': strike(at, E * 2, -0.25, 0.05); break;
        case 'rise':
          [D, A, D * 2, E * 2].forEach((hz, i) => tone(at + i * 0.105, hz, 0.063, 0.19, 2.1, i * 0.25 - 0.4));
          break;
        case 'mail':
          strike(at, A * 2, -0.22);
          strike(at + 0.14, E * 4, 0.2, 0.046);
          break;
        case 'access':
          strike(at, F * 2, 0.1);
          strike(at + 0.19, D * 2, -0.1);
          break;
        case 'hop': case 'layer':
          strike(at, [D * 2, A * 2, E * 2, C * 2][accent++ % 4], accent % 2 ? -0.34 : 0.34, 0.057);
          break;
        case 'exit':
          [A, D * 2, E * 2].forEach((hz, i) => tone(at + 0.11 * i, hz, 0.06, 0.075, 1.25, i * 0.4 - 0.4, hz * 2));
          break;
        case 'lock':
          tone(at, D, 0.17, 0.012, 1.6, 0, D / 2);
          tone(at, F, 0.088, 0.03, 1.8);
          break;
        case 'rewind':
          [D, A, D * 2].forEach((hz, i) => tone(at + i * 0.08, hz, 0.059, 0.52, 0.82, 0.35 - i * 0.35, hz * 2));
          break;
        case 'return': strike(at, D * 2); break;
      }
    },
  };
}

export function initSound(button: HTMLButtonElement) {
  let context: AudioContext | undefined;
  let music: ReturnType<typeof score> | undefined;
  let enabled = false;
  let visible = true;
  let position = 0;
  let time = -2;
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
      music.update(position, time);
      void context.resume().then(music.tick).catch(unavailable);
      timer = window.setInterval(music.tick, 50);
    } else {
      stop = window.setTimeout(() => {
        if (enabled) void context?.suspend();
        else {
          void context?.close();
          context = undefined;
          music = undefined;
        }
      }, 90);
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
      position = s;
      time = clock;
      if (enabled && visible) music?.update(s, clock);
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
