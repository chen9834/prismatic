// main.js — PRISMATIC's bootstrap and input.
//
// Mouse first: drag a dial mirror to rotate it (gear-reduced so a full
// hand sweep turns the mirror a third as far; Shift for coarse turns),
// drag the prism along its rail, click the drawer, cabinet and brass
// imprint dial. Keyboard assists the aiming: Tab or 1-4 select, arrow
// keys fine-tune by a quarter degree, I imprints, H hints, R resets the
// stage's dials, Enter starts and restarts.

import { traceBeams } from './optics.js';
import { LAYOUT, buildWorld } from './room.js';
import { PLAY_AGAIN, drawScene } from './render.js';
import {
  SOLUTIONS, clampPrismY, freshState, hintFor, imprint, normalizeAngle,
  placePrism, resetStage, restart, takeLens, takePrism, update,
} from './game.js';
import { shotState } from './shots.js';
import { initAudio, playEvent } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const state = (shot && shotState(shot, performance.now())) || freshState(performance.now());

let lastTrace = traceBeams(buildWorld(state));
let lastDraw = 0;

function frame(now) {
  lastTrace = traceBeams(buildWorld(state));
  update(state, lastTrace, now);
  while (state.events.length > 0) playEvent(state.events.shift());
  drawScene(ctx, state, lastTrace, now);
  lastDraw = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Watchdog: if rAF stalls (a backgrounded tab), still paint occasionally
// so the room never sits blank when the player returns.
setInterval(() => {
  const now = performance.now();
  if (now - lastDraw > 400) {
    lastTrace = traceBeams(buildWorld(state));
    drawScene(ctx, state, lastTrace, now);
    lastDraw = now;
  }
}, 500);

// ---------- pointer input ----------

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return [
    (e.clientX - rect.left) * (canvas.width / rect.width),
    (e.clientY - rect.top) * (canvas.height / rect.height),
  ];
}

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function startGame() {
  state.started = true;
  state.startAt = performance.now();
  state.message = 'Bend the white beam into the top socket. Drag mirror A.';
}

let drag = null; // { kind:'mirror', index, startPointer, startAngle } | { kind:'prism' }

canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  const [x, y] = pointerPos(e);
  if (!state.started) { startGame(); return; }
  if (state.escaped) {
    if (inRect(x, y, PLAY_AGAIN)) restart(state, performance.now());
    return;
  }

  const dial = LAYOUT.imprintDial;
  if (Math.hypot(x - dial.x, y - dial.y) <= dial.r + 8) {
    imprint(state, lastTrace);
    return;
  }
  if (inRect(x, y, LAYOUT.drawer)) { takePrism(state); return; }
  if (inRect(x, y, LAYOUT.cabinet)) { takeLens(state); return; }
  if (inRect(x, y, LAYOUT.painting)) {
    state.message = 'The stained-glass sun: red + green = yellow, all colours = white.';
    return;
  }

  const rail = LAYOUT.prismRail;
  if (state.prismPlaced && Math.hypot(x - rail.x, y - state.prismY) <= 30) {
    drag = { kind: 'prism' };
    state.selected = 4;
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (state.hasPrism && !state.prismPlaced
      && Math.abs(x - rail.x) <= 34 && y >= rail.yMin - 10 && y <= rail.yMax + 10) {
    placePrism(state, y);
    drag = { kind: 'prism' };
    canvas.setPointerCapture(e.pointerId);
    return;
  }

  for (let i = 0; i < LAYOUT.mirrorStands.length; i++) {
    const active = state.stage === 1 ? i === 0 : i > 0;
    if (!active) continue;
    const s = LAYOUT.mirrorStands[i];
    if (Math.hypot(x - s.x, y - s.y) <= 52) {
      state.selected = i;
      drag = {
        kind: 'mirror',
        index: i,
        startPointer: Math.atan2(y - s.y, x - s.x) * 180 / Math.PI,
        startAngle: state.mirrorAngles[i],
      };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const [x, y] = pointerPos(e);
  if (drag.kind === 'prism') {
    state.prismY = clampPrismY(y);
    return;
  }
  const s = LAYOUT.mirrorStands[drag.index];
  const pointer = Math.atan2(y - s.y, x - s.x) * 180 / Math.PI;
  let delta = pointer - drag.startPointer;
  // A mirror repeats every 180 degrees; wrap the sweep to match.
  while (delta > 90) delta -= 180;
  while (delta < -90) delta += 180;
  const gear = e.shiftKey ? 1 : 0.35;
  const turned = drag.startAngle + delta * gear;
  state.mirrorAngles[drag.index] = normalizeAngle(Math.round(turned / 0.05) * 0.05);
});

function endDrag() { drag = null; }
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

// ---------- keyboard input ----------

function selectable() {
  const list = state.stage === 1 ? [0] : [1, 2, 3];
  if (state.prismPlaced) list.push(4);
  return list;
}

window.addEventListener('keydown', (e) => {
  if (!state.started) {
    if (e.key === 'Enter') startGame();
    return;
  }
  if (state.escaped) {
    if (e.key === 'Enter') restart(state, performance.now());
    return;
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    const list = selectable();
    const at = list.indexOf(state.selected);
    state.selected = list[(at + 1) % list.length];
  } else if (e.key >= '1' && e.key <= '4') {
    const i = Number(e.key) - 1;
    if (selectable().includes(i)) state.selected = i;
  } else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const step = e.shiftKey ? 2.5 : 0.25;
    if (state.selected === 4) {
      const dy = (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0) * (e.shiftKey ? 20 : 4);
      state.prismY = clampPrismY(state.prismY + dy);
    } else {
      const dir = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
      const i = state.selected;
      state.mirrorAngles[i] = normalizeAngle(state.mirrorAngles[i] + dir * step);
    }
  } else if (e.key === 'i' || e.key === 'I') {
    imprint(state, lastTrace);
  } else if (e.key === 'h' || e.key === 'H') {
    state.message = hintFor(state);
  } else if (e.key === 'r' || e.key === 'R') {
    resetStage(state);
  }
});

// Test surface for the playtest: read the state, drive the dials, and
// verify the locks without simulating a thousand mouse moves.
window.__game = {
  state,
  SOLUTIONS,
  trace: () => lastTrace,
  setAngles(angles) { state.mirrorAngles = [...angles]; },
  setPrismY(y) { state.prismY = clampPrismY(y); },
  imprint: () => imprint(state, lastTrace),
  restart: () => restart(state, performance.now()),
};
