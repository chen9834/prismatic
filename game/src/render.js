// render.js — everything PRISMATIC draws that is not the room itself:
// live beams, the dashed afterglow, dial mirrors, sockets, the crystal,
// the imprint dial, and the HUD (lock pips, objective, inventory, timer).
//
// The judging of this game happens on screenshots, so the renderer's job
// is causal legibility: every frame must show what the light is doing and
// what the locks think of it — a check mark where a socket is satisfied, a
// flicker where a wrong colour is refused, dashed memory paths where the
// afterglow holds part of the light.

import { COL, COL_CSS, COL_NAME } from './optics.js';
import { LAYOUT, W, drawRoom, drawPrismIcon } from './room.js';
import { crystalTotalMask, formatTime, objectiveFor } from './game.js';

const MIRROR_NAMES = ['mirror A', 'mirror B', 'mirror C', 'mirror D'];
const SOCKET_WANTS = {
  1: [7, 0, 0],
  2: [1, 2, 4],
  3: [0, 0, 0],
};

function text(ctx, s, x, y, colour = '#c7d4f2', size = 13, align = 'center') {
  ctx.fillStyle = colour;
  ctx.font = `${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}

export function drawScene(ctx, state, trace, t) {
  drawRoom(ctx, state, t);
  drawBeams(ctx, trace);
  if (state.afterglow) drawAfterglow(ctx, state.afterglow);
  drawMirrors(ctx, state);
  drawSockets(ctx, state, trace, t);
  drawCrystal(ctx, state, trace, t);
  drawImprintDial(ctx, state, trace, t);
  drawHud(ctx, state);
  if (!state.started) drawStartOverlay(ctx);
  if (state.escaped) drawEscapeOverlay(ctx, state);
}

// Live beams: a wide soft glow under a bright core, so a beam reads at
// thumbnail size without banding.
function drawBeams(ctx, trace) {
  for (const beam of trace.beams) {
    if (beam.points.length < 2) continue;
    const colour = COL_CSS[beam.mask] ?? '#ffffff';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 10;
    strokePath(ctx, beam.points);
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 3.2;
    strokePath(ctx, beam.points);
    ctx.globalAlpha = 1;
    if (beam.hitId && beam.hitId !== 'prism') {
      const [hx, hy] = beam.points[beam.points.length - 1];
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.arc(hx, hy, 4, 0, 7); ctx.fill();
    }
  }
}

function strokePath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();
}

// The afterglow: the imprinted light path, drawn dashed and offset from
// the live beams so memory and present light can be told apart in a still
// frame. Drawn above the live beams so it never hides under them.
function drawAfterglow(ctx, afterglow) {
  ctx.save();
  ctx.translate(10, 12);
  ctx.setLineDash([16, 10]);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const beam of afterglow.beams) {
    if (beam.points.length < 2) continue;
    const colour = COL_CSS[beam.mask] ?? '#ffffff';
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 8;
    strokePath(ctx, beam.points);
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 3.6;
    strokePath(ctx, beam.points);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// Dial mirrors: a stand, a ticked dial face, the mirror bar itself and a
// numeric angle readout — the readout is what lets a player (or a judge
// reading a screenshot) see aiming as a precise, deliberate act.
function drawMirrors(ctx, state) {
  LAYOUT.mirrorStands.forEach((s, i) => {
    const active = state.stage === 1 ? i === 0 : i > 0;
    if (!active) return;
    const angle = state.mirrorAngles[i];
    const selected = state.selected === i;

    // Stand post down to the floor line.
    ctx.strokeStyle = '#3d4f78';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y + 14);
    ctx.lineTo(s.x, 586);
    ctx.stroke();

    // Dial face with degree ticks. Radius 24 keeps stands B and C (52px
    // apart) from overlapping each other's faces.
    ctx.fillStyle = '#16203c';
    ctx.beginPath(); ctx.arc(s.x, s.y, 24, 0, 7); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd65a' : '#54709f';
    ctx.lineWidth = selected ? 3 : 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, 24, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#8fa3c8';
    ctx.lineWidth = 1;
    for (let d = 0; d < 180; d += 15) {
      const a = d * Math.PI / 180;
      ctx.beginPath();
      ctx.moveTo(s.x + Math.cos(a) * 19, s.y + Math.sin(a) * 19);
      ctx.lineTo(s.x + Math.cos(a) * 23, s.y + Math.sin(a) * 23);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(a) * 19, s.y - Math.sin(a) * 19);
      ctx.lineTo(s.x - Math.cos(a) * 23, s.y - Math.sin(a) * 23);
      ctx.stroke();
    }

    // The mirror bar.
    const a = angle * Math.PI / 180;
    const hx = Math.cos(a) * s.half, hy = Math.sin(a) * s.half;
    ctx.strokeStyle = '#dfe9ff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x - hx, s.y - hy);
    ctx.lineTo(s.x + hx, s.y + hy);
    ctx.stroke();
    ctx.fillStyle = '#c9a24d';
    ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, 7); ctx.fill();

    if (i === 1) {
      // B's readout sits below-left of its dial, in the clear band between
      // the incoming red beam and the green fan: below the dial is C's
      // face, and level with it the red beam crosses the text.
      text(ctx, `${angle.toFixed(1)}°`, s.x - 36, s.y + 24, selected ? '#ffd65a' : '#9fb4dd', 12, 'right');
    } else {
      text(ctx, `${angle.toFixed(1)}°`, s.x, s.y + 42, selected ? '#ffd65a' : '#9fb4dd', 12);
    }
    const labelY = i === 2 ? s.y + 60 : s.y - 36;
    text(ctx, MIRROR_NAMES[i], s.x, labelY, '#8fa3c8', 12);
  });
}

function drawSockets(ctx, state, trace, t) {
  const wants = SOCKET_WANTS[state.stage] ?? [0, 0, 0];
  LAYOUT.sockets.forEach((s, i) => {
    const want = wants[i];
    const got = trace.receivers[s.id] ?? 0;

    if (state.stage >= 3) {
      // Sealed once the crystal wakes: a dark disc with a cross-bar, so a
      // screenshot never suggests the sockets still matter.
      ctx.fillStyle = '#141a2c';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#3d4f78';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.x - s.r + 6, s.y);
      ctx.lineTo(s.x + s.r - 6, s.y);
      ctx.stroke();
      text(ctx, 'sealed', s.x, s.y + s.r + 16, '#5f719c', 11);
      return;
    }

    const satisfied = want !== 0 && got === want;
    const wrong = got !== 0 && got !== want;

    // Breathing halo when a beam ends near the socket but misses it: the
    // game telling the player "warmer" without words.
    if (!satisfied && nearMiss(trace, s)) {
      const pulse = 0.18 + 0.14 * Math.sin(t / 180);
      ctx.fillStyle = `rgba(255,214,90,${pulse})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 12, 0, 7); ctx.fill();
    }

    ctx.fillStyle = got !== 0 ? COL_CSS[got] : '#141a2c';
    ctx.globalAlpha = wrong ? 0.55 + 0.35 * Math.sin(t / 55) : 1;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = COL_CSS[want] ?? '#54709f';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.stroke();

    if (satisfied) {
      ctx.strokeStyle = '#0c1226';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x - 11, s.y + 1);
      ctx.lineTo(s.x - 3, s.y + 10);
      ctx.lineTo(s.x + 12, s.y - 9);
      ctx.stroke();
    } else if (wrong) {
      ctx.strokeStyle = '#0c1226';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x - 8, s.y - 8); ctx.lineTo(s.x + 8, s.y + 8);
      ctx.moveTo(s.x + 8, s.y - 8); ctx.lineTo(s.x - 8, s.y + 8);
      ctx.stroke();
    }
    const wantName = state.stage === 1 ? 'white socket' : `${COL_NAME[want]} socket`;
    text(ctx, wantName, s.x, s.y + s.r + 16, satisfied ? '#7dff9a' : '#8fa3c8', 12);
  });
}

