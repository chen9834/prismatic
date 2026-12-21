// shots.js — the four screenshot presets (?shot=cover|split|mix|escape).
//
// Each preset builds a real game state from the searched SOLUTIONS and
// freezes lock progression, so the screenshots are honest renders of the
// game's own code at moments a player actually reaches:
//
//   split  — the prism fan lands red, green and blue in their sockets.
//   mix    — the imprint beat: dashed afterglow holds yellow on the
//            crystal while live blue sits one nudge short.
//   cover  — the climax an instant before the lock clicks: afterglow red
//            and green plus live blue make white, the door mid-open.
//   escape — the door fully open under the ESCAPED banner.
//
// The timers tell the same story in order: 2:41, 2:58, 3:04, 3:05.

import { SOLUTIONS, freshState, snapshotCrystalBeams } from './game.js';
import { traceBeams } from './optics.js';
import { buildWorld } from './room.js';

function base(now, elapsedMs) {
  const s = freshState(now);
  s.started = true;
  s.frozen = true;
  s.startAt = now - elapsedMs;
  s.now = now;
  return s;
}

// Imprint stage3A's yellow onto a state, exactly as the dial would: trace
// the red+green solution, snapshot the beams touching the crystal.
function withYellowAfterglow(s) {
  s.mirrorAngles = [...SOLUTIONS.stage3A.angles];
  s.prismY = SOLUTIONS.stage3A.prismY;
  const trace = traceBeams(buildWorld(s));
  s.afterglow = { beams: snapshotCrystalBeams(trace), mask: trace.receivers.crystal };
  s.imprints = 1;
  return s;
}

export function shotState(name, now) {
  if (name === 'split') {
    const s = base(now, 161000);
    s.stage = 2;
    s.hasPrism = true;
    s.prismPlaced = true;
    s.prismY = SOLUTIONS.stage2.prismY;
    s.mirrorAngles = [...SOLUTIONS.stage2.angles];
    s.selected = 1;
    s.message = 'Red, green and blue — each in its own socket.';
    return s;
  }

  if (name === 'mix') {
    const s = base(now, 178000);
    s.stage = 3;
    s.hasPrism = true;
    s.prismPlaced = true;
    s.hasLens = true;
    withYellowAfterglow(s);
    // Live red and green parked clear of the sealed sockets; live blue at
    // 179.5 degrees passes ~53px from the crystal's centre (its radius is
    // 36) — visibly one nudge short, not touching.
    s.mirrorAngles = [0, 175.5, 10, 179.5];
    s.selected = 3;
    s.message = 'Afterglow holds red + green. Blue is one nudge from the crystal.';
    return s;
  }

  if (name === 'cover') {
    const s = base(now, 184000);
    s.stage = 3;
    s.hasPrism = true;
    s.prismPlaced = true;
    s.hasLens = true;
    withYellowAfterglow(s);
    // Blue lands via mirror D: afterglow (3) + live blue (4) = white (7),
    // caught the instant before the lock clicks, door already swinging.
    s.mirrorAngles = [0, 175.5, 10, SOLUTIONS.stage3B.angles[3]];
    s.selected = 3;
    s.doorOpen = 0.4;
    s.message = 'Afterglow holds red + green. Live blue completes the white.';
    return s;
  }

  if (name === 'escape') {
    const s = base(now, 185000);
    s.stage = 3;
    s.hasPrism = true;
    s.prismPlaced = true;
    s.hasLens = true;
    withYellowAfterglow(s);
    s.mirrorAngles = [0, 175.5, 10, SOLUTIONS.stage3B.angles[3]];
    s.selected = 3;
    s.escaped = true;
    s.escapeAt = now;
    s.doorOpen = 1;
    s.message = 'Afterglow and live light meet: white. The crystal door opens.';
    return s;
  }

  return null;
}
