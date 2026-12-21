// audit-verify.mjs — independent deterministic audit of PRISMATIC solutions + error paths.
import { traceBeams, COL } from './game/src/optics.js';
import { buildWorld } from './game/src/room.js';
import { freshState, evaluateLocks, imprintAfterglow, handleClick, resetStage, SOLUTIONS, crystalTotalMask, snapshotCrystalBeams } from './game/src/game.js';

let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + ': ' + m); c ? pass++ : fail++; };

function mkState(stage, angles, prismY, prismPlaced, extra = {}) {
  const s = freshState(1000);
  s.stage = stage; s.mirrorAngles = [...angles]; s.prismY = prismY; s.prismPlaced = prismPlaced;
  s.hasPrism = true; s.hasLens = true; s.started = true;
  Object.assign(s, extra);
  return s;
}
const hits = s => traceBeams(buildWorld(s)).hits;

// --- solution exactness ---
const h1 = hits(mkState(1, SOLUTIONS.stage1, 356, false));
ok(h1.sockTop === 7, `stage1 solution sockTop=7 (got ${h1.sockTop})`);
const h2 = hits(mkState(2, SOLUTIONS.stage2.angles, SOLUTIONS.stage2.prismY, true));
ok(h2.sockTop === 1 && h2.sockMid === 2 && h2.sockBot === 4, `stage2 solution exact RGB ${JSON.stringify(h2)}`);
const h3a = hits(mkState(3, SOLUTIONS.stage3A.angles, SOLUTIONS.stage3A.prismY, true));
ok(h3a.crystal === 3, `stage3A crystal=3 yellow (got ${h3a.crystal})`);
const h3b = hits(mkState(3, SOLUTIONS.stage3B.angles, SOLUTIONS.stage3B.prismY, true));
ok((h3b.crystal & 4) !== 0, `stage3B crystal has blue (got ${h3b.crystal})`);
const hc = hits(mkState(3, SOLUTIONS.converge.angles, SOLUTIONS.converge.prismY, true));
ok(hc.crystal === 7, `converge live crystal=7 (got ${hc.crystal})`);

// --- solution tolerance windows (player feasibility) ---
function window1() { const a = []; for (let x = 165; x <= 180; x += 0.05) { if (hits(mkState(1, [x, 0, 0, 0], 356, false)).sockTop === 7) a.push(x); } return a.length ? [a[0], a[a.length - 1], a.length] : null; }
console.log('stage1 angle window:', JSON.stringify(window1()));
function tol(stage, base, py, key) {
  const good = [];
  for (let d = -3; d <= 3; d += 0.05) {
    const ang = [...base]; ang[key] = base[key] + d;
    const h = hits(mkState(stage, ang, py, true));
    const goodCond = stage === 2 ? (h.sockTop === 1 && h.sockMid === 2 && h.sockBot === 4) : h.crystal === 3;
    if (goodCond) good.push(d);
  }
  return good.length ? [good[0].toFixed(2), good[good.length - 1].toFixed(2)] : null;
}
console.log('stage2 tol B:', JSON.stringify(tol(2, SOLUTIONS.stage2.angles, 310, 1)), 'C:', JSON.stringify(tol(2, SOLUTIONS.stage2.angles, 310, 2)), 'D:', JSON.stringify(tol(2, SOLUTIONS.stage2.angles, 310, 3)));
console.log('stage3A tol B:', JSON.stringify(tol(3, SOLUTIONS.stage3A.angles, 310, 1)), 'C:', JSON.stringify(tol(3, SOLUTIONS.stage3A.angles, 310, 2)));

// --- error paths ---
// E1: wrong colour to socket (stage2: send red geometry to mid socket) -> must not count as lit
const sWrong = mkState(2, [0, 173.05, 173.05, 17], 310, true);
const hw = hits(sWrong);
ok(!(hw.sockTop === 1 && hw.sockMid === 2 && hw.sockBot === 4), `wrong-colour config not solved ${JSON.stringify(hw)}`);

// E2: stage2 with prism not placed -> sockets dark
const hNoPrism = hits(mkState(2, SOLUTIONS.stage2.angles, 310, false));
ok(hNoPrism.sockMid !== 2 || hNoPrism.sockBot !== 4, `no-prism stage2 unsolved ${JSON.stringify(hNoPrism)}`);

// E3: pure live white must NOT escape (imprint rule)
const sLive = mkState(3, SOLUTIONS.converge.angles, 310, true);
sLive.now = 5000;
evaluateLocks(sLive, traceBeams(buildWorld(sLive)));
ok(sLive.escaped === false, 'live white alone does not escape');

// E4: imprint with no light on crystal -> rejected
const sDark = mkState(3, [0, 140, 30, 100], 310, true);
const r4 = imprintAfterglow(sDark, traceBeams(buildWorld(sDark)));
ok(r4 === false && sDark.afterglow === null, 'imprint with dark crystal rejected');

// E5: imprint yellow then live blue -> escape; also afterglow alone (no live) must not escape
const sImp = mkState(3, SOLUTIONS.stage3A.angles, 310, true);
const r5 = imprintAfterglow(sImp, traceBeams(buildWorld(sImp)));
ok(r5 === true && sImp.afterglow.mask === 3, `imprint yellow mask=3 (got ${sImp.afterglow && sImp.afterglow.mask})`);
ok(JSON.stringify(sImp.mirrorAngles) === JSON.stringify([0, 140, 30, 100]), 'mirrors reset to STAGE3_START after imprint');
sImp.now = 6000;
evaluateLocks(sImp, traceBeams(buildWorld(sImp)));
ok(sImp.escaped === false, 'afterglow alone (mirrors reset, no live blue) does not escape');
sImp.mirrorAngles = [...SOLUTIONS.stage3B.angles];
evaluateLocks(sImp, traceBeams(buildWorld(sImp)));
ok(sImp.escaped === true, 'afterglow yellow + live blue -> escaped');

