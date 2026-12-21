// game.js — PRISMATIC state, locks, and input.
// Three locks: white socket -> RGB sockets -> crystal. The crystal is a dual
// receiver: it counts the imprinted afterglow path and the live beams together
// (afterglow + live beams jointly trigger it); white light from both opens the door.

import { traceBeams, COL, COL_NAME, mixColourChannels } from './optics.js';
import { LAYOUT, buildWorld } from './room.js';
import * as sfx from './audio.js';

export const STAGE2_START = [0, 150, 40, 120];
export const STAGE3_START = [0, 140, 30, 100];
export const SOLUTIONS = {
  stage1: [172.75, 0, 0, 0],
  stage2: { prismY: 310, angles: [0, 173.05, 6.95, 17] },
  stage3A: { prismY: 310, angles: [0, 178.15, 1.6, 17] },
  stage3B: { prismY: 310, angles: [0, 173.05, 6.95, 176.2] },
  converge: { prismY: 310, angles: [0, 178.15, 1.6, 176.2] }, // R via B, G via C, B via D: three routes meet at the crystal
};

export function freshState(now) {
  return {
    stage: 1,
    mirrorAngles: [65, ...STAGE2_START.slice(1)],
    prismY: 356,
    prismPlaced: false,
    hasPrism: false,
    prismHeld: false,
    hasLens: false,
    afterglow: null,          // { beams:[{points,colour}], mask } — serialized light-path snapshot
    imprints: 0,
    escaped: false,
    escapeAt: 0,
    started: false,
    startAt: now,
    now,
    selected: 0,              // mirror index, or 'prism'
    hover: null,
    message: 'Rotate the dial mirror. Bend the white beam around the bookcase into the top socket.',
    messageUntil: now + 9000,
    hintLevel: 0,
    solveAt: 0,
    litPrev: {},
    wrongPrev: {},
    // tutorial layer (v2): first-time guidance flags. mirrorTouched ends the
    // lock-1 "drag me" pulse; introShown records the start panel was drawn.
    mirrorTouched: false,
    introShown: false,
    drawerCue: false,   // pulse the drawer prism until taken (lock 2 entry)
    lensCue: false,     // pulse the cabinet lens until taken (lock 3 entry)
    dashedExplained: false, // lock-3 dashed=remembered banner shown once
  };
}

export function say(state, text, ms = 5200) {
  state.message = text;
  state.messageUntil = state.now + ms;
}

// Serialize the beams that currently strike the crystal: the snapshot interface
// the afterglow layer is built on (points + colour, plain data).
export function snapshotCrystalBeams(trace) {
  const c = LAYOUT.crystal;
  const beams = [];
  let mask = 0;
  for (const b of trace.beams) {
    const last = b.points[b.points.length - 1];
    if (Math.hypot(last[0] - c.x, last[1] - c.y) <= c.r + 2) {
      beams.push({ points: b.points.map(p => [Math.round(p[0]), Math.round(p[1])]), colour: b.colour });
      mask |= b.colour;
    }
  }
  return { beams, mask };
}

// The crystal's dual-receiver judgment: imprinted afterglow colours and live
// beam colours count together. White (7) from both opens the door.
export function crystalTotalMask(state, trace) {
  return mixColourChannels(state.afterglow ? state.afterglow.mask : 0, trace.hits.crystal || 0);
}

export function imprintAfterglow(state, trace) {
  const snap = snapshotCrystalBeams(trace);
  if (!snap.mask) { say(state, 'Nothing to imprint: no light is striking the crystal.'); sfx.sfxWrong(); return false; }
  state.afterglow = snap;
  state.imprints++;
  state.mirrorAngles = [...STAGE3_START];
  state.dashedExplained = true;
  say(state, `Imprinted. The dashed beams are light the crystal remembers (${COL_NAME[snap.mask]}). Mirrors reset — now route the missing colour.`, 8000);
  sfx.sfxImprint();
  return true;
}

