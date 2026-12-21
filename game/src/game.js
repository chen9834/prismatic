// game.js — PRISMATIC's locks: state, rules and the imprint mechanic.
//
// Three locks in a closed chain, each one handing the player the tool the
// next lock needs:
//   1. White socket — bend the lamp's white beam around the shelf into the
//      top socket. The drawer opens: a prism.
//   2. Three sockets — the prism fans white into red, green and blue; each
//      colour must land in its own socket and nowhere else. The cabinet
//      opens: the Imprint Lens.
//   3. The crystal — the stained-glass sun is the clue: the crystal wants
//      white. Land red+green (yellow), turn the brass imprint dial and the
//      mirrors reset while your light path stays behind as a dashed
//      afterglow; then route blue. Afterglow + live light = white, and the
//      door opens. Live white alone never opens it — the crystal is a dual
//      receiver and insists on remembering part of the light.

import { COL, COL_NAME, mixColourChannels } from './optics.js';

// Searched solutions (angles in degrees, prismY in pixels). The playtest
// drives the real game through exactly these numbers.
export const SOLUTIONS = {
  stage1: [172.75, 0, 0, 0],
  stage2: { prismY: 310, angles: [0, 173.05, 6.95, 17] },
  stage3A: { prismY: 310, angles: [0, 178.15, 1.6, 17] },
  stage3B: { prismY: 310, angles: [0, 173.05, 6.95, 176.2] },
  converge: { prismY: 310, angles: [0, 178.15, 1.6, 176.2] },
};

// Where the dials sit before the player touches them. Stage 1 starts with
// mirror A throwing the beam at the floor; stages 2 and 3 start with the
// three routing mirrors parked away from every socket.
export const STAGE1_START = [65, 150, 30, 90];
export const STAGE2_START = [0, 150, 30, 90];

const HOLD_MS = 650; // a lock must hold its light this long to click open

export function freshState(now) {
  return {
    started: false,
    stage: 1,
    mirrorAngles: [...STAGE1_START],
    prismY: 356,
    prismPlaced: false,
    hasPrism: false,
    hasLens: false,
    afterglow: null,       // { beams:[{points,mask}], mask } once imprinted
    imprints: 0,
    escaped: false,
    escapeAt: 0,
    startAt: now,
    now,
    selected: 0,           // 0-3 mirrors A-D, 4 = prism
    solveAt: 0,            // when the current lock's condition first held
    message: 'Bend the white beam into the top socket. Drag mirror A.',
    events: [],            // sound cues for audio.js: 'lock', 'imprint', 'escape', 'take'
    frozen: false,         // screenshot presets freeze lock progression
    doorOpen: undefined,   // screenshot presets may pin the door mid-open
  };
}

export function formatTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function objectiveFor(state) {
  if (state.escaped) return 'Escaped — the crystal door stands open';
  if (state.stage === 1) return 'Lock 1 — bend white light into the top socket';
  if (state.stage === 2) {
    if (!state.hasPrism) return 'Lock 1 open — take the prism from the drawer';
    if (!state.prismPlaced) return 'Lock 2 — set the prism on its rail';
    return 'Lock 2 — red, green and blue, each in its own socket';
  }
  if (!state.hasLens) return 'Lock 2 open — take the Imprint Lens from the cabinet';
  if (!state.afterglow) return 'Lock 3 — land red + green on the crystal, then imprint (I)';
  return 'Lock 3 — afterglow holds part of the light; route the rest live';
}

export function hintFor(state) {
  if (state.stage === 1) {
    return 'Hint: mirror A near 173 degrees bends the beam up past the shelf.';
  }
  if (state.stage === 2) {
    return 'Hint: slide the prism until each colour meets its mirror, then aim B, C, D.';
  }
  if (!state.afterglow) {
    return 'Hint: the sun says red + green = yellow. Imprint yellow, then add blue.';
  }
  return 'Hint: the afterglow keeps what you imprinted. Only the missing colour is live now.';
}

// The crystal's total: live beams mixed with whatever the afterglow holds.
// This dual-receiver sum is the heart of lock 3.
export function crystalTotalMask(state, trace) {
  const live = trace.receivers.crystal ?? 0;
  return mixColourChannels([live, state.afterglow ? state.afterglow.mask : 0]);
}

// Copy the beams that currently end on the crystal, so the afterglow can
// keep drawing them after the mirrors reset.
export function snapshotCrystalBeams(trace) {
  return trace.beams
    .filter((b) => b.hitId === 'crystal')
    .map((b) => ({ points: b.points.map((p) => [...p]), mask: b.mask }));
}