// E6: re-imprint overwrites (imprint white-path then check mask update)
const sRe = mkState(3, SOLUTIONS.stage3A.angles, 310, true);
imprintAfterglow(sRe, traceBeams(buildWorld(sRe)));
sRe.mirrorAngles = [...SOLUTIONS.converge.angles];
const r6 = imprintAfterglow(sRe, traceBeams(buildWorld(sRe)));
ok(r6 === true && sRe.afterglow.mask === 7 && sRe.imprints === 2, `re-imprint overwrites mask=7 imprints=2 (got ${sRe.afterglow.mask}/${sRe.imprints})`);

// E7: clear imprint then live white -> still no escape
handleClick(sRe, { kind: 'clearImprint' }, traceBeams(buildWorld(sRe)));
ok(sRe.afterglow === null, 'clearImprint clears afterglow');
sRe.mirrorAngles = [...SOLUTIONS.converge.angles];
sRe.now = 7000;
evaluateLocks(sRe, traceBeams(buildWorld(sRe)));
ok(sRe.escaped === false, 'after clear, live white still does not escape');

// E8: imprint dial without lens -> rejected with message
const sNoLens = mkState(3, SOLUTIONS.stage3A.angles, 310, true, { hasLens: false });
handleClick(sNoLens, { kind: 'imprint' }, traceBeams(buildWorld(sNoLens)));
ok(sNoLens.afterglow === null && /Lens/.test(sNoLens.message), 'imprint without lens rejected');

// E9: stage advance timing: solveAt requires 650ms hold; breaking beam cancels
const sHold = mkState(1, SOLUTIONS.stage1, 356, false);
sHold.now = 10000;
evaluateLocks(sHold, traceBeams(buildWorld(sHold)));
ok(sHold.solveAt === 10650, `solveAt armed +650 (got ${sHold.solveAt})`);
sHold.mirrorAngles = [65, 150, 40, 120]; sHold.now = 10300;
evaluateLocks(sHold, traceBeams(buildWorld(sHold)));
ok(sHold.solveAt === 0 && sHold.stage === 1, 'breaking beam cancels pending advance');
sHold.mirrorAngles = [...SOLUTIONS.stage1]; sHold.now = 11000;
evaluateLocks(sHold, traceBeams(buildWorld(sHold)));
sHold.now = 11700;
evaluateLocks(sHold, traceBeams(buildWorld(sHold)));
ok(sHold.stage === 2, 'held solution advances to stage 2');

// E10: resetStage restores starts; prismY bounds clamp handled in main (logic check here)
const sReset = mkState(2, [0, 10, 20, 30], 400, true);
resetStage(sReset);
ok(JSON.stringify(sReset.mirrorAngles) === JSON.stringify([0, 150, 40, 120]) && sReset.prismY === 356, 'resetStage stage2 restores start');

// E11: post-escape evaluateLocks does not re-trigger / crash
const sEsc = mkState(3, SOLUTIONS.converge.angles, 310, true);
sImp.escaped = true; sImp.escapeAt = 8000;
evaluateLocks(sImp, traceBeams(buildWorld(sImp)));
ok(sImp.escaped === true, 'post-escape evaluate stable');

// E12: snapshot only counts beams ending at crystal
const snap = snapshotCrystalBeams(traceBeams(buildWorld(mkState(3, SOLUTIONS.stage3A.angles, 310, true))));
ok(snap.mask === 3 && snap.beams.length >= 2, `snapshot beams=${snap.beams.length} mask=${snap.mask}`);

// E13: crystalTotalMask = afterglow OR live
const sTot = mkState(3, SOLUTIONS.stage3B.angles, 310, true, { afterglow: { beams: [], mask: 3 } });
ok(crystalTotalMask(sTot, traceBeams(buildWorld(sTot))) === 7, 'crystalTotalMask 3|4=7');

// E14: determinism — same state traced twice identical
const sDet = mkState(3, SOLUTIONS.converge.angles, 310, true);
const t1 = JSON.stringify(traceBeams(buildWorld(sDet)));
const t2 = JSON.stringify(traceBeams(buildWorld(sDet)));
ok(t1 === t2, 'traceBeams deterministic');

// E15: fuzz logic-level — random states never throw, hits always valid masks
let fuzzBad = 0;
for (let i = 0; i < 3000; i++) {
  const stage = 1 + Math.floor(Math.random() * 3);
  const ang = [0, 1, 2, 3].map(() => Math.random() * 360 - 90);
  const py = 150 + Math.random() * 420;
  try {
    const h = hits(mkState(stage, ang, py, Math.random() > 0.3));
    for (const v of Object.values(h)) if (!Number.isInteger(v) || v < 0 || v > 7) fuzzBad++;
    const tr = traceBeams(buildWorld(mkState(stage, ang, py, true)));
    for (const b of tr.beams) for (const p of b.points) if (!isFinite(p[0]) || !isFinite(p[1])) fuzzBad++;
  } catch (e) { fuzzBad++; }
}
ok(fuzzBad === 0, `3000-state logic fuzz clean (bad=${fuzzBad})`);

console.log(`\nAUDIT-VERIFY: ${pass} pass, ${fail} fail`);
process.exitCode = fail ? 1 : 0;
