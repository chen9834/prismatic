// audit-verify.mjs — deterministic verification of PRISMATIC's geometry
// and lock rules, no browser needed:  node audit-verify.mjs
//
// Every check recomputes from the game's own tracer (optics.js) and rules
// (game.js): the searched solutions must land exactly, wrong light must be
// refused, the imprint rule must hold, and 3000 random states must trace
// without an exception. Exits non-zero on the first failure count > 0.

import { COL, dispersePrism, mixColourChannels, reflect, traceBeams } from './game/src/optics.js';
import { buildWorld } from './game/src/room.js';
import {
  SOLUTIONS, STAGE1_START, STAGE2_START, clearImprint, crystalTotalMask,
  freshState, imprint, snapshotCrystalBeams, update,
} from './game/src/game.js';
import { shotState } from './game/src/shots.js';

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
}

function traceOf(s) { return traceBeams(buildWorld(s)); }

function stage2State(angles, prismY = 310, placed = true) {
  const s = freshState(0);
  s.started = true; s.stage = 2;
  s.hasPrism = true; s.prismPlaced = placed;
  s.prismY = prismY; s.mirrorAngles = [...angles];
  return s;
}

function stage3State(angles, prismY = 310) {
  const s = stage2State(angles, prismY);
  s.stage = 3; s.hasLens = true;
  return s;
}

// --- the searched solutions land exactly ---
{
  const s = freshState(0); s.started = true;
  s.mirrorAngles = [...SOLUTIONS.stage1];
  check('stage1 solution: sockTop = white (7)', traceOf(s).receivers.sockTop === 7);
}
{
  const r = traceOf(stage2State(SOLUTIONS.stage2.angles)).receivers;
  check('stage2 solution: sockets = {1,2,4}',
    r.sockTop === 1 && r.sockMid === 2 && r.sockBot === 4, JSON.stringify(r));
}
{
  const r = traceOf(stage3State(SOLUTIONS.stage3A.angles)).receivers;
  check('stage3A solution: crystal = yellow (3)', r.crystal === 3, `got ${r.crystal}`);
}
{
  const r = traceOf(stage3State(SOLUTIONS.stage3B.angles)).receivers;
  check('stage3B solution: crystal live = blue (4)', r.crystal === 4, `got ${r.crystal}`);
}
{
  const r = traceOf(stage3State(SOLUTIONS.converge.angles)).receivers;
  check('converge: crystal live = white (7)', r.crystal === 7, `got ${r.crystal}`);
}

// --- screenshot presets tell the truth ---
{
  const s = shotState('cover', 100000);
  const t = traceOf(s);
  check('cover preset: live blue (4), total white (7)',
    t.receivers.crystal === 4 && crystalTotalMask(s, t) === 7);
}
{
  const s = shotState('mix', 100000);
  const t = traceOf(s);
  check('mix preset: afterglow yellow, live crystal dark, total 3',
    s.afterglow.mask === 3 && t.receivers.crystal === 0 && crystalTotalMask(s, t) === 3);
}
{
  const s = shotState('split', 100000);
  const r = traceOf(s).receivers;
  check('split preset: sockets = {1,2,4}', r.sockTop === 1 && r.sockMid === 2 && r.sockBot === 4);
}

// --- tolerance windows a human can actually hit ---
{
  let lo = null, hi = null;
  for (let a = 160; a <= 185; a += 0.25) {
    const s = freshState(0); s.started = true;
    s.mirrorAngles = [a, 0, 0, 0];
    if (traceOf(s).receivers.sockTop === 7) { if (lo === null) lo = a; hi = a; }
  }
  check(`stage1 angle window width >= 2 degrees (${lo}..${hi})`, lo !== null && hi - lo >= 2);
}
{
  const base = SOLUTIONS.stage2.angles;
  let ok = true;
  for (const i of [1, 2, 3]) {
    for (const d of [-0.5, 0.5]) {
      const a = [...base]; a[i] += d;
      const r = traceOf(stage2State(a)).receivers;
      if (!(r.sockTop === 1 && r.sockMid === 2 && r.sockBot === 4)) ok = false;
    }
  }
  check('stage2 solution survives +-0.5 degree nudges on B, C, D', ok);
}

// --- wrong light is refused ---
{
  const a = [...SOLUTIONS.stage2.angles];
  [a[1], a[2]] = [a[2], a[1]];
  const r = traceOf(stage2State(a)).receivers;
  check('swapped B/C angles do not solve stage 2',
    !(r.sockTop === 1 && r.sockMid === 2 && r.sockBot === 4));
}
{
  const r = traceOf(stage2State(SOLUTIONS.stage2.angles, 310, false)).receivers;
  check('no prism placed: stage 2 cannot solve',
    !(r.sockTop === 1 && r.sockMid === 2 && r.sockBot === 4));
}
{
  const r = traceOf(stage2State(STAGE2_START)).receivers;
  check('stage2 start angles are not a solution',
    !(r.sockTop === 1 && r.sockMid === 2 && r.sockBot === 4));
}
{
  const s = freshState(0); s.started = true;
  s.mirrorAngles = [...STAGE1_START];
  check('stage1 start angle does not solve', traceOf(s).receivers.sockTop !== 7);
}

