// audio.js — PRISMATIC's sound, all synthesized with WebAudio.
//
// No audio files: every cue is a few oscillators. The context is created
// on the player's first pointer press (browsers refuse audio before a
// gesture), and every cue is a safe no-op until then.

let ctx = null;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
}

function tone(freq, startIn, dur, type = 'sine', gain = 0.08) {
  if (!ctx) return;
  const t0 = ctx.currentTime + startIn;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// game.js pushes cue names onto state.events; main.js drains them here.
export function playEvent(name) {
  if (!ctx) return;
  if (name === 'lock') {
    tone(660, 0, 0.18, 'triangle', 0.09);
    tone(990, 0.09, 0.26, 'triangle', 0.09);
  } else if (name === 'imprint') {
    tone(523, 0, 0.3, 'sine', 0.07);
    tone(784, 0.06, 0.34, 'sine', 0.06);
    tone(1046, 0.12, 0.4, 'sine', 0.05);
  } else if (name === 'escape') {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.5, 'triangle', 0.08));
  } else if (name === 'take') {
    tone(440, 0, 0.09, 'square', 0.03);
  }
}

// Named cues the tutorial build calls directly; each maps onto the
// synthesized tones above so the room sounds the same in both builds.
export function sfxClick() { tone(660, 0, 0.06, 'triangle', 0.05); }
export function sfxPickup() { playEvent('take'); }
export function sfxPlace() { tone(392, 0, 0.14, 'triangle', 0.06); }
export function sfxSocket(colourBit) {
  const base = colourBit === 1 ? 587 : colourBit === 2 ? 740 : colourBit === 4 ? 880 : 1046;
  tone(base, 0, 0.16, 'sine', 0.07);
}
export function sfxWrong() { tone(160, 0, 0.16, 'sawtooth', 0.035); }
export function sfxLockOpen() { playEvent('lock'); }
export function sfxImprint() { playEvent('imprint'); }
export function sfxEscape() { playEvent('escape'); }
