// render.js — PRISMATIC drawing: beams, dial mirrors, sockets, the crystal
// dual receiver, inventory, and overlays. Flat saturated geometry on a dark
// room so screenshots stay crisp and readable at thumbnail size.

import { COL_CSS, COL_NAME } from './optics.js';
import { W, H, LAYOUT, drawRoom, drawPrismShape } from './room.js';
import { crystalTotalMask } from './game.js';

const AFTERGLOW_CSS = '#ffeeb0'; // v3: warm near-white dashed memory light; live beams stay saturated

export function drawBeams(ctx, state, trace) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const b of trace.beams) {
    strokeBeam(ctx, b.points, COL_CSS[b.colour], 14, 0.18, null);
    strokeBeam(ctx, b.points, COL_CSS[b.colour], 5.2, 0.97, null);
    strokeBeam(ctx, b.points, '#ffffff', 1.5, 0.55, null);
  }
  if (state.afterglow) {
    // memory path drawn OVER the live beams: wide faint dashed halo + dashed
    // core, offset so the remembered route stays readable even at thumbnail
    // size where a live beam runs along the same route
    ctx.save();
    ctx.translate(10, 12);
    for (const b of state.afterglow.beams) strokeBeam(ctx, b.points, AFTERGLOW_CSS, 15, 0.22, [24, 13]);
    for (const b of state.afterglow.beams) strokeBeam(ctx, b.points, AFTERGLOW_CSS, 6.8, 0.97, [24, 13]);
    ctx.restore();
  }
}

function strokeBeam(ctx, points, css, width, alpha, dash) {
  ctx.save();
  ctx.strokeStyle = css;
  ctx.lineWidth = width;
  ctx.globalAlpha = alpha;
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();
  ctx.restore();
}

export function drawMirrors(ctx, state) {
  LAYOUT.mirrorStands.forEach((s, i) => {
    const active = state.stage === 1 ? i === 0 : i > 0;
    if (!active) return;
    const ang = state.mirrorAngles[i];
    const selected = state.selected === i;
    const hover = state.hover && state.hover.kind === 'mirror' && state.hover.index === i;
    // dial ring with degree ticks (compact: stands B and C sit close together)
    ctx.strokeStyle = selected ? '#ffd60a' : hover ? '#7fa0d8' : '#41557e';
    ctx.lineWidth = selected ? 3 : 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, 27, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,190,255,0.55)';
    ctx.lineWidth = 1.5;
    for (let dgr = 0; dgr < 360; dgr += 15) {
      const a = dgr * Math.PI / 180;
      const r1 = dgr % 45 === 0 ? 20 : 23;
      ctx.beginPath();
      ctx.moveTo(s.x + Math.cos(a) * r1, s.y + Math.sin(a) * r1);
      ctx.lineTo(s.x + Math.cos(a) * 27, s.y + Math.sin(a) * 27);
      ctx.stroke();
    }
    // stand
    ctx.fillStyle = '#2a3854';
    ctx.beginPath(); ctx.arc(s.x, s.y, 10, 0, 7); ctx.fill();
    // mirror bar
    const t = ang * Math.PI / 180;
    const ux = Math.cos(t) * s.half, uy = Math.sin(t) * s.half;
    ctx.strokeStyle = '#dfeaff';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(s.x - ux, s.y - uy); ctx.lineTo(s.x + ux, s.y + uy); ctx.stroke();
    ctx.strokeStyle = '#8fb8ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(s.x - ux, s.y - uy); ctx.lineTo(s.x + ux, s.y + uy); ctx.stroke();
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath(); ctx.arc(s.x, s.y, 4.5, 0, 7); ctx.fill();
    // label + angle readout (B's label goes above so the close B/C dials stay readable)
    if (!state.frozen) {
    ctx.fillStyle = '#cfe0ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`mirror ${'ABCD'[i]}`, s.x, i === 1 ? s.y - 40 : s.y + 52);
    }
    if ((selected || hover) && !state.frozen) {
      ctx.fillStyle = '#ffd60a';
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillText(`${ang.toFixed(1)}°`, s.x + 44, s.y - 30);
    }
  });
}