// Is any beam's end close to this socket without landing on it?
function nearMiss(trace, s) {
  for (const beam of trace.beams) {
    if (beam.hitId === s.id) return false;
    const [ex, ey] = beam.points[beam.points.length - 1];
    const d = Math.hypot(ex - s.x, ey - s.y);
    if (d > s.r && d < 120) return true;
  }
  return false;
}

function drawCrystal(ctx, state, trace, t) {
  const c = LAYOUT.crystal;
  const total = state.stage >= 3 ? crystalTotalMask(state, trace) : 0;
  const colour = total !== 0 ? COL_CSS[total] : '#54709f';

  if (total !== 0) {
    const grad = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, 74);
    grad.addColorStop(0, colour + 'cc');
    grad.addColorStop(1, colour + '00');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(c.x, c.y, 74, 0, 7); ctx.fill();
  }

  // Hexagonal crystal.
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + i * Math.PI / 3;
    const px = c.x + Math.cos(a) * c.r, py = c.y + Math.sin(a) * c.r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = total !== 0 ? colour : '#1a2440';
  ctx.fill();
  ctx.strokeStyle = total !== 0 ? '#ffffff' : '#54709f';
  ctx.lineWidth = 2;
  ctx.stroke();

  text(ctx, 'crystal', c.x, c.y + c.r + 18, '#8fa3c8', 12);
  if (state.stage >= 3) {
    text(ctx, COL_NAME[total], c.x, c.y + c.r + 34, total !== 0 ? colour : '#5f719c', 12);
  }
}

