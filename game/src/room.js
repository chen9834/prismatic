// room.js — PRISMATIC's one room: its layout numbers and its artwork.
//
// The whole game is a single 1280x720 frame: a brass lamp on the left, a
// stained-glass sun clue, a prism rail, four dial-mirror stands, three wall
// sockets, a bookcase shelf the first beam must bend around, a drawer, a
// cabinet, an imprint dial, a crystal and the door it opens. Everything is
// drawn flat and geometric — saturated beams on a dark room stay legible
// at thumbnail size and compress cleanly into screenshots.

export const W = 1280, H = 720;

export const LAYOUT = {
  bounds: { x: 44, y: 84, w: 1192, h: 548 },
  source: { x: 104, y: 356, dx: 1, dy: 0 },
  obstacles: [
    { x: 772, y: 120, w: 58, h: 70, kind: 'shelf' },
  ],
  mirrorStands: [
    { x: 430, y: 356, half: 38 },  // A: stage 1's single dial mirror
    { x: 660, y: 326, half: 44 },  // B: routes red from stage 2 on
    { x: 660, y: 378, half: 44 },  // C: routes green
    { x: 830, y: 520, half: 44 },  // D: routes blue
  ],
  prismRail: { x: 430, yMin: 196, yMax: 516, r: 17 },
  sockets: [
    { id: 'sockTop', x: 1150, y: 150, r: 32, want: 7 },
    { id: 'sockMid', x: 1150, y: 356, r: 32, want: 2 },
    { id: 'sockBot', x: 1150, y: 562, r: 32, want: 4 },
  ],
  crystal: { id: 'crystal', x: 1204, y: 252, r: 36 },
  door: { x: 1176, y: 428, w: 60, h: 204 },
  drawer: { x: 176, y: 548, w: 190, h: 84 },
  cabinet: { x: 452, y: 548, w: 150, h: 84 },
  painting: { x: 120, y: 116, w: 210, h: 140 },
  imprintDial: { x: 1052, y: 560, r: 34 },
};

// Build the tracer's world from the game state. Stage gates which mirrors
// and receivers are live: stage 1 is mirror A into the top socket alone;
// stage 2 swaps in stands B/C/D and all three sockets; stage 3 seals the
// sockets and wakes the crystal.
export function buildWorld(state) {
  const mirrors = LAYOUT.mirrorStands.map((s, i) => ({
    x: s.x, y: s.y, half: s.half,
    angle: state.mirrorAngles[i],
    active: state.stage === 1 ? i === 0 : i > 0,
  }));
  const receivers = LAYOUT.sockets.map((s, i) => ({
    id: s.id, x: s.x, y: s.y, r: s.r,
    active: state.stage === 1 ? i === 0 : state.stage === 2,
  }));
  receivers.push({
    id: 'crystal', x: LAYOUT.crystal.x, y: LAYOUT.crystal.y, r: LAYOUT.crystal.r,
    active: state.stage >= 3,
  });
  return {
    bounds: LAYOUT.bounds,
    // The lamp rides a carriage tied to the prism rail: once the prism is
    // placed, the beam leaves at the prism's height, so sliding the prism
    // is a real degree of freedom and not decoration.
    source: { ...LAYOUT.source, y: state.prismPlaced ? state.prismY : LAYOUT.source.y },
    mirrors,
    prism: { x: LAYOUT.prismRail.x, y: state.prismY, r: LAYOUT.prismRail.r, placed: state.prismPlaced },
    receivers,
    obstacles: LAYOUT.obstacles,
  };
}

// ---------- artwork ----------

