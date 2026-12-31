// Every sound is made here with Web Audio, so there is nothing to download.
//
// iPhones only let a page make sound after a tap, and stop it again after a
// call or a trip to another app, so unlock() is called on every touch.

const NOTES = [0, 2, 4, 7, 9]; // a five-note scale: any order sounds good
const BASE = 392; // G4
const SHRILL = 7000; // nothing sings above this

let ctx = null;
let out = null;
let noise = null;
let on = true;
let asked = 0; // when we asked a silent context to start
let seen = null; // { at, clock } of a running one, to notice if it freezes
const heard = new Map(); // when each crowd-prone sound was last played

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
  heard.clear();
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
  cushion(limiter).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

/**
 * The limiter is a moment too slow for a sudden bang, so round off whatever still gets past it: a crackle is worse
 * than a slightly softer boom. Anything below 0.7 goes through untouched.
 */
function cushion(from) {
  const half = ctx.createGain(); // the curve below covers -1 to 1, which has to stand for -2 to 2
  const shaper = ctx.createWaveShaper();
  half.gain.value = 0.5;
  shaper.curve = Float32Array.from({ length: 4001 }, (_, i) => {
    const x = (i - 2000) / 1000;
    const over = Math.abs(x) - 0.7;
    return over <= 0 ? x : Math.sign(x) * (0.7 + 0.26 * Math.tanh(over / 0.26));
  });
  from.connect(half);
  half.connect(shaper);
  return shaper;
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
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
/** A touch higher or lower each time, so that a sound heard often stays fresh. */
const near = (freq) => freq * (0.96 + Math.random() * 0.08);

/** True if this sound has only just been heard: a crowd of letters needs one, not ten. */
function crowded(name, at = 0, gap = 0.05) {
  const start = ctx.currentTime + at;
  if (Math.abs(start - (heard.get(name) ?? -1)) < gap) return true;
  heard.set(name, start);
  return false;
}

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
  if (freq * 4 < SHRILL) tone(freq * 4, { at, gain: gain * 0.22, length: length * 0.3 });
}

/**
 * A line of notes shared between a few oscillators that take turns, so that a long tune costs no more than a chord.
 * `gap` is the time between notes, or a list of when each one starts. `last` is how long the final note rings.
 */
function run(steps, { at = 0, gap = 0.08, gain = 0.2, length = 0.3, last = length, type = 'sine', voices = 2, times = 1 } = {}) {
  const begin = ctx.currentTime + at;
  const when = (i) => begin + (Array.isArray(gap) ? gap[i] : i * gap);
  for (let voice = 0; voice < Math.min(voices, steps.length); voice++) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    let end = when(voice);
    osc.type = type;
    amp.gain.setValueAtTime(0.0001, when(voice));
    for (let i = voice; i < steps.length; i += voices) {
      const freq = pitch(steps[i]) * times;
      if (freq > SHRILL) continue;
      const start = when(i);
      const next = i + voices < steps.length ? when(i + voices) - 0.002 : Infinity;
      end = Math.min(next, start + (i === steps.length - 1 ? last : length));
      osc.frequency.setValueAtTime(freq, start);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(gain, start + 0.004);
      amp.gain.exponentialRampToValueAtTime(0.0001, end);
    }
    osc.connect(amp);
    amp.connect(out);
    osc.start(when(voice));
    osc.stop(end + 0.02);
  }
}

/** A line of marimba notes. */
function tune(steps, { gain = 0.28, length = 0.4, last = length, ...rest } = {}) {
  run(steps, { ...rest, gain, length, last });
  run(steps, { ...rest, gain: gain * 0.22, length: length * 0.3, last: last * 0.3, voices: 1, times: 4 });
}

function hiss({ at = 0, length = 0.3, gain = 0.3, type = 'lowpass', from = 1200, to = 200, q = 0.8 } = {}) {
  const start = ctx.currentTime + at;
  const { filter, amp } = noisy({ start, end: start + length, type, q });
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
}

/** Air that swells and fades; `crest` is how far through it is at its fullest. */
function gust({ at = 0, length = 0.5, gain = 0.3, low = 300, high = 1600, q = 1.2, crest = 0.45 } = {}) {
  const start = ctx.currentTime + at;
  const top = start + length * crest;
  const { filter, amp } = noisy({ start, end: start + length, type: 'bandpass', q });
  filter.frequency.setValueAtTime(low, start);
  filter.frequency.exponentialRampToValueAtTime(high, top);
  filter.frequency.exponentialRampToValueAtTime(low, start + length);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, top);
  amp.gain.linearRampToValueAtTime(0.0001, start + length);
}