function beamProximity(trace, colour, tx, ty) {
  let best = 1e9;
  for (const b of trace.beams) {
    if (b.colour !== colour) continue;
    for (let i = 0; i + 1 < b.points.length; i++) {
      const [ax, ay] = b.points[i], [bx, by] = b.points[i + 1];
      const ex = bx - ax, ey = by - ay;
      const L2 = ex * ex + ey * ey || 1;
      let u = ((tx - ax) * ex + (ty - ay) * ey) / L2;
      u = Math.max(0, Math.min(1, u));
      best = Math.min(best, Math.hypot(tx - (ax + u * ex), ty - (ay + u * ey)));
    }
  }
  return best;
}

export function drawSockets(ctx, state, trace) {
  const wants = state.stage === 1 ? [7, 0, 0] : state.stage === 2 ? [1, 2, 4] : [1, 2, 4];
  LAYOUT.sockets.forEach((s, i) => {
    const want = wants[i];
    const got = trace.hits[s.id] || 0;
    const active = state.stage === 1 ? i === 0 : state.stage === 2;
    // Stage 3: sockets are sealed (lock 2 done). Draw them dark with no
    // wanted-colour pip or colour label so a beam crossing a socket disc
    // never reads as a live target the game ignores.
    const sealed = state.stage >= 3;
    const lit = active && got === want;
    const wrong = active && got !== 0 && got !== want;
    // proximity hint: rim breathes when the wanted colour passes close
    if (active && !lit) {
      const d = beamProximity(trace, want === 7 ? 7 : want, s.x, s.y);
      if (d < 60) {
        ctx.strokeStyle = COL_CSS[want];
        ctx.globalAlpha = 0.25 + 0.2 * Math.sin(state.now / 160);
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 7, 0, 7); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    ctx.fillStyle = sealed ? '#10182b' : '#1a2742';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    ctx.strokeStyle = lit ? COL_CSS[want] : wrong ? '#ff5544' : sealed ? '#2a3854' : '#41557e';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.stroke();
    if (sealed) {
      // sealed cap: a dim cross-bar so the disc reads as closed, not a target
      ctx.strokeStyle = '#3a4a6e'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x - s.r + 8, s.y); ctx.lineTo(s.x + s.r - 8, s.y);
      ctx.stroke();
    }
    if (got && !sealed) {
      ctx.fillStyle = COL_CSS[got];
      ctx.globalAlpha = wrong ? 0.45 + 0.3 * Math.sin(state.now / 70) : 0.9;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r - 8, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // wanted-colour pip (live targets only)
    if (!sealed) {
      ctx.fillStyle = COL_CSS[want];
      ctx.beginPath(); ctx.arc(s.x, s.y - s.r - 12, 5, 0, 7); ctx.fill();
    }
    if (!state.frozen) {
    ctx.fillStyle = sealed ? '#7d8fb3' : '#cfe0ff';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sealed ? 'sealed' : state.stage === 1 && i === 0 ? 'white socket' : state.stage === 1 ? 'socket' : `${COL_NAME[want]} socket`, s.x, s.y + s.r + 16);
    }
    if (lit) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x - 13, s.y); ctx.lineTo(s.x - 3, s.y + 11); ctx.lineTo(s.x + 14, s.y - 11);
      ctx.stroke();
    }
  });
}