// --- the imprint rule ---
{
  const s = stage3State(SOLUTIONS.converge.angles);
  for (let t = 0; t <= 2000; t += 100) update(s, traceOf(s), t);
  check('live white alone never escapes', !s.escaped);
}
{
  const s = stage3State(STAGE2_START);
  check('imprint on a dark crystal is refused', imprint(s, traceOf(s)) === false && !s.afterglow);
}
{
  const s = stage3State(SOLUTIONS.stage3A.angles);
  s.hasLens = false;
  check('imprint without the lens is refused', imprint(s, traceOf(s)) === false);
}
{
  const s = stage3State(SOLUTIONS.stage3A.angles);
  const ok = imprint(s, traceOf(s));
  check('imprint stores yellow (3) and resets the dials',
    ok && s.afterglow.mask === 3 && s.mirrorAngles[1] === STAGE2_START[1]);
  s.mirrorAngles = [...SOLUTIONS.stage3B.angles];
  for (let t = 0; t <= 2000; t += 100) update(s, traceOf(s), t);
  check('afterglow yellow + live blue escapes', s.escaped === true);
}
{
  const s = stage3State(SOLUTIONS.stage3A.angles);
  imprint(s, traceOf(s));
  // Re-aim so only red reaches the crystal, imprint again: overwrite.
  s.mirrorAngles = [0, SOLUTIONS.stage3A.angles[1], 40, 17];
  const live = traceOf(s).receivers.crystal;
  const ok = imprint(s, traceOf(s));
  check('a second imprint overwrites the first',
    ok && s.afterglow.mask === live && s.imprints === 2, `live=${live}`);
}
{
  const s = stage3State(SOLUTIONS.stage3A.angles);
  imprint(s, traceOf(s));
  clearImprint(s);
  s.mirrorAngles = [...SOLUTIONS.converge.angles];
  for (let t = 0; t <= 2000; t += 100) update(s, traceOf(s), t);
  check('after clearing, live white still cannot escape', !s.escaped);
}
{
  const s = stage3State(SOLUTIONS.stage3A.angles);
  const beams = snapshotCrystalBeams(traceOf(s));
  check('snapshot keeps only crystal beams (red + green = 2)',
    beams.length === 2 && beams.every((b) => (b.mask & 3) !== 0));
}

// --- hold-to-solve timing ---
{
  const s = freshState(0); s.started = true;
  s.mirrorAngles = [...SOLUTIONS.stage1];
  update(s, traceOf(s), 0);
  update(s, traceOf(s), 300);
  s.mirrorAngles = [...STAGE1_START]; // break the light mid-hold
  update(s, traceOf(s), 400);
  s.mirrorAngles = [...SOLUTIONS.stage1];
  update(s, traceOf(s), 500);
  check('breaking the beam cancels the hold', s.stage === 1);
  update(s, traceOf(s), 1200);
  check('a full 650ms hold opens lock 1', s.stage === 2);
}

// --- engine primitives ---
{
  const fan = dispersePrism(1, 0).map((c) => Math.atan2(c.dy, c.dx) * 180 / Math.PI);
  check('prism fan leaves at +4/+16/+28 degrees',
    Math.abs(fan[0] - 4) < 0.01 && Math.abs(fan[1] - 16) < 0.01 && Math.abs(fan[2] - 28) < 0.01,
    fan.join(','));
}
{
  const [dx, dy] = reflect(1, 0, 172.75);
  const ang = Math.atan2(dy, dx) * 180 / Math.PI;
  check('reflect(1,0,172.75) = -14.5 degrees', Math.abs(ang + 14.5) < 0.01, `${ang}`);
}
check('mixColourChannels([3,4]) = 7', mixColourChannels([3, 4]) === 7);

// --- fuzz + determinism ---
{
  let seed = 123456789;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let ok = true;
  for (let i = 0; i < 3000; i++) {
    const s = freshState(0);
    s.started = true;
    s.stage = 1 + Math.floor(rnd() * 3);
    s.mirrorAngles = [0, 1, 2, 3].map(() => rnd() * 180);
    s.prismPlaced = rnd() > 0.3;
    s.prismY = 196 + rnd() * 320;
    const t = traceOf(s);
    for (const v of Object.values(t.receivers)) {
      if (!Number.isInteger(v) || v < 0 || v > 7) ok = false;
    }
    for (const b of t.beams) {
      for (const [px, py] of b.points) if (!Number.isFinite(px) || !Number.isFinite(py)) ok = false;
    }
  }
  check('3000 random states trace cleanly', ok);
}
{
  const s = stage3State(SOLUTIONS.converge.angles);
  const a = JSON.stringify(traceOf(s));
  const b = JSON.stringify(traceOf(s));
  check('traceBeams is deterministic (double run identical)', a === b);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