/** A scatter of little knocks, like crumbs of comb falling. They fade as they go. */
function patter({ at = 0, count = 6, over = 0.4, gain = 0.3, from = 1200, to = 500, length = 0.05, q = 3 } = {}) {
  const start = ctx.currentTime + at;
  const gap = over / count;
  const { filter, amp } = noisy({ start, end: start + over + length, type: 'bandpass', q });
  amp.gain.setValueAtTime(0.0001, start);
  for (let i = 0; i < count; i++) {
    const knock = start + (i + Math.random() * 0.4) * gap;
    const loud = gain * (1 - 0.8 * (i / count));
    filter.frequency.setValueAtTime(near(from * (to / from) ** (i / count)), knock);
    amp.gain.setValueAtTime(0.0001, knock);
    amp.gain.exponentialRampToValueAtTime(loud, knock + 0.002);
    amp.gain.exponentialRampToValueAtTime(0.0001, knock + Math.min(length, gap * 0.55));
  }
}

function noisy({ start, end, type, q }) {
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  source.buffer = noise;
  source.loop = true;
  filter.type = type;
  filter.Q.value = q;
  source.connect(filter);
  filter.connect(amp);
  amp.connect(out);
  source.start(start, Math.random() * 0.5);
  source.stop(end + 0.02);
  return { filter, amp };
}

/** A bee, or anything else that hums: two buzzing wings slightly apart, muffled by `cut`, wavering `wobble` times a second. */
function buzz(freq, { at = 0, length = 0.4, gain = 0.1, to = freq, cut = 1100, wobble = 7, depth = 0.05, attack = 0.05, type = 'sawtooth' } = {}) {
  const start = ctx.currentTime + at;
  const end = start + length;
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  filter.type = 'lowpass';
  filter.Q.value = 2;
  filter.frequency.setValueAtTime(cut, start);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, start + attack);
  amp.gain.setValueAtTime(gain, Math.max(start + attack, end - length * 0.45));
  amp.gain.linearRampToValueAtTime(0.0001, end);
  filter.connect(amp);
  amp.connect(out);
  const turns = Math.max(1, Math.round(length * wobble * 2));
  for (const apart of [1, 1.013]) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * apart, start);
    for (let i = 1; i <= turns; i++) {
      const sway = i === turns ? 1 : 1 + (i % 2 ? depth : -depth);
      osc.frequency.linearRampToValueAtTime(freq * apart * (to / freq) ** (i / turns) * sway, start + (length * i) / turns);
    }
    osc.connect(filter);
    osc.start(start);
    osc.stop(end + 0.02);
  }
}

