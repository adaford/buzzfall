// Every sound is made here with Web Audio, so there is nothing to download.
//
// iPhones only let a page make sound after a tap, and stop it again after a
// call or a trip to another app, so unlock() is called on every touch.

const NOTES = [0, 2, 4, 7, 9]; // a five-note scale: any order sounds good
const BASE = 392; // G4

let ctx = null;
let out = null;
let noise = null;
let on = true;
let asked = 0; // when we asked a silent context to start
let seen = null; // { at, clock } of a running one, to notice if it freezes
let knocked = -1; // when a letter was last heard landing

/** Start or restart the sound. Call it on every tap, and on coming back. */
export function unlock() {
  if (!on) return;
  const now = performance.now();
  // After a call or a spell in another app, Safari can leave the sound stuck:
  // refusing to start, or "running" with its clock stopped. Only a new context
  // cures that, and only a real tap may start one.
  const tapped = navigator.userActivation?.isActive ?? true;
  const refused = asked && now - asked > 1000;
  const frozen = ctx?.state === 'running' && seen && now - seen.at > 500 && ctx.currentTime === seen.clock;
  if (!ctx || (tapped && (refused || frozen))) build();
  if (!ctx) return;
  if (ctx.state === 'running') {
    asked = 0;
    seen = { at: now, clock: ctx.currentTime };
  } else {
    asked ||= now;
    ctx.resume().catch(() => {}); // may never answer, so nothing waits for it
  }
}

function build() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  ctx?.close().catch(() => {});
  ctx = null;
  asked = 0;
  seen = null;
  knocked = -1;
  try {
    // Play alongside the player's own music and respect the silent switch.
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
  } catch { /* older Safari */ }
  try {
    ctx = new Context();
  } catch {
    return;
  }
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 6;
  out = ctx.createGain();
  out.gain.value = 0.8;
  out.connect(limiter);
  limiter.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

export function setSound(enabled) {
  on = enabled;
  if (!on) hush();
}

/** Go quiet while the game is in the background. */
export function hush() {
  asked = 0;
  seen = null;
  if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
}

const ready = () => on && ctx !== null && ctx.state === 'running';
const pitch = (step) => BASE * 2 ** ((Math.floor(step / 5) * 12 + NOTES[((step % 5) + 5) % 5]) / 12);

function tone(freq, { at = 0, length = 0.2, gain = 0.3, type = 'sine', to = freq, attack = 0.004 } = {}) {
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + length);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp);
  amp.connect(out);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/** A wooden, marimba-like note. */
function pluck(freq, { at = 0, gain = 0.3, length = 0.28 } = {}) {
  tone(freq, { at, gain, length });
  tone(freq * 4, { at, gain: gain * 0.22, length: length * 0.3 });
}

function hiss({ at = 0, length = 0.3, gain = 0.3, type = 'lowpass', from = 1200, to = 200, q = 0.8 } = {}) {
  const start = ctx.currentTime + at;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  source.buffer = noise;
  source.loop = true;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter);
  filter.connect(amp);
  amp.connect(out);
  source.start(start, Math.random() * 0.5);
  source.stop(start + length + 0.02);
}

const SOUNDS = {
  /** Touching the nth letter of a word: each one a step higher. */
  pick: (n) => pluck(pitch(n), { gain: 0.24 }),
  unpick: (n) => pluck(pitch(n), { gain: 0.13, length: 0.14 }),
  /** The word so far has just become a real one. */
  valid: () => tone(pitch(10), { gain: 0.07, length: 0.16 }),
  word: (length) => {
    for (let i = 0; i < length; i++) pluck(pitch(i * 2 - 1), { at: i * 0.055, gain: 0.26, length: 0.34 });
  },
  bad: () => {
    tone(233, { type: 'triangle', gain: 0.26, length: 0.11 });
    tone(185, { type: 'triangle', gain: 0.26, length: 0.2, at: 0.1 });
  },
  land: () => {
    // A row of letters can arrive together; one knock is enough.
    if (ctx.currentTime - knocked < 0.05) return;
    knocked = ctx.currentTime;
    tone(300, { to: 190, gain: 0.1, length: 0.07 });
    hiss({ from: 1100, to: 300, gain: 0.16, length: 0.05 });
  },
  honey: (at = 0) => {
    for (let i = 0; i < 4; i++) tone(pitch(8 + i), { at: at + i * 0.05, gain: 0.12, length: 0.3 });
  },
  bomb: (at = 0) => {
    hiss({ at, from: 2400, to: 90, gain: 0.7, length: 0.45 });
    tone(150, { at, to: 38, gain: 0.7, length: 0.42 });
  },
  bolt: (at = 0) => {
    hiss({ at, type: 'bandpass', from: 5200, to: 700, gain: 0.55, length: 0.34, q: 2.5 });
    tone(1900, { at, to: 160, type: 'sawtooth', gain: 0.13, length: 0.3 });
    tone(90, { at: at + 0.05, to: 40, gain: 0.5, length: 0.35 });
  },
  queen: (at = 0) => {
    [0, 2, 3, 5, 7, 8, 10].forEach((step, i) => {
      pluck(pitch(step), { at: at + i * 0.07, gain: 0.3, length: 0.6 });
      tone(pitch(step) / 2, { at: at + i * 0.07, type: 'triangle', gain: 0.12, length: 0.5 });
    });
  },
  /** A power tile has just been made. */
  charge: (at = 0) => tone(pitch(3), { at, to: pitch(10), gain: 0.16, length: 0.26 }),
  level: () => [0, 2, 3, 5].forEach((step, i) => {
    pluck(pitch(step), { at: i * 0.11, gain: 0.32, length: 0.45 });
    pluck(pitch(step + 2), { at: i * 0.11, gain: 0.16, length: 0.45 });
  }),
  /** One heartbeat of the full-hive countdown; `left` runs from 1 to 0. */
  beat: (left) => {
    // Not too deep, or a phone's little speaker would swallow it.
    tone(165 + 70 * (1 - left), { to: 95, type: 'triangle', gain: 0.6, length: 0.13 });
    tone(140 + 70 * (1 - left), { to: 80, type: 'triangle', gain: 0.45, length: 0.15, at: 0.15 });
  },
  over: () => [7, 5, 4, 2, 0].forEach((step, i) => {
    pluck(pitch(step - 3), { at: i * 0.17, gain: 0.3, length: 0.55 });
  }),
  best: () => [0, 2, 3, 5, 3, 5, 7, 10].forEach((step, i) => pluck(pitch(step), { at: i * 0.1, gain: 0.3, length: 0.5 })),
  tap: () => pluck(pitch(2), { gain: 0.16, length: 0.12 }),
};

/** Play a sound by name. Quietly does nothing when sound is off or locked. */
export function play(name, ...args) {
  if (!ready()) return;
  try {
    SOUNDS[name](...args);
  } catch { /* never let a sound stop the game */ }
}

export const soundNames = Object.keys(SOUNDS);