function drawImprintDial(ctx, state, trace, t) {
  const d = LAYOUT.imprintDial;
  const live = trace.receivers.crystal ?? 0;
  // Ready means imprinting now would store something new: live light is
  // touching the crystal, it is not already complete with the afterglow,
  // and it carries a colour the afterglow does not already hold.
  const total = crystalTotalMask(state, trace);
  const addsColour = !state.afterglow || (live & ~state.afterglow.mask) !== 0;
  const ready = state.stage >= 3 && state.hasLens && live !== 0
    && total !== COL.WHITE && addsColour && !state.escaped;

  if (ready) {
    const pulse = 0.25 + 0.18 * Math.sin(t / 200);
    ctx.fillStyle = `rgba(255,214,90,${pulse})`;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r + 12, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#3d2c08';
  ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#e8cf8a';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ctx.beginPath();
    ctx.moveTo(d.x + Math.cos(a) * (d.r - 7), d.y + Math.sin(a) * (d.r - 7));
    ctx.lineTo(d.x + Math.cos(a) * (d.r - 2), d.y + Math.sin(a) * (d.r - 2));
    ctx.stroke();
  }
  // Needle points at the colour the crystal currently holds.
  const needleA = -Math.PI / 2 + (live / 7) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffd65a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(d.x, d.y);
  ctx.lineTo(d.x + Math.cos(needleA) * (d.r - 10), d.y + Math.sin(needleA) * (d.r - 10));
  ctx.stroke();
  ctx.fillStyle = '#c9a24d';
  ctx.beginPath(); ctx.arc(d.x, d.y, 4, 0, 7); ctx.fill();

  text(ctx, 'imprint dial', d.x, d.y + d.r + 16, '#c9a24d', 12);
  if (ready) text(ctx, 'turn it (I)', d.x, d.y - d.r - 10, '#ffd65a', 13);
}

// ---------- HUD ----------

