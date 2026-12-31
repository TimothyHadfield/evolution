// Challenge games + game log, headless: node tests/challenge-ui.mjs <url> [shotDir]
import { check } from '../../_profile/tools/challenge-check.mjs';
// one decision of my own, picked by the game's Easy computer (true when the game is over)
const step = (p) => p.evaluate(() => {
  const { store, table, B, E } = __evo, s = table && store.game && store.game.state;
  if (!s || s.over) return true;
  if (E.toAct(s).includes(0)) { table.act(B.decide(s, 0, 'easy')); __evo.showTab('play', false); }
  return false;
});
await check({
  game: 'evolution', url: process.argv[2], out: process.argv[3],
  init: () => { try { if (!localStorage.getItem('evolution:v1')) localStorage.setItem('evolution:v1', JSON.stringify({ v: 1, settings: { level: 'easy', opps: 2, speed: 'fast' } })); } catch (e) {} },
  ready: async (p) => { await p.waitForTimeout(800); const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click();
    // the start screen: on with the saved game, else the base game's card
    const go = p.locator('[data-st-go]:visible'), card = p.locator('[data-st-card="base"]:visible');
    if (await go.count()) await go.click(); else if (await card.count()) await card.click(); },
  setup: (p) => p.click('[data-set="opps"] [data-v="1"]'),
  start: async (p) => { await p.click('[data-go="start"]'); await p.waitForTimeout(500); },
  off: (p) => p.evaluate(() => !document.querySelector('[data-go="undo"], [data-go="hint"], #v-play .odds')),
  move: async (p) => { await step(p); await p.waitForTimeout(700); },
  leave: async (p) => { await p.click('[data-go="menu"]'); await p.waitForTimeout(300); await p.click('[data-m="quit"]'); },
  lost: () => { const s = JSON.parse(localStorage['evolution:v1']); s.game = null; localStorage['evolution:v1'] = JSON.stringify(s); },
  finish: async (p) => { for (let i = 0; i < 2500; i++) { if (await step(p)) return; await p.waitForTimeout(50); } },
  finishMs: 6000, need: ['n', 'f', 'k', 'l', 'v', 'o', 'sc', 'os'], x: ['food', 'pop', 'traits', 'species', 'starve', 'lost', 'best'],
});