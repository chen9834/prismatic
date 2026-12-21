// optics.js — the light engine of PRISMATIC.
//
// Everything the player sees as a beam is computed here, every frame, by
// tracing rays through the room: reflection off the dial mirrors, prism
// dispersion into an RGB fan, and per-receiver RGB channel mixing (the
// bitmask OR of every beam that strikes a receiver).
//
// Colours are bitmasks so mixing is arithmetic, not paint: R=1, G=2, B=4,
// yellow=3, white=7. A receiver reports the OR of the masks of all beams
// that land on it, which is what makes lock 3 possible: an imprinted
// afterglow (mask 3) plus a live blue beam (mask 4) reads as white (7).
//
// Every lock in the game has a searched, browser-tested solution; the
// geometry constants below are the ones those solutions were found with.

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

// The prism bends light toward its base by PRISM_BEND degrees and fans the
// three channels around that bend: red least, blue most. With the lamp
// carriage at the prism's height, a horizontal white beam leaves the prism
// at +4 / +16 / +28 degrees, which is what lines the fan up with the three
// mirror stands.
export const PRISM_BEND = 16;
export const PRISM_FAN = { 1: -12, 2: 0, 4: 12 };

export function rotate(dx, dy, deg) {
  const t = deg * D2R;
  const c = Math.cos(t), s = Math.sin(t);
  return [dx * c - dy * s, dx * s + dy * c];
}

// Reflect a unit direction off a mirror whose face runs at thetaDeg.
// The face direction is (cos, sin); its normal is (-sin, cos).
export function reflect(dx, dy, thetaDeg) {
  const t = thetaDeg * D2R;
  const nx = -Math.sin(t), ny = Math.cos(t);
  const d = dx * nx + dy * ny;
  return [dx - 2 * d * nx, dy - 2 * d * ny];
}

// Split a white direction into the prism's three coloured directions.
export function dispersePrism(dx, dy) {
  return [COL.R, COL.G, COL.B].map((mask) => {
    const [ndx, ndy] = rotate(dx, dy, PRISM_BEND + PRISM_FAN[mask]);
    return { mask, dx: ndx, dy: ndy };
  });
}

// Per-receiver mixing: the OR of every channel that arrived. Accepts
// either one iterable of masks or the masks as separate arguments,
// which is how the tutorial build's crystal total calls it.
export function mixColourChannels(...args) {
  const masks = args.length === 1 && typeof args[0] !== 'number' ? args[0] : args;
  let out = 0;
  for (const m of masks) out |= m;
  return out;
}

export function colourBits(mask) {
  return [COL.R, COL.G, COL.B].filter((b) => (mask & b) !== 0);
}

// --- ray/primitive intersections; each returns a distance t along the ray
// --- (direction is unit length) or -1 for no hit.

function raySegment(px, py, dx, dy, x1, y1, x2, y2) {
  const ex = x2 - x1, ey = y2 - y1;
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < 1e-9) return -1;
  const t = ((x1 - px) * ey - (y1 - py) * ex) / denom;
  const u = ((x1 - px) * dy - (y1 - py) * dx) / denom;
  return t > 0.4 && u >= 0 && u <= 1 ? t : -1;
}

// Circle hit by nearest approach: the beam ends at its closest point to the
// centre, which reads correctly for a glowing receiver disc.
function rayCircle(px, py, dx, dy, cx, cy, r) {
  const ox = cx - px, oy = cy - py;
  const tca = ox * dx + oy * dy;
  if (tca < 0.4) return -1;
  const d2 = ox * ox + oy * oy - tca * tca;
  return d2 <= r * r ? tca : -1;
}

function rayRect(px, py, dx, dy, rx, ry, rw, rh) {
  let tmin = 0.4, tmax = Infinity;
  if (Math.abs(dx) < 1e-9) {
    if (px < rx || px > rx + rw) return -1;
  } else {
    let t1 = (rx - px) / dx, t2 = (rx + rw - px) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dy) < 1e-9) {
    if (py < ry || py > ry + rh) return -1;
  } else {
    let t1 = (ry - py) / dy, t2 = (ry + rh - py) / dy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  return tmin;
}

// Distance at which a ray starting inside the room leaves its bounds.
function rayExit(px, py, dx, dy, b) {
  let t = Infinity;
  if (dx > 1e-9) t = Math.min(t, (b.x + b.w - px) / dx);
  if (dx < -1e-9) t = Math.min(t, (b.x - px) / dx);
  if (dy > 1e-9) t = Math.min(t, (b.y + b.h - py) / dy);
  if (dy < -1e-9) t = Math.min(t, (b.y - py) / dy);
  return Number.isFinite(t) && t > 0 ? t : 2000;
}