export function evaluateLocks(state, trace) {
  const h = trace.hits;
  // socket sound edges + wrong-colour feedback
  const wants = state.stage === 1 ? { sockTop: 7 } : state.stage === 2 ? { sockTop: 1, sockMid: 2, sockBot: 4 } : {};
  for (const [id, want] of Object.entries(wants)) {
    const lit = h[id] === want;
    const wrong = h[id] !== 0 && h[id] !== want;
    if (lit && !state.litPrev[id]) sfx.sfxSocket(want === 7 ? 0 : want);
    if (wrong && !state.wrongPrev[id]) sfx.sfxWrong();
    state.litPrev[id] = lit;
    state.wrongPrev[id] = wrong;
  }
  if (state.solveAt && state.now >= state.solveAt) { advanceStage(state); return; }
  if (state.stage === 1 && h.sockTop !== 7) state.solveAt = 0;
  if (state.stage === 2 && !(h.sockTop === 1 && h.sockMid === 2 && h.sockBot === 4)) state.solveAt = 0;
  if (state.stage === 1 && h.sockTop === 7) {
    if (!state.solveAt) {
      state.solveAt = state.now + 650;
      say(state, 'The white socket drinks the beam. Something clicks in the drawer…');
      sfx.sfxLockOpen();
    }
  } else if (state.stage === 2 && h.sockTop === 1 && h.sockMid === 2 && h.sockBot === 4) {
    if (!state.solveAt) {
      state.solveAt = state.now + 650;
      say(state, 'Red, green, blue — each socket holds only its own colour. The cabinet opens.');
      sfx.sfxLockOpen();
    }
  } else if (state.stage === 3 && !state.escaped) {
    const live = h.crystal || 0;
    if (state.afterglow && crystalTotalMask(state, trace) === 7) {
      state.escaped = true;
      state.escapeAt = state.now;
      say(state, 'Afterglow and live light meet: white. The crystal door opens.', 9000);
      sfx.sfxEscape();
    } else if (!state.afterglow && live === 7) {
      say(state, 'The crystal glows white but cannot hold live light alone. Turn the brass imprint dial to keep a path.', 6000);
    }
  }
}

function advanceStage(state) {
  state.solveAt = 0;
  state.hintLevel = 0;
  if (state.stage === 1) {
    state.stage = 2;
    state.mirrorAngles = [...STAGE2_START];
    state.drawerCue = true;
    say(state, 'Lock 1 open. Take the prism from the drawer, set it on the rail, and split the beam: red, green and blue to their own sockets.', 8000);
  } else if (state.stage === 2) {
    state.stage = 3;
    state.mirrorAngles = [...STAGE3_START];
    state.lensCue = true;
    say(state, 'Lock 2 open. Take the Imprint Lens from the cabinet. The crystal wants white light — read the sun painting.', 8000);
  }
}

export const HINTS = {
  1: [
    'Drag the mirror to rotate it. The dial shows its angle; arrow keys fine-tune by 0.25°.',
    'The beam must pass between the shelf and the bookcase gap, up to the top socket.',
    'A mirror near 173° sends the beam to the top socket.',
  ],
  2: [
    'Click the prism in the drawer, then click the rail to place it. Drag it up and down; the lamp carriage follows.',
    'Red bends least, blue most. Mirror B (upper) serves red, mirror C green, mirror D blue.',
    'Try prism height 310 with mirror angles near B 173°, C 7°, D 17°.',
  ],
  3: [
    'The painting says it: sun = red + green = yellow; all colours together = white.',
    'Land red and green on the crystal together, then turn the brass imprint dial (or press I). The mirrors reset; your path stays.',
    'After imprinting yellow, aim blue with mirror D near 176°: afterglow + live blue = white.',
  ],
};

