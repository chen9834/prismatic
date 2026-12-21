// audit-browser.mjs — adversarial UI fuzz for PRISMATIC (Playwright).
//   node audit-browser.mjs
//
// 600 mixed steps of real UI abuse — mirror drags that leave the canvas,
// prism drags past the rail ends, random clicks, key mashing — while
// asserting the game never crashes, never logs an error, never requests
// anything external, and keeps every angle and the prism height finite
// and in range. Then: Restart returns a clean state.

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const external = [];
const errors = [];
page.on('request', (req) => {
  if (!req.url().startsWith(base) && !req.url().startsWith('data:')) external.push(req.url());
});
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(String(err)));

await page.goto(`${base}/game/`);
await page.waitForFunction(() => window.__game !== undefined);
const box = await page.locator('#game').boundingBox();
const X = (x) => box.x + x * box.width / 1280;
const Y = (y) => box.y + y * box.height / 720;

await page.mouse.click(X(640), Y(400)); // start
await page.evaluate(() => {
  const s = window.__game.state;
  s.stage = 2; s.hasPrism = true; s.prismPlaced = true; s.prismY = 310; s.hasLens = true;
});

let seed = 987654321;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const mirrors = [[430, 356], [660, 326], [660, 378], [830, 520]];
const keys = ['Tab', '1', '2', '3', '4', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'i', 'h', 'r'];

for (let step = 0; step < 600; step++) {
  const kind = rnd();
  if (kind < 0.4) {
    // Drag a mirror, sometimes sweeping far outside the canvas.
    const [mx, my] = mirrors[Math.floor(rnd() * 4)];
    await page.mouse.move(X(mx + (rnd() - 0.5) * 60), Y(my + (rnd() - 0.5) * 60));
    await page.mouse.down();
    for (let i = 0; i < 4; i++) {
      await page.mouse.move(X(mx + (rnd() - 0.5) * 900), Y(my + (rnd() - 0.5) * 700));
    }
    await page.mouse.up();
  } else if (kind < 0.55) {
    // Drag the prism past both rail ends.
    const py = await page.evaluate(() => window.__game.state.prismY);
    await page.mouse.move(X(430), Y(py));
    await page.mouse.down();
    await page.mouse.move(X(430 + (rnd() - 0.5) * 200), Y(rnd() * 720));
    await page.mouse.up();
  } else if (kind < 0.8) {
    await page.mouse.click(X(rnd() * 1280), Y(rnd() * 720));
  } else {
    await page.keyboard.press(keys[Math.floor(rnd() * keys.length)]);
  }
}

const s = await page.evaluate(() => {
  const st = window.__game.state;
  return {
    angles: [...st.mirrorAngles], prismY: st.prismY,
    stage: st.stage, escaped: st.escaped,
  };
});
check('600-step UI fuzz: no crash (page still responsive)', s !== null);
check('all mirror angles finite and in [0,180)',
  s.angles.every((a) => Number.isFinite(a) && a >= 0 && a < 180), JSON.stringify(s.angles));
check('prism Y clamped to the rail [196,516]', s.prismY >= 196 && s.prismY <= 516, `${s.prismY}`);
check('zero external requests during fuzz', external.length === 0, external.join(','));
check('zero console/page errors during fuzz', errors.length === 0, errors.join(' | '));

await page.evaluate(() => window.__game.restart());
const clean = await page.evaluate(() => {
  const st = window.__game.state;
  return { stage: st.stage, escaped: st.escaped, afterglow: st.afterglow, angles: [...st.mirrorAngles] };
});
check('Restart returns a clean stage-1 state',
  clean.stage === 1 && !clean.escaped && clean.afterglow === null && clean.angles[0] === 65);

await browser.close();
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