// Trace the lamp's white beam through the world.
// world: { bounds, source:{x,y,dx,dy}, mirrors:[{x,y,half,angle,active}],
//          prism:{x,y,r,placed}, receivers:[{id,x,y,r,active}],
//          obstacles:[{x,y,w,h}] }
// Returns { beams:[{points:[[x,y]..], mask, hitId}], receivers:{id:mask} }.
export function traceBeams(world) {
  const beams = [];
  const hits = {};
  for (const r of world.receivers) hits[r.id] = 0;

  const queue = [{
    x: world.source.x, y: world.source.y,
    dx: world.source.dx, dy: world.source.dy,
    mask: COL.WHITE, prismUsed: false, bounces: 0,
    points: [[world.source.x, world.source.y]],
  }];

  while (queue.length > 0) {
    const beam = queue.shift();
    let { x, y, dx, dy } = beam;
    let steps = 0;
    while (steps < 24) {
      steps++;
      let bestT = Infinity, bestKind = 'wall', bestRef = null;

      world.mirrors.forEach((m, i) => {
        if (!m.active) return;
        const t = m.angle * D2R;
        const hx = Math.cos(t) * m.half, hy = Math.sin(t) * m.half;
        const tt = raySegment(x, y, dx, dy, m.x - hx, m.y - hy, m.x + hx, m.y + hy);
        if (tt > 0 && tt < bestT) { bestT = tt; bestKind = 'mirror'; bestRef = i; }
      });

      if (world.prism.placed) {
        const tt = rayCircle(x, y, dx, dy, world.prism.x, world.prism.y, world.prism.r);
        if (tt > 0 && tt < bestT) { bestT = tt; bestKind = 'prism'; bestRef = null; }
      }

      for (const r of world.receivers) {
        if (!r.active) continue;
        const tt = rayCircle(x, y, dx, dy, r.x, r.y, r.r);
        if (tt > 0 && tt < bestT) { bestT = tt; bestKind = 'receiver'; bestRef = r; }
      }

      for (const ob of world.obstacles) {
        const tt = rayRect(x, y, dx, dy, ob.x, ob.y, ob.w, ob.h);
        if (tt > 0 && tt < bestT) { bestT = tt; bestKind = 'obstacle'; bestRef = null; }
      }

      const wallT = rayExit(x, y, dx, dy, world.bounds);
      if (wallT < bestT) { bestT = wallT; bestKind = 'wall'; bestRef = null; }

      const hx = x + dx * bestT, hy = y + dy * bestT;
      beam.points.push([hx, hy]);

      if (bestKind === 'mirror') {
        [dx, dy] = reflect(dx, dy, world.mirrors[bestRef].angle);
        x = hx + dx * 0.6; y = hy + dy * 0.6;
        beam.bounces++;
        if (beam.bounces > 12) break;
        continue;
      }
      if (bestKind === 'prism') {
        if (beam.mask === COL.WHITE && !beam.prismUsed) {
          // White in, fan out: three child beams start at the prism centre
          // and step clear of its disc so they cannot re-hit it.
          for (const child of dispersePrism(dx, dy)) {
            queue.push({
              x: world.prism.x + child.dx * (world.prism.r + 2),
              y: world.prism.y + child.dy * (world.prism.r + 2),
              dx: child.dx, dy: child.dy,
              mask: child.mask, prismUsed: true, bounces: beam.bounces,
              points: [[world.prism.x, world.prism.y]],
            });
          }
          beam.hitId = 'prism';
          break;
        }
        // An already-coloured beam through the glass just bends a little.
        [dx, dy] = rotate(dx, dy, PRISM_BEND * 0.5);
        x = hx + dx * 0.6; y = hy + dy * 0.6;
        continue;
      }
      if (bestKind === 'receiver') {
        hits[bestRef.id] |= beam.mask;
        beam.hitId = bestRef.id;
        break;
      }
      break; // wall or obstacle: the beam ends here
    }
    // colour aliases mask: the tutorial build's renderer and afterglow
    // snapshot read the beam's channel mask under that name.
    beams.push({ points: beam.points, mask: beam.mask, colour: beam.mask, hitId: beam.hitId ?? null });
  }

  const receivers = {};
  for (const r of world.receivers) receivers[r.id] = hits[r.id];
  // The tutorial build reads the same per-receiver masks as trace.hits.
  return { beams, receivers, hits };
}
