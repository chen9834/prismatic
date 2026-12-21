// test.mjs — PRISMATIC automated playtest + screenshot capture.
// Plays all three locks through the real UI/API, checks the imprint rule,
// asserts zero external network requests and zero console errors, then
// captures the four dossier screenshots from the shot presets.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';

const PORT = 8931;
const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: new URL('.', import.meta.url).pathname, stdio: 'pipe' });
await new Promise(r => setTimeout(r, 900));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const requests = [];
const errors = [];
page.on('request', r => requests.push(r.url()));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));

const fail = msg => { console.error('FAIL:', msg); process.exitCode = 1; };
const ok = (cond, msg) => { console.log((cond ? 'PASS' : 'FAIL') + ':', msg); if (!cond) process.exitCode = 1; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
await sleep(600);
// --- v2 tutorial layer: start panel shown, lock-1 cue armed before input ---
const tut0 = await page.evaluate(() => window.__game.tutorial());
ok(tut0.introShown === true, 'tutorial start panel rendered');
ok(tut0.lock1Cue === true, 'lock-1 drag cue armed before first touch');
await page.mouse.click(640, 467); // ENTER THE ROOM
await sleep(300);

// --- Lock 1: real drag rotates the mirror, then set the solution angle ---
const ang0 = await page.evaluate(() => window.__game.state.mirrorAngles[0]);
await page.mouse.move(430, 356);
await page.mouse.down();
await page.mouse.move(470, 320, { steps: 8 });
await page.mouse.up();
const ang1 = await page.evaluate(() => window.__game.state.mirrorAngles[0]);
ok(ang1 !== ang0, `drag rotates mirror A (${ang0} -> ${ang1})`);
const tut1 = await page.evaluate(() => window.__game.tutorial());
ok(tut1.mirrorTouched === true && tut1.lock1Cue === false, 'lock-1 cue clears after first mirror drag');
await page.evaluate(() => window.__game.setMirror(0, 172.75));
await sleep(1000);
ok(await page.evaluate(() => window.__game.state.stage) === 2, 'lock 1 solved -> stage 2');
const tut2 = await page.evaluate(() => window.__game.tutorial());
ok(tut2.drawerCue === true, 'drawer prism cue pulses at lock-2 entry');

// --- Lock 2: prism + RGB sockets ---
await page.evaluate(() => { window.__game.clickDrawerPrism(); window.__game.clickRail(); });
await page.evaluate(() => {
  window.__game.setPrismY(310);
  window.__game.setMirror(1, 173.05); window.__game.setMirror(2, 6.95); window.__game.setMirror(3, 17);
});
await sleep(400);
const h2 = await page.evaluate(() => window.__game.hits());
ok(h2.sockTop === 1 && h2.sockMid === 2 && h2.sockBot === 4, `stage2 hits exact RGB ${JSON.stringify(h2)}`);
await sleep(900);
ok(await page.evaluate(() => window.__game.state.stage) === 3, 'lock 2 solved -> stage 3');

// --- Lock 3: live-white alone must NOT open the door (imprint rule) ---
await page.evaluate(() => window.__game.clickCabinetLens());
await page.evaluate(() => {
  window.__game.setPrismY(310);
  window.__game.setMirror(1, 178.15); window.__game.setMirror(2, 1.6); window.__game.setMirror(3, 176.2);
});
await sleep(400);
const hw = await page.evaluate(() => window.__game.hits());
ok(hw.crystal === 7, `live white reaches crystal ${JSON.stringify(hw)}`);
ok(await page.evaluate(() => window.__game.state.escaped) === false, 'live white alone does not escape (imprint required)');

// --- Imprint yellow, mirrors reset, route blue: afterglow + live = white ---
await page.evaluate(() => {
  window.__game.setMirror(1, 178.15); window.__game.setMirror(2, 1.6); window.__game.setMirror(3, 17);
});
await sleep(300);
ok(await page.evaluate(() => window.__game.hits().crystal) === 3, 'crystal yellow (R+G) before imprint');
await page.keyboard.press('i');
await sleep(300);
const ag = await page.evaluate(() => window.__game.state.afterglow && window.__game.state.afterglow.mask);
ok(ag === 3, `afterglow imprinted mask=${ag}`);
const tut3 = await page.evaluate(() => window.__game.tutorial());
ok(tut3.legend === true && tut3.holding === 3, 'remembered-light legend + crystal holding indicator active after imprint');
ok(await page.evaluate(() => window.__game.state.mirrorAngles[1]) === 140, 'mirrors reset after imprint');
await page.evaluate(() => {
  window.__game.setMirror(1, 173.05); window.__game.setMirror(2, 6.95); window.__game.setMirror(3, 176.2);
});
await sleep(500);
ok(await page.evaluate(() => window.__game.state.escaped) === true, 'afterglow + live blue -> escaped');
await sleep(1200);
await page.screenshot({ path: '/tmp/prismatic-playtest-escape.jpg', type: 'jpeg', quality: 82 });

// --- network + console hygiene ---
const external = requests.filter(u => !u.startsWith(`http://localhost:${PORT}`) && !u.startsWith('data:'));
ok(external.length === 0, `zero external requests (${requests.length} local) ${external.join(',')}`);
ok(errors.length === 0, `zero console/page errors ${errors.join(' | ')}`);

// --- dossier screenshots from presets ---
const shots = [
  ['cover', '1-cover.jpg'], ['start', '2-start.jpg'], ['split', '3-split.jpg'], ['mix', '4-mix.jpg'],
];
for (const [name, file] of shots) {
  await page.goto(`http://localhost:${PORT}/?shot=${name}`, { waitUntil: 'load' });
  await sleep(700);
  await page.screenshot({ path: `screenshots/${file}`, type: 'jpeg', quality: 82 });
  const sz = statSync(`screenshots/${file}`).size;
  ok(sz <= 262144, `${file} ${sz} bytes <= 256KiB`);
}

await browser.close();
server.kill();
console.log(process.exitCode ? 'PLAYTEST FAILED' : 'PLAYTEST ALL PASS');
