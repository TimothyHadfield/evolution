// End of a game (Tim, 2026-12-09): "Once a game finishes, the user wants to be able to see how everything
// went ... or just have a picture of the board". A real finished 3-player game (Hard computers play every seat,
// the real engine), then: the final scores show (a box over the table); "See the board" puts them away and every
// species on the table is in view with nothing on top; a "Game over" bar with "Show result" is on screen; "Show
// result" brings the scores back (Study, New game). Phone 393x659 (WebKit) and laptop 1280x800 (Chromium).
//   node tests/endview-ui.mjs [url] [--shots dir]      (no url: serves this folder itself)
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
const req = createRequire(import.meta.url);
const pw = createRequire(join(homedir(), '.claude/tools/') + 'x.js')('playwright');
const E = req('../js/engine.js'), B = req('../js/bots.js');

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
let url = args.find((a) => a.startsWith('http')), server = null;
if (!url) {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  server = createServer(async (rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    try { const d = await readFile(join(ROOT, p)); rs.writeHead(200, { 'Content-Type': T[extname(p)] || 'application/octet-stream' }); rs.end(d); } catch { rs.writeHead(404); rs.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/`;
}
let failed = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };

// a real game to the end: seat 0 is a person, answered by the Hard computer
const players = [{ name: 'You', bot: null }, { name: 'Computer 1', bot: 'hard' }, { name: 'Computer 2', bot: 'hard' }];
let s = E.newGame({ seed: 21, players, quick: false, stepBots: true });
for (let g = 0; !s.over && g < 20000; g++) { const ta = E.toAct(s); if (ta[0] == null) break; s = E.apply(s, ta[0], B.decide(s, ta[0], 'hard')); }
check(!!s.over, 'fixture: a finished game');
const store = JSON.stringify({ v: 1, settings: { opps: 2, level: 'hard', odds: true, hints: true, threat: true, quick: false, speed: 'fast', name: '' }, game: { state: s, notes: [], level: 'hard' }, last: null, online: false });

const LOOK = () => {
  const box = document.getElementById('over');
  const parts = [...document.querySelectorAll('#game .opp, #game .board')].filter((e) => { const b = e.getBoundingClientRect(); return b.height > 0 && b.width > 0 && b.top < innerHeight && b.bottom > 0; });
  const covered = parts.filter((e) => { const b = e.getBoundingClientRect(); const x = b.left + b.width / 2, y = Math.max(0, b.top) + Math.min(b.height / 2, 16); const hit = document.elementFromPoint(x, y); return !hit || !e.contains(hit); }).length;
  const bar = document.querySelector('#v-play .endbar');
  const bb = bar && bar.getBoundingClientRect();
  const nav = document.querySelector('nav.tabs');
  const nb = nav && nav.getBoundingClientRect();
  const limit = nb && nb.top > innerHeight / 2 ? nb.top : innerHeight;
  return { box: !!box, parts: parts.length, covered, bar: bar ? bar.textContent : '', barOn: !!bb && bb.height > 0 && bb.top >= 0 && bb.bottom <= limit + 1, scrollW: document.scrollingElement.scrollWidth - innerWidth };
};

for (const [label, engine, vp] of [['phone 393x659', 'webkit', { width: 393, height: 659 }], ['laptop 1280x800', 'chromium', { width: 1280, height: 800 }]]) {
  const browser = await pw[engine].launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
  await ctx.addInitScript((v) => { try { if (!sessionStorage.getItem('s')) { localStorage.setItem('evolution:v1', v); localStorage.setItem('coach:evolution', '{"offered":1,"done":1}'); localStorage.setItem('coach-offer:evo-first', 'true'); sessionStorage.setItem('s', '1'); } } catch (e) {} }, store);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url + '#play', { waitUntil: 'load' });
  await page.waitForSelector('#over', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
  const a = await page.evaluate(LOOK);
  check(a.box, `${label}: final scores show`);
  if (shots) await page.screenshot({ path: join(shots, `${vp.width}-1-result.png`) });
  const see = page.locator('#over [data-end="seeboard"]');
  check(await see.count() === 1, `${label}: "See the board" on the final scores`);
  if (await see.count()) {
    await see.click(); await page.waitForTimeout(500);
    const b = await page.evaluate(LOOK);
    check(!b.box && b.parts >= 3 && b.covered === 0, `${label}: table uncovered (${b.covered}/${b.parts} covered, box ${b.box})`);
    check(/Game over/.test(b.bar) && /Show result/.test(b.bar) && b.barOn, `${label}: Game over bar on screen ("${b.bar}")`);
    check(b.scrollW <= 0, `${label}: no sideways scroll`);
    if (shots) await page.screenshot({ path: join(shots, `${vp.width}-2-board.png`) });
    await page.locator('#v-play .endbar [data-end="showresult"]').click(); await page.waitForTimeout(500);
    const c = await page.evaluate(LOOK);
    check(c.box && await page.locator('#over [data-go="new"]').count() === 1 && await page.locator('#over [data-go="study"]').count() === 1, `${label}: Show result brings the scores back (Study, New game)`);
  }
  check(!errors.length, `${label}: no console errors ${errors.join(' | ')}`);
  await browser.close();
}
if (server) server.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