function hold(state, now, condition, onSolve) {
  if (!condition) { state.solveAt = 0; return; }
  if (state.solveAt === 0) state.solveAt = now;
  if (now - state.solveAt >= HOLD_MS) {
    state.solveAt = 0;
    onSolve();
  }
}

// Advance the locks by one frame. `trace` is this frame's traceBeams result.
export function update(state, trace, now) {
  state.now = now;
  if (!state.started || state.frozen || state.escaped) return;
  const r = trace.receivers;

  if (state.stage === 1) {
    hold(state, now, r.sockTop === COL.WHITE, () => {
      state.stage = 2;
      state.mirrorAngles = [...STAGE2_START];
      state.selected = 1;
      state.message = 'Lock 1 open. The drawer under the lamp slid out — take the prism.';
      state.events.push('lock');
    });
    return;
  }

  if (state.stage === 2) {
    const solved = r.sockTop === COL.R && r.sockMid === COL.G && r.sockBot === COL.B;
    hold(state, now, solved, () => {
      state.stage = 3;
      state.mirrorAngles = [...STAGE2_START];
      state.selected = 1;
      state.message = 'Lock 2 open. The cabinet unlatched — take the Imprint Lens.';
      state.events.push('lock');
    });
    return;
  }

  // Stage 3: the crystal wants white, but only white that is part memory.
  const live = r.crystal ?? 0;
  const total = crystalTotalMask(state, trace);
  if (!state.afterglow && live === COL.WHITE) {
    state.message = 'Live white alone cannot open it. Imprint part of the light first (I).';
  }
  hold(state, now, state.afterglow !== null && total === COL.WHITE, () => {
    state.escaped = true;
    state.escapeAt = now;
    state.message = 'Afterglow and live light meet: white. The crystal door opens.';
    state.events.push('escape');
  });
}

// Turn the imprint dial: freeze the beams now touching the crystal as a
// dashed afterglow, then reset the routing mirrors. The player must then
// supply the missing colours with live light.
export function imprint(state, trace) {
  if (state.stage < 3 || state.escaped) return false;
  if (!state.hasLens) {
    state.message = 'The dial needs the Imprint Lens from the cabinet.';
    return false;
  }
  const live = trace.receivers.crystal ?? 0;
  if (live === 0) {
    state.message = 'The crystal is dark — there is no light to imprint.';
    return false;
  }
  state.afterglow = { beams: snapshotCrystalBeams(trace), mask: live };
  state.imprints++;
  state.mirrorAngles = [...STAGE2_START];
  state.solveAt = 0;
  const missing = COL.WHITE & ~live;
  state.message = missing === 0
    ? 'Imprinted white. Now let live light join it — any colour will do.'
    : `Imprinted. Afterglow holds ${COL_NAME[live]}. Route ${COL_NAME[missing]} live.`;
  state.events.push('imprint');
  return true;
}

export function clearImprint(state) {
  state.afterglow = null;
  state.solveAt = 0;
}

export function takePrism(state) {
  if (state.stage < 2 || state.hasPrism) return false;
  state.hasPrism = true;
  state.message = 'Prism in hand. Click the rail to set it in the beam.';
  state.events.push('take');
  return true;
}

export function placePrism(state, y) {
  if (!state.hasPrism || state.prismPlaced) return false;
  state.prismPlaced = true;
  state.prismY = clampPrismY(y);
  state.selected = 4;
  state.message = 'The prism splits white into red, green and blue. Aim mirrors B, C and D.';
  state.events.push('take');
  return true;
}

export function takeLens(state) {
  if (state.stage < 3 || state.hasLens) return false;
  state.hasLens = true;
  state.message = 'Imprint Lens taken. Land red + green on the crystal, then turn the brass dial (I).';
  state.events.push('take');
  return true;
}

export function clampPrismY(y) {
  return Math.min(516, Math.max(196, y));
}

export function normalizeAngle(a) {
  const m = a % 180;
  return m < 0 ? m + 180 : m;
}

// R: put the current stage's dials back where they started. In stage 3
// that also clears the afterglow — a fresh attempt at the crystal.
export function resetStage(state) {
  if (state.stage === 1) state.mirrorAngles = [...STAGE1_START];
  else state.mirrorAngles = [...STAGE2_START];
  if (state.stage >= 3) clearImprint(state);
  state.solveAt = 0;
  state.message = 'Dials reset. ' + objectiveFor(state) + '.';
}

export function restart(state, now) {
  const fresh = freshState(now);
  fresh.started = true;
  Object.assign(state, fresh);
  state.message = 'Bend the white beam into the top socket. Drag mirror A.';
}