export function resetStage(state) {
  if (state.stage === 1) state.mirrorAngles[0] = 65;
  else if (state.stage === 2) { state.mirrorAngles = [...STAGE2_START]; state.prismY = 356; }
  else { state.mirrorAngles = [...STAGE3_START]; state.prismY = 356; }
  say(state, 'Mirrors reset to their starting angles.');
  sfx.sfxClick();
}

// ---------- input ----------

export function pickAt(state, x, y) {
  const d = LAYOUT.imprintDial;
  if (state.stage === 3 && Math.hypot(x - d.x, y - d.y) <= d.r + 8) return { kind: 'imprint' };
  if (state.stage === 3 && state.afterglow && Math.hypot(x - d.x, y - (d.y + 52)) <= 16) return { kind: 'clearImprint' };
  if (state.prismPlaced && Math.hypot(x - LAYOUT.prismRail.x, y - state.prismY) <= 30) return { kind: 'prism' };
  if (!state.prismPlaced && state.stage >= 2 && Math.abs(x - LAYOUT.prismRail.x) <= 26 && y >= LAYOUT.prismRail.yMin - 20 && y <= LAYOUT.prismRail.yMax + 20) return { kind: 'rail' };
  const stands = LAYOUT.mirrorStands;
  for (let i = stands.length - 1; i >= 0; i--) {
    const active = state.stage === 1 ? i === 0 : i > 0;
    if (!active) continue;
    if (Math.hypot(x - stands[i].x, y - stands[i].y) <= 52) return { kind: 'mirror', index: i };
  }
  const dr = LAYOUT.drawer;
  if (state.stage >= 2 && !state.hasPrism && x >= dr.x && x <= dr.x + dr.w && y >= dr.y && y <= dr.y + dr.h) return { kind: 'drawerPrism' };
  const cb = LAYOUT.cabinet;
  if (state.stage >= 3 && !state.hasLens && x >= cb.x && x <= cb.x + cb.w && y >= cb.y && y <= cb.y + cb.h) return { kind: 'cabinetLens' };
  const p = LAYOUT.painting;
  if (x >= p.x - 8 && x <= p.x + p.w + 8 && y >= p.y - 8 && y <= p.y + p.h + 8) return { kind: 'painting' };
  return null;
}

export function handleClick(state, pick, trace) {
  if (!pick) return;
  if (pick.kind === 'drawerPrism') {
    state.hasPrism = true; state.prismHeld = true; state.drawerCue = false;
    say(state, 'Prism taken. Click the rail to set it in the beam.');
    sfx.sfxPickup();
  } else if (pick.kind === 'cabinetLens') {
    state.hasLens = true; state.lensCue = false;
    say(state, 'Imprint Lens taken. Land colours on the crystal, then turn the brass dial: dashed beams are light the crystal remembers.', 7000);
    sfx.sfxPickup();
  } else if (pick.kind === 'rail') {
    if (state.hasPrism && !state.prismPlaced) {
      state.prismPlaced = true; state.prismHeld = false;
      say(state, 'The prism splits the white beam into red, green and blue. Drag it along the rail; aim the mirrors.');
      sfx.sfxPlace();
    } else if (!state.hasPrism) {
      say(state, 'An empty rail. The prism in the drawer would fit here.');
    }
  } else if (pick.kind === 'prism') {
    state.selected = 'prism';
  } else if (pick.kind === 'mirror') {
    state.selected = pick.index;
  } else if (pick.kind === 'imprint') {
    if (!state.hasLens) { say(state, 'The dial is dead without the Imprint Lens from the cabinet.'); sfx.sfxWrong(); }
    else imprintAfterglow(state, trace);
  } else if (pick.kind === 'clearImprint') {
    state.afterglow = null;
    say(state, 'Afterglow cleared. The crystal forgets.');
    sfx.sfxClick();
  } else if (pick.kind === 'painting') {
    say(state, 'Stained glass: a yellow sun over a rainbow. Sun = red + green. All colours together = white.', 6000);
    sfx.sfxClick();
  }
}
