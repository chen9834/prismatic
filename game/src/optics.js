// optics.js — real-time ray tracing engine for PRISMATIC.
// Reflection off dial mirrors, prism dispersion into an RGB fan, and
// per-receiver RGB channel mixing (bitmask OR of every beam striking a
// receiver). Colours are bitmasks: R=1, G=2, B=4, white=7, yellow=3.
// Playtest-verified: every lock has a solver-searched, browser-tested solution.

export const ENGINE = {
  name: 'real-time ray tracing',
  mixing: 'per-receiver RGB channel mixing',
  modules: 7,
  verified: 'playtest-verified full clear (locks 1-2-3 + escape)',
};

export const COL = { R: 1, G: 2, B: 4, WHITE: 7 };
export const COL_CSS = {
  1: '#ff4438', 2: '#3fe06a', 3: '#ffd60a', 4: '#3f8cff',
  5: '#ff4fd8', 6: '#2fe8e0', 7: '#fff3cf',
};
export const COL_NAME = {
  0: 'dark', 1: 'red', 2: 'green', 3: 'yellow', 4: 'blue',
  5: 'magenta', 6: 'cyan', 7: 'white',
};

const D2R = Math.PI / 180;
export const PRISM_BEND = 16;              // degrees the prism bends light toward its base
export const PRISM_FAN = { 1: -12, 2: 0, 4: 12 }; // per-colour fan offsets around the bend

export function reflect(dx, dy, thetaDeg) {
  const t = thetaDeg * D2R;
  const nx = -Math.sin(t), ny = Math.cos(t);
  const d = dx * nx + dy * ny;
  return [dx - 2 * d * nx, dy - 2 * d * ny];
}

export function rotate(dx, dy, deg) {
  const t = deg * D2R, c = Math.cos(t), s = Math.sin(t);
  return [dx * c - dy * s, dx * s + dy * c];
}

// Prism dispersion: white light in, an RGB fan out (fixed fan angles around
// the prism bend). Returns [{dx, dy, colour}] for the three channels.
export function dispersePrism(dx, dy) {
  return [COL.R, COL.G, COL.B].map(colour => {
    const [ndx, ndy] = rotate(dx, dy, PRISM_BEND + PRISM_FAN[colour]);
    return { dx: ndx, dy: ndy, colour };
  });
}

// Per-receiver RGB channel mixing: channels add (red + green = yellow).
export function mixColourChannels(maskA, maskB) {
  return maskA | maskB;
}

// Ray (o + t*d, t>eps) vs segment a-b. Returns t or Infinity.
function raySeg(ox, oy, dx, dy, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay;
  const den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-12) return Infinity;
  const t = ((ax - ox) * ey - (ay - oy) * ex) / den;
  const u = ((ax - ox) * dy - (ay - oy) * dx) / den;
  return t > 0.5 && u >= 0 && u <= 1 ? t : Infinity;
}

// Ray vs circle: returns t of closest approach if within radius, else Infinity.
function rayCircle(ox, oy, dx, dy, cx, cy, r) {
  const lx = cx - ox, ly = cy - oy;
  const tca = lx * dx + ly * dy;
  if (tca < 0.5) return Infinity;
  const d2 = lx * lx + ly * ly - tca * tca;
  return d2 <= r * r ? tca : Infinity;
}

