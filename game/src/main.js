// main.js — PRISMATIC bootstrap: canvas scaling, the frame loop, pointer and
// keyboard input (gear-reduced mirror dragging for fine angle control), and a
// small test API (window.__game) used by the automated playtest.

import { traceBeams } from './optics.js';
import { W, H, LAYOUT, buildWorld, drawRoom } from './room.js';
import { freshState, evaluateLocks, handleClick, pickAt, imprintAfterglow, resetStage, say, HINTS } from './game.js';
import { drawBeams, drawMirrors, drawSockets, drawCrystal, drawImprintDial, drawPrism, drawHUD, drawIntro, drawEscape, drawTutorialCues } from './render.js';
import { shotState } from './shots.js';
import * as sfx from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let state = shot ? shotState(shot, performance.now()) : freshState(performance.now());
let trace = traceBeams(buildWorld(state));

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

function toGame(e) {
  const r = canvas.getBoundingClientRect();
  const scale = Math.min(r.width / W, r.height / H);
  const ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
  return [(e.clientX - r.left - ox) / scale, (e.clientY - r.top - oy) / scale];
}

let drag = null; // {kind:'mirror'|'prism', index, lastAngle}

canvas.addEventListener('pointerdown', e => {
  sfx.initAudio();
  const [x, y] = toGame(e);
  if (!state.started) {
    if (x >= W / 2 - 110 && x <= W / 2 + 110 && y >= 440 && y <= 494) {
      state.started = true; state.startAt = state.now;
      say(state, state.message, 9000);
      sfx.sfxClick();
    }
    return;
  }
  if (state.escaped) {
    if (x >= W / 2 - 110 && x <= W / 2 + 110 && y >= 222 && y <= 272) {
      state = freshState(state.now); state.started = true;
      sfx.sfxClick();
    }
    return;
  }
  // HUD buttons
  if (y >= H - 62 && y <= H - 20) {
    if (x >= W - 330 && x <= W - 234) return doHint();
    if (x >= W - 222 && x <= W - 126) return resetStage(state);
    if (x >= W - 114 && x <= W - 28) { state = freshState(state.now); state.started = true; return; }
  }
  const pick = pickAt(state, x, y);
  if (pick && pick.kind === 'mirror') {
    state.selected = pick.index;
    state.mirrorTouched = true;
    const s = LAYOUT.mirrorStands[pick.index];
    drag = { kind: 'mirror', index: pick.index, lastAngle: Math.atan2(y - s.y, x - s.x) };
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (pick && pick.kind === 'prism') {
    state.selected = 'prism';
    drag = { kind: 'prism' };
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  handleClick(state, pick, trace);
});

canvas.addEventListener('pointermove', e => {
  const [x, y] = toGame(e);
  state.hover = state.started && !state.escaped ? pickAt(state, x, y) : null;
  if (!drag) return;
  if (drag.kind === 'mirror') {
    const s = LAYOUT.mirrorStands[drag.index];
    const a = Math.atan2(y - s.y, x - s.x);
    let d = a - drag.lastAngle;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    drag.lastAngle = a;
    const gear = e.shiftKey ? 1.0 : 0.35; // gear-reduced fine control; Shift = coarse
    let ang = state.mirrorAngles[drag.index] + d * 180 / Math.PI * gear;
    ang = ((ang % 180) + 180) % 180;
    state.mirrorAngles[drag.index] = Math.round(ang * 20) / 20;
  } else if (drag.kind === 'prism') {
    state.prismY = Math.max(LAYOUT.prismRail.yMin, Math.min(LAYOUT.prismRail.yMax, Math.round(y)));
  }
});

canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('pointercancel', () => { drag = null; });

function doHint() {
  const hints = HINTS[state.stage] || [];
  if (!hints.length) return;
  const i = Math.min(state.hintLevel, hints.length - 1);
  say(state, `Hint: ${hints[i]}`, 8000);
  state.hintLevel++;
  sfx.sfxClick();
}

addEventListener('keydown', e => {
  if (!state.started) { if (e.key === 'Enter' || e.key === ' ') { state.started = true; state.startAt = state.now; } return; }
  if (state.escaped) { if (e.key === 'Enter') { state = freshState(state.now); state.started = true; } return; }
  const step = e.shiftKey ? 2 : 0.25;
  if (e.key === 'Tab') {
    e.preventDefault();
    const order = state.stage === 1 ? [0] : [1, 2, 3, 'prism'];
    const i = order.indexOf(state.selected);
    state.selected = order[(i + 1) % order.length];
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const dir = e.key === 'ArrowLeft' ? -1 : 1;
    if (state.selected === 'prism' && state.prismPlaced) {
      state.prismY = Math.max(LAYOUT.prismRail.yMin, Math.min(LAYOUT.prismRail.yMax, state.prismY + dir * (e.shiftKey ? 8 : 2)));
    } else if (typeof state.selected === 'number') {
      state.mirrorTouched = true;
      let ang = state.mirrorAngles[state.selected] + dir * step;
      state.mirrorAngles[state.selected] = Math.round((((ang % 180) + 180) % 180) * 20) / 20;
    }
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (state.selected === 'prism' && state.prismPlaced) {
      const dir = e.key === 'ArrowUp' ? -1 : 1;
      state.prismY = Math.max(LAYOUT.prismRail.yMin, Math.min(LAYOUT.prismRail.yMax, state.prismY + dir * (e.shiftKey ? 8 : 2)));
    }
  } else if (e.key === 'i' || e.key === 'I') {
    if (state.stage === 3) {
      if (!state.hasLens) say(state, 'The dial is dead without the Imprint Lens from the cabinet.');
      else imprintAfterglow(state, trace);
    }
  } else if (e.key === 'h' || e.key === 'H') doHint();
  else if (e.key === 'r' || e.key === 'R') resetStage(state);
  else if (['1', '2', '3', '4'].includes(e.key)) {
    const i = Number(e.key) - 1;
    if (state.stage === 1 ? i === 0 : i > 0) state.selected = i;
  }
});

let lastFrameAt = 0;
function frame(now) {
  lastFrameAt = now;
  state.now = now;
  trace = traceBeams(buildWorld(state));
  if (state.started && !state.escaped && !state.frozen) evaluateLocks(state, trace);
  const r = canvas.getBoundingClientRect();
  const scale = Math.min(r.width / W, r.height / H);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (r.width - W * scale) / 2, dpr * (r.height - H * scale) / 2);
  ctx.fillStyle = '#0a0f18';
  ctx.fillRect(-((r.width - W * scale) / 2) / scale, -((r.height - H * scale) / 2) / scale, r.width / scale, r.height / scale);
  drawRoom(ctx, state, now);
  drawBeams(ctx, state, trace);
  drawSockets(ctx, state, trace);
  drawCrystal(ctx, state, trace);
  drawImprintDial(ctx, state, trace);
  drawMirrors(ctx, state);
  drawPrism(ctx, state);
  drawHUD(ctx, state);
  drawTutorialCues(ctx, state, trace);
  if (!state.started) drawIntro(ctx, state);
  drawEscape(ctx, state);
  statusEl.textContent = state.message;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// Watchdog: if rAF is throttled (hidden tab / headless), keep logic ticking.
setInterval(() => { if (performance.now() - lastFrameAt > 120) frame(performance.now()); }, 100);

// Test API for the automated playtest (also handy for debugging).
window.__game = {
  get state() { return state; },
  get trace() { return trace; },
  setMirror(i, deg) { state.mirrorAngles[i] = deg; },
  setPrismY(y) { state.prismY = y; },
  start() { state.started = true; state.startAt = state.now; },
  clickDrawerPrism() { handleClick(state, { kind: 'drawerPrism' }, trace); },
  clickRail() { handleClick(state, { kind: 'rail' }, trace); },
  clickCabinetLens() { handleClick(state, { kind: 'cabinetLens' }, trace); },
  imprint() { return imprintAfterglow(state, trace); },
  hits() { return traceBeams(buildWorld(state)).hits; },
  tutorial() {
    return {
      introShown: !!state.introShown,
      mirrorTouched: !!state.mirrorTouched,
      lock1Cue: state.stage === 1 && !state.mirrorTouched,
      drawerCue: !!state.drawerCue && !state.hasPrism,
      lensCue: !!state.lensCue && !state.hasLens,
      legend: state.stage >= 3 && !!state.afterglow,
      holding: state.afterglow ? state.afterglow.mask : 0,
    };
  },
};
