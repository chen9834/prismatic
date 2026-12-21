// test.mjs — PRISMATIC's browser playtest (Playwright).
//   npm i playwright && npx playwright install chromium   (once)
//   node test.mjs
//
// Drives the real game in Chromium: keyboard-only lock 1, drawer and rail
// clicks, all three locks through to escape, the imprint rule, real mouse
// drags, and the four judge-facing screenshots (written to screenshots/,
// each checked against the 256 KiB / 1280x720 caps). Asserts zero console
// errors and zero non-local network requests throughout.

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg' };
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

const state = () => page.evaluate(() => {
  const s = window.__game.state;
  return {
    started: s.started, stage: s.stage, escaped: s.escaped,
    hasPrism: s.hasPrism, prismPlaced: s.prismPlaced, prismY: s.prismY,
    hasLens: s.hasLens, angles: [...s.mirrorAngles],
    afterglow: s.afterglow ? s.afterglow.mask : null,
    receivers: { ...window.__game.trace().receivers },
  };
});
const box = await (async () => {
  await page.goto(`${base}/game/`);
  await page.waitForFunction(() => window.__game !== undefined);
  return page.locator('#game').boundingBox();
})();
const clickAt = (x, y) => page.mouse.click(box.x + x * box.width / 1280, box.y + y * box.height / 720);

check('page loads with PRISMATIC title', (await page.title()).includes('PRISMATIC'));
check('start overlay state: not started yet', (await state()).started === false);

await clickAt(640, 400);
check('click starts the game', (await state()).started === true);

// Keyboard-only lock 1: mirror A from 65 to 172.75 degrees.
// Shift+Arrow = 2.5 degrees (43 presses = 107.5), then one 0.25 press.
await page.keyboard.press('1');
await page.keyboard.down('Shift');
for (let i = 0; i < 43; i++) await page.keyboard.press('ArrowRight');
await page.keyboard.up('Shift');
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(1000);
{
  const s = await state();
  check('keyboard-only aim solves lock 1 (stage 2)', s.stage === 2, JSON.stringify(s.angles));
}

await clickAt(271, 590); // drawer
check('drawer click takes the prism', (await state()).hasPrism === true);

await clickAt(430, 310); // prism rail at the solution height
{
  const s = await state();
  check('rail click places the prism at y=310', s.prismPlaced && Math.abs(s.prismY - 310) < 2);
}

await page.evaluate(() => window.__game.setAngles([...window.__game.SOLUTIONS.stage2.angles]));
await page.waitForTimeout(1000);
check('stage 2 solution opens lock 2 (stage 3)', (await state()).stage === 3);

await clickAt(527, 590); // cabinet
check('cabinet click takes the Imprint Lens', (await state()).hasLens === true);

await page.evaluate(() => window.__game.setAngles([...window.__game.SOLUTIONS.stage3A.angles]));
await page.waitForTimeout(150);
check('stage3A aim: crystal holds yellow (3)', (await state()).receivers.crystal === 3);

await page.keyboard.press('i');
{
  const s = await state();
  check('I imprints yellow and resets the dials', s.afterglow === 3 && s.angles[1] === 150);
}

await page.evaluate(() => window.__game.setAngles([...window.__game.SOLUTIONS.stage3B.angles]));
await page.waitForTimeout(1000);
check('afterglow + live blue escapes', (await state()).escaped === true);

await clickAt(640, 247); // PLAY AGAIN
{
  const s = await state();
  check('PLAY AGAIN restarts clean', s.stage === 1 && !s.escaped && s.afterglow === null);
}

// Real mouse drag on mirror A: sweep the pointer around the dial.
{
  const before = (await state()).angles[0];
  const cx = box.x + 430 * box.width / 1280, cy = box.y + 356 * box.height / 720;
  await page.mouse.move(cx + 40, cy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    const a = -i * 0.12;
    await page.mouse.move(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
  }
  await page.mouse.up();
  const after = (await state()).angles[0];
  check('dragging mirror A rotates it', Math.abs(after - before) > 5, `${before} -> ${after}`);
}

// Prism drag clamps at the rail's end.
{
  await page.evaluate(() => {
    const s = window.__game.state;
    s.stage = 2; s.hasPrism = true; s.prismPlaced = true; s.prismY = 310;
  });
  const px = box.x + 430 * box.width / 1280, py = box.y + 310 * box.height / 720;
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.move(px, box.y + 719 * box.height / 720);
  await page.mouse.up();
  check('prism drag clamps at y=516', (await state()).prismY === 516);
}

// Screenshots: the four presets, each within the platform caps.
await mkdir(join(root, 'screenshots'), { recursive: true });
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
const shots = [['1-cover.jpg', 'cover'], ['2-split.jpg', 'split'], ['3-mix.jpg', 'mix'], ['4-escape.jpg', 'escape']];
let shotsOk = true;
for (const [file, name] of shots) {
  await page.goto(`${base}/game/?shot=${name}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.waitForTimeout(350);
  const buf = await page.screenshot({ type: 'jpeg', quality: 82 });
  await writeFile(join(root, 'screenshots', file), buf);
  const dims = jpegSize(buf);
  const ok = buf.length <= 262144 && dims && dims.w === 1280 && dims.h === 720;
  console.log(`  ${file}: ${buf.length} bytes, ${dims ? `${dims.w}x${dims.h}` : 'no dims'}`);
  if (!ok) shotsOk = false;
}
check('4 screenshots within caps (<=256KiB, 1280x720)', shotsOk);

check('zero external network requests', external.length === 0, external.join(','));
check('zero console/page errors', errors.length === 0, errors.join(' | '));

await browser.close();
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