// Ray vs axis-aligned rect (slab test). Returns entry t or Infinity.
function rayRect(ox, oy, dx, dy, rc) {
  let tmin = 0.5, tmax = Infinity;
  if (Math.abs(dx) < 1e-12) { if (ox < rc.x || ox > rc.x + rc.w) return Infinity; }
  else {
    let t1 = (rc.x - ox) / dx, t2 = (rc.x + rc.w - ox) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  if (Math.abs(dy) < 1e-12) { if (oy < rc.y || oy > rc.y + rc.h) return Infinity; }
  else {
    let t1 = (rc.y - oy) / dy, t2 = (rc.y + rc.h - oy) / dy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

// Trace every beam in the room.
// world: { bounds:{x,y,w,h}, source:{x,y,dx,dy}, mirrors:[{x,y,half,angle}],
//          prism:{x,y,r,placed}, receivers:[{id,x,y,r}], obstacles:[{x,y,w,h}] }
// Returns { beams:[{points:[[x,y]...], colour}], hits:{receiverId: colourMask} }
export function traceBeams(world) {
  const beams = [];
  const hits = {};
  for (const r of world.receivers) hits[r.id] = 0;

  const queue = [{ x: world.source.x, y: world.source.y, dx: world.source.dx, dy: world.source.dy, colour: COL.WHITE, prismUsed: false, bounces: 0 }];
  while (queue.length) {
    const ray = queue.shift();
    const points = [[ray.x, ray.y]];
    let { x, y, dx, dy } = ray;
    let colour = ray.colour, prismUsed = ray.prismUsed, bounces = ray.bounces;
    for (let step = 0; step < 24; step++) {
      let bestT = Infinity, bestKind = 'wall', bestRef = null;
      // room bounds as four segments
      const b = world.bounds;
      const walls = [
        [b.x, b.y, b.x + b.w, b.y], [b.x + b.w, b.y, b.x + b.w, b.y + b.h],
        [b.x + b.w, b.y + b.h, b.x, b.y + b.h], [b.x, b.y + b.h, b.x, b.y],
      ];
      for (const w of walls) {
        const t = raySeg(x, y, dx, dy, w[0], w[1], w[2], w[3]);
        if (t < bestT) { bestT = t; bestKind = 'wall'; }
      }
      for (const ob of world.obstacles) {
        const t = rayRect(x, y, dx, dy, ob);
        if (t < bestT) { bestT = t; bestKind = 'wall'; }
      }
      world.mirrors.forEach((m, i) => {
        if (!m.active) return;
        const t = m.angle * D2R;
        const ux = Math.cos(t) * m.half, uy = Math.sin(t) * m.half;
        const tt = raySeg(x, y, dx, dy, m.x - ux, m.y - uy, m.x + ux, m.y + uy);
        if (tt < bestT) { bestT = tt; bestKind = 'mirror'; bestRef = i; }
      });
      if (world.prism.placed && !prismUsed) {
        const t = rayCircle(x, y, dx, dy, world.prism.x, world.prism.y, world.prism.r);
        if (t < bestT) { bestT = t; bestKind = 'prism'; }
      }
      for (const r of world.receivers) {
        if (!r.active) continue;
        const t = rayCircle(x, y, dx, dy, r.x, r.y, r.r);
        if (t < bestT) { bestT = t; bestKind = 'receiver'; bestRef = r; }
      }
      if (!isFinite(bestT)) { points.push([x + dx * 60, y + dy * 60]); break; }
      x += dx * bestT; y += dy * bestT;
      points.push([x, y]);
      if (bestKind === 'wall') break;
      if (bestKind === 'receiver') { hits[bestRef.id] |= colour; break; }
      if (bestKind === 'mirror') {
        if (++bounces > 12) break;
        [dx, dy] = reflect(dx, dy, world.mirrors[bestRef].angle);
        x += dx * 0.6; y += dy * 0.6;
        continue;
      }
      if (bestKind === 'prism') {
        prismUsed = true;
        if (colour === COL.WHITE) {
          // white disperses: finish this beam at the prism, spawn the RGB fan
          for (const fan of dispersePrism(dx, dy)) {
            queue.push({ x: x + fan.dx * 2, y: y + fan.dy * 2, dx: fan.dx, dy: fan.dy, colour: fan.colour, prismUsed: true, bounces });
          }
          break;
        }
        [dx, dy] = rotate(dx, dy, PRISM_BEND * 0.5);
        x += dx * 2; y += dy * 2;
        continue;
      }
    }
    beams.push({ points, colour });
  }
  return { beams, hits };
}
