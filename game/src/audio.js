// audio.js — procedural WebAudio for PRISMATIC: no audio files, all synthesized.
// Colour hums rise in pitch per socket, locks chime, the imprint dial clicks,
// and the door rumbles open under a white-light swell.

let ctx = null;
let master = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freq, dur, type = 'sine', gain = 0.18, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

export function sfxClick() { tone(660, 0.06, 'triangle', 0.12); }
export function sfxPickup() { tone(520, 0.12, 'sine', 0.16, 880); }
export function sfxPlace() { tone(392, 0.14, 'triangle', 0.16, 523); }
export function sfxSocket(colourBit) {
  const f = colourBit === 1 ? 523 : colourBit === 2 ? 659 : colourBit === 4 ? 784 : 440;
  tone(f, 0.35, 'sine', 0.2);
  tone(f * 2, 0.2, 'sine', 0.06);
}
export function sfxWrong() { tone(160, 0.16, 'sawtooth', 0.07, 120); }
export function sfxLockOpen() {
  tone(392, 0.18, 'triangle', 0.18);
  tone(523, 0.18, 'triangle', 0.18, null, 0.09);
  tone(659, 0.3, 'triangle', 0.2, null, 0.18);
}
export function sfxImprint() {
  tone(880, 0.4, 'sine', 0.16, 440);
  tone(1320, 0.3, 'sine', 0.08, 660, 0.05);
}
export function sfxEscape() {
  tone(262, 0.9, 'triangle', 0.16, 523);
  tone(392, 0.9, 'sine', 0.14, 784, 0.1);
  tone(523, 1.2, 'sine', 0.16, 1046, 0.2);
  tone(1046, 1.4, 'sine', 0.08, 1568, 0.35);
}