// Sounds that belong to a moment on the board take `at`, a delay in seconds, so
// that several can be lined up in one go. It comes after any other argument.
const SOUNDS = {
  // ---------------------------------------------------------------- spelling
  /** Touching the nth letter of a word: each one a step higher. */
  pick: (n) => pluck(pitch(n), { gain: 0.24 }),
  unpick: (n) => pluck(pitch(n), { gain: 0.13, length: 0.14 }),
  /** The word so far has just become a real one. */
  valid: () => tone(pitch(10), { gain: 0.07, length: 0.16 }),
  word: (length) => {
    const steps = Array.from({ length }, (_, i) => i * 2 - 1);
    tune(steps, { gap: 0.055, gain: 0.26, length: 0.34, voices: 6 });
    // A long word deserves a chord to finish on.
    if (length >= 6) run([length * 2 - 5, length * 2 - 7], { at: length * 0.055, gap: 0.02, gain: 0.1, length: 0.6 });
  },
  bad: () => {
    tone(233, { type: 'triangle', gain: 0.26, length: 0.11 });
    tone(185, { type: 'triangle', gain: 0.26, length: 0.2, at: 0.1 });
  },
  /** Told off: the word breaks this level's own rule. Knock, knock, no. */
  strict: () => {
    patter({ count: 2, over: 0.2, from: 900, to: 800, gain: 2, length: 0.05, q: 2 });
    buzz(208, { at: 0.2, to: 175, length: 0.24, gain: 0.1, cut: 900, wobble: 4, depth: 0.01, attack: 0.01 });
  },
  /** The nth quick word in a row. */
  streak: (n = 1, at = 0) => {
    const from = clamp(Math.round(n), 1, 8);
    tune([from, from + 2, from + 4], { at, gap: 0.05, gain: 0.13, length: 0.22 });
  },
  land: () => {
    // A row of letters can arrive together; one knock is enough.
    if (crowded('land')) return;
    tone(near(300), { to: 190, gain: 0.1, length: 0.07 });
    hiss({ from: 1100, to: 300, gain: 0.16, length: 0.05 });
  },

  // ------------------------------------------------------------------ powers
  honey: (at = 0) => {
    for (let i = 0; i < 4; i++) tone(pitch(8 + i), { at: at + i * 0.05, gain: 0.12, length: 0.3 });
  },
  bomb: (at = 0) => {
    hiss({ at, from: 2400, to: 90, gain: 0.7, length: 0.45 });
    tone(150, { at, to: 38, gain: 0.7, length: 0.42 });
    // The part of the thump that a phone's little speaker can play.
    tone(560, { at, to: 190, type: 'triangle', gain: 0.6, length: 0.32 });
  },
  bolt: (at = 0) => {
    hiss({ at, type: 'bandpass', from: 5200, to: 700, gain: 0.55, length: 0.34, q: 2.5 });
    tone(1900, { at, to: 160, type: 'sawtooth', gain: 0.13, length: 0.3 });
    tone(90, { at: at + 0.05, to: 40, gain: 0.5, length: 0.35 });
    tone(480, { at: at + 0.04, to: 190, type: 'triangle', gain: 0.42, length: 0.3 });
  },
  queen: (at = 0) => {
    const steps = [0, 2, 3, 5, 7, 8, 10];
    tune(steps, { at, gap: 0.07, gain: 0.3, length: 0.5, last: 0.7, voices: 4 });
    run(steps, { at, gap: 0.07, gain: 0.12, length: 0.4, last: 0.6, type: 'triangle', voices: 3, times: 0.5 });
    buzz(196, { at, to: 262, length: 0.75, gain: 0.06, wobble: 9 });
  },
  /** A power tile has just been made. */
  charge: (at = 0) => {
    tone(pitch(3), { at, to: pitch(10), gain: 0.16, length: 0.26 });
    run([12, 13], { at: at + 0.16, gap: 0.06, gain: 0.05, length: 0.2 });
  },
  /** The big one: most of the hive goes up. A breath in, then the bang 0.16 s after `at`. */
  boom: (at = 0) => {
    const bang = at + 0.16;
    gust({ at, length: 0.17, low: 350, high: 2600, gain: 0.5, crest: 0.94 });
    hiss({ at: bang, from: 3000, to: 240, gain: 0.9, length: 0.95 });
    tone(130, { at: bang, to: 40, gain: 0.55, length: 0.5 });
    // A phone cannot play the note above, so these carry the punch there.
    tone(620, { at: bang, to: 200, type: 'triangle', gain: 0.6, length: 0.4 });
    tone(310, { at: bang, to: 205, type: 'triangle', gain: 0.45, length: 0.75 });
    patter({ at: bang + 0.14, count: 15, over: 1.1, from: 1500, to: 380, gain: 2.2, length: 0.075, q: 2 });
    run([10, 12, 13, 15, 14, 12, 13, 10], { at: bang + 0.14, gap: 0.09, gain: 0.15, length: 0.35, last: 0.7 });
  },

  // --------------------------------------------------- goals, stars, the end
  challenge: (at = 0) => {
    tune([3, 7], { at, gap: 0.13, gain: 0.2, length: 0.4, last: 0.55 });
    run([5, 9], { at, gap: 0.13, gain: 0.08, length: 0.4, last: 0.55 });
  },
  expired: (at = 0) => run([5, 3], { at, gap: 0.14, gain: 0.16, length: 0.26, type: 'triangle' }),
  /** One step nearer the goal; `share` is how much of it is done, 0 to 1. */
  goal: (share = 0, at = 0) => {
    const step = 2 + Math.round(clamp(share, 0, 1) * 9);
    tune([step, step + 2], { at, gap: 0.06, gain: 0.15, length: 0.22, voices: 1 });
  },
  goalDone: (at = 0) => {
    tune([2, 5, 7, 10], { at, gap: 0.09, gain: 0.28, length: 0.45, last: 0.8 });
    run([0, 3, 5, 7], { at, gap: 0.09, gain: 0.14, length: 0.45, last: 0.8 });
    run([12, 13, 15], { at: at + 0.32, gap: 0.07, gain: 0.05, length: 0.3 });
  },
  /** The nth star of three slams in, each grander than the one before. */
  star: (n = 1, at = 0) => {
    const nth = clamp(Math.round(n), 1, 3);
    const step = [3, 5, 8][nth - 1];
    hiss({ at, from: 2600, to: 200, gain: 0.35 + nth * 0.1, length: 0.12 + nth * 0.05 });
    tone(330, { at, to: 110, type: 'triangle', gain: 0.3 + nth * 0.06, length: 0.16 + nth * 0.05 });
    // A bell: the note, and one that is not quite in tune with it.
    tone(pitch(step), { at, gain: 0.26, length: 0.5 + nth * 0.15 });
    tone(pitch(step) * 2.76, { at, gain: 0.06, length: 0.3 });
    if (nth > 1) run([step + 2, step + 4], { at: at + 0.05, gap: 0.05, gain: 0.12, length: 0.55 });
    if (nth > 2) run([10, 12, 13, 15, 17], { at: at + 0.12, gap: 0.07, gain: 0.07, length: 0.35, last: 0.6 });
  },
  /** The nth letter bursting at the end of a won level. Dozens come in two seconds. */
  pop: (n = 0, at = 0) => {
    if (crowded('pop', at, 0.02)) return;
    const step = 3 + Math.min(9, Math.floor(n / 4)) + [0, 2, 1, 3][Math.floor(n) % 4];
    tone(pitch(step) * 0.7, { at, to: pitch(step), gain: 0.14, length: 0.09 });
  },
  win: (at = 0) => {
    const beat = [0, 0.12, 0.24, 0.36, 0.62, 0.76, 0.98];
    tune([3, 3, 3, 5, 3, 7, 10], { at, gap: beat, gain: 0.3, length: 0.4, last: 1.05 });
    run([1, 1, 1, 3, 1, 5, 7], { at, gap: beat, gain: 0.16, length: 0.4, last: 1 });
    run([0, 0, 3, 5], { at, gap: [0, 0.36, 0.62, 0.98], gain: 0.26, length: 0.3, last: 0.8, type: 'triangle', voices: 1, times: 0.5 });
    run([10, 12, 13, 15, 13, 15, 17], { at: at + 1.04, gap: 0.09, gain: 0.05, length: 0.3, last: 0.45 });
    hiss({ at: at + 0.98, type: 'bandpass', from: 5000, to: 2600, gain: 0.16, length: 0.5 });
  },
  /** Wah, waaah: a silly trombone, never a scolding. */
  lose: (at = 0) => {
    buzz(311, { at, to: 294, length: 0.24, gain: 0.14, cut: 950, wobble: 5, depth: 0.01, attack: 0.04 });
    buzz(277, { at: at + 0.27, to: 165, length: 0.75, gain: 0.16, cut: 850, wobble: 6, depth: 0.03, attack: 0.05 });
    pluck(pitch(-5), { at: at + 1.02, gain: 0.26, length: 0.25 });
  },
  level: () => {
    tune([0, 2, 3, 5], { gap: 0.11, gain: 0.32, length: 0.45, voices: 4 });
    tune([2, 4, 5, 7], { gap: 0.11, gain: 0.16, length: 0.45, voices: 4 });
  },
  /** One heartbeat of the full-hive countdown; `left` runs from 1 to 0. */
  beat: (left) => {
    // Not too deep, or a phone's little speaker would swallow it.
    tone(165 + 70 * (1 - left), { to: 95, type: 'triangle', gain: 0.6, length: 0.13 });
    tone(140 + 70 * (1 - left), { to: 80, type: 'triangle', gain: 0.45, length: 0.15, at: 0.15 });
  },
  over: () => [7, 5, 4, 2, 0].forEach((step, i) => {
    pluck(pitch(step - 3), { at: i * 0.17, gain: 0.3, length: 0.55 });
  }),
  best: () => {
    tune([0, 2, 3, 5, 3, 5, 7, 10], { gap: 0.1, gain: 0.3, length: 0.4, last: 0.8, voices: 3 });
    run([-2, 0, 1, 3, 1, 3, 5, 7], { gap: 0.1, gain: 0.13, length: 0.4, last: 0.8, voices: 3 });
    run([12, 13, 15], { at: 0.76, gap: 0.08, gain: 0.05, length: 0.3 });
  },
  /** A new rank, with the bees humming along. */
  rank: (at = 0) => {
    const beat = [0, 0.14, 0.28, 0.42];
    buzz(196, { at, to: 392, length: 0.6, gain: 0.07, wobble: 9 });
    tune([0, 3, 5, 10], { at, gap: beat, gain: 0.3, length: 0.45, last: 0.95 });
    run([-2, 1, 3, 7], { at, gap: beat, gain: 0.16, length: 0.45, last: 0.95 });
    run([12, 15, 13, 15], { at: at + 0.5, gap: 0.08, gain: 0.05, length: 0.3 });
  },

  // --------------------------------------------------------- menus and the map
  tap: () => pluck(pitch(2), { gain: 0.16, length: 0.12 }),
  /** A curtain of comb sweeps across the screen. */
  whoosh: (at = 0) => {
    gust({ at, length: 0.5, low: 350, high: 1600, gain: 0.55, q: 2 });
    patter({ at: at + 0.06, count: 8, over: 0.34, from: 700, to: 1700, gain: 0.16, length: 0.03 });
  },
  /** A card springs up. */
  card: (at = 0) => {
    tone(220, { at, to: 620, gain: 0.16, length: 0.14 });
    tone(pitch(5), { at: at + 0.09, gain: 0.17, length: 0.22 });
  },
  /** One tick of a spinning reel. */
  roll: (at = 0) => {
    if (crowded('roll', at, 0.03)) return;
    tone(near(980), { at, to: 640, type: 'triangle', gain: 0.16, length: 0.05 });
  },
  /** The reel stops on a perk: 'good', 'bad' or 'odd'. */
  slot: (kind = 'odd', at = 0) => {
    tone(320, { at, to: 170, type: 'triangle', gain: 0.24, length: 0.07 });
    if (kind === 'good') {
      tune([5, 8], { at: at + 0.05, gap: 0.08, gain: 0.2, length: 0.3 });
    } else if (kind === 'bad') {
      buzz(185, { at: at + 0.05, to: 156, length: 0.36, gain: 0.11, cut: 800, wobble: 12, depth: 0.02, attack: 0.02 });
      tone(277, { at: at + 0.05, to: 233, type: 'triangle', gain: 0.12, length: 0.34 });
    } else {
      tone(392, { at: at + 0.05, to: 830, gain: 0.17, length: 0.13 });
      tone(880, { at: at + 0.17, to: 494, gain: 0.15, length: 0.2 });
    }
  },
  /** A little bee flies along the trail. */
  fly: (at = 0) => {
    buzz(208, { at, to: 247, length: 1.2, gain: 0.05, cut: 1000, wobble: 5, depth: 0.06, attack: 0.25 });
  },
  unlock_level: (at = 0) => {
    tone(240, { at, to: 900, gain: 0.26, length: 0.09 });
    hiss({ at: at + 0.05, from: 2600, to: 600, gain: 0.2, length: 0.07 });
    tune([5, 7, 10], { at: at + 0.09, gap: 0.075, gain: 0.22, length: 0.3, last: 0.5 });
    run([12, 15], { at: at + 0.3, gap: 0.07, gain: 0.05, length: 0.3 });
  },

  // -------------------------------------------------- what perks do to the hive
  thunder: (at = 0) => {
    hiss({ at, type: 'bandpass', from: 3600, to: 500, gain: 0.6, length: 0.16, q: 1.2 });
    hiss({ at: at + 0.03, from: 900, to: 160, gain: 0.6, length: 1.4 });
    tone(210, { at: at + 0.03, to: 70, type: 'triangle', gain: 0.4, length: 0.5 });
    // It rolls away over the hills.
    gust({ at: at + 0.22, length: 0.5, low: 210, high: 420, gain: 0.85, crest: 0.3, q: 2.5 });
    gust({ at: at + 0.6, length: 0.7, low: 200, high: 340, gain: 0.6, crest: 0.3, q: 2.5 });
  },
  freeze: (at = 0) => {
    if (crowded('freeze', at, 0.2)) return;
    run([17, 15, 16, 13, 15, 12, 13, 10], { at, gap: 0.06, gain: 0.1, length: 0.3, last: 0.55, voices: 3 });
    gust({ at, length: 0.6, low: 2200, high: 4000, gain: 0.09, crest: 0.2, q: 3 });
  },
  thaw: (at = 0) => {
    if (crowded('thaw', at)) return;
    patter({ at, count: 5, over: 0.2, from: 3400, to: 1700, gain: 0.5, length: 0.04, q: 4 });
    tone(near(620), { at: at + 0.16, to: 1150, gain: 0.08, length: 0.09 });
  },
  /** A stone breaks. */
  crack: (at = 0) => {
    if (crowded('crack', at)) return;
    tone(near(330), { at, to: 120, type: 'triangle', gain: 0.34, length: 0.12 });
    patter({ at, count: 5, over: 0.26, from: 1700, to: 550, gain: 1, length: 0.07, q: 1.5 });
  },
  /** A letter turns to stone. */
  stone: (at = 0) => {
    if (crowded('stone', at)) return;
    gust({ at, length: 0.2, low: 350, high: 800, gain: 0.3, crest: 0.8, q: 2 });
    tone(near(240), { at: at + 0.16, to: 130, type: 'triangle', gain: 0.32, length: 0.13 });
  },
  /** A wet plop. */
  goo: (at = 0) => {
    if (crowded('goo', at)) return;
    tone(near(420), { at, to: 150, gain: 0.26, length: 0.1 });
    tone(near(190), { at: at + 0.08, to: 520, gain: 0.2, length: 0.09 });
  },
  /** A cheeky wasp, and a snatch. */
  steal: (at = 0) => {
    buzz(294, { at, to: 370, length: 0.38, gain: 0.1, cut: 1500, wobble: 14, depth: 0.07, attack: 0.03 });
    tone(440, { at: at + 0.34, to: 1300, gain: 0.16, length: 0.08 });
  },
  /** A helper bee takes a letter away. */
  carry: (at = 0) => buzz(233, { at, to: 311, length: 0.45, gain: 0.055, cut: 900, attack: 0.12 }),
  /** A letter drips out of the bottom. */
  drip: (at = 0) => {
    if (crowded('drip', at)) return;
    tone(near(520), { at, to: 1150, gain: 0.13, length: 0.08 });
  },
  shuffle: (at = 0) => {
    patter({ at, count: 13, over: 0.5, from: 900, to: 1200, gain: 0.9, length: 0.035 });
    tone(230, { at: at + 0.5, to: 150, type: 'triangle', gain: 0.18, length: 0.08 });
  },
  /** A new row pushes up from below. */
  rise: (at = 0) => {
    tone(230, { at, to: 440, type: 'triangle', gain: 0.2, length: 0.26 });
    patter({ at: at + 0.04, count: 6, over: 0.24, from: 600, to: 1000, gain: 0.55, length: 0.04 });
  },
  /** The columns move over. */
  turn: (at = 0) => {
    gust({ at, length: 0.34, low: 300, high: 800, gain: 0.28 });
    tone(290, { at: at + 0.28, to: 170, type: 'triangle', gain: 0.26, length: 0.08 });
  },
  dark: (at = 0) => {
    tone(360, { at, to: 140, type: 'triangle', gain: 0.36, length: 0.09 });
    tone(pitch(0), { at: at + 0.04, to: 130, gain: 0.16, length: 0.4 });
  },
  light: (at = 0) => {
    tone(360, { at, to: 220, type: 'triangle', gain: 0.32, length: 0.06 });
    run([3, 8], { at: at + 0.05, gap: 0.03, gain: 0.1, length: 0.4 });
  },
  /** One letter becomes another. */
  change: (at = 0) => {
    if (crowded('change', at)) return;
    tone(near(660), { at, to: 990, gain: 0.1, length: 0.07 });
  },
  wind: (at = 0) => gust({ at, length: 0.95, low: 320, high: 900, gain: 0.5, q: 3 }),
  /** A baby bee gets home: a delighted chirp. */
  home: (at = 0) => {
    tone(880, { at, to: 1480, gain: 0.15, length: 0.08 });
    tone(1050, { at: at + 0.1, to: 1980, gain: 0.17, length: 0.11 });
    run([7, 10], { at: at + 0.2, gap: 0.07, gain: 0.13, length: 0.3, voices: 1 });
  },
};

/** Play a sound by name. Quietly does nothing when sound is off or locked. */
export function play(name, ...args) {
  if (!ready()) return;
  try {
    SOUNDS[name](...args);
  } catch { /* never let a sound stop the game */ }
}

export const soundNames = Object.keys(SOUNDS);
