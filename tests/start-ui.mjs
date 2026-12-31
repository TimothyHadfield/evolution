// The first screen (a picture card per game version, one Continue bar), headless iPhone WebKit + laptop Chrome.
//   node tests/start-ui.mjs [shotDir]     SITE_ROOT=<other checkout> tests that one; ONLY=phone|laptop runs one of them
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(process.env.SITE_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..')), SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const pw = createRequire(join(homedir(), '.claude/tools/package.json'))('playwright');
const VERS = { base: 'Base', flight: 'Base + Flight', climate: 'Climate' };
// a room this phone is still in: online.js without the network, its lobby comes back on resume() (unless ?gone)
const ROOM = `export function createOnline() { let f = () => {}; return { on: (k, g) => { if (k === 'change') f = g; }, leave: async () => {}, start: async () => ({ ok: true }), setSeat: async () => ({ ok: true }),
  resume: async () => { if (sessionStorage.gone) return false; f({ status: 'lobby', code: '42', isHost: true, mySeat: 0, seats: [{ kind: 'human', name: 'Ann', online: true }, { kind: 'empty' }], options: { level: 'hard', exp: { v: 'climate', promos: [], scen: null } } }); return true; } }; }
export function findPlayers() {}`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

for (const [name, engine, viewport] of [['phone', 'webkit', { width: 393, height: 659 }], ['laptop', 'chromium', { width: 1280, height: 800 }]]) {
  if (process.env.ONLY && process.env.ONLY !== name) continue;
  test(name, { timeout: 180000 }, async (t) => {
    const srv = http.createServer(async (q, r) => {
      const p = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html');
      if (p === '/js/online.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(ROOM); return; }
      try { const b = await readFile(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    t.after(() => { srv.closeAllConnections(); srv.close(); });
    const browser = await pw[engine].launch(); t.after(() => browser.close());
    const ctx = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: 'reduce', ...(name === 'phone' ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
    await ctx.addInitScript(() => { try { localStorage.setItem('coach-offer:evo-first', 'true'); if (!localStorage.getItem('evolution:v1')) localStorage.setItem('evolution:v1', JSON.stringify({ v: 1, settings: { speed: 'fast' } })); } catch (e) { /* no storage */ } });
    await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const p = await ctx.newPage(), errs = [], URL0 = `http://127.0.0.1:${srv.address().port}/`;
    p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(e.message));
    const shot = async (n) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, `${n}-${name}.png`) }); };
    const open = async (h = '') => { await p.goto('about:blank'); await p.goto(URL0 + h); await p.waitForFunction(() => window.__evo); await p.waitForTimeout(400); };
    const cards = () => p.locator('[data-st-card]:visible').count();
    const saved = () => p.evaluate(() => { const g = __evo.store.game; return g ? { gid: g.gid, v: g.state.exp.v } : null; });
    const games = () => p.evaluate(() => Profile.stats().games);
    const inGame = () => p.locator('#v-play #game').isVisible();
    const ver = () => p.locator('#v-play [data-set="ver"] [aria-pressed="true"]').getAttribute('data-v');
    const yes = '.confirm-back [data-c="yes"]', no = '.confirm-back [data-c="no"]';
    // one decision of mine, picked by the game's Easy computer
    const step = () => p.evaluate(() => { const { store, table, B, E } = __evo, s = store.game.state; if (!s.over && E.toAct(s).includes(0)) { table.act(B.decide(s, 0, 'easy')); __evo.showTab('play', false); } });

    await t.test('opening the site shows the three versions on one screen', async () => {
      await open(); assert.equal(await cards(), 3);
      const s = await p.evaluate(() => { const e = document.querySelector('#start'), nav = document.querySelector('#tabs').getBoundingClientRect(), foot = document.querySelector('.st-foot').getBoundingClientRect().bottom; return { scroll: e.scrollHeight - e.clientHeight, page: document.documentElement.scrollWidth - innerWidth, foot, bar: nav.top > 100 ? nav.top : innerHeight, low: Math.min(...[...document.querySelectorAll('.st-card')].map((c) => c.offsetHeight)) }; });
      assert.ok(s.scroll <= 0 && s.page <= 0 && s.foot <= s.bar && s.low >= (name === 'phone' ? 180 : 280), JSON.stringify(s));
      assert.equal(await p.locator('[data-st-go]').count(), 0, 'nothing to continue yet');
      assert.equal(await p.locator('a[href="../"]:visible').count(), 1, 'the Hub icon');
    });
    for (const id of Object.keys(VERS)) await t.test(`${VERS[id]}: its card opens the setup with that version; back leads to the cards`, async () => {
      assert.match(await p.locator(`[data-st-card="${id}"]`).innerText(), new RegExp('^' + VERS[id].replace('+', '\\+')));
      await p.click(`[data-st-card="${id}"]`); await p.waitForSelector('[data-go="start"]'); assert.equal(await ver(), id); assert.equal(await cards(), 0);
      if (id === 'flight') { // the browser's Back, then the arrow; a reload stays in the setup
        await p.reload(); await p.waitForSelector('[data-go="start"]'); assert.equal(await ver(), id, 'reloaded in the setup'); await shot('setup');
        await p.goBack({ waitUntil: 'commit' }); await p.waitForTimeout(300);
      } else await p.click('.st-back');
      assert.equal(await cards(), 3);
    });
    await t.test('"?" opens that version’s rules and doesn’t start it', async () => {
      for (const [id, re] of [['base', /Evolution|Goal|round/i], ['flight', /Avian species/], ['climate', /Cooling Frills|Zone/]]) {
        await p.click(`[data-st-rules="${id}"]`); await p.waitForSelector('.coach-rules'); await p.waitForTimeout(200); assert.match(await p.locator('.coach-rules').innerText(), re);
        if (id === 'climate') { await shot('rules'); await p.goBack().catch(() => {}); } else await p.click('.coach-x');
        await p.waitForTimeout(300); assert.equal(await p.locator('.coach-rules').count(), 0); assert.equal(await cards(), 3);
      }
    });
    let g = null;
    await t.test('the add-ons stay in the setup; a game started from a card survives a reload in the middle', async () => {
      await p.click('[data-st-card="flight"]'); await p.click('[data-go="addons"]'); await p.waitForSelector('#sheet [data-pp="pp1"]'); await p.click('#sheet [data-pp="pp1"]'); await p.click('#sheet [data-close]'); await p.waitForTimeout(300);
      assert.match(await p.locator('[data-go="addons"]').innerText(), /\(1\)/); await p.click('[data-go="start"]'); await p.waitForTimeout(400); assert.ok(await inGame());
      assert.deepEqual(await p.evaluate(() => [__evo.store.game.state.exp.v, __evo.store.game.state.exp.promos]), ['flight', ['pp1']]);
      await step(); await p.waitForTimeout(300); g = await saved(); assert.ok(await p.evaluate(() => __evo.store.game.moved), 'a move is made');
      await p.reload(); await p.waitForFunction(() => window.__evo); await p.waitForTimeout(400);
      assert.ok(await inGame(), 'straight back in the game'); assert.equal(await cards(), 0); assert.deepEqual(await saved(), g);
    });
    await t.test('Back shows the cards, the computers wait, Continue returns to the same game', async () => {
      await p.goBack({ waitUntil: 'commit' }); await p.waitForTimeout(300); assert.equal(await cards(), 3); await shot('continue');
      const at = () => p.evaluate(() => JSON.stringify(__evo.store.game.state));
      let s = await at(); await p.waitForTimeout(1500); assert.equal(await at(), s, 'no moves behind the cards');
      assert.match(await p.locator('[data-st-go]').innerText(), /Continue\s+Base \+ Flight · Round \d/); assert.match(await p.locator('[data-st-card="flight"]').innerText(), /Round/);
      await p.click('[data-st-go]'); await p.waitForTimeout(200); assert.ok(await inGame()); assert.deepEqual(await saved(), g);
      // left in the middle of the computers' turns: they stop there, and go on after Continue
      for (let i = 0; i < 80 && !(await p.evaluate(() => { const { E, B, table, store } = __evo, st = store.game.state; if (E.toAct(st).includes(0)) table.act(B.decide(st, 0, 'easy')); const wait = !E.toAct(store.game.state).includes(0); __evo.showTab('play', false); if (wait) document.querySelector('#tabs [data-tab=play]').click(); return wait; })); i++) await p.waitForTimeout(300);
      assert.equal(await cards(), 3, 'Play tapped in the game: the cards');
      s = await at(); assert.equal(await p.evaluate(() => __evo.E.toAct(__evo.store.game.state).includes(0)), false, 'a computer is next'); await p.waitForTimeout(1500); assert.equal(await at(), s, 'the computers wait');
      await p.click('[data-st-go]'); await p.waitForFunction(() => __evo.E.toAct(__evo.store.game.state).includes(0), null, { timeout: 15000 });
    });
    await t.test('opening the site again shows the cards with Continue', async () => {
      await open(); assert.equal(await cards(), 3); await p.click('[data-st-go]'); await p.waitForTimeout(400); assert.ok(await inGame()); assert.deepEqual(await saved(), g);
      await p.click('#tabs [data-tab=lab]'); await p.click('#tabs [data-tab=play]'); await p.waitForTimeout(300); assert.ok(await inGame(), 'from another section: the game');
      await p.click('#tabs [data-tab=play]'); await p.waitForTimeout(300); assert.equal(await cards(), 3);
    });
    await t.test('a new game over the saved one asks first; no keeps it, yes counts the loss', async () => {
      const n = await games();
      for (const what of ['[data-st-card="base"]', '[data-st-link="online"]', '[data-st-link="daily"]']) {
        await p.click(what); await p.waitForSelector(yes); assert.match(await p.locator('.confirm-back').innerText(), /counts as a loss/, what);
        if (what.includes('online')) await p.goBack().catch(() => {}); else await p.click(no);
        await p.waitForTimeout(400); assert.equal(await p.locator('.confirm-back').count(), 0); assert.deepEqual(await saved(), g, what); assert.equal(await cards(), 3, what);
      }
      assert.equal(await games(), n, 'nothing recorded');
      await p.click('[data-st-card="base"]'); await p.waitForSelector(yes); await shot('asks'); await p.click(yes); await p.waitForSelector('[data-go="start"]');
      assert.equal(await saved(), null); assert.equal(await games(), n + 1); assert.equal(await ver(), 'base');
      await p.reload(); await p.waitForSelector('[data-go="start"]'); await p.goBack({ waitUntil: 'commit' }); await p.waitForTimeout(300); assert.equal(await cards(), 3);
      assert.equal(await p.locator('[data-st-go]').count(), 0);
    });
    await t.test('Play online, Daily and My stats from the cards', async () => {
      await p.click('[data-st-link="stats"]'); await p.waitForSelector('.pf-panel'); await p.click('.pf-x'); await p.waitForTimeout(400); assert.equal(await cards(), 3);
      await p.click('[data-st-link="online"]'); await p.waitForSelector('[data-on="create"]'); await p.click('[data-on="back"]'); await p.waitForTimeout(400); assert.equal(await cards(), 3, 'Back from online');
      await p.click('[data-st-link="daily"]'); await p.waitForFunction(() => __evo.store.game && __evo.store.game.daily); await p.waitForTimeout(300); assert.ok(await inGame());
      await p.goBack({ waitUntil: 'commit' }); await p.waitForTimeout(300); assert.match(await p.locator('[data-st-go]').innerText(), /Daily game/);
      await p.click('[data-st-link="daily"]'); await p.waitForTimeout(300); assert.ok(await inGame(), 'today’s Daily goes on');
    });
    await t.test('straight in: #play, the other sections, an online room; a room that is gone shows the cards', async () => {
      await open('#play'); assert.ok(await inGame()); assert.equal(await cards(), 0);
      await open('#lab'); assert.ok(await p.locator('#v-lab').isVisible()); await p.goBack({ waitUntil: 'commit' }); await p.waitForTimeout(300); assert.equal(await cards(), 3);
      const online = () => p.evaluate(() => { const s = __evo.store; s.game = null; s.online = true; localStorage['evolution:v1'] = JSON.stringify(s); });
      await online(); await open(); assert.equal(await cards(), 0); assert.equal(await p.locator('.code-big').innerText(), '42');
      await online(); await p.evaluate(() => { sessionStorage.gone = 1; }); await open(); assert.equal(await cards(), 3);
    });
    await t.test('no page errors', () => assert.deepEqual(errs, []));
  });
}
