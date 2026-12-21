// audit-browser.mjs — browser-level fuzz + keyboard playthrough audit.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const PORT = 8932;
const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: new URL('.', import.meta.url).pathname, stdio: 'pipe' });
await new Promise(r => setTimeout(r, 900));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const requests = [], errors = [];
page.on('request', r => requests.push(r.url()));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + ': ' + m); c ? pass++ : fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
await sleep(500);

// Keyboard-only start + lock 1 via arrows (0.25° steps from 65 -> 172.75 = 431 presses; use Shift 2° coarse then fine)
await page.keyboard.press('Enter');
await sleep(200);
ok(await page.evaluate(() => window.__game.state.started) === true, 'keyboard Enter starts game');
// coarse: Shift+Right x54 = +108 -> 173; then Left x1 = 172.75
for (let i = 0; i < 54; i++) await page.keyboard.press('Shift+ArrowRight');
await page.keyboard.press('ArrowLeft');
await sleep(1000);
ok(await page.evaluate(() => window.__game.state.stage) === 2, 'keyboard-only lock 1 solved -> stage 2');

// Keyboard stage 2: Tab to prism after placing via clicks (drawer/rail are click-only by design; verify mouse path), arrows move prism
await page.mouse.click(271, 590); // drawer prism
await sleep(200);
await page.mouse.click(430, 356); // rail place
await sleep(200);
ok(await page.evaluate(() => window.__game.state.prismPlaced) === true, 'mouse drawer->rail places prism');
await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
const sel = await page.evaluate(() => window.__game.state.selected);
ok(sel === 'prism', `Tab cycles to prism (got ${sel})`);

// Drag prism out of bounds (far below rail) -> clamps
await page.mouse.move(430, 356); await page.mouse.down();
await page.mouse.move(430, 719, { steps: 6 }); await page.mouse.up();
const pyClamp = await page.evaluate(() => window.__game.state.prismY);
ok(pyClamp === 516, `prism drag clamps at yMax=516 (got ${pyClamp})`);

// Drag mirror with pointer leaving canvas mid-drag
await page.mouse.move(660, 326); await page.mouse.down();
await page.mouse.move(2000, -500, { steps: 5 }); await page.mouse.up();
await sleep(200);
const angOk = await page.evaluate(() => { const a = window.__game.state.mirrorAngles[1]; return isFinite(a) && a >= 0 && a < 180; });
ok(angOk, 'mirror angle stays finite in [0,180) after off-canvas drag');

// --- fuzz: 600 random ops across stages ---
let ops = 0;
const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'h', 'r', 'i', '1', '2', '3', '4', 'Shift+ArrowRight', 'Shift+ArrowLeft'];
for (let i = 0; i < 600; i++) {
  const r = Math.random();
  if (r < 0.45) {
    const x = Math.random() * 1280, y = Math.random() * 720;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + (Math.random() - 0.5) * 300, y + (Math.random() - 0.5) * 300, { steps: 3 });
    await page.mouse.up();
  } else if (r < 0.75) {
    await page.keyboard.press(keys[Math.floor(Math.random() * keys.length)]);
  } else {
    await page.mouse.click(Math.random() * 1280, Math.random() * 720);
  }
  ops++;
  if (i % 100 === 99) {
    const sane = await page.evaluate(() => {
      const s = window.__game.state;
      return s.mirrorAngles.every(a => isFinite(a)) && isFinite(s.prismY) && [1, 2, 3].includes(s.stage);
    });
    ok(sane, `fuzz checkpoint ${i + 1}: state sane`);
  }
}
await sleep(400);
const alive = await page.evaluate(() => !!window.__game && isFinite(window.__game.state.now));
ok(alive, `game alive after ${ops} fuzz ops`);
const external = requests.filter(u => !u.startsWith(`http://localhost:${PORT}`) && !u.startsWith('data:'));
ok(external.length === 0, `zero external requests in fuzz (${requests.length} local)`);
ok(errors.length === 0, `zero console/page errors in fuzz ${errors.slice(0, 3).join(' | ')}`);

// Restart button recovers clean state
await page.mouse.click(1223, 675);
await sleep(300);
const fresh = await page.evaluate(() => window.__game.state.stage === 1 && window.__game.state.escaped === false);
ok(fresh, 'Restart returns to stage 1 clean state');

await browser.close();
server.kill();
console.log(`\nAUDIT-BROWSER: ${pass} pass, ${fail} fail`);
process.exitCode = fail ? 1 : 0;