export function drawCrystal(ctx, state, trace) {
  const c = { ...LAYOUT.crystal, r: state.stage >= 3 ? 52 : LAYOUT.crystal.r }; // v3 visual only; receiver unchanged
  const total = crystalTotalMask(state, trace);
  const bits = (total & 1 ? 1 : 0) + (total & 2 ? 1 : 0) + (total & 4 ? 1 : 0);
  if (state.stage >= 3) {
    // radial gradient glow: fades to transparent so the disc edge never reads
    // as a flat gray blob and the canvas-edge clip stays invisible
    const R = c.r + 44 + bits * 12;
    const g = ctx.createRadialGradient(c.x, c.y, c.r * 0.4, c.x, c.y, R);
    g.addColorStop(0, `rgba(255,243,207,${0.14 + bits * 0.10})`);
    g.addColorStop(1, 'rgba(255,243,207,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, 7); ctx.fill();
  }
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.fillStyle = total ? COL_CSS[total] : '#22345c';
  ctx.globalAlpha = state.stage >= 3 ? 0.92 : 0.5;
  ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 - Math.PI / 2;
    const px = Math.cos(a) * c.r, py = Math.sin(a) * c.r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -c.r); ctx.lineTo(0, c.r); ctx.stroke();
  ctx.restore();
  if (!state.frozen) {
  ctx.fillStyle = '#cfe0ff';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('crystal', c.x - c.r - 10, c.y + 4);
  }
  ctx.textAlign = 'center';
  if (state.stage >= 3) {
    if (!state.frozen) {
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = total === 7 ? '#fff3cf' : '#8fa3c8';
    ctx.fillText(total ? COL_NAME[total] : 'dark', c.x, c.y + c.r + 18);
    }
    // holding pips (v2): R/G/B dots under the crystal — pale ring = colour
    // held by remembered (afterglow) light, solid = live light on it now.
    // Reads as three colour dots even at thumbnail size.
    const held = state.afterglow ? state.afterglow.mask : 0;
    const liveNow = trace.hits.crystal || 0;
    const pipCols = [1, 2, 4];
    pipCols.forEach((bit, i) => {
      const px = c.x - 38 + i * 38, py = c.y + c.r + 24;
      if (held & bit) {
        ctx.strokeStyle = AFTERGLOW_CSS; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(px, py, 12, 0, 7); ctx.stroke();
        ctx.fillStyle = COL_CSS[bit]; ctx.globalAlpha = 0.55;
        ctx.beginPath(); ctx.arc(px, py, 8, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (liveNow & bit) {
        ctx.fillStyle = COL_CSS[bit];
        ctx.beginPath(); ctx.arc(px, py, 11, 0, 7); ctx.fill();
      } else {
        ctx.strokeStyle = '#41557e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px, py, 11, 0, 7); ctx.stroke();
      }
    });
    if (held && !state.frozen) {
      ctx.fillStyle = AFTERGLOW_CSS;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`holding: ${COL_NAME[held]}`, c.x - c.r - 10, c.y + 22);
      ctx.textAlign = 'center';
    }
  }
}

export function drawImprintDial(ctx, state, trace) {
  if (state.stage < 3) return;
  const d = LAYOUT.imprintDial;
  const live = trace.hits.crystal || 0;
  const ready = state.hasLens && live !== 0 && !state.afterglow;
  ctx.fillStyle = '#241a10';
  ctx.beginPath(); ctx.arc(d.x, d.y, d.r + 10, 0, 7); ctx.fill();
  ctx.strokeStyle = ready ? '#ffd60a' : '#6a5232';
  ctx.lineWidth = ready ? 3.5 : 2.5;
  ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ctx.beginPath();
    ctx.moveTo(d.x + Math.cos(a) * (d.r - 8), d.y + Math.sin(a) * (d.r - 8));
    ctx.lineTo(d.x + Math.cos(a) * d.r, d.y + Math.sin(a) * d.r);
    ctx.stroke();
  }
  ctx.fillStyle = state.afterglow ? AFTERGLOW_CSS : '#c9a86a';
  ctx.beginPath(); ctx.arc(d.x, d.y, 9, 0, 7); ctx.fill();
  if (!state.frozen) {
  ctx.fillStyle = '#cfe0ff';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('imprint dial', d.x - d.r - 14, d.y - 2);
  ctx.fillStyle = AFTERGLOW_CSS;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('remembered light', d.x - d.r - 14, d.y + 14);
  }
  ctx.textAlign = 'center';
  if (ready) {
    ctx.fillStyle = '#ffd60a';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('turn it (I)', d.x, d.y - d.r - 14);
  }
  if (state.afterglow) {
    ctx.strokeStyle = '#ff8877'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(d.x, d.y + 52, 13, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ff8877';
    ctx.font = '700 11px system-ui, sans-serif';
    if (!state.frozen) ctx.fillText('clear', d.x, d.y + 84);
  }
}

export function drawPrism(ctx, state) {
  if (state.prismPlaced) {
    if (state.selected === 'prism') {
      ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(LAYOUT.prismRail.x, state.prismY, 30, 0, 7); ctx.stroke();
    }
    drawPrismShape(ctx, LAYOUT.prismRail.x, state.prismY, LAYOUT.prismRail.r, state.now);
    ctx.fillStyle = '#cfe0ff';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    if (!state.frozen) ctx.fillText('prism', LAYOUT.prismRail.x, state.prismY + 42);
  }
}

export function drawHUD(ctx, state) {
  // v3: HUD enlarged ~1.5-2x for 256px contact-sheet readability.
  ctx.fillStyle = 'rgba(10,15,24,0.92)';
  ctx.fillRect(0, 0, W, 84);
  ctx.fillStyle = '#fff3cf';
  ctx.font = '800 36px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PRISMATIC', 26, 42);
  for (let i = 0; i < 3; i++) {
    const x = 548 + i * 62, y = 34;
    const done = state.stage > i + 1 || state.escaped;
    const cur = state.stage === i + 1 && !state.escaped;
    ctx.fillStyle = done ? '#3fe06a' : cur ? '#ffd60a' : '#2a3854';
    ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fill();
    ctx.fillStyle = '#0a0f18';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), x, y + 7);
  }
  const secs = Math.max(0, Math.floor(((state.escaped ? state.escapeAt : state.now) - state.startAt) / 1000));
  ctx.fillStyle = '#cfe0ff';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, W - 26, 44);
  ctx.textAlign = 'left';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = '#ffd60a';
  const obj = state.escaped ? 'Escaped.' :
    state.stage === 1 ? 'Lock 1 — bend white light into the top socket' :
    state.stage === 2 ? 'Lock 2 — split the beam: red, green, blue to their sockets' :
    state.afterglow ? 'Lock 3 — remembered light holds: add the missing colour' :
    'Lock 3 — make the crystal white: imprint a path, then add the missing colour';
  if (!state.coverBanner) ctx.fillText(obj, 26, 74);
  if (state.now < state.messageUntil && state.message) {
    ctx.fillStyle = 'rgba(10,15,24,0.85)';
    ctx.fillRect(220, H - 140, 800, 42);
    ctx.fillStyle = '#eaf2ff';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, W / 2, H - 112);
  }
  drawInventory(ctx, state);
  if (state.coverBanner) {
    // v3 cover: one big sentence over the climax frame, nothing else to read.
    ctx.fillStyle = 'rgba(6,9,16,0.78)';
    ctx.fillRect(150, 96, 980, 118);
    ctx.fillStyle = '#fff3cf';
    ctx.font = '800 88px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Remember the light', W / 2, 182);
  }
}