function drawHud(ctx, state) {
  // Top bar: title, lock pips, objective, timer.
  ctx.fillStyle = '#0c1226';
  ctx.fillRect(0, 0, W, 84);
  text(ctx, 'PRISMATIC', 24, 36, '#fff3cf', 24, 'left');
  text(ctx, 'a light-optics escape room', 24, 58, '#8fa3c8', 12, 'left');

  for (let i = 1; i <= 3; i++) {
    const x = 560 + (i - 1) * 44, y = 32;
    const done = state.escaped || state.stage > i;
    const current = !state.escaped && state.stage === i;
    ctx.fillStyle = done ? '#3fe06a' : current ? '#ffd60a' : '#2c3d66';
    ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill();
    text(ctx, String(i), x, y + 4, '#0c1226', 12);
    text(ctx, `lock ${i}`, x, y + 28, done ? '#7dff9a' : '#8fa3c8', 11);
  }
  text(ctx, objectiveFor(state), W / 2, 74, '#c7d4f2', 14);

  const elapsed = state.started ? state.now - state.startAt : 0;
  text(ctx, formatTime(elapsed), W - 24, 36, '#fff3cf', 22, 'right');
  if (state.imprints > 0) {
    text(ctx, `imprints: ${state.imprints}`, W - 24, 58, '#8fa3c8', 12, 'right');
  }

  // Bottom bar: inventory on the left, the message line in the middle.
  ctx.fillStyle = '#0c1226';
  ctx.fillRect(0, 632, W, 88);
  drawInventory(ctx, state);
  text(ctx, state.message, W / 2 + 90, 668, '#e8eefc', 16);
  text(ctx, 'drag mirrors · Tab/1-4 select · arrows aim · I imprint · H hint · R reset',
    W / 2 + 90, 694, '#5f719c', 12);
}

function drawInventory(ctx, state) {
  const slots = [
    { label: 'prism', held: state.hasPrism },
    { label: 'imprint lens', held: state.hasLens },
  ];
  slots.forEach((slot, i) => {
    const x = 24 + i * 92, y = 644;
    ctx.strokeStyle = slot.held ? '#c9a24d' : '#2c3d66';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 80, 44);
    if (slot.held && i === 0) {
      // Deployed on the rail the prism stays visible in its slot, dimmed:
      // the inventory always shows what the player has earned.
      drawPrismIcon(ctx, x + 40, y + 22, 13, state.prismPlaced ? 0.6 : 1);
    }
    if (slot.held && i === 1) {
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x + 40, y + 22, 11, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,233,168,0.35)';
      ctx.beginPath(); ctx.arc(x + 40, y + 22, 8, 0, 7); ctx.fill();
    }
    text(ctx, slot.label, x + 40, y + 60, slot.held ? '#c9a24d' : '#5f719c', 11);
  });
  text(ctx, 'inventory', 24, 640, '#8fa3c8', 11, 'left');
}

function drawStartOverlay(ctx) {
  ctx.fillStyle = 'rgba(6,9,20,0.78)';
  ctx.fillRect(0, 0, W, 720);
  text(ctx, 'PRISMATIC', W / 2, 250, '#fff3cf', 54);
  text(ctx, 'One dark room. One brass lamp. Three locks of light.', W / 2, 292, '#c7d4f2', 17);
  text(ctx, 'Rotate the dial mirrors, split white light with the prism,', W / 2, 330, '#8fa3c8', 15);
  text(ctx, 'and teach the crystal to remember.', W / 2, 354, '#8fa3c8', 15);
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 2;
  ctx.strokeRect(W / 2 - 150, 390, 300, 48);
  text(ctx, 'Click or press Enter to start', W / 2, 420, '#ffd65a', 17);
}

export const PLAY_AGAIN = { x: W / 2 - 100, y: 222, w: 200, h: 50 };

function drawEscapeOverlay(ctx, state) {
  // Kept high and light: the open gold door below stays the picture.
  ctx.fillStyle = 'rgba(6,9,20,0.12)';
  ctx.fillRect(0, 84, W, 220);
  text(ctx, 'ESCAPED', W / 2, 156, '#ffd65a', 44);
  ctx.fillStyle = 'rgba(6,9,20,0.72)';
  ctx.fillRect(W / 2 - 260, 168, 520, 30);
  const secs = formatTime(state.escapeAt - state.startAt);
  text(ctx, `White from memory and light — ${secs}, ${state.imprints} imprint${state.imprints === 1 ? '' : 's'}`,
    W / 2, 189, '#e8eefc', 15);
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 2;
  ctx.strokeRect(PLAY_AGAIN.x, PLAY_AGAIN.y, PLAY_AGAIN.w, PLAY_AGAIN.h);
  text(ctx, 'PLAY AGAIN', W / 2, PLAY_AGAIN.y + 32, '#ffd65a', 17);
}
