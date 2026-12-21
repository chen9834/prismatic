// room.js — PRISMATIC room layout and artwork.
// One dark room, drawn flat and geometric so screenshots stay crisp:
// a brass lamp on the left, a stained-glass sun clue, dial mirrors on stands,
// a prism rail, three wall sockets, a bookcase, and the crystal door.

export const W = 1280, H = 720;

export const LAYOUT = {
  bounds: { x: 44, y: 84, w: 1192, h: 548 },
  source: { x: 104, y: 356, dx: 1, dy: 0 },
  obstacles: [
    { x: 772, y: 120, w: 58, h: 70, kind: 'shelf' },
  ],
  mirrorStands: [
    { x: 430, y: 356, half: 38 },   // stand A (stage 1 only)
    { x: 660, y: 326, half: 44 },   // stand B (stage 2+, routes red)
    { x: 660, y: 378, half: 44 },   // stand C (stage 2+, routes green)
    { x: 830, y: 520, half: 44 },   // stand D (stage 2+, routes blue)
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
  receivers.push({ id: 'crystal', x: LAYOUT.crystal.x, y: LAYOUT.crystal.y, r: LAYOUT.crystal.r, active: state.stage >= 3 });
  return {
    bounds: LAYOUT.bounds,
    // The lamp carriage slides with the prism rail: once the prism is placed,
    // the beam height follows it, so prism position is a real degree of freedom.
    source: { ...LAYOUT.source, y: state.prismPlaced ? state.prismY : LAYOUT.source.y },
    mirrors,
    prism: { x: LAYOUT.prismRail.x, y: state.prismY, r: LAYOUT.prismRail.r, placed: state.prismPlaced },
    receivers,
    obstacles: LAYOUT.obstacles,
  };
}

// ---------- drawing ----------

export function drawRoom(ctx, state, t) {
  const b = LAYOUT.bounds;
  // walls and floor
  ctx.fillStyle = '#101623';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#182136';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#131c2e';
  ctx.fillRect(b.x, b.y + b.h - 96, b.w, 96);
  ctx.strokeStyle = 'rgba(120,150,210,0.10)';
  ctx.lineWidth = 1;
  for (let x = b.x + 80; x < b.x + b.w; x += 80) {
    ctx.beginPath(); ctx.moveTo(x, b.y + b.h - 96); ctx.lineTo(x - 26, b.y + b.h); ctx.stroke();
  }
  ctx.strokeStyle = '#2c3a58';
  ctx.lineWidth = 3;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  // wall panels
  ctx.strokeStyle = 'rgba(120,150,210,0.14)';
  ctx.lineWidth = 2;
  for (const px of [380, 620, 900]) ctx.strokeRect(px, b.y + 18, 190, 150);

  drawPainting(ctx, state);
  drawBookcase(ctx);
  drawDrawerCabinet(ctx, state);
  drawDoor(ctx, state, t);
  drawLamp(ctx, t, state);
  drawRail(ctx, state);
}

function drawPainting(ctx, state) {
  const p = LAYOUT.painting;
  ctx.fillStyle = '#3a2c18';
  ctx.fillRect(p.x - 8, p.y - 8, p.w + 16, p.h + 16);
  ctx.fillStyle = '#1b2a4a';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  // stained-glass sun: the plain-sight clue. Yellow sun (red+green) over a rainbow arc.
  const cx = p.x + p.w / 2, cy = p.y + 58;
  const glow = state.stage >= 3 ? 0.25 + 0.1 * Math.sin(state.now / 300) : 0.12;
  ctx.fillStyle = `rgba(255,214,10,${glow})`;
  ctx.beginPath(); ctx.arc(cx, cy, 44, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath(); ctx.arc(cx, cy, 26, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
    ctx.lineTo(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42);
    ctx.stroke();
  }
  const arcCols = ['#ff4438', '#ffd60a', '#3fe06a', '#3f8cff'];
  arcCols.forEach((c, i) => {
    ctx.strokeStyle = c; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, p.y + p.h - 6, 74 - i * 9, Math.PI, 2 * Math.PI); ctx.stroke();
  });
  ctx.fillStyle = '#cfe0ff';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('sun = red + green · all colours = white', cx, p.y + p.h - 12);
}

function drawBookcase(ctx) {
  for (const ob of LAYOUT.obstacles) {
    ctx.fillStyle = '#2a1f14';
    ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
    ctx.strokeStyle = '#4a3820'; ctx.lineWidth = 3;
    ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
    const cols = ['#7a3b2e', '#2e5a7a', '#3f7a4a', '#7a6a2e', '#5a2e7a'];
    const rows = Math.floor(ob.h / 44);
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = cols[(r * 4 + i) % cols.length];
        ctx.fillRect(ob.x + 7 + i * 12, ob.y + 8 + r * 44, 9, 32);
      }
      ctx.fillStyle = '#4a3820';
      ctx.fillRect(ob.x + 3, ob.y + 42 + r * 44, ob.w - 6, 3);
    }
  }
}