function drawInventory(ctx, state) {
  const y = H - 84;
  ctx.fillStyle = 'rgba(10,15,24,0.92)';
  ctx.fillRect(0, y, W, 84);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('INVENTORY', 26, y + 48);
  slot(ctx, 168, y + 10, state.hasPrism, state.prismHeld);
  if (state.hasPrism) {
    ctx.save();
    ctx.globalAlpha = state.prismPlaced ? 0.65 : 1;
    drawPrismShape(ctx, 196, y + 38, 19, state.now);
    ctx.restore();
  }
  slot(ctx, 246, y + 10, state.hasLens, false);
  if (state.hasLens) {
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(274, y + 38, 16, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,214,10,0.4)';
    ctx.beginPath(); ctx.arc(274, y + 38, 16, 0, 7); ctx.fill();
  }
  button(ctx, W - 380, y + 16, 112, 48, 'Hint (H)');
  button(ctx, W - 254, y + 16, 112, 48, 'Reset (R)');
  button(ctx, W - 128, y + 16, 102, 48, 'Restart');
  if (state.stage >= 3 && state.afterglow) {
    // big remembered-colour pips in the bar (no small text needed)
    [1, 2, 4].forEach((bit, i) => {
      const px = 356 + i * 44, py = y + 42;
      if (state.afterglow.mask & bit) {
        ctx.strokeStyle = AFTERGLOW_CSS; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(px, py, 15, 0, 7); ctx.stroke();
        ctx.fillStyle = COL_CSS[bit]; ctx.globalAlpha = 0.6;
        ctx.beginPath(); ctx.arc(px, py, 10, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = '#41557e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px, py, 15, 0, 7); ctx.stroke();
      }
    });
  }
}

function slot(ctx, x, y, filled, held) {
  ctx.strokeStyle = held ? '#ffd60a' : filled ? '#7fa0d8' : '#2a3854';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, 56, 56);
}

function button(ctx, x, y, w, h, label) {
  ctx.fillStyle = '#1c2a47';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#41557e'; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 6);
}