function label(ctx, text, x, y, colour = '#8fa3c8', size = 12) {
  ctx.fillStyle = colour;
  ctx.font = `${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
}

export function drawRoom(ctx, state, t) {
  const b = LAYOUT.bounds;

  // Walls and floor: deep blue room, lighter floor band along the bottom.
  ctx.fillStyle = '#10182e';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#182544';
  ctx.fillRect(b.x, b.y + b.h - 46, b.w, 46);
  ctx.strokeStyle = '#2c3d66';
  ctx.lineWidth = 2;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y + b.h - 46);
  ctx.lineTo(b.x + b.w, b.y + b.h - 46);
  ctx.stroke();
  // Faint wall panels and floorboards: the room reads as a room, not a void,
  // while staying quiet enough that the beams own the frame.
  ctx.strokeStyle = 'rgba(84,112,159,0.32)';
  ctx.lineWidth = 2;
  for (const px of [360, 600, 840]) ctx.strokeRect(px, 108, 210, 150);
  ctx.strokeStyle = 'rgba(84,112,159,0.28)';
  ctx.beginPath();
  for (let fx = b.x + 60; fx < b.x + b.w; fx += 90) {
    ctx.moveTo(fx, b.y + b.h - 46);
    ctx.lineTo(fx - 18, b.y + b.h);
  }
  ctx.stroke();

  drawPainting(ctx, state);
  drawShelf(ctx);
  drawDrawerCabinet(ctx, state);
  drawDoor(ctx, state, t);
  drawLamp(ctx, state, t);
  drawRail(ctx, state);
}

// The plain-sight clue: a stained-glass sun over a rainbow arc, with the
// mixing rule written under it — red + green makes the yellow sun, and all
// three colours together make white.
function drawPainting(ctx, state) {
  const p = LAYOUT.painting;
  ctx.fillStyle = '#0c1226';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 3;
  ctx.strokeRect(p.x, p.y, p.w, p.h);

  const cx = p.x + p.w / 2, cy = p.y + 52;
  // Rainbow arc behind the sun.
  const arcCols = ['#ff4438', '#ffb02e', '#ffd60a', '#3fe06a', '#3f8cff'];
  arcCols.forEach((c, i) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy + 26, 62 - i * 6, Math.PI, 0);
    ctx.stroke();
  });
  // The sun itself is yellow: red + green, as the caption says.
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath(); ctx.arc(cx, cy, 20, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 25, cy + Math.sin(a) * 25);
    ctx.lineTo(cx + Math.cos(a) * 33, cy + Math.sin(a) * 33);
    ctx.stroke();
  }
  if (!state.frozen) label(ctx, 'sun = red + green · all colours = white', cx, p.y + p.h - 12, '#d8c98a', 10);
  if (state.coverBanner) {
    ctx.fillStyle = '#ffd60a';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('red + green = yellow', cx, p.y + p.h + 32);
  }
}

// The bookcase shelf the first white beam has to bend around.
function drawShelf(ctx) {
  for (const ob of LAYOUT.obstacles) {
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
    ctx.strokeStyle = '#6b4e2e';
    ctx.lineWidth = 2;
    ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
    const spines = ['#7a3b2e', '#2e5a7a', '#4d7a2e', '#7a6a2e', '#5a2e7a'];
    spines.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(ob.x + 5 + i * 10, ob.y + 8, 8, ob.h - 26);
    });
    ctx.fillStyle = '#6b4e2e';
    ctx.fillRect(ob.x + 3, ob.y + ob.h - 14, ob.w - 6, 4);
    label(ctx, 'shelf', ob.x + ob.w / 2, ob.y - 6);
  }
}

function drawDrawerCabinet(ctx, state) {
  const d = LAYOUT.drawer, c = LAYOUT.cabinet;

  // Drawer: shut until lock 1 opens it; then a dark cavity shows and the
  // prism waits inside until the player takes it.
  ctx.fillStyle = '#241a10';
  ctx.fillRect(d.x, d.y, d.w, d.h);
  ctx.strokeStyle = '#6b4e2e';
  ctx.lineWidth = 2;
  ctx.strokeRect(d.x, d.y, d.w, d.h);
  if (state.stage >= 2) {
    ctx.fillStyle = '#0a0d18';
    ctx.fillRect(d.x + 8, d.y + 6, d.w - 16, 22);
    ctx.fillStyle = '#4a3620';
    ctx.fillRect(d.x + 8, d.y + 28, d.w - 16, d.h - 34);
    if (!state.hasPrism) drawPrismIcon(ctx, d.x + d.w / 2, d.y + 17, 11, 1);
  } else {
    ctx.fillStyle = '#4a3620';
    ctx.fillRect(d.x + 8, d.y + 8, d.w - 16, d.h - 16);
  }
  ctx.fillStyle = '#c9a24d';
  ctx.beginPath(); ctx.arc(d.x + d.w / 2, d.y + d.h - 16, 4, 0, 7); ctx.fill();
  if (!state.frozen) label(ctx, 'drawer', d.x + d.w / 2, d.y + d.h + 16);

  // Cabinet: opens at lock 2 with two ajar doors; the Imprint Lens glows
  // inside until taken.
  ctx.fillStyle = '#1c1409';
  ctx.fillRect(c.x, c.y, c.w, c.h);
  ctx.strokeStyle = '#6b4e2e';
  ctx.strokeRect(c.x, c.y, c.w, c.h);
  if (state.stage >= 3) {
    ctx.fillStyle = '#0a0d18';
    ctx.fillRect(c.x + 10, c.y + 8, c.w - 20, c.h - 16);
    ctx.fillStyle = '#4a3620';
    ctx.fillRect(c.x + 2, c.y + 4, 16, c.h - 8);
    ctx.fillRect(c.x + c.w - 18, c.y + 4, 16, c.h - 8);
    if (!state.hasLens) {
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(c.x + c.w / 2, c.y + c.h / 2, 12, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,233,168,0.35)';
      ctx.beginPath(); ctx.arc(c.x + c.w / 2, c.y + c.h / 2, 9, 0, 7); ctx.fill();
    }
  } else {
    ctx.fillStyle = '#4a3620';
    ctx.fillRect(c.x + 8, c.y + 8, c.w / 2 - 12, c.h - 16);
    ctx.fillRect(c.x + c.w / 2 + 4, c.y + 8, c.w / 2 - 12, c.h - 16);
  }
  if (!state.frozen) label(ctx, 'cabinet', c.x + c.w / 2, c.y + c.h + 16);
}

// A small glass triangle, used in the drawer, on the rail and in the HUD.
export function drawPrismIcon(ctx, x, y, r, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.9, y + r * 0.75);
  ctx.lineTo(x - r * 0.9, y + r * 0.75);
  ctx.closePath();
  ctx.fillStyle = 'rgba(190,225,255,0.5)';
  ctx.fill();
  ctx.strokeStyle = '#cfe9ff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawDoor(ctx, state, t) {
  const d = LAYOUT.door;
  const open = state.doorOpen !== undefined ? state.doorOpen
    : state.escaped ? Math.min(1, (state.now - state.escapeAt) / 900) : 0;

  // The doorway: darkness while shut, gold light spilling out as it opens.
  ctx.fillStyle = open > 0 ? '#3d2c08' : '#0a0d18';
  ctx.fillRect(d.x, d.y, d.w, d.h);
  if (open > 0) {
    const grad = ctx.createLinearGradient(d.x, d.y, d.x + d.w, d.y);
    grad.addColorStop(0, `rgba(255,214,90,${0.25 + 0.65 * open})`);
    grad.addColorStop(1, `rgba(255,240,190,${0.55 + 0.45 * open})`);
    ctx.fillStyle = grad;
    ctx.fillRect(d.x, d.y, d.w * open + 6, d.h);
  }
  // The remaining slab slides right as the door opens; the knob rides it
  // and disappears with it once the door is fully open.
  if (open < 0.98) {
    const slabW = d.w * (1 - open);
    ctx.fillStyle = '#2c3d66';
    ctx.fillRect(d.x + d.w - slabW, d.y, slabW, d.h);
    ctx.strokeStyle = '#54709f';
    ctx.lineWidth = 2;
    ctx.strokeRect(d.x + d.w - slabW, d.y, slabW, d.h);
    ctx.fillStyle = '#c9a24d';
    ctx.beginPath(); ctx.arc(d.x + d.w - slabW + 9, d.y + d.h / 2, 4, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = '#54709f';
  ctx.lineWidth = 2;
  ctx.strokeRect(d.x, d.y, d.w, d.h);
  // Dark backing so a parked beam crossing here cannot strike the word out.
  ctx.fillStyle = 'rgba(12,18,38,0.85)';
  ctx.fillRect(d.x + d.w / 2 - 22, d.y - 21, 44, 17);
  label(ctx, 'EXIT', d.x + d.w / 2, d.y - 10, open > 0 ? '#ffd65a' : '#8fa3c8', 20);
}

function drawLamp(ctx, state, t) {
  const s = { ...LAYOUT.source, y: state.prismPlaced ? state.prismY : LAYOUT.source.y };
  // Soft radial glow so the lamp reads as the room's light source; a
  // gradient has no hard disc edge to catch the eye.
  const lampR = 46 + 4 * Math.sin(t / 240);
  const grad = ctx.createRadialGradient(s.x, s.y, 6, s.x, s.y, lampR);
  grad.addColorStop(0, 'rgba(255,243,207,0.5)');
  grad.addColorStop(1, 'rgba(255,243,207,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(s.x, s.y, lampR, 0, 7); ctx.fill();

  // Brass housing with a bright aperture the beam leaves from.
  ctx.fillStyle = '#8a6a2f';
  ctx.fillRect(s.x - 26, s.y - 16, 34, 32);
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 2;
  ctx.strokeRect(s.x - 26, s.y - 16, 34, 32);
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(s.x + 6, s.y, 6, 0, 7); ctx.fill();
  if (!state.frozen) label(ctx, 'lamp', s.x - 16, s.y + 48);
}

function drawRail(ctx, state) {
  const r = LAYOUT.prismRail;
  ctx.strokeStyle = '#54709f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(r.x, r.yMin);
  ctx.lineTo(r.x, r.yMax);
  ctx.stroke();
  ctx.fillStyle = '#54709f';
  ctx.fillRect(r.x - 12, r.yMin - 4, 24, 5);
  ctx.fillRect(r.x - 12, r.yMax, 24, 5);
  label(ctx, 'prism rail', r.x, r.yMin - 12);
  if (state.prismPlaced) {
    drawPrismIcon(ctx, r.x, state.prismY, r.r, 1);
  } else if (state.hasPrism) {
    // A ghost prism marks where the rail wants the real one.
    drawPrismIcon(ctx, r.x, state.prismY, r.r, 0.3 + 0.15 * Math.sin(state.now / 300));
    label(ctx, 'place the prism', r.x, state.prismY + 36, '#cfe9ff');
  }
}

// The tutorial build's renderer asks for the prism by this name; it is
// the same glass triangle, breathing gently with the room clock.
export function drawPrismShape(ctx, x, y, r, now) {
  drawPrismIcon(ctx, x, y, r, 0.85 + 0.15 * Math.sin(now / 300));
}
