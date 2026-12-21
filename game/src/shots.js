// shots.js — screenshot scene presets (?shot=cover|start|split|mix|escape).
// Dossier set (v2): cover = the completing instant: dashed afterglow
//   (red+green) + live blue land white on the crystal, door mid-open, HUD
//   still on lock 3; start = tutorial panel (BEND/SPLIT/REMEMBER) over the
//   live room; split = prism fan lighting all three sockets; mix = just
//   after imprinting: dashed memory paths hold yellow on the crystal while
//   live blue sits one nudge short. escape preset retained for players'
//   win screen but no longer in the dossier set (its banner was misread;
//   cover + tutorial teach and prove more per frame).

import { traceBeams } from './optics.js';
import { buildWorld } from './room.js';
import { freshState, snapshotCrystalBeams, SOLUTIONS } from './game.js';

export function shotState(name, now) {
  const s = freshState(now);
  s.started = true;
  s.frozen = true; // presets hold their moment: lock evaluation must not advance them
  s.startAt = now - 187000;
  if (name === 'start') {
    // v2 tutorial frame: the start panel (3-step how-to) over the live room,
    // white beam already firing so the panel teaches against real light.
    s.started = false;
    s.selected = -1; // no angle readout clutter behind the panel
    s.startAt = now;
    s.message = '';
    s.messageUntil = 0;
  } else if (name === 'split') {
    s.stage = 2;
    s.startAt = now - 161000; // 2:41 — earliest of the four frames' clocks
    s.hasPrism = true;
    s.prismPlaced = true;
    s.prismY = SOLUTIONS.stage2.prismY;
    s.mirrorAngles = [...SOLUTIONS.stage2.angles];
    s.selected = 1;
    s.message = 'Red, green, blue — each socket holds only its own colour.';
    s.messageUntil = now + 60000;
  } else if (name === 'mix') {
    // The imprint beat: red+green were just imprinted (dashed afterglow holds
    // yellow on the crystal) and the player is routing blue — mirror D sits
    // one nudge short (179° vs the 176.2° solution), blue passing just under
    // the crystal. Live red/green are parked clear of the (stage-3 inactive)
    // socket discs so no beam reads as delivered where it is not.
    s.stage = 3;
    s.startAt = now - 178000; // 2:58 — after split, before the cover instant
    s.hasPrism = true; s.hasLens = true;
    s.prismPlaced = true;
    s.prismY = SOLUTIONS.stage3A.prismY;
    s.mirrorAngles = [...SOLUTIONS.stage3A.angles];
    s.afterglow = snapshotCrystalBeams(traceBeams(buildWorld(s)));
    s.imprints = 1;
    s.mirrorAngles = [0, 175.5, 10, 179];
    s.selected = 3;
    s.message = 'Afterglow holds red + green. Blue is one nudge from the crystal.';
    s.messageUntil = now + 60000;
  } else if (name === 'cover' || name === 'escape') {
    s.stage = 3;
    s.hasPrism = true; s.hasLens = true;
    s.prismPlaced = true;
    s.prismY = SOLUTIONS.stage3A.prismY;
    s.mirrorAngles = [...SOLUTIONS.stage3A.angles];
    s.afterglow = snapshotCrystalBeams(traceBeams(buildWorld(s)));
    s.imprints = 1;
    // The completing configuration (stage3B family): dashed afterglow carries
    // red+green to the crystal, live blue lands via mirror D — total white.
    // B/C are parked a few degrees off the stage-2 socket angles so the live
    // red/green beams pass clear of the inactive socket discs instead of
    // crossing them unlit.
    s.mirrorAngles = [0, 175.5, 10, SOLUTIONS.stage3B.angles[3]];
    s.prismY = SOLUTIONS.stage3B.prismY;
    s.selected = 3;
    if (name === 'cover') {
      // The instant before the lock clicks: white complete, door mid-open,
      // HUD still on lock 3, clock 3:04 — one second before the escape
      // frame's frozen 3:05. v2: door a touch wider (0.55) so the win
      // reads even though the escape frame left the dossier set.
      s.doorOpen = 0.55;
      s.startAt = now - 184000;
    } else {
      s.escaped = true;
      s.escapeAt = now - 2000;
    }
    s.message = name === 'cover'
      ? 'Afterglow holds red + green. Live blue completes the white.'
      : 'Afterglow and live light meet: white. The crystal door opens.';
    s.messageUntil = now + 60000;
  }
  return s;
}