export function drawIntro(ctx, state) {
  state.introShown = true;
  ctx.fillStyle = 'rgba(6,9,16,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3cf';
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText('PRISMATIC', W / 2, 150);
  ctx.fillStyle = '#cfe0ff';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('Bend light. Split it. Teach the crystal to remember it.', W / 2, 184);
  // --- 3-step visual how-to: big icons, few words, readable at 256px ---
  const cards = [
    { n: '1', word: 'BEND', sub: 'drag mirrors' },
    { n: '2', word: 'SPLIT', sub: 'prism: R · G · B' },
    { n: '3', word: 'REMEMBER', sub: 'imprint + add blue' },
  ];
  const cw = 300, ch = 196, gap = 28, x0 = W / 2 - (cw * 3 + gap * 2) / 2, y0 = 214;
  cards.forEach((card, i) => {
    const x = x0 + i * (cw + gap);
    ctx.fillStyle = 'rgba(16,24,42,0.94)';
    ctx.fillRect(x, y0, cw, ch);
    ctx.strokeStyle = '#41557e'; ctx.lineWidth = 3;
    ctx.strokeRect(x, y0, cw, ch);
    // step number disc
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(x + 34, y0 + 34, 20, 0, 7); ctx.fill();
    ctx.fillStyle = '#0a0f18';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(card.n, x + 34, y0 + 43);
    drawTutorialIcon(ctx, i, x + cw / 2, y0 + 86);
    ctx.fillStyle = '#fff3cf';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(card.word, x + cw / 2, y0 + 160);
    ctx.fillStyle = '#a9bde0';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(card.sub, x + cw / 2, y0 + 184);
  });
  ctx.fillStyle = '#1c2a47';
  ctx.fillRect(W / 2 - 110, 440, 220, 54);
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2.5;
  ctx.strokeRect(W / 2 - 110, 440, 220, 54);
  ctx.fillStyle = '#ffd60a';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('ENTER THE ROOM', W / 2, 475);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('Mouse drags · arrows fine-tune · I imprints · H hint', W / 2, 528);
}