function drawDrawerCabinet(ctx, state) {
  const d = LAYOUT.drawer, c = LAYOUT.cabinet;
  ctx.fillStyle = '#241a10';
  ctx.fillRect(d.x, d.y, d.w, d.h);
  ctx.fillRect(c.x, c.y, c.w, c.h);
  ctx.strokeStyle = '#54402a'; ctx.lineWidth = 3;
  ctx.strokeRect(d.x, d.y, d.w, d.h);
  ctx.strokeRect(c.x, c.y, c.w, c.h);
  // drawer face: slides open when lock 1 is solved, dark interior gap on top
  // so the opened state reads at thumbnail size
  const open1 = state.stage >= 2 ? 1 : 0;
  if (open1) {
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(d.x + 10, d.y + 8, d.w - 20, 22);
    ctx.strokeStyle = '#6a5232'; ctx.lineWidth = 2;
    ctx.strokeRect(d.x + 10, d.y + 8, d.w - 20, 22);
  }
  ctx.fillStyle = '#31241a';
  ctx.fillRect(d.x + 10, d.y + 12 + open1 * 26, d.w - 20, 30);
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath(); ctx.arc(d.x + d.w / 2, d.y + 27 + open1 * 26, 5, 0, 7); ctx.fill();
  if (state.stage >= 2 && !state.hasPrism) drawPrismShape(ctx, d.x + d.w / 2, d.y + 24, 15, state.now);
  // cabinet: opens when lock 2 is solved, holds the Imprint Lens
  if (state.stage >= 3) {
    // ajar doors: dark interior with two side panels, lens glow while unclaimed
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(c.x + 10, c.y + 12, c.w - 20, 60);
    ctx.fillStyle = '#31241a';
    ctx.fillRect(c.x + 10, c.y + 12, 16, 60);
    ctx.fillRect(c.x + c.w - 26, c.y + 12, 16, 60);
    ctx.strokeStyle = '#6a5232'; ctx.lineWidth = 2;
    ctx.strokeRect(c.x + 10, c.y + 12, c.w - 20, 60);
  } else {
    ctx.fillStyle = '#31241a';
    ctx.fillRect(c.x + 10, c.y + 12, c.w - 20, 60);
  }
  if (state.stage >= 3 && !state.hasLens) {
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(c.x + c.w / 2, c.y + 42, 14, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,214,10,0.35)';
    ctx.beginPath(); ctx.arc(c.x + c.w / 2, c.y + 42, 14, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('drawer', d.x + d.w / 2, d.y + d.h + 16);
  ctx.fillText('cabinet', c.x + c.w / 2, c.y + c.h + 16);
}

function drawDoor(ctx, state, t) {
  const d = LAYOUT.door;
  const open = state.doorOpen !== undefined ? state.doorOpen : state.escaped ? Math.min(1, (state.now - state.escapeAt) / 900) : 0;
  ctx.fillStyle = '#0c1220';
  ctx.fillRect(d.x, d.y, d.w, d.h);
  if (open > 0) {
    const g = ctx.createLinearGradient(d.x, 0, d.x + d.w, 0);
    g.addColorStop(0, 'rgba(255,243,207,0.95)');
    g.addColorStop(1, 'rgba(255,214,10,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(d.x, d.y, d.w * open, d.h);
  }
  ctx.fillStyle = '#3d2c1a';
  ctx.fillRect(d.x + d.w * open, d.y, d.w * (1 - open), d.h);
  ctx.strokeStyle = '#6a5232'; ctx.lineWidth = 3;
  ctx.strokeRect(d.x, d.y, d.w, d.h);
  // knob rides the remaining door slab; once fully open there is no slab
  if (open < 0.98) {
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath(); ctx.arc(d.x + 12 + d.w * open, d.y + d.h / 2, 5, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', d.x + d.w / 2, d.y - 12);
}

function drawLamp(ctx, t, state) {
  const s = { ...LAYOUT.source, y: state && state.prismPlaced ? state.prismY : LAYOUT.source.y };
  // carriage rail on the left wall
  ctx.strokeStyle = '#41557e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(s.x - 19, 180); ctx.lineTo(s.x - 19, 532); ctx.stroke();
  const lampR = 46 + 4 * Math.sin(t / 240);
  const lg = ctx.createRadialGradient(s.x, s.y, 6, s.x, s.y, lampR);
  lg.addColorStop(0, 'rgba(255,243,207,0.28)');
  lg.addColorStop(1, 'rgba(255,243,207,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(s.x, s.y, lampR, 0, 7); ctx.fill();
  ctx.fillStyle = '#8a6a34';
  ctx.fillRect(s.x - 34, s.y - 26, 30, 52);
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(s.x, s.y, 13, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3;
  ctx.strokeRect(s.x - 34, s.y - 26, 30, 52);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('lamp', s.x - 16, s.y + 48);
}

function drawRail(ctx, state) {
  const r = LAYOUT.prismRail;
  ctx.strokeStyle = '#41557e'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(r.x, r.yMin - 14); ctx.lineTo(r.x, r.yMax + 14); ctx.stroke();
  ctx.fillStyle = '#41557e';
  ctx.beginPath(); ctx.arc(r.x, r.yMin - 14, 6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(r.x, r.yMax + 14, 6, 0, 7); ctx.fill();
  if (!state.prismPlaced && state.stage >= 2) {
    ctx.strokeStyle = 'rgba(160,190,255,0.5)';
    ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(r.x, state.prismY, r.r + 5, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function drawPrismShape(ctx, x, y, r, now) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(190,220,255,0.28)';
  ctx.strokeStyle = '#bfe0ff'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.95, r * 0.75);
  ctx.lineTo(-r * 0.95, r * 0.75);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  const cols = ['#ff4438', '#ffd60a', '#3fe06a', '#3f8cff'];
  cols.forEach((c, i) => {
    ctx.strokeStyle = c; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4 + i * 3, r * 0.4);
    ctx.lineTo(r * 0.55, r * 0.62 - i * 3);
    ctx.stroke();
  });
  ctx.restore();
}