// Big, bold step icons for the tutorial cards (drawn geometry, no assets).
function drawTutorialIcon(ctx, step, cx, cy) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (step === 0) {
    // BEND: white beam hits a mirror bar and turns upward into a socket
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(cx - 96, cy + 26); ctx.lineTo(cx - 8, cy + 26); ctx.stroke();
    ctx.strokeStyle = '#dfeaff'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(cx - 26, cy + 44); ctx.lineTo(cx + 12, cy + 6); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(cx - 2, cy + 18); ctx.lineTo(cx + 34, cy - 30); ctx.stroke();
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx + 52, cy - 44, 17, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx + 52, cy - 44, 9, 0, 7); ctx.fill();
  } else if (step === 1) {
    // SPLIT: white beam into a prism, red/green/blue fan out
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(cx - 100, cy); ctx.lineTo(cx - 30, cy); ctx.stroke();
    ctx.fillStyle = 'rgba(190,220,255,0.30)';
    ctx.strokeStyle = '#bfe0ff'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 38); ctx.lineTo(cx + 34, cy + 30); ctx.lineTo(cx - 34, cy + 30);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    const fan = [['#ff4438', -34], ['#3fe06a', 0], ['#3f8cff', 34]];
    for (const [c, dy] of fan) {
      ctx.strokeStyle = c; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(cx + 16, cy + 4); ctx.lineTo(cx + 98, cy + dy); ctx.stroke();
    }
  } else {
    // REMEMBER: dashed remembered beams + solid live blue merge white at crystal
    ctx.strokeStyle = AFTERGLOW_CSS; ctx.lineWidth = 6; ctx.setLineDash([13, 9]);
    ctx.beginPath(); ctx.moveTo(cx - 100, cy - 26); ctx.lineTo(cx + 38, cy - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 100, cy + 30); ctx.lineTo(cx + 38, cy + 8); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#3f8cff'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(cx - 100, cy + 2); ctx.lineTo(cx + 40, cy + 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 - Math.PI / 2;
      const px = cx + 66 + Math.cos(a) * 27, py = cy + Math.sin(a) * 27;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// In-game guided cues (v2 tutorial layer): pulsing rings + short labels that
// fade once the player has done the thing. Drawn offset from beams so they
// never hide the light path.
export function drawTutorialCues(ctx, state, trace) {
  if (!state.started || state.escaped) return;
  const pulse = 0.55 + 0.45 * Math.sin(state.now / 220);
  ctx.save();
  ctx.textAlign = 'center';
  // Lock 1: "drag me" pulse on mirror A until first touched
  if (state.stage === 1 && !state.mirrorTouched) {
    const s = LAYOUT.mirrorStands[0];
    ctx.strokeStyle = '#ffd60a';
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(s.x, s.y, 44 + 5 * Math.sin(state.now / 220), 0, 7); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffd60a';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('drag to bend the light', s.x, s.y - 62);
    // arrow toward the top socket
    const t = LAYOUT.sockets[0];
    ctx.strokeStyle = 'rgba(255,214,10,0.65)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(s.x + 40, s.y - 40); ctx.lineTo(t.x - 60, t.y + 30); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Lock 2 entry: pulse the drawer prism until taken
  if (state.drawerCue && !state.hasPrism) {
    const d = LAYOUT.drawer;
    ctx.strokeStyle = '#ffd60a'; ctx.globalAlpha = pulse; ctx.lineWidth = 4;
    ctx.strokeRect(d.x - 6, d.y - 6, d.w + 12, d.h + 12);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffd60a';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('take the prism', d.x + d.w / 2, d.y - 16);
  }
  // Lock 3 entry: pulse the cabinet lens until taken
  if (state.lensCue && !state.hasLens) {
    const c = LAYOUT.cabinet;
    ctx.strokeStyle = '#ffd60a'; ctx.globalAlpha = pulse; ctx.lineWidth = 4;
    ctx.strokeRect(c.x - 6, c.y - 6, c.w + 12, c.h + 12);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffd60a';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('take the imprint lens', c.x + c.w / 2, c.y - 16);
  }
  // Lock 3: beam legend — dashed = remembered, solid = live. Sits in the
  // quiet floor band left of mirror D, clear of the beams.
  if (state.stage >= 3 && state.afterglow && !state.frozen) {
    const x = 64, y = 452, w = 252, h = 64;
    ctx.fillStyle = 'rgba(10,15,24,0.82)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#41557e'; ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = AFTERGLOW_CSS; ctx.lineWidth = 5; ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.moveTo(x + 16, y + 22); ctx.lineTo(x + 76, y + 22); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#eaf2ff'; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('remembered light', x + 88, y + 28);
    // live swatch: three solid colour thirds (live beams are saturated)
    const thirds = ['#ff4438', '#3fe06a', '#3f8cff'];
    thirds.forEach((c, i) => {
      ctx.strokeStyle = c; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x + 16 + i * 21, y + 48); ctx.lineTo(x + 36 + i * 21, y + 48); ctx.stroke();
    });
    ctx.fillStyle = '#eaf2ff';
    ctx.fillText('live light', x + 88, y + 54);
    ctx.textAlign = 'center';
  }
  ctx.restore();
}

export function drawEscape(ctx, state) {
  if (!state.escaped || state.suppressEscapeOverlay) return;
  const p = Math.min(1, (state.now - state.escapeAt) / 900);
  ctx.fillStyle = `rgba(255,243,207,${0.05 * p})`;
  ctx.fillRect(0, 0, W, H);
  if (p < 1) return;
  ctx.fillStyle = 'rgba(6,9,16,0.12)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  // v2: banner lifted into the quiet band under the HUD so it stops
  // crossing the beams; a swatch legend under it teaches the win in one
  // glance: dashed remembered + solid live = white.
  ctx.fillStyle = '#fff3cf';
  ctx.font = '800 38px system-ui, sans-serif';
  ctx.fillText('ESCAPED', W / 2, 120);
  const secs = Math.floor((state.escapeAt - state.startAt) / 1000);
  ctx.fillStyle = 'rgba(6,9,16,0.55)';
  ctx.fillRect(W / 2 - 390, 132, 780, 34);
  ctx.fillStyle = '#cfe0ff';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText(`White light, remembered and live together.  Time ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} · imprints ${state.imprints}`, W / 2, 155);
  // legend: dashed swatch + solid swatch = white swatch
  const ly = 190;
  ctx.strokeStyle = AFTERGLOW_CSS; ctx.lineWidth = 6; ctx.setLineDash([12, 8]); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W / 2 - 190, ly); ctx.lineTo(W / 2 - 110, ly); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#eaf2ff'; ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText('+', W / 2 - 88, ly + 7);
  ctx.strokeStyle = '#3f8cff'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(W / 2 - 66, ly); ctx.lineTo(W / 2 + 14, ly); ctx.stroke();
  ctx.fillStyle = '#eaf2ff';
  ctx.fillText('=', W / 2 + 36, ly + 7);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(W / 2 + 76, ly, 15, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#a9bde0'; ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('remembered', W / 2 - 150, ly + 26);
  ctx.fillText('live', W / 2 - 26, ly + 26);
  ctx.fillText('white', W / 2 + 76, ly + 26);
  ctx.fillStyle = '#1c2a47';
  ctx.fillRect(W / 2 - 110, 222, 220, 50);
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2.5;
  ctx.strokeRect(W / 2 - 110, 222, 220, 50);
  ctx.fillStyle = '#ffd60a';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText('PLAY AGAIN', W / 2, 254);
}
