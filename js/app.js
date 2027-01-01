/* Evolution Lab: the screens. One store object (localStorage 'evolution:v1'), render*() functions
   writing template strings, one delegated click handler per view. The game lives in EvoEngine as a
   JSON state; a "table" object is the seat transport (this device, or an online room). */
(function () {
  'use strict';
  const VERSION = '1.2 · 2026-10-20';
  const { TRAITS, TEXT, FOOD } = EvoCards;
  // CARD = every card by id (base, Flight, promos, Climate 1000+); the base deck for the Lab numbers
  const CARD = EvoCards.CARD, BASE_DECK = EvoCards.DECK;
  const EXP0 = () => ({ v: 'base', promos: [], scen: null });
  const isEvCard = id => id >= 0 && EvoCards.isEvent(id);
  // Evolution: Climate (js/climate.js), chosen in the version picker. VER = the version of the game on screen.
  const CL = window.EvoClimate || null;
  let VER = null;
  const tText = t => (VER === 'climate' && EvoCards.CLIMATE_TEXT[t]) || TEXT[t] || '';
  const E = EvoEngine, B = EvoBots, O = EvoOdds, A = EvoArt;
  const KEY = 'evolution:v1';
  let ME = 0;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#f0b354', '#6ea8fe', '#e98bd0', '#6ee7a8', '#c9a0ff', '#ff9f7a'];
  const LEVELS = ['easy', 'medium', 'hard'];
  const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
  const cut = (s, n) => Array.from(s).slice(0, n).join(''); // never splits an emoji in half
  const T = id => CARD[id].trait;
  const STRENGTH = window.EvoStrength || null;

  // ------------------------------------------------------------------ sound & effects (js/fx.js + js/game-fx.js)
  const FXL = window.FX || null, GFX = window.EvoFx || null;
  const TB = window.TABLE || null;
  const fxEnv = { table: TB, wait: (ms, fn) => (ms ? setTimeout(fn, ms) : fn()), el: s => document.querySelector(s), all: s => Array.from(document.querySelectorAll(s)) };
  function fxClasses() {
    if (!FXL) return;
    const s = FXL.settings;
    document.body.classList.toggle('fx-still', !s.animations);
    document.body.classList.toggle('fx-fast', s.animSpeed === 'fast');
  }
  if (FXL) { FXL.init({ game: 'evolution', accent: '#6ea8fe', onChange: fxClasses }); if (GFX) GFX.define(FXL); fxClasses(); }
  const sfx = (name, o) => { if (FXL) FXL.play(name, o); };
  // a card glides from the hand to where it was played (a copy; the real card re-renders in place)
  function fxFly(from, to) { return FXL && from && to ? FXL.flyTo(from, to, { duration: 360, fade: true }) : Promise.resolve(); }

  // ------------------------------------------------------------------ storage
  function fresh() {
    return { v: 1, settings: { opps: 2, level: 'hard', odds: true, hints: true, threat: true, quick: false, speed: 'normal', name: '', exp: EXP0() }, game: null, last: null, online: false };
  }
  const store = (function () {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.v === 1) {
        const out = Object.assign(fresh(), s, { settings: Object.assign(fresh().settings, s.settings || {}) });
        const st = out.settings, def = fresh().settings;
        if (![1, 2, 3, 4, 5].includes(st.opps)) st.opps = def.opps;
        if (!LEVELS.includes(st.level)) st.level = def.level;
        if (!['slow', 'normal', 'fast'].includes(st.speed)) st.speed = def.speed;
        st.odds = st.odds !== false; st.hints = st.hints !== false; st.threat = st.threat !== false; st.quick = st.quick === true;
        st.name = typeof st.name === 'string' ? cut(st.name, 20) : '';
        // game version + add-ons (settings from before them: the base game)
        const x = st.exp && typeof st.exp === 'object' ? st.exp : {};
        st.exp = { v: ['base', 'flight', 'climate'].includes(x.v) ? x.v : 'base', promos: (Array.isArray(x.promos) ? x.promos : []).filter(k => EvoCards.PROMOS[k]), scen: EvoCards.SCENARIOS[x.scen] ? x.scen : null };
        return out;
      }
    } catch (e) { /* private mode or bad JSON: start fresh */ }
    return fresh();
  })();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* full or blocked: keep playing */ } }

  // ------------------------------------------------------------------ tables (seat transports)
  function LocalTable(game) { this.game = game; }
  LocalTable.prototype.view = function () { return E.view(this.game.state, ME); };
  LocalTable.prototype.act = function (action) {
    const before = this.game.state;
    const note = noteFor(before, action);
    const next = E.apply(before, ME, action); // throws on an illegal move: nothing below changes
    // Undo (vs the computer, not in the Daily or the guided game) takes back to just before this move
    if (undoMode()) this.game.undo = { state: before, notes: this.game.notes.length };
    this.game.moved = true;
    this.game.state = next;
    for (const n of [].concat(note || [])) { this.game.notes.push(n); if (this.game.notes.length > 300) this.game.notes.shift(); }
    save();
    return true;
  };
  // ------------------------------------------------------------------ guided first game, rules, My stats
  const COACH = window.COACH || null, TU = window.EvoTutorial || null, EP = window.EvoProfile || null;
  const PF = () => !!(window.Profile && EP);
  const TUT_ID = 'evo-first';
  let tour = null;
  // what a saved game carries besides the engine state (old saves get the defaults)
  function meta(o) {
    return Object.assign({ notes: [], gid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), moved: false, helped: false, recorded: false, daily: null, tut: false, undo: null }, o);
  }
  function undoMode() { const g = store.game; return !!(table && !table.online && g && !g.tut && !g.daily) && !isChal(); }
  function canUndo() { const g = store.game; return undoMode() && !!g.undo && !g.state.over; }
  // ---- the game log (shared kit js/profile.js) follows the table: opens the record, or carries it on after a reload (repeats are ignored)
  const slotNow = () => (table && table.online ? 'online' : 'g');
  const isChal = () => PF() && !!table && window.Profile.isChallenge(slotNow());
  const chalOpen = slot => { const o = PF() && window.Profile.openGame(slot); return !!(o && o.c); };
  /** Leaving a challenge game says what it costs first; otherwise the game's own question. */
  function askLeave(slot, msg, yes, then) {
    if (chalOpen(slot)) window.Profile.confirmQuit(slot).then(y => { if (y) then(); }); else confirmBox(msg, yes, then);
  }
  function logSync() {
    if (!PF()) return;
    const P = window.Profile, on = !!(table && table.online), g = store.game;
    let code = null; try { code = localStorage.getItem('online.evolution'); } catch (e) { /* blocked */ }
    if (!on && !store.online && !code) P.settle(false, 'online');
    if (!g || g.tut) P.settle(false);
    if (on) {
      const sn = table.snap, v = sn && sn.pub && sn.mySeat >= 0 ? table.view() : null;
      if (v && !v.over && sn.code) P.begin({ slot: 'online', key: sn.code, mode: 'online', players: v.players.length, seat: EP.seatOf(v, ME), variant: EP.variant(v), opp: (sn.seats || []).filter(x => x.kind !== 'human').map(() => (sn.options || {}).level || 'hard') });
      return;
    }
    if (!g || !g.state || g.tut || g.recorded || g.state.over || !table) return;
    const st = g.state;
    P.begin({ key: g.gid, mode: 'computer', level: g.level, players: st.players.length, seat: EP.seatOf(st, 0), variant: EP.variant(st), opp: st.players.slice(1).map(p => p.bot || g.level), daily: !!g.daily, seed: g.seed, challenge: g.fresh ? undefined : false });
  }
  function recordOnline(v) {
    if (!PF() || !window.Profile.openGame('online') || !v.result) return;
    const w = v.result.winners.indexOf(ME) >= 0, tie = w && v.result.winners.length > 1, d = EP.details(v, ME, null);
    try { window.Profile.recordResult({ mode: 'online', level: null, won: w && !tie, draw: tie, score: d.score, log: Object.assign(d, { slot: 'online' }) }); } catch (e) { /* the stats never stop the game */ }
  }
  // one result per game: a finished game, or one left after your first move (a loss); the guided game never counts
  function recordGame(g) {
    if (!PF() || !g || !g.state || g.recorded || g.tut || !(g.state.over || g.moved)) return null;
    g.recorded = true; save();
    try {
      const r = EP.result({ st: g.state, me: 0, level: g.level, helped: g.helped, daily: !!g.daily });
      if (g.daily) r.date = g.daily;
      r.log = Object.assign(EP.details(g.state, 0, g.notes), g.state.over ? {} : { abort: true });
      return (ui.rec = { gid: g.gid, out: window.Profile.recordResult(r) });
    } catch (e) { return null; }
  }
  // a game you leave before it ends: counted as a loss once you've made a move
  const leaving = () => { const g = store.game; return !!(g && g.state && !g.state.over && g.moved && !g.recorded && !g.tut && isLocal()); };
  function abandon() { if (leaving()) recordGame(store.game); else if (PF() && isLocal()) window.Profile.abandon(); }
  let table = null;
  if (store.game && store.game.state) {
    // a game saved before My stats existed: never record it late; leaving it counts once you'd moved
    if (store.game.gid == null) try {
      const st = store.game.state;
      store.game = meta(Object.assign({ moved: !!(st.round > 1 || (st.log || []).some(l => l.p === ME)), recorded: !!st.over }, store.game));
    } catch (e) { /* the load below decides */ }
    try { table = new LocalTable(store.game); table.view(); } catch (e) { table = null; store.game = null; save(); }
  }

  // Study notes: how each of my choices compares with what the Hard computer would do
  function noteFor(s, action) {
    try {
      if (s.phase === 'feed' && s.turn === ME) {
        const best = B.decide(s, ME, 'hard');
        const vMine = B.rate(s, ME, action), vBest = B.rate(s, ME, best);
        return { r: s.round, k: 'feed', mine: describe(s, action), best: describe(s, best), lost: Math.max(0, vBest - vMine) };
      }
      const foodNote = (mine, best) => ({ r: s.round, k: 'food', mine: 'Food card: ' + T(mine) + ' (' + fmtFood(CARD[mine].food) + ')', best: 'Food card: ' + T(best) + ' (' + fmtFood(CARD[best].food) + ')', same: best === mine || CARD[best].trait === CARD[mine].trait && CARD[best].food === CARD[mine].food });
      if (s.phase === 'food' && action.t === 'food') return foodNote(action.card, B.decide(s, ME, 'hard').card);
      if (s.phase === 'play' && action.t === 'play') {
        const play = { r: s.round, k: 'play', mine: action.moves.length ? action.moves.map(m => describeMove(s, m)).join(' · ') : 'Played no cards' };
        // fluid play: the food card came with the plays; compare it with the Hard computer's food card too
        if (s.fluid && action.food != null) { const best = B.decide(s, ME, 'hard'); return best.food != null ? [foodNote(action.food, best.food), play] : play; }
        return play;
      }
    } catch (e) { /* notes are extras */ }
    return null;
  }
  const fmtFood = f => (f == null ? '–' : (f > 0 ? '+' : '') + f);
  function spName(s, id) {
    const loc = E.findSp(s, id);
    if (!loc) return 'a species';
    const sp = loc.sp;
    const who = loc.p === ME ? 'your' : esc(s.players[loc.p].name) + '’s';
    return who + ' ' + sp.body + '/' + sp.pop + (sp.traits.length ? ' ' + sp.traits.map(T).join('+') : '');
  }
  function describe(s, a) {
    if (!a) return '—';
    if (a.t === 'pass') return 'Stop feeding';
    if (a.t === 'leaf') return 'Leaf traits in the best order';
    if (a.t === 'eat') return 'Eat plant food' + (a.src === 'cliff' ? ' at the cliff' : '') + ' with ' + spName(s, a.s);
    if (a.t === 'intel') return 'Intelligence food for ' + spName(s, a.s);
    if (a.t === 'teeth') return 'Sharp Teeth food for ' + spName(s, a.s);
    if (a.t === 'copro') return 'Coprophagia: food from the bag for ' + spName(s, a.s);
    if (a.t === 'attack') return 'Attack ' + spName(s, a.target) + ' with ' + spName(s, a.s);
    if (a.t === 'evdone') return 'No more events';
    if (a.t === 'ev') return T(a.card) + (a.target != null ? ' on ' + spName(s, a.target) : a.s != null ? ' for ' + spName(s, a.s) : '');
    if (a.t === 'mimic') return 'Mimicry copies ' + T(a.from);
    if (a.t === 'claws') return 'Claws: Climbing this round';
    if (a.t === 'mutate') return 'Rapid Mutation becomes ' + (a.card != null ? T(a.card) : 'nothing');
    if (a.t === 'react') return a.card != null ? 'Play Last Stand' : 'No Last Stand';
    return a.t;
  }
  function describeMove(s, m) {
    if (m.t === 'avian') return 'New Avian species (2 cards)';
    const t = T(m.card);
    if (m.t === 'drop') return 'Discard ' + t + ' from a species';
    if (m.t === 'species') return t + ' → new species';
    if (m.t === 'body') return t + ' → body +1';
    if (m.t === 'pop') return t + ' → population +1';
    return t + ' as a trait';
  }

  // ------------------------------------------------------------------ online table
  function OnlineTable(room) { this.online = true; this.room = room; this.snap = room.view(); }
  OnlineTable.prototype.view = function () { return EvoOnlineGame.viewFromSnap(this.snap); };
  OnlineTable.prototype.act = function (action) {
    net.busy = true; net.sentV = this.snap.v; clearTimeout(net.timer);
    net.timer = setTimeout(() => { net.busy = false; renderPlay(); }, 8000);
    this.room.act(action).then(r => { if (!r.ok) { unbusy(); sfx('error'); toast(r.message); renderPlay(); } });
    return true;
  };
  const net = { room: null, snap: null, busy: false, sentV: null, timer: null, savedLast: false, connecting: false, joining: false };
  const kitRoom = () => { try { return !!localStorage.getItem('online.evolution'); } catch (e) { return false; } };
  if (kitRoom()) store.online = true;   // a reload without internet dropped our own mark, but the kit kept the room: try it again
  function loadOnline() {
    if (net.room) return Promise.resolve(net.room);
    return import(new URL('js/online.js?v=e980ca45', location.href).href).then(mod => {
      if (net.room) return net.room;
      net.room = mod.createOnline({ game: EvoOnlineGame.game, gameId: 'evolution', botDelayMs: 700 });
      // "Find players" (shared online.js): lists waiting rooms; a tap types the code and presses Join.
      mod.findPlayers({ online: net.room, code: '#on-code', join: '[data-on="join"]', create: '[data-on="create"]' });
      net.room.on('change', onNet);
      net.room.on('error', msg => { unbusy(); toast(String(msg)); if (ui.tab === 'play') renderPlay(); });
      return net.room;
    });
  }
  function unbusy() { net.busy = false; clearTimeout(net.timer); }
  function backToLocal() {
    ME = 0; net.savedLast = false;
    table = store.game && store.game.state ? new LocalTable(store.game) : null;
  }
  function onNet(snap) {
    net.snap = snap;
    if (net.busy && snap.v !== net.sentV) unbusy();
    if (snap.status === 'playing' || snap.status === 'finished') {
      if (!table || !table.online) { table = new OnlineTable(net.room); resetSel(); net.savedLast = false; ui.fxFresh = snap.status === 'playing'; }
      table.snap = snap;
      ME = snap.mySeat >= 0 ? snap.mySeat : 0;
      if (snap.status === 'finished' && snap.pub && !net.savedLast) { net.savedLast = true; store.last = { view: EvoOnlineGame.viewFromSnap(snap), notes: [], online: true }; recordOnline(store.last.view); save(); }
    } else if (table && table.online) backToLocal();
    if (snap.status === 'closed' || snap.status === 'left') {
      store.online = false; save();
      if (PF()) window.Profile[snap.status === 'closed' ? 'cancel' : 'abandon']('online');
      if (snap.status === 'closed') toast('The room was closed');
    }
    if (ui.tab === 'play') renderPlay();
  }
  function leaveOnline() {
    const r = net.room;
    if (PF()) window.Profile.abandon('online');
    store.online = false; ui.online = false; save();
    net.snap = null; backToLocal(); resetSel();
    if (r) r.leave().catch(() => {});
    renderPlay();
  }
  async function onlineBtn(k) {
    if (k === 'open') { ui.online = true; ui.cards = false; try { history.pushState({ tab: 'play', on: 1 }, '', '#play'); } catch (e) { /* file:// */ } renderPlay(); loadOnline().catch(() => toast('Online play couldn’t load. Check your internet.')); return; }
    if (k === 'back') {
      if (net.snap && net.snap.status === 'lobby') { confirmBox('Leave this room?', 'Leave', leaveOnline); return; }
      if (history.state && history.state.on) { history.back(); return; } // the same as the phone's Back
      if (net.joining) { leaveOnline(); return; }   // still asking the host: stop asking
      ui.online = false; renderPlay(); return;
    }
    if (k === 'start') {
      if (net.connecting) return;
      net.connecting = true; renderPlay();
      const r = await net.room.start();
      net.connecting = false;
      if (!r.ok) toast(r.message);
      renderPlay(); return;
    }
    if (k !== 'create' && k !== 'join') return;
    const nameEl = $('#on-name');
    if (nameEl) { store.settings.name = cut(nameEl.value.trim(), 20); save(); }
    const name = store.settings.name || 'Player';
    const codeEl = $('#on-code');
    const code = codeEl ? codeEl.value.trim().toUpperCase() : '';
    if (k === 'join' && !/^([0-9]{2}|[A-Z0-9]{4,8})$/.test(code)) { toast('Type the room code'); return; }
    if (net.connecting) return;
    net.connecting = true; renderPlay();
    let r;
    try {
      const room = await loadOnline();
      if (k === 'create') {
        const seats = ['human'].concat(new Array(store.settings.opps).fill('empty'));
        r = await room.createRoom({ name, seats, options: { level: store.settings.level, quick: store.settings.quick, exp: playExp(store.settings.exp) } });
      } else { net.joining = true; r = await room.joinRoom(code, name); }
    } catch (e) { r = { ok: false, message: 'Online play couldn’t load. Check your internet.' }; }
    net.connecting = net.joining = false;
    if (r.ok) { store.online = true; save(); } else if (!r.left) toast(r.message);   // left = went away before the host answered
    renderPlay();
  }

  // ------------------------------------------------------------------ ui state
  // fluid play (food card placed in the play turn): food = my planned food card, foodAt = how many planned plays
  // came before it (so Undo takes back in order), grow = a card put on the discard pile, waiting for Body / Pop / +
  const FINALE_MS = 4500, FINALE_FAST = 2500; // how long a just-ended game stays on the table
  const ui = { cards: false /* the first screen is up: the table and the computers wait */, hideOver: false, online: false, tab: 'play', sel: null, mode: 'trait', draft: [], food: null, foodAt: 0, grow: null, feedSel: null, target: null, needCard: null, cycle: [], prevLog: 0, botTimer: null, gen: 0, labTab: 'traits', calc: null, studyRound: null };
  function resetSel() { ui.sel = null; ui.mode = 'trait'; ui.draft = []; ui.food = null; ui.foodAt = 0; ui.grow = null; ui.feedSel = null; ui.target = null; ui.needCard = null; ui.cycle = []; }
  function restoreDraft() {
    try {
      const g = store.game, d = g && g.draft;
      if (d && Array.isArray(d.moves) && g.state.phase === 'play' && d.r === g.state.round && E.toAct(g.state).indexOf(ME) >= 0) {
        ui.draft = d.moves.slice(0, 60);
        const hand = g.state.players[ME].hand;
        if (g.state.fluid && d.food != null && hand.indexOf(d.food) >= 0 && !ui.draft.some(m => m.card === d.food)) { ui.food = d.food; ui.foodAt = Math.min(+d.foodAt || 0, ui.draft.length); }
      }
    } catch (e) { ui.draft = []; ui.food = null; }
  }
  restoreDraft();
  // the same game open in two tabs: whatever one tab saves, the other picks up (no move is ever undone)
  window.addEventListener('storage', e => {
    if (e.key !== KEY || !e.newValue || (table && table.online)) return;
    try {
      const s = JSON.parse(e.newValue);
      if (!s || s.v !== 1) return;
      store.game = s.game || null; store.last = s.last || null;
      Object.assign(store.settings, s.settings || {});
      table = store.game && store.game.state ? new LocalTable(store.game) : null;
      if (table) table.view();
    } catch (x) { return; }
    clearTimeout(ui.botTimer); ui.gen++; resetSel(); restoreDraft(); ui.hideOver = false;
    render();
  });
  // a tab in the background doesn't play the computers' turns; they carry on when you come back
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ui.tab === 'play' && isLocal()) renderPlay(); });
  // turning the phone or resizing the window: fit the table again to the new screen
  let resizeT = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (ui.tab === 'play' && table && ui.fit && ui.fit.key.split(':')[0] !== innerWidth + 'x' + innerHeight) renderPlay(); }, 200); });

  // ------------------------------------------------------------------ small helpers
  function heat(x, lo, hi) { const f = Math.max(0, Math.min(1, (x - lo) / (hi - lo))); return 'hsl(' + Math.round(f * 130) + ', 70%, 62%)'; }
  const pct = x => Math.round(x * 100) + '%';
  const qBtn = text => '<button class="q" data-q="' + esc(text) + '" aria-label="Why?">?</button>';
  function toast(msg) {
    msg = String(msg || '');
    // the browser's own words when the online code can't download (no internet) mean nothing to a player
    if (/importing a module|module script|failed to fetch|load failed|networkerror/i.test(msg)) msg = 'Online play couldn’t load. Check your internet.';
    if ([...document.querySelectorAll('.toast')].some(t => t.textContent === msg)) return; // the same note once
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2400);
  }
  function confirmBox(msg, yes, onYes) {
    const back = document.createElement('div');
    back.className = 'confirm-back';
    back.innerHTML = '<div class="panel"><p style="margin:0 0 14px">' + esc(msg) + '</p><div class="row" style="justify-content:flex-end">' +
      '<button class="btn ghost" data-c="no">Cancel</button><button class="btn primary" data-c="yes">' + esc(yes) + '</button></div></div>';
    back.addEventListener('click', e => {
      const b = e.target.closest('[data-c]');
      if (e.target === back || b) { back.remove(); overlayClosed(); if (b && b.dataset.c === 'yes') onYes(); }
    });
    document.body.appendChild(back);
    overlayOpened();
  }
  // Back closes an open sheet or question instead of leaving the page: each one gets a history entry,
  // which is taken back off when it is closed another way
  function overlayOpen() { return !!($('#sheet') || document.querySelector('.confirm-back:not(#over)') || (COACH && COACH.rulesOpen())); }
  function overlayOpened() {
    if (ui.ovHist) return;
    try { history.pushState({ tab: ui.tab, cards: ui.cards ? 1 : 0, ov: 1 }, '', urlOf(ui.tab, ui.cards)); ui.ovHist = true; } catch (e) { /* file:// */ }
  }
  function overlayClosed() {
    setTimeout(() => {
      if (!ui.ovHist || overlayOpen()) return;
      ui.ovHist = false; ui.skipPop = true;
      try { history.back(); } catch (e) { ui.skipPop = false; }
    }, 0);
  }
  function sheet(title, html, onClick) {
    const old = $('#sheet'); if (old) old.remove(); // one sheet replaces another on the same history entry
    const back = document.createElement('div');
    back.className = 'sheet-back'; back.id = 'sheet';
    back.innerHTML = '<div class="sheet"><div class="row"><h3 class="grow">' + esc(title) + '</h3><button class="btn small ghost" data-close>Close</button></div><div class="scroll">' + html + '</div></div>';
    back.addEventListener('click', e => {
      if (e.target === back || e.target.closest('[data-close]')) { closeSheet(); return; }
      if (onClick) onClick(e);
    });
    document.body.appendChild(back);
    overlayOpened();
  }
  function closeSheet() { const s = $('#sheet'); if (s) { s.remove(); overlayClosed(); } }
  // soft hyphens so long one-word trait names break cleanly on small cards instead of being cut off
  // (fit pass round 3: a break in every long word, so a name fits the ~30px strip a held card shows at 10px,
  // and narrow boards break "Defen-sive" instead of "Defensi ve")
  const SOFT = { Intelligence: 'Intel­li­gence', Cooperation: 'Co­op­er­ation', Burrowing: 'Bur­row­ing', Carnivore: 'Carni­vore', Scavenger: 'Scav­enger', Symbiosis: 'Sym­biosis',
    Ambush: 'Am­bush', Climbing: 'Climb­ing', 'Defensive Herding': 'De­fen­sive Herd­ing', 'Fat Tissue': 'Fat Tis­sue', Fertile: 'Fer­tile',
    Foraging: 'For­ag­ing', 'Pack Hunting': 'Pack Hunt­ing', 'Warning Call': 'Warn­ing Call' };
  const tName = t => esc(SOFT[t] || t);
  function famStyle(t) { const f = A.FAMILY[t] || 'feed'; return '--paper:' + A.PAPER[f] + ';--ink:' + A.INK[f]; }

  // a trait card face (id = deck id, or -1 for a face-down card)
  function cardFace(id, o) {
    o = o || {};
    if (id < 0) return '<div class="tc tbl-card tbl-back evo-back ' + (o.cls || '') + '"' + (o.style ? ' style="' + o.style + '"' : '') + (o.attr || '') + '></div>';
    const c = CARD[id];
    return '<div class="tc tbl-card ' + (o.cls || '') + '" style="' + famStyle(c.trait) + (o.delay ? ';animation-delay:' + o.delay + 'ms' : '') + (o.style ? ';' + o.style : '') + '"' + (o.attr || '') + '>' +
      faceInner(c.trait, c.food, o.big, c) + '</div>';
  }
  // what is printed on a trait card: name across the top, the drawing, the rules text (big cards), the food leaf bottom right
  // (Climate cards: their suns or snowflakes bottom left)
  function faceInner(t, food, big, c) {
    return '<span class="tn">' + tName(t) + '</span><span class="art" data-f="' + (A.FAMILY[t] || 'feed') + '">' + A.icon(t) + '</span>' + (big ? '<span class="tx">' + esc(tText(t)) + '</span>' : '') +
      (food != null ? '<span class="fd' + (food < 0 ? ' neg' : '') + '">' + fmtFood(food) + '</span>' : '') + climIcons(c);
  }
  function climIcons(c) {
    const n = c && (c.sun || c.snow);
    if (!n || !A.clim) return '';
    const k = c.sun ? 'sun' : 'snow';
    return '<span class="ci" aria-label="' + n + ' ' + (c.sun ? 'sun' : 'snowflake') + (n > 1 ? 's' : '') + '">' + A.clim(k).repeat(n) + '</span>';
  }
  // turn a face-down card over in 3-D: it turns edge-on, the face is swapped in, it turns back flat.
  // (no backface trick, so it looks the same in every browser)
  function turnOver(el, id, delay) {
    setTimeout(() => {
      if (!el.isConnected || !el.animate) return;
      const half = Math.round(190 * (FXL && FXL.settings.animSpeed === 'fast' ? 0.55 : 1));
      const a = el.animate([{ transform: 'perspective(320px) rotateY(0deg)' }, { transform: 'perspective(320px) rotateY(90deg)' }], { duration: half, easing: 'ease-in', fill: 'forwards' });
      a.onfinish = () => {
        if (!el.isConnected) return;
        const t = document.createElement('template');
        t.innerHTML = cardFace(id, { style: el.style.zIndex ? 'z-index:' + el.style.zIndex : '' });
        const face = t.content.firstElementChild;
        el.replaceWith(face);
        face.animate([{ transform: 'perspective(320px) rotateY(-90deg)' }, { transform: 'none' }], { duration: half, easing: 'ease-out' });
      };
    }, delay);
  }
  function bigTrait(t, foodVal, c) {
    return '<div class="tc tbl-card big" style="' + famStyle(t) + '">' + faceInner(t, foodVal, true, c) + '</div>';
  }

  // ------------------------------------------------------------------ tabs + back button
  $('#tabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    // Play leads to the game on the table, else to the first screen; tapped again there, always to the first screen
    showTab(b.dataset.tab, true, ui.tab === 'play' || !table);
  });
  // the address: the first screen has none, #play goes straight in (a reload in the middle of a game keeps it)
  const urlOf = (tab, cards) => (tab === 'play' && cards ? location.pathname + location.search : '#' + tab);
  // cards: Play opens on its first screen, a card per game version (never over online play)
  function showTab(tab, push, cards) {
    if (!['play', 'lab', 'study', 'settings'].includes(tab)) tab = 'play';
    const from = ui.tab, was = ui.cards;
    ui.tab = tab;
    ui.cards = tab === 'play' && !!cards && !ui.online && !(table && table.online);
    const ov = ui.ovHist; ui.ovHist = false; // a sheet's history entry becomes the new tab's entry
    const s = $('#sheet'); if (s) s.remove();
    document.querySelectorAll('.confirm-back:not(#over)').forEach(b => b.remove());
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + tab));
    try {
      const st = ui.cards ? { tab, cards: 1 } : { tab }, moved = tab !== from || ui.cards !== was;
      if (push && ov && moved) history.replaceState(st, '', urlOf(tab, ui.cards));
      else if (push && moved) history.pushState(st, '', urlOf(tab, ui.cards));
      else if (ov) { ui.skipPop = true; history.back(); }
    } catch (e) { /* file:// */ }
    render();
  }
  window.addEventListener('popstate', e => {
    if (ui.skipPop) { ui.skipPop = false; return; }
    if (COACH && COACH.rulesOpen()) { ui.ovHist = false; COACH.closeRules(); return; }
    if (window.Profile && window.Profile.isOpen()) { window.Profile.closePanel(); try { history.pushState({ tab: ui.tab, cards: ui.cards ? 1 : 0 }, '', urlOf(ui.tab, ui.cards)); } catch (x) { /* file:// */ } return; }
    if (overlayOpen()) { ui.ovHist = false; const box = document.querySelector('.confirm-back:not(#over)'); if (box) box.remove(); const s = $('#sheet'); if (s) s.remove(); return; }
    const st = e.state || { cards: !location.hash };
    // Back from the online screen goes to the setup screen it came from
    if (ui.tab === 'play' && ui.online && !st.on && !(table && table.online)) {
      if (net.snap && net.snap.status === 'lobby') { try { history.pushState({ tab: 'play', on: 1 }, '', '#play'); } catch (x) { /* file:// */ } confirmBox('Leave this room?', 'Leave', leaveOnline); return; }
      if (net.joining) leaveOnline();
      ui.online = false; if ((st.tab || 'play') === 'play') { ui.cards = !!st.cards; renderPlay(); return; }
    }
    showTab(st.tab || (location.hash.slice(1) || 'play'), false, st.cards); });

  // help bubbles
  document.addEventListener('click', e => {
    const old = $('.qpop');
    const q = e.target.closest('[data-q]');
    if (old) old.remove();
    if (!q || (old && old.dataset.for === q.dataset.q)) return;
    const pop = document.createElement('div');
    pop.className = 'qpop'; pop.textContent = q.dataset.q; pop.dataset.for = q.dataset.q;
    document.body.appendChild(pop);
    const r = q.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    const x = Math.min(window.innerWidth - w - 12, Math.max(12, r.left + r.width / 2 - w / 2));
    let y = r.bottom + 8;
    if (y + h > window.innerHeight - 8) y = r.top - h - 8;
    pop.style.left = x + 'px'; pop.style.top = Math.max(8, y) + 'px';
  });

  function render() {
    if (ui.tab === 'play') renderPlay();
    else if (ui.tab === 'lab') renderLab();
    else if (ui.tab === 'study') renderStudy();
    else renderSettings();
  }

  // ================================================================== PLAY
  const vPlay = $('#v-play');
  function renderPlay() { logSync(); if (ui.cards) renderCards(); else if (table) renderGame(); else if (ui.online) renderOnline(); else renderSetup(); }

  // ---- the first screen: a picture card per game version (js/start.js, the look shared with other games; pictures js/start-art.js)
  const VER_SUB = { base: 'Grow and feed species', flight: 'Avian species, a sea cliff', climate: 'Heat, cold and events' };
  const verName = k => (VERSIONS.find(e => e[0] === k) || VERSIONS[0])[1];
  // the game you left: how far it is, and the line under Continue
  const farText = s => (s.over ? 'Game over' : 'Round ' + s.round);
  const contText = g => (g.tut ? 'Guided first game' : g.daily ? 'Daily game' : verName(verOf(g.state))) + ' · ' + farText(g.state) + (!g.state.over && E.toAct(g.state).indexOf(ME) >= 0 ? ' · Your turn' : '');
  const verOf = s => (s.exp && s.exp.v) || 'base';
  function renderCards() {
    clearTimeout(ui.botTimer); // the computers wait for Continue
    if (!$('#start')) vPlay.innerHTML = '<div class="hero st-top"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><div class="grow"><h1>Evolution Lab</h1></div></div><div class="st" id="start"></div>';
    const g = table && store.game;
    window.START.show($('#start'), {
      cards: VERSIONS.filter(([k]) => k !== 'climate' || CL).map(([k, name]) => ({ id: k, name, sub: VER_SUB[k], art: window.EvoStartArt(k), now: g && verOf(g.state) === k ? farText(g.state) : '', rules: !!(COACH && TU) })),
      cont: g ? contText(g) : '',
      links: [['online', 'Play online']].concat(PF() ? [['daily', dailyDone() ? 'Daily ✓' : 'Daily game'], ['stats', 'My stats']] : []),
      pick: k => freshStart(() => { store.settings.exp.v = k; save(); showTab('play', true); }),
      go: () => showTab('play', true),
      rules: k => openRules(k === 'base' ? undefined : k),
      link: k => { if (k === 'online') freshStart(() => onlineBtn('open')); else goBtn(k); },
    });
  }
  // the game on the table goes away: a loss once you've made a move
  function dropGame() { abandon(); if (tour && tour.current() >= 0) tour.stop(); clearTimeout(ui.botTimer); ui.gen++; store.game = null; table = null; resetSel(); save(); }
  // something new from the first screen: the game you left can't be kept beside it, so it asks first (as the menu's New game does)
  function freshStart(then) {
    const go = () => { dropGame(); then(); };
    if (!table) then(); else if (store.game.state.over) go();
    else askLeave('g', 'Start a new game?' + (leaving() ? ' This game counts as a loss.' : ''), 'New game', go);
  }

  function renderSetup() {
    const st = store.settings;
    const sample = [EvoCards.ALL.findIndex(c => c.trait === 'Carnivore'), EvoCards.ALL.findIndex(c => c.trait === 'Long Neck'), EvoCards.ALL.findIndex(c => c.trait === 'Hard Shell')];
    vPlay.innerHTML = '<div class="setup home">' +
      '<div class="hero">' + window.START.back('All versions') + '<a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><div class="grow"><h1>Evolution Lab</h1><p>Grow species, feed them, out-evolve the table.</p></div>' + (COACH && TU ? '<button class="btn small" data-go="rules">Rules</button>' : '') + '</div>' +
      '<div class="art-strip">' + sample.filter(i => i >= 0).map((id, k) => cardFace(id, { cls: 'deal', delay: k * 90 })).join('') + '</div>' +
      '<div class="panel p-comp"><span class="label">Computers</span>' +
      '<div class="seg" data-set="opps">' + [1, 2, 3, 4, 5].map(n => '<button aria-pressed="' + (st.opps === n) + '" data-v="' + n + '">' + n + '</button>').join('') + '</div>' +
      '<div class="row"><span class="label grow">Level</span>' + qBtn(strengthNote()) + '</div>' +
      '<div class="seg" data-set="level">' + LEVELS.map(l => '<button aria-pressed="' + (st.level === l) + '" data-v="' + l + '">' + cap(l) + '</button>').join('') + '</div>' +
      '<div class="row"><span class="label grow">Game version</span><button class="btn small ghost" data-go="addons">' + addonsLabel(st.exp) + '</button></div>' +
      '<div class="seg" data-set="ver">' + VERSIONS.map(([k, l]) => '<button aria-pressed="' + (st.exp.v === k) + '" data-v="' + k + '"' + (k === 'climate' && !CL ? ' disabled' : '') + '>' + l + '</button>').join('') + '</div>' +
      (PF() ? window.Profile.challengeHTML() : '') +
      '<button class="btn primary" data-go="start" style="width:100%">Start game</button></div>' +
      (PF() ? '<div class="row pf-row"><button class="btn grow pf-open" data-go="stats">' + window.Profile.avatarSVG(window.Profile.avatar, 22) + 'My stats</button><button class="btn grow" data-go="daily">' + (dailyDone() ? 'Daily ✓' : 'Daily game') + '</button></div>' : '') +
      '<div class="panel"><div class="row"><span class="label grow">With friends</span></div>' +
      '<button class="btn" data-on="open" style="width:100%">Play online</button></div>' +
      (store.last ? '<button class="btn ghost small" data-go="study">Review last game</button>' : '') +
      '</div>';
  }
  // game versions and add-ons (expansions). Flight and Climate are separate versions, never together.
  const VERSIONS = [['base', 'Base'], ['flight', 'Base + Flight'], ['climate', 'Climate']];
  // the promo packs lean on Flight's event step and ignore Climate's Mud Wallowing cost: not offered with Climate
  const NO_CLIMATE = 'not with Climate';
  const promoOff = (x, k) => x.v === 'climate';
  // the add-ons that really apply to the chosen version (a cleaned copy; the saved choice is kept)
  function playExp(x) {
    x = x || EXP0();
    return { v: x.v, promos: (x.promos || []).filter(k => !promoOff(x, k)), scen: x.scen || null };
  }
  const addonsLabel = x0 => { const x = playExp(x0), n = x.promos.length + (x.scen ? 1 : 0); return 'Add-ons' + (n ? ' (' + n + ')' : ''); };
  function expName(x) {
    x = playExp(x);
    const v = (VERSIONS.find(e => e[0] === x.v) || VERSIONS[0])[1];
    const extra = (x.promos || []).map(k => EvoCards.PROMOS[k]).concat(x.scen ? [x.scen] : []);
    return v + (extra.length ? ' · ' + extra.join(', ') : '');
  }
  function addonsSheet() {
    const st = store.settings, x = st.exp;
    const box = (k, label, note) => { const off = promoOff(x, k); return '<label class="row addon"><input type="checkbox" data-pp="' + k + '"' + (x.promos.indexOf(k) >= 0 && !off ? ' checked' : '') + (off ? ' disabled' : '') + '><span class="grow">' + esc(label) + ' <span class="muted small">' + esc(off ? NO_CLIMATE : note) + '</span></span></label>'; };
    sheet('Add-ons', '<div class="choices">' +
      box('pp1', 'Promo Pack I', 'Unstable DNA') +
      box('pp2', 'Promo Pack II', 'Last Stand, Pest, Pounce, Quills, Sharp Teeth') +
      box('pp2x', 'Promo Pack II extras', 'estimated food numbers') +
      box('pp3x', 'Promo Pack III traits', 'estimated food numbers') +
      '<div class="row"><span class="label grow">Scenario</span>' + qBtn('Promo Pack III scenario cards that change one rule for the whole game. Not built: Darwinian Selection, the Climate-only scenarios and the Plant card (their full rules are not published).') + '</div>' +
      '<select class="txt" id="scen"><option value="">None</option>' + Object.keys(EvoCards.SCENARIOS).map(k => '<option value="' + esc(k) + '"' + (x.scen === k ? ' selected' : '') + '>' + esc(k) + ' · ' + esc(EvoCards.SCENARIOS[k]) + '</option>').join('') + '</select>' +
      '<p class="muted small" style="margin:0">Estimated: the real food numbers of these cards are not published, so they use the usual −1 to +5 spread.</p></div>');
    const sh = $('#sheet');
    sh.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.pp) { const k = t.dataset.pp; x.promos = t.checked ? x.promos.filter(p => p !== k).concat([k]) : x.promos.filter(p => p !== k); }
      if (t.id === 'scen') x.scen = EvoCards.SCENARIOS[t.value] ? t.value : null;
      save(); renderPlay();
    });
  }
  function offerTutorial() {
    if (!COACH || !tour || table || ui.online || ui.tab !== 'play' || store.last || tour.seen() || COACH.offered(TUT_ID)) return;
    if (PF() && window.Profile.stats().games) return;
    COACH.offer({ id: TUT_ID, title: 'New to Evolution?', text: 'Play a guided first round against one computer, one step at a time.', yes: 'Teach me', no: 'No thanks', onYes: startTutorial, place: 'auto', avoid: ['[data-go="start"]', '.st-tx'] });
  }
  function strengthNote() {
    const S = window.EvoStrength;
    if (!S) return 'Easy plays at random, Medium follows simple habits, Hard reads the threats and the food supply.';
    return 'Measured over ' + S.games + ' computer-vs-computer games (' + S.date + '): Hard beats Easy ' + S.hardEasy + ' of the time, Hard beats Medium ' + S.hardMedium + ', Medium beats Easy ' + S.mediumEasy + ' (2 players).' + (S.hardTable4 ? ' At a 4-player table against three Medium computers, Hard wins ' + S.hardTable4 + ' (an even share would be 25%).' : '');
  }

  function renderOnline() {
    const s = net.snap;
    const st = s ? s.status : 'none';
    let body;
    if (net.connecting && st !== 'lobby') body = '<div class="panel"><b>Connecting…</b><p class="muted small" style="margin:0">Talking to the game server.</p></div>';
    else if (st === 'joining') body = '<div class="panel"><b>Joining…</b><p class="muted small" style="margin:0">Waiting for the host to give you a seat.</p></div>';
    else if (st === 'lobby') {
      const host = s.isHost;
      const o = s.options || {};
      const seats = s.seats.map((x, i) => {
        const who = x.kind === 'human' ? esc(x.name || 'Player') + (i === s.mySeat ? ' <span class="muted">(you)</span>' : '') + (x.online ? '' : ' <span class="muted">· away</span>') :
          x.kind === 'computer' ? 'Computer' : '<span class="muted">Open seat</span>';
        let b = '';
        if (host && i !== s.mySeat) b = x.kind === 'empty' ? '<button class="btn small" data-seat="' + i + '" data-kind="computer">Computer</button>' :
          '<button class="btn small ghost" data-seat="' + i + '" data-kind="empty">' + (x.kind === 'human' ? 'Remove' : 'Open') + '</button>';
        return '<div class="seatrow"><span class="dot" style="background:' + COLORS[i % 6] + '"></span><span class="grow">' + who + '</span>' + b + '</div>';
      }).join('');
      body = '<div class="panel" style="align-items:center;gap:4px"><span class="label">Room code</span><div class="code-big">' + esc(s.code) + '</div>' +
        '<p class="muted small" style="margin:0;text-align:center">Friends open this site, tap Play online and type the code.</p>' +
        '<p class="small" style="margin:0;text-align:center">' + esc(expName(o.exp)) + '</p></div>' +
        '<div class="panel"><span class="label">Seats</span><div class="seats">' + seats + '</div>' +
        (host ? '<button class="btn primary" data-on="start" style="width:100%"' + (net.connecting ? ' disabled' : '') + '>' + (net.connecting ? 'Starting…' : 'Start') + '</button>' +
          '<p class="muted small" style="margin:0">Open seats become ' + esc(cap(o.level || 'hard')) + ' computers.</p>' :
          '<p class="muted small" style="margin:0">Waiting for the host to start…</p>') + '</div>';
    } else {
      body = '<div class="panel"><span class="label">Your name</span><input class="txt" id="on-name" maxlength="20" autocomplete="off" placeholder="Name" value="' + esc(store.settings.name || '') + '">' +
        (PF() ? window.Profile.challengeHTML() : '') +
        '<button class="btn primary" data-on="create" style="width:100%"' + (net.connecting ? ' disabled' : '') + '>New room · ' + (store.settings.opps + 1) + ' seats</button>' +
        '<div class="row"><input class="txt code" id="on-code" maxlength="5" autocomplete="off" autocapitalize="characters" placeholder="CODE"><button class="btn" data-on="join"' + (net.connecting ? ' disabled' : '') + '>Join</button></div>' +
        '<p class="muted small" style="margin:0">Seats and computer level come from the setup screen. Open seats become computers.</p></div>';
    }
    vPlay.innerHTML = '<div class="setup"><div class="row"><button class="btn small ghost" data-on="back">Back</button><span class="label grow" style="text-align:right">Online</span></div>' + body + '</div>';
  }

  vPlay.addEventListener('click', e => {
    const t = e.target;
    if (ui.cards || t.closest('#start') || !t.isConnected) return; // the first screen has its own taps
    if (t.closest('.st-back')) { showTab('play', true, true); return; }
    const seg = t.closest('[data-set] button');
    if (seg) {
      const k = seg.parentElement.dataset.set; const v = seg.dataset.v;
      if (k === 'ver') { if (!seg.disabled) { store.settings.exp.v = v; save(); renderPlay(); } return; }
      store.settings[k] = k === 'opps' ? +v : v; save(); renderPlay(); return;
    }
    const on = t.closest('[data-on]');
    if (on) { onlineBtn(on.dataset.on); return; }
    const seatB = t.closest('[data-seat]');
    if (seatB && net.room) { net.room.setSeat(+seatB.dataset.seat, seatB.dataset.kind).then(r => { if (!r.ok) toast(r.message); }); return; }
    const go = t.closest('[data-go]');
    if (go) { goBtn(go.dataset.go); return; }
    gameClick(e);
  });

  function goBtn(k) {
    if (k === 'start') return startLocal();
    if (k === 'tut') return startTutorial();
    if (k === 'study') return showTab('study', true);
    if (k === 'new') {
      if (table && table.online) { askLeave('online', 'Leave the online room?', 'Leave', leaveOnline); return; }
      return startLocal();
    }
    if (k === 'menu') return openMenu();
    if (k === 'log') return openLog();
    if (k === 'hint') return showHint();
    if (k === 'undo') return undoMove();
    if (k === 'rules') return openRules();
    if (k === 'stats') return openStats();
    if (k === 'daily') return startDaily();
    if (k === 'addons') return addonsSheet();
  }
  function startLocal(o) {
    o = o || {};
    abandon();
    if (COACH) COACH.closeOffer();
    if (tour && !o.tut && tour.current() >= 0) tour.stop();
    clearTimeout(ui.botTimer); ui.gen++;
    const st = store.settings;
    let state, level = st.level, seed = (Math.random() * 4294967296) >>> 0;
    if (o.tut) { state = TU.build(E, st.name || 'You'); level = TU.LEVEL; }
    else if (o.daily) {
      // today's Daily: the same deal for everyone (standard rules), you + 2 Medium computers
      level = EP.DAILY.level;
      const players = [{ name: st.name || 'You', bot: null }];
      for (let i = 0; i < EP.DAILY.computers; i++) players.push({ name: 'Computer ' + (i + 1), bot: level });
      state = E.newGame({ seed: seed = window.Profile.daily.seed(o.daily, 1), players, quick: false, stepBots: true });
    } else {
      const players = [{ name: st.name || 'You', bot: null }];
      for (let i = 0; i < st.opps; i++) players.push({ name: 'Computer ' + (i + 1), bot: st.level });
      // the chosen version + add-ons (the Daily game and the guided game stay the base game)
      state = E.newGame({ seed, players, quick: st.quick, stepBots: true, exp: playExp(st.exp) });
    }
    store.game = meta({ fresh: true, seed, state, level, daily: o.daily || null, tut: !!o.tut });
    ME = 0;
    table = new LocalTable(store.game);
    resetSel(); ui.prevLog = 0; ui.hideOver = false; ui.fxFresh = true; ui.rec = null;
    save();
    if (ui.tab !== 'play' || ui.cards) showTab('play', true); else renderPlay();
  }
  function startTutorial() {
    if (!tour || !TU) return;
    if (table && table.online) { toast('Leave the online room first'); return; }
    tour.reset();
    startLocal({ tut: true });
    tour.start();
  }
  function dailyDone() { try { return !!(PF() && window.Profile.daily.played()); } catch (e) { return false; } }
  function startDaily() {
    if (!PF()) return;
    if (window.Profile.isOpen()) window.Profile.closePanel();
    const g = store.game;
    // today's Daily already on the table: carry on with it (it can't be restarted)
    if (g && g.daily && g.daily === window.Profile.daily.date() && !g.state.over && isLocal()) { showTab('play', true); return; }
    if (dailyDone()) { window.Profile.openPanel({ tab: 'daily' }); return; }
    if (table && table.online) { toast('Leave the online room first'); return; }
    const go = () => startLocal({ daily: window.Profile.daily.date() });
    if (leaving() || chalOpen('g')) askLeave('g', 'Start today’s Daily game? The game on the table counts as a loss.', 'Start', go); else go();
  }
  function openStats() { if (PF()) { closeSheet(); window.Profile.openPanel(); } }
  function openRules(open) {
    if (!COACH || !TU) { rulesSheet(); return; }
    closeSheet();
    const r = TU.rules(TEXT, t => A.icon(t));
    // Flight + add-ons and Evolution: Climate: one more section each, before Videos
    const k = r.sections.findIndex(x => x.id === 'videos');
    const more = [{ id: 'flight', title: 'Flight and add-ons', short: 'Flight', html: FLIGHT_HTML() }];
    if (CL) more.push({ id: 'climate', title: 'Evolution: Climate', short: 'Climate', html: climateRulesHtml() });
    r.sections.splice(k < 0 ? Math.max(0, r.sections.length - 1) : k, 0, ...more);
    COACH.rules(Object.assign(r, { open, onClose: overlayClosed }));
    overlayOpened();   // Back closes the rules
  }
  // the expansion rules in our own words (sources: docs/rules-check.md)
  function FLIGHT_HTML() {
    const tr = t => '<tr><td>' + A.icon(t) + ' <b>' + esc(t) + '</b></td><td>' + esc(TEXT[t]) + '</td></tr>';
    const group = (title, list) => '<h4>' + title + '</h4><table>' + list.map(tr).join('') + '</table>';
    return '<p>Pick <b>Base + Flight</b> or add-ons on the start screen (Game version).</p>' +
      '<h4>Base + Flight</h4><ul>' +
      '<li><b>Setup:</b> 48 more cards go in the deck. 40 cards are set aside; when the deck runs out they become the deck instead of the discards. The 12 Flight cards wait beside the deck.</li>' +
      '<li><b>Avian species:</b> while playing cards, discard 2 cards from your hand for a new Avian board with a Flight card on it. Its body size stops at 3.</li>' +
      '<li><b>Upkeep:</b> an Avian first eats food equal to its body size; only food after that feeds its population and scores.</li>' +
      '<li><b>The cliff:</b> each round, when the food cards are added, the cliff gets 1 plant food per player. Only Avians eat there. Food stays on it.</li>' +
      '<li><b>Event cards:</b> never traits. After the traits turn face up, players in turn order may discard them for their effect, then draw a card.</li>' +
      '<li>In these games the before-food traits act player by player, from the first player.</li></ul>' +
      group('Flight cards', ['Flight', 'Brood Parasite', 'Camouflage', 'Good Eyesight', 'Nesting', 'Dive-Bomb', 'Seed Dispersal']) +
      '<h4>Add-ons</h4><p>Promo cards are added to the deck. Cards marked <b>estimated</b> use the usual −1 to +5 food numbers, because their real numbers are not published.</p>' +
      group('Promo Packs I and II', ['Unstable DNA', 'Last Stand', 'Pest', 'Pounce', 'Quills', 'Sharp Teeth', 'Invasive Species', 'Rapid Mutation']) +
      group('Promo Pack III', ['Claws', 'Coprophagia', 'Insectivore', 'Mimicry', 'Timid', 'Trampling']) +
      '<h4>Scenarios</h4><table>' + Object.keys(EvoCards.SCENARIOS).map(k => '<tr><td><b>' + esc(k) + '</b></td><td>' + esc(EvoCards.SCENARIOS[k]) + '</td></tr>').join('') + '</table>' +
      '<p class="tip">Not built: the Plant card, Darwinian Selection and the Climate-only scenarios (Runaway Warming, Snowball Earth).</p>';
  }
  // our own words for the Climate rules (official Climate rulebook; docs/rules-check.md "Climate")
  function climateRulesHtml() {
    const CT = EvoCards.CLIMATE_TEXT;
    const tr = t => '<tr><td>' + A.icon(t) + ' <b>' + t + '</b></td><td>' + esc(CT[t]) + '</td></tr>';
    const zones = CL.ZONES.map((z, i) => { const a = CL.zoneEffect(2, i), b = CL.zoneEffect(4, i); return '<tr><td>' + z.name + '</td><td>' + (a.loss ? sizesTxt(a.sizes) + ' −' + a.loss + (a.type === 'heat' ? ' heat' : ' cold') : '–') + '</td><td>' + fmtFood(a.leaf) + ' / ' + fmtFood(b.leaf) + '</td></tr>'; }).join('');
    return '<p>A stand-alone version of Evolution where the climate changes. It starts at <b>Temperate</b>.</p>' +
      '<ul><li><b>Deck:</b> base cards without Ambush, Burrowing, Defensive Herding and Carnivore, plus 86 Climate cards that carry suns or snowflakes.</li>' +
      '<li><b>Setup:</b> 2 players set half the deck aside, 3 players 60 cards, 4 players 30. They become the deck when it runs out. Species hold 4 traits (3 with 2 players).</li>' +
      '<li><b>Deal:</b> 4 cards, plus 1 per species.</li>' +
      '<li><b>Swap:</b> after playing cards you may put any cards under the deck and draw as many.</li></ul>' +
      '<h4>After the reveal</h4><ol><li>The marker moves one zone toward whichever is more on the food cards: suns (warmer) or snowflakes (colder). A tie stays.</li>' +
      '<li>The face-up event under the marker happens (one a round), then is replaced from its deck.</li>' +
      '<li>Every species of a listed size loses population to heat or cold, minus its protection. At 0 it goes extinct.</li>' +
      '<li>Plant food = the food cards plus the zone’s number.</li></ol>' +
      '<table><tr><th>Zone</th><th>Loss</th><th>Food 2–3 / 4–6 players</th></tr>' + zones + '</table>' +
      '<h4>New traits</h4><table>' + ['Cooling Frills', 'Heavy Fur', 'Hibernation', 'Migratory', 'Mud Wallowing', 'Nocturnal'].map(tr).join('') + '</table>' +
      '<h4>Changed traits</h4><table>' + ['Ambush', 'Burrowing', 'Defensive Herding'].map(tr).join('') + '</table>' +
      '<h4>Events</h4><table>' + Object.keys(CL.EVENT_TEXT).map(k => '<tr><td><b>' + k + '</b></td><td>' + esc(CL.EVENT_TEXT[k]) + '</td></tr>').join('') + '</table>';
  }
  function undoMove() {
    const g = store.game;
    if (!canUndo()) return;
    clearTimeout(ui.botTimer); ui.gen++;
    g.state = g.undo.state; g.notes.length = Math.min(g.notes.length, g.undo.notes);
    g.undo = null; g.helped = true; g.draft = null;
    resetSel(); restoreDraft(); save();
    ui.fxTable = null; // no sounds for the table going back
    sfx('cardSlide', { pitch: 0.8 });
    renderPlay();
  }

  // ------------------------------------------------------------------ the table
  function curView() { return table.view(); }
  const isLocal = () => table && !table.online;

  function renderGame() {
    const v = curView();
    if (!v || !v.players) { vPlay.innerHTML = '<div class="setup"><div class="panel"><b>Connecting…</b></div></div>'; return; }
    VER = v.version || null;
    if (v.over) markOver(v);
    // the end is a moment: a game that ends while you watch keeps the table up a few seconds, the
    // winner's place glowing, before the score pad comes up (a finished game opened later shows it at once)
    if (v.over && ui.liveOf === table) {
      const tb = table, ms = store.settings.speed === 'fast' ? FINALE_FAST : FINALE_MS;
      ui.finaleUntil = Date.now() + ms;
      setTimeout(() => {
        ui.finaleUntil = 0;
        if (table !== tb || ui.tab !== 'play' || ui.cards) return;
        renderPlay();
        if (ui.finaleFx && FXL && GFX) GFX.perform(ui.finaleFx, FXL, fxEnv);
        ui.finaleFx = null;
      }, ms);
    }
    ui.liveOf = v.over ? null : table;
    const finale = v.over && ui.finaleUntil > Date.now();
    const me = v.players[ME];
    const myTurn = v.toAct.indexOf(ME) >= 0 && !(table.online && net.busy);
    const fluidMine = isFluidPlay(v, myTurn);
    const dv = draftView(v);
    const threat = store.settings.threat ? O.threatMap(v) : [];
    const dangerTo = id => threat.filter(x => x.ok && x.tid === id && x.tp !== x.cp).length;
    const canEat = id => threat.filter(x => x.ok && x.cid === id).length;
    // species as they were on the last drawn table (to turn just-revealed traits over)
    const pv = ui.fxTable === table ? ui.fxPrev : null;
    ui.prevSp = null;
    if (pv && pv.round === v.round && TB && TB.animOn()) { ui.prevSp = {}; pv.players.forEach(pl => pl.species.forEach(sp => { ui.prevSp[sp.id] = sp; })); }

    // --- status
    const phaseTxt = v.over ? 'Game over' : v.phase === 'food' ? 'Pick a food card' : v.phase === 'play' ? 'Play cards' : v.phase === 'leaf' ? (myTurn ? 'Order your leaf traits' : 'Reveal') : v.phase === 'feed' ? (v.turn === ME ? 'Your feeding turn' : esc(v.players[v.turn] ? v.players[v.turn].name : '') + ' is feeding') :
      v.phase === 'event' ? (myTurn ? 'Your events' : esc(v.ev && v.players[v.ev.turn] ? v.players[v.ev.turn].name : '') + ' plays events') :
      v.phase === 'react' ? (myTurn ? 'You are attacked' : 'Attack…') : '';
    const status = '<div class="status"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><span class="pill">R' + v.round + (v.lastRound ? ' · last' : '') + '</span>' +
      '<span class="ph grow' + (myTurn && !v.over ? ' me' : '') + '">' + phaseTxt + '</span>' +
      (isChal() ? window.Profile.markHTML(slotNow()) : '') +
      (store.settings.hints && !isChal() && !v.over && myTurn && isLocal() ? '<button class="icon-btn" data-go="hint" aria-label="Hint"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/></svg></button>' : '') +
      (undoMode() && !v.over ? '<button class="icon-btn" data-go="undo" aria-label="Undo your last move" title="Undo your last move"' + (canUndo() ? '' : ' disabled') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button>' : '') +
      '<button class="icon-btn" id="btn-sheet-log" data-go="log" aria-label="Log"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg></button>' +
      '<button class="icon-btn" data-go="menu" aria-label="Menu"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button></div>';

    // --- opponents
    const opps = v.players.map((pl, p) => {
      if (p === ME) return '';
      const turn = v.phase === 'feed' && v.turn === p;
      const st = v.phase === 'food' ? (pl.foodPicked ? 'ready' : 'choosing') : v.phase === 'play' ? (pl.done ? 'ready' : 'playing') : v.phase === 'leaf' && v.toAct.indexOf(p) >= 0 ? 'choosing' : '';
      return '<div class="opp' + (turn ? ' turn' : '') + (finale && v.result.winners.indexOf(p) >= 0 ? ' won' : '') + '" data-p="' + p + '"><div class="oh"><span class="plate"><span class="dot" style="background:' + COLORS[p % 6] + '"></span><span class="nmx">' + esc(pl.name) + '</span></span>' +
        (v.first === p ? '<span class="fp" title="Feeds first">1st</span>' : '') +
        '<span class="st">' + st + '</span><span class="grow"></span>' + backsHtml(pl.handSize) + (pl.bag != null ? bagHtml(pl.bag, 'Food bag') : '') + '</div>' +
        '<div class="ospc">' + (pl.species.length ? pl.species.map(sp => miniSp(sp, p, v)).join('') : '<span class="muted small">no species</span>') + '</div></div>';
    }).join('');

    // --- watering hole + odds
    let oddsTxt = '';
    if (store.settings.odds && !isChal() && !v.over && (v.phase === 'food' || v.phase === 'play')) {
      const myF = myFoodNum(v, true);
      const fc = O.holeForecast(v, myF);
      const need = O.plantDemand(dv);
      oddsTxt = '<div class="odds">Next <b>~' + fc.mean.toFixed(1) + '</b> <span class="muted">' + fc.lo + '–' + fc.hi + '</span><br>Need <b>' + needAfter(dv) + '</b></div>';
    } else if (store.settings.odds && !isChal() && v.phase === 'feed') {
      oddsTxt = '<div class="odds">Need <b>' + O.plantDemand(v) + '</b></div>';
    }
    const cur = v.hist && v.hist[v.hist.length - 1];
    const placed = v.players.map((pl, p) => (pl.foodPicked ? (v.phase === 'feed' && cur && cur.foodCards ? null : -1) : null));
    // the food cards lie on the watering hole face down; at the reveal they turn over (3-D) one by one
    const prevV = ui.fxTable === table ? ui.fxPrev : null;
    // the food cards turn over one by one when feeding starts; a computer's move that redraws the
    // table mid-reveal keeps the cards that have not turned yet face down, still waiting their turn
    if (v.phase === 'feed' && cur && cur.foodCards && cur.foodCards.length && prevV && prevV.round === v.round && prevV.phase !== 'feed' && TB && TB.animOn())
      ui.reveal = { round: v.round, t0: performance.now() };
    const revAt = k => 160 + k * 150;
    const revEl = ui.reveal && v.phase === 'feed' && ui.reveal.round === v.round ? performance.now() - ui.reveal.t0 : Infinity;
    const revealing = revEl < Infinity && cur && cur.foodCards && cur.foodCards.some((id, k) => revEl < revAt(k));
    const fcards = v.phase === 'feed' && cur && cur.foodCards ? cur.foodCards.map((id, k) => { const down = revEl < revAt(k);
      return cardFace(down ? -1 : id, { style: 'z-index:' + (20 - k), attr: down ? ' data-reveal="' + id + '" data-at="' + Math.round(revAt(k) - revEl) + '"' : '' }); }).join('') : placed.filter(x => x === -1).map((x, k) => cardFace(-1, { style: 'z-index:' + (20 - k) })).join('') +
      // fluid play: my planned food card lies there face down too (tap it to take it back)
      (fluidMine && ui.food != null ? cardFace(-1, { cls: 'mine-food', style: 'z-index:21', attr: ' data-myfood="1" aria-label="Your food card (tap to take it back)"' }) : '');
    // fluid play: where the lifted card can go glows (watering hole = food card, discard pile = grow a species)
    const holeCan = fluidMine && ui.sel != null, discCan = fluidMine && ui.sel != null;
    const hole = '<div class="hole' + (v.climate ? ' has-cl' : '') + '"><div class="deckw"><div id="deck" title="Draw pile" aria-label="Draw pile: ' + v.deckSize + ' cards"></div></div>' +
      '<div class="wh' + (holeCan ? ' can' : '') + '" data-go-hole="1"><div class="pondw">' + A.pond(v.hole) + '<div class="ptoks">' + pondTokens(v.hole) + '</div><div class="hnw"><div class="hn num">' + v.hole + '</div><div class="hl">Food</div></div></div>' +
      '<div class="fcards">' + fcards + '</div>' + oddsTxt +
      // Flight: the cliff (plant food only Avians may eat)
      (v.exp && v.exp.v === 'flight' ? '<div class="cliff" title="Cliff: plant food only Avians can eat" aria-label="Cliff: ' + v.cliff + ' plant food"><b class="num">' + v.cliff + '</b><span>Cliff</span></div>' : '') + '</div>' +
      '<div class="discw' + (discCan ? ' can' : '') + '"' + (fluidMine ? ' data-disc="1"' : '') + '><div id="discard" title="Discard pile" aria-label="Discard pile: ' + v.discardSize + ' cards"></div></div>' + climStrip(v) + '</div>';

    // --- my species
    const mySp = dv.species;
    const selCard = ui.sel != null && v.phase === 'play' && myTurn;
    const growing = fluidMine && ui.grow != null; // a card on the discard pile: Body, Pop and + glow
    const plusOn = selCard || growing;
    const planned = fluidMine ? ui.draft.filter(m => m.t === 'trait').map(m => m.card) : null;
    const feedMine = v.phase === 'feed' && myTurn;
    const fo = feedMine ? (table.online ? E.feedOptions(rebuildFor(v), ME) : E.feedOptions(table.game.state, ME)) : [];
    const mine = (plusOn ? '<button class="newsp can" data-new="L" aria-label="New species on the left">+</button>' : '') +
      mySp.map((sp, i) => bigSp(sp, i, v, { planned, trk: growing, can: (selCard && canPlayOn(sp, ui.sel, ui.mode)) || (feedMine && fo.some(o => o.s === sp.id) && ui.feedSel !== sp.id) || (feedMine && ui.feedSel != null && fo.some(o => o.s === ui.feedSel && o.target === sp.id)), prey: feedMine && ui.feedSel != null && fo.some(o => o.t === 'attack' && o.s === ui.feedSel && o.target === sp.id), sel: ui.feedSel === sp.id, tgt: ui.target === sp.id, danger: dangerTo(sp.id), eats: canEat(sp.id), flip: flipped(sp) })).join('') +
      (plusOn ? '<button class="newsp can" data-new="R" aria-label="New species on the right">+</button>' : '') +
      (!mySp.length && !plusOn ? '<span class="muted small" style="margin:auto">No species. Play a card as a new species.</span>' : '') +
      '<div class="side-bits">' + (v.first === ME ? '<span class="fp" title="You feed first">1st</span>' : '') + (v.me && v.me.bag != null ? bagHtml(v.me.bag, 'Your food bag') : '') + '</div>';

    // --- hand
    const handCards = dv.hand.map((id, k) => cardFace(id, { style: '--z:' + (dv.hand.length - k), cls: (ui.sel === id || (ui.needCard && ui.needCard.cards && ui.needCard.cards.indexOf(id) >= 0) ? 'sel is-up ' : ''), attr: ' data-card="' + id + '"' }));
    const hand = TB ? '' : handCards.join('');

    // --- actions
    const acts = actionBar(v, myTurn, fo, dv);

    // --- side panel (laptop)
    const side = '<div id="g-side"><div class="panel threatbox"><div class="row"><span class="label grow">Who can eat whom</span>' + qBtn('Each line is a carnivore that can attack right now, as the table looks. Face-down traits are not counted until they are revealed.') + '</div><div class="scroll" style="margin-top:6px">' + threatTable(v, threat) + '</div></div>' +
      '<div class="panel logbox"><span class="label">Log</span><div class="scroll" style="margin-top:6px">' + logHtml(v) + '</div></div></div>';

    // my planned (not yet sent) plays survive a reload
    if (isLocal()) {
      const d = v.phase === 'play' && (ui.draft.length || ui.food != null) ? Object.assign({ r: v.round, moves: ui.draft }, ui.food != null ? { food: ui.food, foodAt: ui.foodAt } : {}) : null;
      if (JSON.stringify(d) !== JSON.stringify(store.game.draft || null)) { store.game.draft = d; save(); }
    }
    const fitKey = innerWidth + 'x' + innerHeight + ':' + v.players.length;
    if (!ui.fit || ui.fit.key !== fitKey) ui.fit = { key: fitKey, tight: false };
    // laptop: the hand's column gives up width as my own row of boards grows (5 boards wrapped into two
    // small rows beside a huge hand before the fit pass)
    const hmax = mySp.length >= 5 ? 26 : mySp.length === 4 ? 38 : 46;
    vPlay.innerHTML = '<div id="game" style="--hn:' + (handCards ? handCards.length : 0) + ';--hmax:' + hmax + '%' + '" class="' + (v.players.length >= 4 ? 'crowd' : '') + (ui.fit.tight ? ' tight' : '') + '">' + status + '<div class="opps' + (v.players.length >= 4 ? ' many' : '') + '">' + opps + '</div>' + hole + '<div class="mine' + (finale && v.result.winners.indexOf(ME) >= 0 ? ' won' : '') + (plusOn && ui.zoom && ui.zoom.spw ? ' plus" style="--spw:' + ui.zoom.spw + 'px' : '') + '" id="mine">' + mine + '</div>' +
      '<div class="hand" id="hand">' + hand + '</div><div class="acts">' + acts + '</div>' + side + '</div>' + (v.over && !ui.hideOver && !finale ? overPanel(v) : '');
    fitTable(v);
    layTable(v, handCards, revealing);
    afterRender(v);
    fxStep(v);
    if (COACH && store.game && store.game.tut) COACH.update();
  }
  // a small phone that can't show every opponent: switch the whole table a size smaller (same frame, no
  // flicker) and keep it that way for this screen size and table, so nothing shrinks and grows back
  function fitTable(v) {
    const g = $('#game'), o = g && g.querySelector('.opps');
    if (!o) return;
    // phone, 3+ computers: one opponent per line when that is shorter than two columns (opponents with
    // many species), decided again whenever the species counts change
    if (innerWidth < 900 && o.classList.contains('many')) {
      const rk = ui.fit.key + '|' + v.players.map(pl => pl.species.length).join(',');
      if (ui.fit.rowsKey !== rk) {
        o.style.zoom = 1; o.classList.remove('rows'); const h2 = o.scrollHeight;
        o.classList.add('rows'); const h1 = o.scrollHeight;
        // (a line too long for a narrow phone is shrunk to the width, so it is compared at that size)
        const extra = Math.max(0, ...[...o.querySelectorAll('.ospc')].map(s => s.scrollWidth - s.clientWidth));
        const zr = o.clientWidth / (o.clientWidth + extra);
        ui.fit.rowsKey = rk; ui.fit.rows = h1 * zr < h2; ui.fit.rowsZ = zr;
      }
      o.classList.toggle('rows', !!ui.fit.rows);
    }
    if (!ui.fit.tight && innerWidth < 900 && o.scrollHeight > o.clientHeight + 1) { ui.fit.tight = true; g.classList.add('tight'); }
    zoomTable(v, g);
  }
  // fill the table: the opponents' places, my boards and my hand grow (same look, bigger) into
  // whatever wood is left empty, as large as still fits without scrolling. The size is kept until
  // the screen or the table's contents change (never on a tap), so nothing jumps while you play.
  function zoomTable(v, g) {
    const o = g.querySelector('.opps'), mine = g.querySelector('.mine'), hand = g.querySelector('.hand');
    const desk = innerWidth >= 900;
    const screen = ui.fit.key + (ui.fit.tight ? 't' : '');
    // a new search only when the screen or the number of species changes (each try costs a layout pass);
    // otherwise the last size stays, with one check that it still fits
    const key = screen + '|' + (v.over ? 'o' : '') + '|' + v.players.map(pl => pl.species.length).join(',');
    const set = z => { o.style.zoom = z.o; mine.style.zoom = z.m; hand.style.zoom = z.h; if (desk) fixBoards(z.m); };
    // laptop: at each size my boards get one width (150px down to 100px) that leaves room for the + buttons,
    // so tapping a card never rewraps them or changes their row's height (the hand beside them would shift)
    const plusRoom0 = v.over ? 0 : 2 * 52, sps = [...mine.children].filter(k => k.classList.contains('sp'));
    const fixBoards = m => {
      if (!sps.length) return;
      const gap = parseFloat(getComputedStyle(mine).columnGap) || 0;
      const others = [...mine.children].filter(k => !k.classList.contains('sp') && !k.classList.contains('newsp') && k.offsetWidth).reduce((a, k) => a + k.offsetWidth + gap, 0);
      const room = mine.getBoundingClientRect().width / m - 8 - others - plusRoom0 - gap * (sps.length + 1);
      mine.style.setProperty('--spw', Math.max(100, Math.min(150, Math.floor(room / sps.length))) + 'px'); mine.classList.add('fixw');
    };
    // room the hand needs: one card held up plus its tilt (empty hands keep the same room)
    const probe = document.createElement('i'); probe.className = 'tc'; hand.appendChild(probe);
    const cw = parseFloat(getComputedStyle(probe).getPropertyValue('--card-w')) || 60; probe.remove();
    const handNeed = h => cw * 88 / 63 * h + 26 * Math.min(h, 1.1);
    // room for the + buttons that appear beside my boards while placing cards (kept all round, so my
    // boards don't change size between the phases)
    const plusRoom = v.over ? 0 : 2 * 52;
    // a bigger table must never cut a player's name that fits at normal size
    const cutNames = () => [...o.querySelectorAll('.nmx')].map(n => n.scrollWidth > n.clientWidth + 1);
    let cut0 = ui.zoom && ui.zoom.key === key && ui.zoom.cut0;
    if (!cut0) { set({ o: 1, m: 1, h: 1 }); cut0 = cutNames(); }
    const ok = (z, loose) => {
      set(z);
      if (cutNames().some((c, i) => c && !cut0[i])) return false;
      if (g.scrollHeight > g.clientHeight + 1) return false;
      if (o.scrollHeight > o.clientHeight + 2 || o.scrollWidth > o.clientWidth + 2) return false;
      for (const s of o.querySelectorAll('.ospc')) if (s.scrollWidth > s.clientWidth + 2) return false;
      if (mine.scrollHeight > mine.clientHeight + 1) return false;
      // phone: every board of mine in view (they share the row's width)
      if (!desk && !loose && mine.scrollWidth > mine.clientWidth + 2) return false;
      if ((z.m > 1 || desk) && !loose) { // (laptop: my hand sits beside my boards, so the + room is checked at every size) // (loose: my own planned new boards may slide sideways rather than shrink the table on a tap)
        const kids = [...mine.children].filter(k => k.offsetWidth), mr = mine.getBoundingClientRect();
        if (kids.length) {
          // (my boards share the row and narrow down to their min-width, so the room they need is counted at that)
          const gap = parseFloat(getComputedStyle(mine).columnGap) || 0;
          const w = kids.reduce((a, k) => a + (k.classList.contains('sp') && !desk ? (parseFloat(getComputedStyle(k).minWidth) || k.offsetWidth) * z.m : k.getBoundingClientRect().width), 0) + gap * z.m * (kids.length - 1);
          if (w + plusRoom * z.m > mr.width - 4) return false;
        }
      }
      if (desk) { const hole = g.querySelector('.hole'), wh = hole && hole.querySelector('.wh'); return !wh || hole.getBoundingClientRect().height >= wh.getBoundingClientRect().height + 4; }
      // the hand's box is its grid row (the fan sets its own height later): it must hold a held card
      return hand.getBoundingClientRect().height >= handNeed(z.h) - 1;
    };
    const caps = desk ? { o: 1.6, m: 1.5, h: 1.3 } : { o: 1.7, m: 1.35, h: 1.4 };
    const prevH = hand.style.minHeight;
    if (!desk) { hand.style.height = ''; hand.style.minHeight = '0px'; hand.style.alignSelf = 'stretch'; } // measure the row, not the last fan
    const last = ui.zoom && ui.zoom.screen === screen ? { o: ui.zoom.o, m: ui.zoom.m, h: ui.zoom.h } : null;
    const lastOk = !!last && ok(last, ui.zoom.key === key);
    let best = lastOk ? last : { o: 1, m: 1, h: 1 };
    ui.zoomSearches = ui.zoomSearches || 0;
    const q = x => Math.round(x * 20) / 20;
    let fits = lastOk || ok(best);
    if (!fits && desk) {
      // a short or narrow laptop window with many players: even normal size doesn't fit (the opponents
      // ran over the watering hole and my boards climbed into it), so all three shrink together until it does
      // (Tim 2026-11-25: "the top section with the other computers ... interlap with the watering hole plate")
      // (only my boards shrink first: when just they plus their + buttons are too wide beside the hand)
      for (let x = 0.95; x >= 0.75; x -= 0.05) { best = { o: 1, m: q(x), h: 1 }; if (ok(best)) { fits = true; break; } }
      for (let x = 0.95; !fits && x >= 0.55; x -= 0.05) { best = { o: q(x), m: q(x), h: q(x) }; if (ok(best)) { fits = true; break; } }
      // then each part grows back into whatever room is left (below)
    }
    if (!fits && !desk) {
      // phone, a packed table that still doesn't fit (6 players with many species on a small phone): the
      // opponents' boards a little smaller first (tap one for its big sheet), then the hand
      // (never under 0.75: smaller than that can't be read, so a table that still doesn't fit lets the
      // opponents' area scroll inside instead; my own boards shrink only when too many for the row)
      const wideMine = () => { set({ o: 0.75, m: 1, h: 1 }); return mine.scrollWidth > mine.clientWidth + 2; };
      const mz = wideMine() ? Math.max(0.75, q(mine.clientWidth / mine.scrollWidth - 0.02)) : 1;
      // (a smaller zoom on my row also makes its boards wider inside, so trait names wrap less and the row
      // gets shorter: tried too, after the opponents' boards are down to 0.8: my own boards are the ones I act on)
      // (one opponent per line on a narrow phone: the lines may go under 0.75, their pieces are bigger to start with)
      const oMin = o.classList.contains('rows') && ui.fit.rowsZ ? Math.min(0.75, Math.max(0.5, Math.floor(ui.fit.rowsZ * 20) / 20)) : 0.75;
      const tries = [];
      for (let a = 1; a >= oMin - 0.001; a -= 0.05) for (let b = mz; b >= Math.min(mz, 0.8) - 0.001; b -= 0.05) tries.push({ o: q(a), m: q(b), h: 1 });
      const rank = z => (z.o >= 0.8 ? 2 : 0) + (z.m >= mz - 0.001 ? 1 : 0);
      tries.sort((x, y) => rank(y) - rank(x) || (y.o + y.m) - (x.o + x.m) || y.m - x.m);
      for (const z of tries) { best = z; if (ok(z)) { fits = true; break; } }
      if (!fits) best = { o: oMin, m: mz, h: 1 };
    }
    if (!(lastOk && ui.zoom.key === key) && fits) {
      ui.zoomSearches++;
      // largest size that still fits, found by halving: first all three together, then whatever room
      // is left goes to each part alone (the opponents' pieces first)
      const search = (mk, lo, hi, tries) => {
        for (let n = 0; n < tries && q(hi) - q(lo) > 0.04; n++) {
          const mid = q((lo + hi) / 2) > q(lo) ? q((lo + hi) / 2) : q(lo) + 0.05;
          if (ok(mk(mid))) { lo = mid; best = mk(mid); } else hi = mid - 0.05;
        }
      };
      // phone: the held hand first gets the size where its card names read at 10px, if that fits
      if (!desk) { const hn = Math.min(caps.h, Math.ceil(10 / (cw * 0.165) * 20) / 20); if (hn > best.h) { const t = Object.assign({}, best, { h: hn }); if (ok(t)) best = t; } }
      const b0 = best;
      search(x => ({ o: Math.max(b0.o, Math.min(x, caps.o)), m: Math.max(b0.m, Math.min(x, caps.m)), h: Math.max(b0.h, Math.min(x, caps.h)) }), Math.min(b0.o, b0.m, b0.h), Math.max(caps.o, caps.m, caps.h), 4);
      // laptop: my own boards grow first, then the opponents, then the hand
      for (const [k, n] of desk ? [['m', 3], ['o', 3], ['h', 2]] : [['o', 3], ['m', 1], ['h', 3]]) { const b1 = best; search(x => Object.assign({}, b1, { [k]: x }), best[k], caps[k], n); }
    }
    hand.style.minHeight = prevH; hand.style.alignSelf = '';
    best = { o: +best.o.toFixed(2), m: +best.m.toFixed(2), h: +best.h.toFixed(2) };
    // my boards' width without the + buttons: kept while they show, so tapping a card never narrows my boards
    const sp0 = mine.querySelector('.sp'), spw = sp0 && !mine.querySelector('.newsp') ? parseFloat(getComputedStyle(sp0).width) : (ui.zoom && ui.zoom.key === key ? ui.zoom.spw : 0);
    ui.zoom = Object.assign({ key, screen, cut0, spw }, best);
    set(best);
  }
  // the physical bits: deck thickness, the messy discard pile, the held fan, flips at the reveal
  function layTable(v, handCards, revealing) {
    if (!TB) return;
    TB.deck($('#deck'), v.deckSize, { cls: 'evo-back', perCard: 0.08, max: 9 });
    TB.pile($('#discard'), discardCards(v), { seed: 'evo-discard', max: 4, rot: 13, off: 3 });
    if (ui.fan && ui.fan.disconnect) ui.fan.disconnect();
    const hb = $('#hand');
    // the redrawn hand goes straight to its place (no slide in from the left edge on every tap)
    hb.classList.add('settle');
    ui.fan = TB.fan(hb, handCards, { pick: false, spread: 0.8, lift: 14, maxRot: 8, minHeight: 60 });
    // a huge hand (a hoarder's 25-40 cards): held wider than the screen and slid sideways, so every card
    // keeps a strip you can tap, instead of squeezing them into slivers
    const cs = ui.fan && ui.fan.cards;
    if (cs && cs.length > 1) {
      const cw = cs[0].offsetWidth, step = parseFloat(cs[1].style.getPropertyValue('--x')) - parseFloat(cs[0].style.getPropertyValue('--x'));
      const MIN = 16;
      if (step < MIN) {
        if (ui.fan.disconnect) ui.fan.disconnect();
        hb.classList.remove('tbl-fan'); hb.classList.add('wide'); hb.innerHTML = '<div class="fanrow"></div>';
        const row = hb.firstChild;
        row.style.width = Math.ceil(cw + MIN * (cs.length - 1) + 24) + 'px';
        ui.fan = TB.fan(row, handCards, { pick: false, spread: 0.8, lift: 14, maxRot: 3, minHeight: 60 });
        // the hand stays slid where you left it when the table redraws (tapping a card never moves it)
        hb.scrollLeft = ui.handScroll || 0;
        hb.addEventListener('scroll', () => { ui.handScroll = hb.scrollLeft; }, { passive: true });
      }
    }
    if (cs && cs.length > 1 && !hb.classList.contains('wide')) handNames(hb, handCards);
    void hb.offsetWidth; hb.classList.remove('settle');
    if (revealing) document.querySelectorAll('.hole .fcards [data-reveal]').forEach(el => turnOver(el, +el.dataset.reveal, +el.dataset.at));
  }
  // fit pass round 3: every held card's name readable in the part of the card you can see. Overlapped cards
  // show only their right strip (each lies under the card to its left), so the name moves to the card's
  // top right, sized to that strip; when even that would read under 10px (a laptop's narrow hand column),
  // the hand is held in two rows of cards side by side instead.
  function handNames(hb, handCards) {
    const cs = ui.fan.cards, n = cs.length, cw = cs[0].offsetWidth;
    const step = parseFloat(cs[1].style.getPropertyValue('--x')) - parseFloat(cs[0].style.getPropertyValue('--x'));
    if (!cw || step >= cw - 1) return; // side by side already
    const hz = parseFloat(hb.style.zoom) || 1;
    const small = innerWidth < 900 && (innerWidth < 360 || innerHeight < 600);
    const fmin = (small ? 7.5 : 10) / hz; // smallest name size, in the hand's own px
    const PIECE = 3.22; // widest unbreakable bit of a trait name ("Climb-", "Warn-", "Horns") is ~3.2 font-sizes wide
    const strip = step - 1.5 - cw * 0.02, fA = Math.min(cw * 0.165, strip / PIECE);
    // two rows: as big as the hand's box allows, cards side by side
    const W = hb.clientWidth, k2 = Math.ceil(n / 2);
    const hs = hb.style.height; hb.style.height = ''; hb.style.alignSelf = 'stretch'; hb.style.minHeight = '0px';
    const H = hb.getBoundingClientRect().height / hz;
    hb.style.height = hs; hb.style.alignSelf = ''; hb.style.minHeight = '';
    const cw2 = Math.floor(Math.min(cw, W / k2 - 1, (H - 24) / 2 * 63 / 88));
    // (in two rows the name and food number keep 10px / 12px even on smaller cards, while the name's widest bit fits)
    const rowsOk = cw2 * 0.85 >= PIECE * fmin + 2;
    if (fA >= fmin || !rowsOk) {
      hb.classList.add('lap');
      hb.style.setProperty('--strip', Math.max(10, strip).toFixed(1) + 'px');
      hb.style.setProperty('--tnf', fA.toFixed(2) + 'px');
      return;
    }
    if (ui.fan.disconnect) ui.fan.disconnect();
    hb.classList.remove('tbl-fan'); hb.classList.add('rows2'); hb.style.height = '';
    hb.style.setProperty('--tnf', Math.max(cw2 * 0.165, fmin).toFixed(2) + 'px');
    hb.style.setProperty('--fdf', Math.max(cw2 * 0.21, fmin * 1.2).toFixed(2) + 'px');
    hb.innerHTML = '<div class="fanrow"></div><div class="fanrow"></div>';
    const opt = { pick: false, spread: 1, lift: 10, maxRot: 2, minHeight: 0 };
    const fans = [TB.fan(hb.children[0], handCards.slice(0, k2), opt), TB.fan(hb.children[1], handCards.slice(k2), opt)];
    const all = fans[0].cards.concat(fans[1].cards);
    all.forEach(e => e.style.setProperty('--card-w', cw2 + 'px'));
    fans.forEach(f => f.layout());
    ui.fan = { cards: all, disconnect() { fans.forEach(f => f.disconnect && f.disconnect()); } };
  }
  // the newest discards we know (food cards of earlier rounds), face up
  function discardCards(v) {
    // fluid play: the cards I put on the pile this turn (to grow a species) lie on top, face up
    const mine = isFluidPlay(v, v.toAct.indexOf(ME) >= 0 && !(table.online && net.busy)) ? ui.draft.filter(m => m.t === 'species' || m.t === 'body' || m.t === 'pop' || m.t === 'avian').reduce((a, m) => a.concat(m.t === 'avian' ? m.cards : [m.card]), []).concat(ui.grow != null ? [ui.grow] : []) : [];
    if (!v.discardSize) return mine.map(id => cardFace(id));
    const cur = v.hist && v.hist[v.hist.length - 1];
    const ids = [];
    (v.hist || []).forEach(h => { if (v.phase === 'feed' && h === cur) return; (h.foodCards || []).forEach(id => ids.push(id)); });
    return ids.slice(-Math.min(4, v.discardSize)).concat(mine).map(id => cardFace(id)); // never more cards than the pile holds
  }
  // plant food tokens heaped in the pond (up to 14 drawn; the number says the rest)
  function pondTokens(n) {
    let out = '';
    for (let i = 0; i < Math.min(n, 22); i++) {
      const a = i * 2.39996, r = Math.sqrt(i + 0.5) / Math.sqrt(22.5);
      out += '<i class="ftk" style="left:' + (50 + Math.cos(a) * r * 36).toFixed(1) + '%;top:' + (52 + Math.sin(a) * r * 30).toFixed(1) + '%"></i>';
    }
    return out;
  }
  // a player's hand seen from across the table: a small fan of card backs and the count
  function backsHtml(n) {
    const k = Math.min(n, 5);
    let out = '';
    for (let i = 0; i < k; i++) out += '<i style="--r:' + (k > 1 ? (-14 + 28 * i / (k - 1)) : 0).toFixed(0) + 'deg"></i>';
    return '<span class="ohand" title="Cards in hand" aria-label="' + n + ' cards in hand">' + out + '<b>' + n + '</b></span>';
  }
  // the cloth food bag (1 point per food inside)
  function bagHtml(n, label) {
    return '<span class="bag" title="' + label + '" aria-label="' + label + ': ' + n + '"><svg viewBox="0 0 20 22" aria-hidden="true"><path d="M6.5 5.2C5.6 3 7 1.6 10 1.6s4.4 1.4 3.5 3.6c4 2 6 6 6 9.4 0 4.6-4.3 6-9.5 6S.5 19.2.5 14.6c0-3.4 2-7.4 6-9.4z" fill="#b48d58" stroke="#5a4220" stroke-width="1"/>' +
      '<path d="M6.3 5.6c2.4.9 5 .9 7.4 0" stroke="#5a4220" stroke-width="1.3" fill="none"/><path d="M4 12c1-2 2-3 3-3.6M15 11c-.5-1.5-1.3-2.4-2.2-3" stroke="rgba(255,240,210,.35)" stroke-width="1" fill="none"/></svg><b>' + n + '</b></span>';
  }
  // what changed since the last drawn table -> sounds + animations (computers and online players too)
  function fxStep(v) {
    const fresh = !!ui.fxFresh; ui.fxFresh = false;
    const prev = ui.fxTable === table ? ui.fxPrev : null;
    ui.fxTable = table; ui.fxPrev = v;
    if (!FXL || !GFX) return;
    let ev = GFX.diff(prev, v, ME, { fresh, colors: COLORS });
    // the score count-up and the win/lose celebration wait for the score pad (after the finale)
    if (v.over && ui.finaleUntil > Date.now()) {
      const held = e => (e.el && /#over/.test(e.el)) || e.celebrate === 'win' || e.celebrate === 'lose';
      ui.finaleFx = ev.filter(held); ev = ev.filter(e => !held(e));
    }
    if (ev.length) GFX.perform(ev, FXL, fxEnv);
  }
  function needAfter(dv) { return O.plantDemand(dv); }

  // the board as it will look with my planned (not yet sent) plays
  // out.ok = the planned plays that still hold (a play the engine would refuse is left out)
  function draftView(v) {
    const me = v.players[ME];
    const out = { hand: v.me ? v.me.hand.slice() : [], species: E.clone(me.species), players: null, ok: [] };
    // fluid play: my planned food card and a card waiting on the discard pile are out of my hand
    if (v.phase === 'play') for (const c of [ui.food, ui.grow].concat(ui.cycle || [])) { const k = c == null ? -1 : out.hand.indexOf(c); if (k >= 0) out.hand.splice(k, 1); }
    // Avian cards being picked (2 from the hand) are out of it too
    if (v.phase === 'play' && ui.needCard && ui.needCard.t === 'avian') for (const c of ui.needCard.cards) { const k = out.hand.indexOf(c); if (k >= 0) out.hand.splice(k, 1); }
    let made = 0;
    let flights = v.flightsLeft || 0;
    for (const m of ui.draft) {
      if (m.t === 'drop') { const sp = out.species.find(x => x.id === m.s); if (sp && sp.traits.concat(sp.hidden).indexOf(m.card) >= 0) { sp.traits = sp.traits.filter(x => x !== m.card); sp.hidden = sp.hidden.filter(x => x !== m.card); if (T(m.card) === 'Flight') { sp.av = false; sp.up = 0; flights++; } out.ok.push(m); } continue; }
      if (m.t === 'avian') {
        // Flight: 2 cards from the hand make an Avian board with a Flight card on it
        const cs = m.cards || [];
        if (cs.length !== 2 || cs.some(c => out.hand.indexOf(c) < 0) || flights < 1) continue;
        for (const c of cs) out.hand.splice(out.hand.indexOf(c), 1);
        out.ok.push(m); made++; flights--;
        const ns = { id: -made, body: 1, pop: newPop(v), food: 0, fat: 0, traits: [EvoCards.FLIGHT_CARDS[flights]], hidden: [], fresh: true, av: true, up: 0 };
        if (m.side === 'L') out.species.unshift(ns); else out.species.push(ns);
        continue;
      }
      const k = out.hand.indexOf(m.card);
      if (k < 0) continue;
      if (m.t === 'species') { out.hand.splice(k, 1); out.ok.push(m); made++; const ns = { id: -made, body: 1, pop: newPop(v), food: 0, fat: 0, traits: [], hidden: [], fresh: true }; if (m.side === 'L') out.species.unshift(ns); else out.species.push(ns); continue; }
      const sp = out.species.find(x => x.id === m.s);
      if (!sp || !canPlayOn(sp, m.card, m.t, v.maxTraits)) continue;
      out.hand.splice(k, 1); out.ok.push(m);
      if (m.t === 'body') { sp.body++; sp.bumpB = true; } else if (m.t === 'pop') { sp.pop++; sp.bumpP = true; } else if (m.t === 'trait') { sp.hidden.push(m.card); }
    }
    out.players = v.players.map((pl, p) => (p === ME ? Object.assign({}, pl, { species: out.species }) : pl));
    return out;
  }
  // fluid play (food card placed during my play turn) and it is my turn now
  function isFluidPlay(v, myTurn) { return !!(v && v.fluid && v.phase === 'play' && myTurn && !v.over); }
  // the food number of my food card: placed, planned (fluid play) or picked in the food step
  function myFoodNum(v, picked) {
    if (v.me && v.me.foodCard != null && v.me.foodCard >= 0) return CARD[v.me.foodCard].food;
    if (v.phase === 'play' && ui.food != null) return CARD[ui.food].food;
    if (picked && ui.sel != null && v.phase === 'food') return CARD[ui.sel].food;
    return 0;
  }
  // Teeming Hordes (scenario): new species start at population 2
  const newPop = v => (v && v.exp && v.exp.scen === 'Teeming Hordes' ? 2 : 1);
  function canPlayOn(sp, card, mode, max) {
    if (mode === 'body') return sp.body < E.maxBody(sp);
    if (mode === 'pop') return sp.pop < E.MAX;
    if (isEvCard(card)) return false; // event cards are never traits
    const list = sp.traits.concat(sp.hidden);
    return list.length < (max || curMax()) && !list.some(id => id >= 0 && T(id) === T(card));
  }
  function curMax() { try { return curView().maxTraits || 3; } catch (e) { return 3; } }
  // rebuild a minimal engine-like state from a view (online: for option lists on my own turn)
  function rebuildFor(v) {
    return { hole: v.hole, cliff: v.cliff || 0, exp: v.exp, first: v.first, mut: v.mut || null, mimicked: v.mimicked || null, climate: v.climate, version: v.version, maxTraits: v.maxTraits,
      players: v.players.map((pl, p) => ({ hand: p === ME && v.me ? v.me.hand.slice() : new Array(pl.handSize).fill(0), bag: p === ME && v.me ? v.me.bag : pl.bag || 0, species: pl.species.map(sp => Object.assign({}, sp, { hidden: [] })) })) };
  }

  function bigSp(sp, i, v, o) {
    const carn = sp.traits.some(id => T(id) === 'Carnivore');
    const fatT = sp.traits.some(id => T(id) === 'Fat Tissue');
    let slots = '';
    // Avian (Flight): first the upkeep spaces (food equal to its body size, never scored), then the population
    if (sp.av) for (let k = 0; k < sp.body; k++) slots += k < (sp.up || 0) ? '<i class="ftk up' + (carn ? ' meat' : '') + '"></i>' : '<span class="slot upslot"></span>';
    for (let k = 0; k < sp.pop; k++) slots += k < sp.food ? '<i class="ftk' + (carn ? ' meat' : '') + '"></i>' : '<span class="slot"></span>';
    if (fatT) for (let k = 0; k < sp.body; k++) slots += k < sp.fat ? '<i class="ftk fat"></i>' : '<span class="slot fatslot"></span>';
    const nTr = sp.traits.length + sp.hidden.length;
    const trs = sp.traits.map(id => traitChip(id, false, o.flip)).concat(sp.hidden.map(id => traitChip(id, true, null, !!o.planned && o.planned.indexOf(id) >= 0))).join('') +
      (sp.tmp || []).map(tmpChip).join('') + // this round only (Mimicry, Claws)
      '<div class="tr empty"></div>'.repeat(Math.max(0, Math.min(3, v.maxTraits || 3) - nTr)); // open trait slots
    const cls = ['sp', carn ? 'carnivore' : '', sp.av ? 'avian' : '', o.can ? 'can' : '', o.prey && !o.tgt ? 'prey' : '', o.sel ? 'sel' : '', o.tgt ? 'sel tgt' : '', E.needFood(sp) === 0 && v.phase === 'feed' ? 'fed' : '', sp.fresh ? 'popin' : ''].join(' ');
    return '<div class="' + cls + '" data-sp="' + sp.id + '">' +
      (o.danger && store.settings.threat ? '<span class="flag danger" title="Carnivores that can eat it">' + o.danger + '</span>' : '') +
      (o.eats && store.settings.threat ? '<span class="flag carn" title="Species it can eat">' + o.eats + '</span>' : '') +
      '<div class="trs">' + trs + '</div><div class="board"><div class="fr">' + slots + '</div>' + track('Body', 'b', sp.body, o.trk, E.maxBody(sp)) + track('Pop', 'p', sp.pop, o.trk) + '</div></div>';
  }
  // a trait held for this round only (Mimicry's copy, Claws' Climbing): dashed, no card behind it
  function tmpChip(t) { return '<div class="tr tmp" style="' + famStyle(t) + '" title="This round only">' + A.icon(t) + '<span>' + tName(t) + '</span></div>'; }
  // traits of this species that were face down on the last drawn table and are face up now
  function flipped(sp) {
    const a = ui.prevSp && ui.prevSp[sp.id];
    if (!a || !a.hidden.length) return [];
    return sp.traits.filter(id => a.traits.indexOf(id) < 0);
  }
  // a 1-6 track printed on the board with a wooden cube on the current space
  // (glow: fluid play, a card waits on the discard pile and this track can take +1)
  function track(label, k, n, glow, max) {
    max = max || E.MAX; // an Avian's body track stops at 3 (the spaces past it are greyed)
    let cells = '';
    for (let i = 1; i <= 6; i++) cells += i === n ? '<i class="on"><b class="cube ' + k + '">' + i + '</b></i>' : '<i' + (i > max ? ' class="off"' : '') + '>' + i + '</i>';
    return '<div class="trk' + (glow && n < max ? ' can' : '') + '" data-trk="' + k + '" aria-label="' + label + ' ' + n + '"><span class="tl">' + label + '</span>' + cells + '</div>';
  }
  // a trait card tucked above a board (only its top shows); flip = it just turned face up;
  // planned = my own card played this turn and not sent yet (tap it to take it back)
  function traitChip(id, fresh, flip, planned) {
    if (id < 0) return '<div class="tr hid"><span>face down</span></div>';
    const t = T(id);
    const k = flip ? flip.indexOf(id) : -1;
    return '<div class="tr' + (fresh ? ' new' : '') + (k >= 0 ? ' flipin' : '') + '" style="' + famStyle(t) + (k >= 0 ? ';animation-delay:' + (200 + k * 120) + 'ms' : '') + '"' + (planned ? ' data-planned="' + id + '"' : '') + '>' + A.icon(t) + '<span>' + tName(t) + '</span></div>';
  }
  function miniSp(sp, p, v) {
    const carn = sp.traits.some(id => T(id) === 'Carnivore');
    const fatT = sp.traits.some(id => T(id) === 'Fat Tissue');
    let dots = '';
    if (sp.av) for (let k = 0; k < sp.body; k++) dots += '<i class="up' + (k < (sp.up || 0) ? ' on' + (carn ? ' meat' : '') : '') + '"></i>';
    for (let k = 0; k < sp.pop; k++) dots += '<i class="' + (k < sp.food ? 'on' + (carn ? ' meat' : '') : '') + '"></i>';
    if (fatT) for (let k = 0; k < sp.fat; k++) dots += '<i class="fat"></i>';
    const flip = flipped(sp);
    const ics = sp.traits.map(id => '<span class="ic' + (flip.indexOf(id) >= 0 ? ' flipin' : '') + '" style="' + famStyle(T(id)) + '" title="' + esc(T(id)) + '">' + A.icon(T(id)) + '</span>').join('') + sp.hidden.map(() => '<span class="hidden" title="Face down"></span>').join('') +
      (sp.tmp || []).map(t => '<span class="ic tmp" style="' + famStyle(t) + '" title="' + esc(t) + ' (this round)">' + A.icon(t) + '</span>').join('');
    const can = ui.feedSel != null && v.phase === 'feed' && v.turn === ME && isTarget(sp.id);
    return '<div class="msp' + (carn ? ' carnivore' : '') + (sp.av ? ' avian' : '') + (can ? ' can' : '') + (ui.target === sp.id ? ' tgt' : '') + '" data-sp="' + sp.id + '" data-owner="' + p + '"><div class="ics">' + ics + '</div>' +
      '<div class="mb"><div class="bp" aria-label="Body ' + sp.body + ', population ' + sp.pop + '"><b class="cube b">' + sp.body + '</b><b class="cube p">' + sp.pop + '</b></div><div class="fdots">' + dots + '</div></div></div>';
  }
  function isTarget(id) {
    const v = curView();
    const fo = table.online ? E.feedOptions(rebuildFor(v), ME) : E.feedOptions(table.game.state, ME);
    return fo.some(o => o.t === 'attack' && o.s === ui.feedSel && o.target === id);
  }

  // the lifted card's full text (name, effect, food number) while you play it
  const infoBtn = () => '<button class="btn" data-act="cardinfo">Card info</button>';
  function actionBar(v, myTurn, fo, dv) {
    if (v.over && ui.hideOver && v.result) return '<div class="endbar"><span>Game over · ' + winTitle(v) + '</span><button class="btn primary" data-end="showresult">Show result</button></div>';
    if (v.over) return '<button class="btn" data-go="study">Study</button><button class="btn primary" data-go="new">New game</button>';
    if (table.online && net.busy) return '<span class="msg">Sending…</span>';
    if (!myTurn) {
      const who = v.toAct.filter(p => p !== ME).map(p => v.players[p].name);
      if (v.phase === 'play' && !v.quick && who.length) return '<span class="msg"><b>' + esc(who[0]) + '</b> is playing cards…</span>';
      return '<span class="msg">Waiting for <b>' + esc(who.slice(0, 2).join(', ') || 'the table') + (who.length > 2 ? ' +' + (who.length - 2) : '') + '</b>…</span>';
    }
    // expansion card picks (Avian, Sharp Teeth, event cards): tap cards in the hand to discard
    if (ui.needCard && ui.needCard.n) {
      const n = ui.needCard, left = n.n - n.cards.length;
      return '<span class="msg"><b>Pick ' + left + ' card' + (left > 1 ? 's' : '') + '</b> to discard' + (n.label ? ' (' + esc(n.label) + ')' : '') + '</span><button class="btn" data-act="cancel">Cancel</button>';
    }
    if (v.phase === 'event') {
      const eo = E.eventOptions(optState(v), ME);
      if (eo.some(o => o.t === 'mutate')) return '<span class="msg"><b>Rapid Mutation:</b> swap it for a card in your hand.</span><button class="btn primary" data-act="events">Choose</button>';
      const n = eo.filter(o => o.t !== 'evdone').length;
      return '<span class="msg"><b>' + n + '</b> event play' + (n === 1 ? '' : 's') + ' possible.</span><button class="btn" data-act="events">Events</button><button class="btn primary" data-act="evdone">Done</button>';
    }
    if (v.phase === 'react') {
      const P = v.pending, at = P && findInView(v, P.c), tg = P && findInView(v, P.t);
      return '<span class="msg"><b>' + esc(at ? v.players[at.p].name : '?') + '</b> attacks your ' + (tg ? tg.sp.body + '/' + tg.sp.pop : '') + '. Last Stand?</span><button class="btn" data-act="nostand">Let it</button><button class="btn red" data-act="stand">Last Stand</button>';
    }
    if (v.phase === 'food') {
      // no cards at all (the deck and the discards ran dry): nothing to place, the round goes on
      if (!dv.hand.length) return '<span class="msg"><b>No cards</b> to place as food.</span><button class="btn primary" data-act="nofood">Go on</button>';
      if (ui.sel == null) return '<span class="msg"><b>Pick a food card.</b> Its number goes into the watering hole.</span>';
      const f = CARD[ui.sel].food;
      return '<span class="msg">Adds <b>' + fmtFood(f) + '</b> plant food</span>' + infoBtn() + '<button class="btn primary" data-act="food">Use as food</button>';
    }
    if (v.phase === 'play' && v.fluid) {
      // one step: cards to species, the watering hole (food card) or the discard pile (grow), any order
      if (ui.grow != null) return '<span class="msg">Tap <b>Body</b>, <b>Pop</b> or <b>+</b> to grow.</span><button class="btn" data-act="growcancel">Cancel</button>';
      if (ui.sel != null) return '<span class="msg">Tap a <b>species</b>, the <b>watering hole</b> or the <b>discard pile</b>.</span>' + (v.climate ? '<button class="btn" data-act="swap">Swap</button>' : '') + infoBtn();
      const n = ui.draft.length + (ui.food != null ? 1 : 0) + ui.cycle.length;
      const needFood = !!(v.me && v.me.hand.length) && ui.food == null;
      const undo = n ? '<button class="btn" data-act="undo">Undo</button>' : '';
      if (needFood) return undo + '<span class="msg"><b>Put a food card</b> at the watering hole.</span>' + avianBtn(v, dv) + '<button class="btn primary" data-act="done" disabled>Done</button>';
      return (undo || '<span class="msg">' + (v.me && v.me.hand.length ? 'Tap a card to play it.' : '<b>No cards</b> to play.') + '</span>') + avianBtn(v, dv) +
        '<button class="btn primary" data-act="done">' + (n ? 'Done (' + n + ')' : 'Done') + '</button>';
    }
    if (v.phase === 'play') {
      const n = ui.draft.length;
      if (ui.sel != null) {
        return '<div class="seg grow" data-mode>' + [['trait', 'Trait'], ['body', 'Body +1'], ['pop', 'Pop +1']].map(([k, l]) => '<button aria-pressed="' + (ui.mode === k) + '" data-mode="' + k + '">' + l + '</button>').join('') + '</div>' + infoBtn();
      }
      return (n ? '<button class="btn" data-act="undo">Undo</button>' : '<span class="msg">Tap a card, then a species. <b>+</b> makes a new one.</span>') + avianBtn(v, dv) +
        '<button class="btn primary" data-act="done">' + (n ? 'Done (' + n + ')' : 'Done') + '</button>';
    }
    if (v.phase === 'leaf') {
      // rulebook: with more than one Fertile / Fat Tissue / Long Neck you choose their order (asked only when it matters)
      return '<span class="msg"><b>Leaf traits:</b> their order changes the result.</span><button class="btn" data-act="leafmore">Other order</button><button class="btn primary" data-act="leafbest">Best order</button>';
    }
    if (v.phase === 'feed') {
      const canPass = !fo.some(o => o.must); // same rule as the engine's canPass (works online too)
      if (ui.needCard) {
        const n = ui.needCard;
        const left = n.t === 'intel' ? 1 : n.ignore.length + (n.mud || 0) - n.cards.length;
        const why = n.t !== 'attack' ? [] : (n.ignore.length ? ['Intelligence: ' + n.ignore.join(' + ')] : []).concat(n.mud ? ['Mud Wallowing'] : []);
        return '<span class="msg"><b>Pick ' + left + ' card' + (left > 1 ? 's' : '') + ' to discard</b>' + (why.length ? ' (' + esc(why.join(', ')) + ')' : '') + '</span><button class="btn" data-act="cancel">Cancel</button>';
      }
      if (ui.feedSel == null) return '<span class="msg"><b>Tap a species</b> to feed it.' + (canPass ? '' : ' You must feed.') + '</span>' + (canPass ? '<button class="btn" data-act="pass">Pass</button>' : '');
      const sp = dv.species.find(x => x.id === ui.feedSel);
      const opts = fo.filter(o => o.s === ui.feedSel);
      const btns = [];
      const forage = sp && sp.traits.some(id => T(id) === 'Foraging') ? 2 : 1;
      const eat = opts.find(o => o.t === 'eat' && !o.src);
      if (eat) btns.push('<button class="btn primary" data-act="eat">Eat ' + Math.min(forage, v.hole) + '</button>');
      if (opts.some(o => o.t === 'eat' && o.src === 'cliff')) btns.push('<button class="btn' + (eat ? '' : ' primary') + '" data-act="eatcliff">Cliff ' + Math.min(forage, v.cliff || 0) + '</button>');
      const intel = opts.find(o => o.t === 'intel');
      if (intel) btns.push('<button class="btn" data-act="intel">Smart +2</button>');
      if (opts.some(o => o.t === 'teeth')) btns.push('<button class="btn" data-act="teeth">Teeth +1</button>');
      if (opts.some(o => o.t === 'copro')) btns.push('<button class="btn" data-act="copro">From bag</button>');
      if (opts.some(o => o.t === 'attack')) {
        if (ui.target == null) return '<span class="msg"><b>Tap a species to attack.</b> Outlined = can be eaten.</span><button class="btn" data-act="cancel">Cancel</button>';
        const att = opts.find(o => o.target === ui.target);
        const tl = findInView(v, ui.target);
        return '<span class="msg">Eat <b>' + (tl ? tl.sp.body : '?') + ' meat</b>' + (att && (att.ignore.length || att.mud) ? ' · costs ' + (att.ignore.length + (att.mud || 0)) + ' card' + (att.ignore.length + (att.mud || 0) > 1 ? 's' : '') : '') + (tl && tl.sp.traits.some(id => T(id) === 'Horns') && !(att && att.ignore.indexOf('Horns') >= 0) ? ' · Horns: −1 pop' : '') + '</span>' +
          '<button class="btn" data-act="cancel">Cancel</button><button class="btn red" data-act="attack">Attack</button>';
      }
      return btns.join('') + '<button class="btn" data-act="cancel">Cancel</button>';
    }
    return '';
  }
  // the state option lists are read from: the real game here, a rebuilt one from the view online
  const optState = v => (table.online ? rebuildFor(v) : table.game.state);
  // Flight: a new Avian species costs 2 cards (button shown while Flight cards and 2 spare cards are left)
  function avianBtn(v, dv) {
    if (!v.exp || v.exp.v !== 'flight' || v.maxTraits < 1) return '';
    const left = (v.flightsLeft || 0) - ui.draft.filter(m => m.t === 'avian').length;
    // fluid play: one more card must stay for the food card
    return left > 0 && dv.hand.length >= (v.fluid && ui.food == null ? 3 : 2) ?'<button class="btn" data-act="avian">Avian</button>' : '';
  }
  function findInView(v, id) {
    for (let p = 0; p < v.players.length; p++) { const sp = v.players[p].species.find(x => x.id === id); if (sp) return { p, sp }; }
    return null;
  }

  function threatTable(v, threat) {
    const rows = threat.filter(x => x.ok);
    if (!rows.length) return '<p class="muted small" style="margin:0">No carnivore can attack anything right now.</p>';
    return '<table class="tm"><tr><th>Carnivore</th><th>can eat</th></tr>' + rows.map(x => {
      const C = v.players[x.cp].species[x.ci], Tg = v.players[x.tp].species[x.ti];
      const nm = p => (p === ME ? 'You' : esc(v.players[p].name));
      return '<tr><td><span class="dot" style="display:inline-block;width:7px;height:7px;border-radius:50%;background:' + COLORS[x.cp % 6] + '"></span> ' + nm(x.cp) + ' ' + C.body + '/' + C.pop + '</td><td' + (x.tp === ME ? ' style="color:var(--bad)"' : '') + '>' + nm(x.tp) + ' ' + Tg.body + '/' + Tg.pop + ' → ' + Tg.body + ' meat</td></tr>';
    }).join('') + '</table>';
  }
  function logHtml(v) {
    const items = v.log.slice(-60).reverse();
    return '<ul class="log">' + items.map(l => '<li class="' + (l.p === ME ? 'me' : '') + '"><span class="r">R' + l.r + '</span>' + esc(E.youText(l.t)) + '</li>').join('') + '</ul>';
  }
  function openLog() { const v = curView(); sheet('Log', logHtml(v) + (store.settings.threat ? '<div class="label" style="margin-top:12px">Who can eat whom</div>' + threatTable(v, O.threatMap(v)) : '')); }

  function winTitle(v) {
    const r = v.result;
    return r.winners.indexOf(ME) >= 0 ? (r.winners.length > 1 ? 'Shared win!' : 'You win!') : r.winners.length > 1 ? r.winners.map(p => esc(v.players[p].name)).join(' and ') + ' share the win' : esc(v.players[r.winners[0]].name) + ' wins';
  }
  function overPanel(v) {
    const r = v.result;
    if (!r) return '';
    const rows = v.players.map((pl, p) => ({ p, pl, sc: r.scores[p] })).sort((a, b) => b.sc.total - a.sc.total);
    return '<div class="confirm-back" id="over"><div class="panel" style="max-width:420px"><div class="row"><b class="grow" style="font-size:18px">' +
      (r.winners.indexOf(ME) >= 0 ? (r.winners.length > 1 ? 'Shared win!' : 'You win!') : r.winners.length > 1 ? r.winners.map(p => esc(v.players[p].name)).join(' and ') + ' share the win' : esc(v.players[r.winners[0]].name) + ' wins') + '</b></div>' +
      '<table class="turns" style="margin:10px 0"><tr><th>Player</th><th>Food</th><th>Pop</th><th>Traits</th><th>Total</th></tr>' +
      rows.map(x => '<tr' + (r.winners.indexOf(x.p) >= 0 ? ' class="win"' : '') + '><td>' + esc(x.p === ME ? 'You' : x.pl.name) + '</td><td class="n">' + x.sc.food + '</td><td class="n">' + x.sc.pop + '</td><td class="n">' + x.sc.traits + '</td><td><b data-tot="' + x.sc.total + '">' + x.sc.total + '</b></td></tr>').join('') +
      '</table>' + countedLine() + '<div class="row" style="justify-content:flex-end"><button class="btn ghost" data-go="study">Study</button><button class="btn primary" data-go="new">New game</button></div>' +
      '<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn ghost" data-end="seeboard">See the board</button></div></div></div>';
  }

  function afterRender(v) {
    // computer feeding turns on this device: one every ~0.7 s so you can follow them
    clearTimeout(ui.botTimer);
    if (isLocal() && !v.over && !document.hidden) {
      const s = table.game.state;
      const bots = E.toAct(s).filter(p => s.players[p].bot);
      if (bots.length) {
        const gen = ui.gen;
        const ms = { slow: 1200, normal: 700, fast: 250 }[store.settings.speed] || 700;
        ui.botTimer = setTimeout(() => {
          if (gen !== ui.gen || !isLocal()) return;
          const st = table.game.state;
          const b = E.toAct(st).filter(p => st.players[p].bot)[0];
          if (b == null) return;
          table.game.state = E.apply(st, b, B.decide(st, b, st.players[b].bot));
          save();
          if (ui.tab === 'play') renderPlay();
        }, ms);
      }
    }
    if (v.over) markOver(v);
    // another player's carnivore attacking one of my species: a short note (it also stays in the log)
    const last = v.log[v.log.length - 1], lastKey = last ? last.r + '|' + last.t : '';
    if (ui.logOf === table && ui.logKey && lastKey !== ui.logKey) {
      let k = v.log.length - 1;
      while (k >= 0 && v.log[k].r + '|' + v.log[k].t !== ui.logKey) k--;
      const myName = v.players[ME].name + '’s ';
      if (k >= 0) v.log.slice(k + 1).filter(l => l.k === 'atk' && l.p !== ME && l.t.indexOf(' attacks ' + myName) > 0)
        .forEach(l => toast(l.t.replace(' attacks ' + myName, ' attacks your ')));
    }
    ui.logOf = table; ui.logKey = lastKey;
    ui.prevLog = v.log.length;
  }
  function markOver(v) {
    if (isLocal() && store.game && !store.game.saved) {
      store.game.saved = true;
      store.last = { view: E.view(table.game.state, ME), notes: store.game.notes.slice(), level: store.game.level };
      save();
    }
    if (isLocal()) recordGame(store.game);
  }
  // under the score pad: how this game went into My stats
  function countedLine() {
    const g = store.game;
    if (!isLocal() || !g || !PF()) return '';
    let t;
    if (g.tut) t = 'Guided game: not counted in My stats.';
    else if (g.helped) t = 'Played with help (Undo or Hint): counted, not rated.';
    else {
      const e = ui.rec && ui.rec.gid === g.gid && ui.rec.out && ui.rec.out.elo;
      t = (g.daily ? 'Today’s Daily game is in My stats.' : 'Counted in My stats.') + (e ? ' Rating ' + e.after + ' (' + (e.change >= 0 ? '+' : '') + e.change + ').' : '');
    }
    return '<p class="small" style="margin:0 0 10px;color:#6b5b3e">' + esc(t) + '</p>';
  }

  // ------------------------------------------------------------------ game clicks
  function gameClick(e) {
    const t = e.target;
    if (!table) return;
    const v = curView();
    const myTurn = v.toAct.indexOf(ME) >= 0 && !(table.online && net.busy);
    if (t.id === 'over') { ui.hideOver = true; renderPlay(); return; }
    // Tim, 2026-12-09: "Once a game finishes, the user wants to be able to see how everything went ... or just have a
    // picture of the board". "See the board" puts the final scores aside; the Game over bar brings them back.
    if (t.closest('[data-end="seeboard"]')) { ui.hideOver = true; renderPlay(); return; }
    if (t.closest('[data-end="showresult"]')) { ui.hideOver = false; renderPlay(); return; }
    if (isFluidPlay(v, myTurn) && !t.closest('[data-act]') && fluidClick(t, v)) return;
    if (t.closest('[data-go-clim]')) { climateSheet(v); return; }
    if (t.closest('[data-go-hole]')) { holeSheet(v); return; }
    const actB = t.closest('[data-act]');
    if (actB) { if (Date.now() < (ui.tapLock || 0)) return; doAct(actB.dataset.act, v); return; }
    const modeB = t.closest('[data-mode] button[data-mode]');
    if (modeB) { ui.mode = modeB.dataset.mode; renderPlay(); return; }
    const card = t.closest('[data-card]');
    if (card) {
      const id = +card.dataset.card;
      if (ui.needCard && myTurn) { pickDiscard(id); return; }
      if (!myTurn || (v.phase !== 'food' && v.phase !== 'play')) { cardSheet(id); return; }
      ui.sel = ui.sel === id ? null : id;
      if (v.phase === 'play' && ui.sel != null) ui.mode = 'trait';
      sfx('click');
      renderPlay(); return;
    }
    const nw = t.closest('[data-new]');
    if (nw && ui.sel != null && v.phase === 'play') {
      // a new species board goes down on the table
      fxFly($('#hand [data-card="' + ui.sel + '"]'), nw); sfx('place');
      ui.draft.push({ t: 'species', card: ui.sel, side: nw.dataset.new }); ui.sel = null; renderPlay(); return;
    }
    const spEl = t.closest('[data-sp]');
    if (spEl) {
      const id = +spEl.dataset.sp;
      const owner = spEl.dataset.owner != null ? +spEl.dataset.owner : ME;
      if (v.phase === 'play' && myTurn && ui.sel != null && owner === ME) {
        const dv = draftView(v);
        const sp = dv.species.find(x => x.id === id);
        if (!sp) return;
        if (!canPlayOn(sp, ui.sel, ui.mode)) { sfx('error'); if (FXL) FXL.shake(spEl); toast(ui.mode === 'trait' ? (isEvCard(ui.sel) ? 'Event cards are never traits' : sp.traits.length + sp.hidden.length >= curMax() ? 'At most ' + curMax() + ' traits per species' : 'It already has that trait') : 'Already at ' + (ui.mode === 'body' ? E.maxBody(sp) : 6)); return; }
        // trait: tucked face down under the board; body / population: the board grows
        const mode = ui.mode;
        sfx(mode === 'trait' ? 'tuck' : 'grow', mode === 'body' ? { pitch: 0.85 } : undefined);
        fxFly($('#hand [data-card="' + ui.sel + '"]'), spEl).then(() => { const el = $('#mine [data-sp="' + id + '"]'); if (el && FXL) FXL.pop(el); });
        ui.draft.push({ t: mode, card: ui.sel, s: id }); ui.sel = null; renderPlay(); return;
      }
      if (v.phase === 'play' && myTurn && ui.sel == null && owner === ME) { dropSheet(v, id); return; }
      if (v.phase === 'feed' && myTurn) {
        const fo = table.online ? E.feedOptions(rebuildFor(v), ME) : E.feedOptions(table.game.state, ME);
        if (ui.feedSel != null && fo.some(o => o.s === ui.feedSel && o.t === 'attack' && o.target === id)) { ui.target = id; renderPlay(); return; }
        if (owner === ME && fo.some(o => o.s === id)) {
          ui.feedSel = id; ui.target = null;
          const opts = fo.filter(o => o.s === id);
          // a plant eater with only one way to eat: eat right away (one tap)
          if (opts.length === 1 && opts[0].t === 'eat') { send(Object.assign({ t: 'eat', s: id }, opts[0].src ? { src: opts[0].src } : {})); return; }
          renderPlay(); return;
        }
      }
      speciesSheet(v, id); return;
    }
  }
  // ---- fluid play: a lifted card goes to a species (trait), the watering hole (food card) or the discard
  // pile (then Body, Pop or + to grow); planned cards can be taken back until Done. true = tap handled.
  const handEl = c => $('#hand [data-card="' + c + '"]');
  function fluidClick(t, v) {
    const card = ui.sel != null ? ui.sel : ui.grow;
    if (t.closest('[data-myfood]') && card == null) { takeBackFood(); return true; }
    if (t.closest('[data-go-hole]') && card != null) { planFood(card); return true; }
    if (t.closest('[data-disc]')) {
      if (ui.sel != null) startGrow(ui.sel);
      else if (ui.grow == null) playsSheet(v);
      return true;
    }
    const pl = t.closest('[data-planned]');
    if (pl && card == null) { const i = ui.draft.findIndex(m => m.t === 'trait' && m.card === +pl.dataset.planned); if (i >= 0) { takeBack(i); renderPlay(); } return true; }
    if (t.closest('[data-card]')) { ui.grow = null; return false; } // another card: the one on the pile goes back
    const nw = t.closest('[data-new]');
    if (nw && card != null) { growOn({ t: 'species', card, side: nw.dataset.new }, nw); return true; }
    const spEl = t.closest('#mine [data-sp]');
    if (spEl && card != null) {
      const id = +spEl.dataset.sp, trk = t.closest('[data-trk]');
      if (trk) {
        const kind = trk.dataset.trk === 'b' ? 'body' : 'pop';
        const sp = draftView(v).species.find(x => x.id === id);
        if (!sp || !canPlayOn(sp, card, kind)) { sfx('error'); if (FXL) FXL.shake(spEl); toast('Already at ' + (sp && kind === 'body' ? E.maxBody(sp) : 6)); return true; }
        growOn({ t: kind, card, s: id }, spEl);
        return true;
      }
      if (ui.grow != null) { sfx('error'); if (FXL) FXL.shake(spEl); toast('Tap Body, Pop or +'); return true; }
    }
    return false; // the usual handling (a trait onto a species, a species sheet, ...)
  }
  function planFood(card) {
    const from = ui.grow === card ? $('#discard .tc:last-child') : handEl(card);
    sfx('cardSlide'); fxFly(from, $('.hole .fcards') || $('.hole'));
    ui.food = card; ui.foodAt = ui.draft.length; ui.sel = null; if (ui.grow === card) ui.grow = null;
    renderPlay();
  }
  function startGrow(card) {
    sfx('cardSlide'); fxFly(handEl(card), $('#discard'));
    ui.grow = card; ui.sel = null;
    renderPlay();
  }
  // a card from my hand or the discard pile grows a species (body, population) or starts a new one
  function growOn(m, el) {
    const from = ui.grow === m.card ? $('#discard .tc:last-child') : handEl(m.card);
    if (m.t === 'species') { sfx('place'); fxFly(from, el); }
    else { sfx('grow', m.t === 'body' ? { pitch: 0.85 } : undefined); fxFly(from, el).then(() => { const x = $('#mine [data-sp="' + m.s + '"]'); if (x && FXL) FXL.pop(x); }); }
    ui.draft.push(m); ui.sel = null; ui.grow = null;
    renderPlay();
  }
  function takeBackFood() { if (ui.food == null) return; sfx('cardSlide', { pitch: 0.8 }); ui.food = null; ui.foodAt = 0; renderPlay(); }
  // take back planned play i; a new species takes the plays made on it with it (and later new species
  // move up one: the engine names them -1, -2, ... in the order they were made)
  function takeBack(i) {
    const m = ui.draft[i];
    if (!m) return;
    const gone = new Set([i]);
    let k = 0;
    const makes = x => x.t === 'species' || x.t === 'avian'; // moves that put down a new board
    if (makes(m)) {
      k = ui.draft.slice(0, i + 1).filter(makes).length;
      ui.draft.forEach((x, j) => { if (!makes(x) && x.s === -k) gone.add(j); });
    }
    const early = [...gone].filter(j => j < ui.foodAt).length;
    ui.draft = ui.draft.filter((x, j) => !gone.has(j)).map(x => (k && !makes(x) && typeof x.s === 'number' && x.s < -k ? Object.assign({}, x, { s: x.s + 1 }) : x));
    // a play that only fit because of the one taken back (say, a freed trait slot) comes back too
    const before = ui.draft.length;
    ui.draft = draftView(curView()).ok;
    ui.foodAt = Math.min(Math.max(0, ui.foodAt - early - (before - ui.draft.length)), ui.draft.length);
    sfx('cardSlide', { pitch: 0.8 });
  }
  // the discard pile tapped with no card in hand: every planned play this turn, each with Take back
  function playsSheet(v) {
    const dv = draftView(v);
    const where = id => { const i = dv.species.findIndex(x => x.id === id); return dv.species.length > 1 && i >= 0 ? ' · species ' + (i + 1) : ''; };
    const rows = (ui.food != null ? [['food', 'Food card: ' + T(ui.food) + ' (' + fmtFood(CARD[ui.food].food) + ')']] : [])
      .concat(ui.draft.map((m, i) => [i, describeMove(null, m) + (m.t !== 'species' && m.t !== 'avian' ? where(m.s) : '')]))
      .concat(ui.cycle.map((c, i) => ['c' + i, 'Swap: ' + T(c) + ' (' + fmtFood(CARD[c].food) + ') goes under the deck']));
    sheet('Your plays this turn', rows.length ? '<div class="choices">' + rows.map(([k, txt]) => '<div class="row" style="gap:8px"><span class="grow small">' + esc(txt) + '</span><button class="btn small" data-tb="' + k + '">Take back</button></div>').join('') + '</div>' :
      '<p class="muted small" style="margin-top:0">Nothing played yet this turn.</p>', e => {
      const b = e.target.closest('[data-tb]');
      if (!b) return;
      if (b.dataset.tb === 'food') { ui.food = null; ui.foodAt = 0; sfx('cardSlide', { pitch: 0.8 }); }
      else if (b.dataset.tb.charAt(0) === 'c') { ui.cycle.splice(+b.dataset.tb.slice(1), 1); sfx('cardSlide', { pitch: 0.8 }); }
      else takeBack(+b.dataset.tb);
      renderPlay();
      if (ui.food != null || ui.draft.length || ui.cycle.length) playsSheet(curView()); else closeSheet();
    });
  }
  function dropSheet(v, id) {
    const sp = draftView(v).species.find(x => x.id === id);
    if (!sp || !(sp.traits.length + sp.hidden.length)) { speciesSheet(v, id); return; }
    sheet('Discard a trait?', '<p class="muted small" style="margin-top:0">Free during your turn, to make room for a new one.</p><div class="choices">' +
      sp.traits.concat(sp.hidden).map(c => '<button class="btn" data-drop="' + c + '">Discard ' + esc(T(c)) + '</button>').join('') + '</div>', e => {
      const b = e.target.closest('[data-drop]');
      if (!b) return;
      closeSheet(); sfx('cardSlide'); ui.draft.push({ t: 'drop', s: id, card: +b.dataset.drop }); renderPlay();
    });
  }
  function doAct(k, v) {
    if (k === 'food' && ui.sel != null) {
      // my food card slides face down to the watering hole
      const c = ui.sel; ui.sel = null;
      sfx('cardSlide'); fxFly($('#hand [data-card="' + c + '"]'), $('.hole .fcards') || $('.hole'));
      send({ t: 'food', card: c }); return;
    }
    if (k === 'nofood') { send({ t: 'food' }); return; }
    if (k === 'cardinfo') { if (ui.sel != null) cardSheet(ui.sel); return; }
    // Climate: the lifted card goes back under the deck when Done is sent, and I draw one for it
    if (k === 'swap' && ui.sel != null && v.climate) {
      if (ui.cycle.length >= v.deckSize) { sfx('error'); toast('The deck has only ' + v.deckSize + ' card' + (v.deckSize === 1 ? '' : 's')); return; }
      sfx('cardSlide'); fxFly(handEl(ui.sel), $('#deck'));
      ui.cycle.push(ui.sel); ui.sel = null; renderPlay(); return;
    }
    if (k === 'undo' && v.fluid && v.phase === 'play' && ui.cycle.length) { sfx('cardSlide', { pitch: 0.8 }); ui.cycle.pop(); renderPlay(); return; }
    if (k === 'growcancel') { sfx('cardSlide', { pitch: 0.8 }); ui.grow = null; renderPlay(); return; }
    // fluid play: Undo takes back the last thing placed (the food card counts); Done sends it all in one move
    if (k === 'undo' && v.fluid && v.phase === 'play' && ui.food != null && ui.foodAt >= ui.draft.length) { takeBackFood(); return; }
    if (k === 'done' && v.fluid && v.phase === 'play') {
      if (v.me && v.me.hand.length && ui.food == null) { sfx('error'); toast('Put a food card at the watering hole'); return; }
      ui.sel = null; ui.grow = null;
      send(Object.assign({ t: 'play', moves: ui.draft.slice() }, ui.food != null ? { food: ui.food } : {}, ui.cycle.length ? { cycle: ui.cycle.slice() } : {})); return;
    }
    if (k === 'undo') { if (ui.draft.length) sfx('cardSlide', { pitch: 0.8 }); ui.draft.pop(); renderPlay(); return; }
    if (k === 'done') {
      const moves = ui.draft.slice();
      ui.draft = []; ui.sel = null;
      send({ t: 'play', moves }); return;
    }
    if (k === 'pass') { send({ t: 'pass' }); return; }
    if (k === 'leafbest') { send({ t: 'leaf', k: 0 }); return; }
    if (k === 'leafmore') { leafSheet(v); return; }
    if (k === 'cancel') { ui.feedSel = null; ui.target = null; ui.needCard = null; ui.sel = null; renderPlay(); return; }
    if (k === 'eat') { send({ t: 'eat', s: ui.feedSel }); return; }
    if (k === 'eatcliff') { send({ t: 'eat', s: ui.feedSel, src: 'cliff' }); return; }
    if (k === 'copro') { send({ t: 'copro', s: ui.feedSel }); return; }
    if (k === 'teeth') { needCards({ t: 'teeth', s: ui.feedSel }, 'card', 1, 'Sharp Teeth'); return; }
    if (k === 'intel') { ui.needCard = { t: 'intel', s: ui.feedSel }; renderPlay(); return; }
    // Flight: a new Avian (2 cards from the hand go to the discard pile)
    if (k === 'avian') { ui.sel = null; ui.grow = null; ui.needCard = { t: 'avian', n: 2, cards: [], label: 'new Avian' }; renderPlay(); return; }
    // the event step and Last Stand
    if (k === 'events') { eventSheet(v); return; }
    if (k === 'evdone') { send({ t: 'evdone' }); return; }
    if (k === 'nostand') { send({ t: 'react', card: null }); return; }
    if (k === 'stand') { const c = v.me && v.me.hand.find(id => T(id) === 'Last Stand'); send({ t: 'react', card: c != null ? c : null }); return; }
    if (k === 'attack') {
      const fo = table.online ? E.feedOptions(rebuildFor(v), ME) : E.feedOptions(table.game.state, ME);
      const o = fo.find(x => x.t === 'attack' && x.s === ui.feedSel && x.target === ui.target);
      if (!o) return;
      // cards to discard: one per trait Intelligence switches off, plus one for Mud Wallowing (Climate)
      if (o.ignore.length || o.mud) { ui.needCard = { t: 'attack', s: o.s, target: o.target, ignore: o.ignore, mud: o.mud || 0, cards: [] }; renderPlay(); return; }
      send({ t: 'attack', s: ui.feedSel, target: ui.target }); return;
    }
  }
  // the different results my leaf-trait orders give (the engine lists each result once, the best first)
  function leafSheet(v) {
    const opts = (v.leaf && v.leaf[ME]) || [];
    const mine = v.players[ME].species;
    const pos = id => { const i = mine.findIndex(x => x.id === id); return mine.length > 1 ? ' (' + (i + 1) + ')' : ''; };
    const res = o => o.res.map(r => { const sp = mine.find(x => x.id === r.id); return sp && (sp.pop !== r.pop || sp.food !== r.food || sp.fat !== r.fat) ? 'Species' + pos(r.id) + ': population ' + r.pop + ', food ' + r.food + (r.fat ? ', ' + r.fat + ' stored' : '') : ''; }).filter(Boolean).join('<br>');
    sheet('Order of your leaf traits', '<p class="muted small" style="margin-top:0">They act before the food cards. Each choice below gives a different result.</p><div class="choices">' +
      opts.map((o, k) => '<button class="btn' + (k ? '' : ' primary') + '" data-leaf="' + k + '" style="height:auto;padding:8px 12px;justify-content:flex-start"><span style="display:block;text-align:left"><b>' + esc(o.order.map(a => a.t + pos(a.s)).join(' → ')) + '</b>' + (k ? '' : ' · best') + '<br><span class="small">' + res(o) + '</span></span></button>').join('') + '</div>', e => {
      const b = e.target.closest('[data-leaf]');
      if (!b) return;
      closeSheet(); send({ t: 'leaf', k: +b.dataset.leaf });
    });
  }
  // Intelligence: collect the cards to discard (1 for food, one per switched-off trait for an attack)
  // collect n cards for action a (a[key] = the card, or the list of cards); 0 cards = send at once
  function needCards(a, key, n, label) {
    if (!n) { send(a); return; }
    ui.needCard = { t: 'x', a, key, n, cards: [], label };
    renderPlay();
  }
  // the event step: every event play I can make now, one button each
  function eventSheet(v) {
    const eo = E.eventOptions(optState(v), ME).filter(o => o.t !== 'evdone');
    const nm = id => { const l = findInView(v, id); return l ? (l.p === ME ? 'your' : esc(v.players[l.p].name) + '’s') + ' ' + l.sp.body + '/' + l.sp.pop : '?'; };
    const label = o => {
      if (o.t === 'mutate') return o.card != null ? 'Rapid Mutation becomes <b>' + esc(T(o.card)) + '</b>' : 'Rapid Mutation: discard it (no card fits)';
      if (o.t === 'mimic') return 'Mimicry on ' + nm(o.s) + ' copies <b>' + esc(T(o.from)) + '</b>';
      if (o.t === 'claws') return 'Claws on ' + nm(o.s) + ': discard a card for Climbing';
      const t = T(o.card);
      if (t === 'Seed Dispersal') return '<b>Seed Dispersal</b>: +1 plant food per Avian';
      if (t === 'Invasive Species') return '<b>Invasive Species</b> on ' + nm(o.s);
      if (o.target != null) return '<b>' + esc(t) + '</b>: ' + nm(o.s) + ' attacks ' + nm(o.target) + (o.ignore && o.ignore.length ? ' (ignores ' + esc(o.ignore.join(', ')) + ')' : '');
      return '<b>' + esc(t) + '</b>: ' + nm(o.s) + ' takes 2 plant food from the ' + (o.src === 'hole' ? 'watering hole' : o.src);
    };
    sheet(eo.some(o => o.t === 'mutate') ? 'Rapid Mutation' : 'Events', '<div class="choices">' + eo.map((o, i) => '<button class="btn" data-eo="' + i + '" style="height:auto;padding:8px 12px;justify-content:flex-start;text-align:left"><span>' + label(o) + '</span></button>').join('') + '</div>', e => {
      const b = e.target.closest('[data-eo]');
      if (!b) return;
      const o = eo[+b.dataset.eo];
      closeSheet();
      const hand = (v.me && v.me.hand) || [];
      if (o.t === 'mutate') { const rest = hand.filter(c => c !== o.card); needCards(Object.assign({}, o), 'discard', Math.min(2, rest.length), 'Rapid Mutation'); return; }
      if (o.t === 'claws') { needCards(Object.assign({}, o), 'card', 1, 'Claws'); return; }
      send(Object.assign({}, o));
    });
  }
  function pickDiscard(card) {
    const n = ui.needCard;
    if (n.t === 'avian') {
      // the two cards become an Avian board (planned, like any other play this turn)
      n.cards.push(card);
      if (n.cards.length >= 2) { sfx('place'); ui.draft.push({ t: 'avian', cards: n.cards.slice(), side: 'R' }); ui.needCard = null; }
      renderPlay(); return;
    }
    if (n.t === 'x') {
      if (n.a.t === 'mutate' && card === n.a.card) return; // the card it becomes can't also be discarded
      if (n.cards.indexOf(card) >= 0) n.cards = n.cards.filter(c => c !== card); else n.cards.push(card);
      if (n.cards.length >= n.n) { const a = Object.assign({}, n.a, { [n.key]: n.key === 'card' ? n.cards[0] : n.cards.slice() }); ui.needCard = null; send(a); return; }
      renderPlay(); return;
    }
    if (n.t === 'intel') { send({ t: 'intel', s: n.s, card }); return; }
    if (n.cards.indexOf(card) >= 0) n.cards = n.cards.filter(c => c !== card); else n.cards.push(card);
    if (n.cards.length >= n.ignore.length + (n.mud || 0)) { send({ t: 'attack', s: n.s, target: n.target, ignore: n.ignore, cards: n.cards.slice() }); return; }
    renderPlay();
  }
  function send(action) {
    try {
      ui.gen++; ui.tapLock = Date.now() + 450;
      table.act(action);
      resetSel();
    } catch (err) {
      sfx('error'); toast(err.message || 'That move isn’t allowed');
      if (action.t === 'play' && curView().fluid) { ui.sel = null; ui.grow = null; } else resetSel(); // fluid: the planned plays stay to fix
    }
    renderPlay(); // the bite (snap + shake on the prey) comes from fxStep, the same for every player's attacks
  }

  function showHint() {
    if (!isLocal()) return;
    if (store.game && !store.game.tut && !store.game.helped) { store.game.helped = true; save(); }
    const s = table.game.state;
    const a = B.decide(s, ME, 'hard');
    if (s.phase === 'food') { ui.sel = a.card; renderPlay(); toast('Hard computer would feed with ' + T(a.card) + ' (' + fmtFood(CARD[a.card].food) + ')'); return; }
    if (s.phase === 'play') {
      // fluid play: its food card first, then its card plays
      const food = s.fluid && a.food != null ? '<li class="me">Food card: ' + esc(T(a.food)) + ' (' + fmtFood(CARD[a.food].food) + ')</li>' : '';
      sheet('Hard computer’s plan', a.moves.length || food ? '<ul class="log">' + food + a.moves.map(m => '<li class="me">' + esc(describeMove(s, m)) + (m.s != null && m.t !== 'species' ? ' · on ' + spName(s, m.s < 0 ? -1 : m.s) : '') + '</li>').join('') + '</ul>' : '<p class="muted">Keep your cards this round.</p>');
      return;
    }
    toast('Hard computer: ' + describe(s, a).replace(/<[^>]+>/g, ''));
    if (a.s != null && s.phase === 'feed') { ui.feedSel = a.s; ui.target = a.target != null ? a.target : null; renderPlay(); }
  }

  function openMenu() {
    const online = table && table.online;
    sheet('Game', '<div class="choices">' +
      '<button class="btn" data-m="rules">How to play</button>' +
      (online ? '<button class="btn" data-m="leave">Leave the room</button>' : '<button class="btn" data-m="new">New game</button>') +
      (!online ? '<button class="btn" data-m="quit">Quit to setup</button>' : '') + '</div>', e => {
      const b = e.target.closest('[data-m]');
      if (!b) return;
      closeSheet();
      const loss = leaving() ? ' This game counts as a loss.' : '';
      if (b.dataset.m === 'rules') openRules();
      if (b.dataset.m === 'new') askLeave('g', 'Start a new game?' + loss, 'New game', () => startLocal());
      if (b.dataset.m === 'leave') askLeave('online', 'Leave the online room?', 'Leave', leaveOnline);
      if (b.dataset.m === 'quit') askLeave('g', 'End this game?' + loss, 'End', () => { dropGame(); renderPlay(); });
    });
  }
  function rulesSheet() {
    sheet('How to play', '<div class="small" style="display:flex;flex-direction:column;gap:8px">' + RULES_HTML + FLIGHT_HTML() + (CL ? '<p style="margin:0"><b>Evolution: Climate</b></p>' + climateRulesHtml() : '') + '</div>');
  }
  const RULES_HTML =
    '<p style="margin:0"><b>Goal:</b> most points at the end = food eaten + population of living species + traits on living species.</p>' +
    '<p style="margin:0"><b>1. Deal:</b> 3 cards, plus 1 per species you have.</p>' +
    '<p style="margin:0"><b>2. Food card:</b> during your play turn, put one card face down at the watering hole (the rulebook has everyone do this first, together).</p>' +
    '<p style="margin:0"><b>3. Play cards:</b> one player at a time, from the first player (Quick Play: all at once), in any order with your food card. A card becomes a face-down trait (up to 3 per species, 2 with two players, no doubles), a new species at either end, or +1 body size or +1 population (max 6). You may also discard a trait you have.</p>' +
    '<p style="margin:0"><b>4. Reveal:</b> traits flip up; Fertile, Fat Tissue and Long Neck act (you choose their order); then the food cards add (or remove) plant food.</p>' +
    '<p style="margin:0"><b>5. Feed:</b> in turn order, feed one species at a time: 1 plant food from the watering hole, or a Carnivore attacks a smaller species (even your own) for meat. If a hungry species of yours can eat, you must feed it; otherwise you may pass.</p>' +
    '<p style="margin:0"><b>6. End of round:</b> unfed population starves (a species at 0 goes extinct: draw 1 card per trait it had); eaten food goes in your bag. The game ends after the round in which the deck runs out. Ties: most traits, then most population.</p>';

  function cardSheet(id) {
    const c = CARD[id];
    sheet(c.trait, '<div style="display:flex;justify-content:center;padding:6px 0">' + bigTrait(c.trait, c.food, c) + '</div>' +
      (c.sun || c.snow ? '<p class="small" style="margin:6px 0">' + (c.sun ? c.sun + ' sun' + (c.sun > 1 ? 's' : '') + ': pushes the climate warmer' : c.snow + ' snowflake' + (c.snow > 1 ? 's' : '') + ': pushes the climate colder') + ' when it is a food card.</p>' : '') +
      traitStatsHtml(c.trait));
  }
  function speciesSheet(v, id) {
    const loc = findInView(v, id);
    if (!loc) return;
    const sp = loc.sp;
    const thr = O.threatMap(v).filter(x => x.tid === id);
    const by = thr.filter(x => x.ok);
    const not = thr.filter(x => !x.ok);
    const nm = p => (p === ME ? 'Your' : esc(v.players[p].name) + '’s');
    sheet((loc.p === ME ? 'Your' : v.players[loc.p].name + '’s') + ' species', '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">' + sp.traits.map(t => bigTrait(T(t))).join('') + '</div>' +
      '<p class="small"><b>Body ' + sp.body + ' · Population ' + sp.pop + ' · Food ' + sp.food + (sp.fat ? ' · Fat ' + sp.fat : '') + '</b></p>' +
      '<div class="label">Can be eaten by</div>' + (by.length ? '<ul class="log">' + by.map(x => '<li class="me">' + nm(x.cp) + ' ' + v.players[x.cp].species[x.ci].body + '/' + v.players[x.cp].species[x.ci].pop + ' Carnivore</li>').join('') + '</ul>' : '<p class="muted small" style="margin:2px 0">Nobody right now.</p>') +
      (not.length ? '<div class="label" style="margin-top:8px">Safe from</div><ul class="log">' + not.map(x => '<li>' + nm(x.cp) + ' ' + v.players[x.cp].species[x.ci].body + '/' + v.players[x.cp].species[x.ci].pop + ': ' + esc(x.why) + '</li>').join('') + '</ul>' : ''));
  }
  // ---- Evolution: Climate: the climate board under the watering hole (9 zones, the marker, the two
  // face-up events under their zones) and its sheet
  const sizesTxt = z => (z.length === 6 ? 'all sizes' : z.length === 1 ? 'size ' + z[0] : 'size ' + z[0] + '–' + z[z.length - 1]);
  // what a zone or event does this round, in a few words: "size 3–6 lose 2 · +3 food"
  function effTxt(e) {
    const loss = e.loss && e.sizes.length ? sizesTxt(e.sizes) + ' lose ' + e.loss + (e.type === 'heat' ? ' to heat' : ' to cold') : '';
    return [loss, (e.leaf > 0 ? '+' : e.leaf < 0 ? '−' : '') + Math.abs(e.leaf) + ' food'].filter(Boolean).join(' · ');
  }
  function evTxt(e) {
    if (e.kind === 'Volcanic Eruption') return 'Volcanic Eruption → ' + CL.ZONES[e.to].name;
    if (e.kind === 'Heat Wave' || e.kind === 'Cold Snap') return e.kind + ': ' + effTxt(e);
    return e.kind;
  }
  function climStrip(v) {
    const c = v.climate;
    if (!c || !CL) return '';
    const n = v.players.length;
    const up = d => (c.up[d] != null ? CL.EVENTS[c.up[d]] : null);
    const evs = [up('cold'), up('hot')].filter(Boolean);
    const cells = CL.ZONES.map((z, i) => '<i class="z z' + i + (i === c.zone ? ' on' : '') + '">' + (i === c.zone ? '<b class="mk"></b>' : '') +
      evs.filter(e => e.zone === i).map(e => '<s class="evm ' + e.deck + '" title="' + esc(e.kind) + '"></s>').join('') + '</i>').join('');
    const z = CL.zoneEffect(n, c.zone);
    // (phones show only the event's name: its zone is the little arrow under the track)
    const chip = e => '<span class="cev ' + e.deck + '" title="' + esc(CL.ZONES[e.zone].name + ': ' + evTxt(e)) + '"><span class="cz">' + esc(CL.ZONES[e.zone].name) + ': </span>' + esc(e.kind) + '</span>';
    const flags = [c.meteor ? 'Meteorite' : '', c.thaw ? 'Thaw' : '', c.volcano != null ? 'Volcano' : '', c.aside ? c.aside + ' held' : ''].filter(Boolean);
    return '<div class="clim" data-go-clim="1" role="button" aria-label="Climate: ' + esc(CL.ZONES[c.zone].name) + '"><div class="ztrack">' + cells + '</div>' +
      '<span class="zn"><b>' + esc(CL.ZONES[c.zone].name) + '</b> ' + esc(fmtFood(z.leaf) + ' food' + (z.loss ? ' · ' + sizesTxt(z.sizes) + ' −' + z.loss + ' pop' : '')) + (flags.length ? ' · ' + esc(flags.join(' · ')) : '') + '</span>' +
      '<span class="cevs">' + evs.map(chip).join('') + '</span></div>';
  }
  function climateSheet(v) {
    const c = v.climate;
    if (!c || !CL) return;
    const n = v.players.length;
    const rows = CL.ZONES.map((zz, i) => { const e = CL.zoneEffect(n, i);
      return '<tr' + (i === c.zone ? ' class="on"' : '') + '><td><i class="zsw z' + i + '"></i> ' + esc(zz.name) + (i === c.zone ? ' ◀' : '') + '</td><td>' + (e.loss ? esc(sizesTxt(e.sizes)) + ' −' + e.loss : '–') + '</td><td>' + fmtFood(e.leaf) + '</td></tr>'; }).join('');
    const ev = d => { const e = c.up[d] != null ? CL.EVENTS[c.up[d]] : null;
      return e ? '<li><b>' + esc(CL.ZONES[e.zone].name) + ': ' + esc(evTxt(e)) + '.</b> ' + esc(CL.EVENT_TEXT[e.kind]) + '</li>' : ''; };
    const now = [c.meteor ? 'A Meteorite struck: a positive plant total adds nothing for the rest of the game.' : '', c.thaw ? 'Glacial Thaw: 3 extra suns at the next reveal.' : '',
      c.volcano != null ? 'Volcanic Eruption: the marker jumps to ' + CL.ZONES[c.volcano].name + ' after feeding.' : '', c.aside ? 'Wildfire: ' + c.aside + ' plant food comes back before the next deal.' : ''].filter(Boolean);
    sheet('Climate', '<p class="small" style="margin-top:0">Food cards’ suns and snowflakes move the marker one zone toward whichever has more. Then the zone takes population (minus each species’ protection) and adds its plant food.</p>' +
      '<table class="tm zt"><tr><th>Zone</th><th>Population loss</th><th>Food (' + (n >= 4 ? '4–6' : '2–3') + ' players)</th></tr>' + rows + '</table>' +
      (c.events ? '<div class="label" style="margin-top:8px">Events face up</div><ul class="log">' + ev('cold') + ev('hot') + '</ul><p class="muted small" style="margin:2px 0">An event happens when the marker ends on its zone (one a round).</p>' : '<p class="muted small">Events are off in this game.</p>') +
      (now.length ? '<ul class="log">' + now.map(x => '<li class="me">' + esc(x) + '</li>').join('') + '</ul>' : '') +
      (c.reserve ? '<p class="muted small" style="margin:4px 0">' + c.reserve + ' cards set aside: they become the deck when it runs out.</p>' : ''));
  }
  function holeSheet(v) {
    const fc = O.holeForecast(v, myFoodNum(v, false));
    const need = O.plantDemand(draftView(v));
    const max = Math.max(...fc.list.map(x => x.p), 0.01);
    const bars = fc.list.filter(x => x.p > 0.002).map(x => '<div class="row small" style="gap:6px"><span class="num" style="width:26px;text-align:right">' + x.h + '</span><div class="grow" style="height:10px;background:var(--bg-soft);border-radius:5px;overflow:hidden"><i style="display:block;height:100%;width:' + (x.p / max * 100).toFixed(1) + '%;background:' + (x.h >= need ? 'var(--good)' : 'var(--bad)') + '"></i></div><span class="num" style="width:40px;text-align:right">' + pct(x.p) + '</span></div>').join('');
    const done = v.phase === 'feed' || v.over;
    sheet('Watering hole', done ? '<p>The food cards are revealed: ' + v.hole + ' plant food left. Plant need: ' + O.plantDemand(v) + '.</p>' :
      '<p class="small" style="margin-top:0">Now <b>' + v.hole + '</b>. The ' + fc.others + ' hidden food card' + (fc.others === 1 ? '' : 's') + ' average <b>' + fmtFood(+fc.meanCard.toFixed(2)) + '</b> each (cards you haven’t seen). ' +
      'Chance of enough for every plant eater (' + need + '): <b>' + pct(fc.pAtLeast(need)) + '</b> ' + qBtn('Assumes each player picked their food card at random from cards you have not seen. Real players often choose low cards when they own Carnivores and high cards when they eat plants.') + '</p>' +
      '<div style="display:flex;flex-direction:column;gap:3px">' + bars + '</div><p class="muted small">Green = enough plant food for everyone.</p>');
  }

  // ================================================================== LAB
  const vLab = $('#v-lab');
  function traitStatsHtml(t) {
    const L = window.EvoLab;
    if (t === 'Flight') return '<p class="small" style="margin:6px 0">12 Flight cards, kept beside the deck: one goes on each Avian board.</p>';
    if (VER === 'climate') {
      const cf = EvoCards.foodsOf(t, 'climate');
      return '<p class="small" style="margin:6px 0">' + cf.length + ' cards in the Climate deck. Food numbers: ' + cf.slice().sort((a, b) => a - b).map(fmtFood).join(', ') + '.</p>' + labStats(t);
    }
    // base traits: the base deck; expansion traits: their own set (Carnivore adds 6 in Flight)
    const base = FOOD[t] || [];
    const extra = EvoCards.ALL.filter(c => c.set && c.trait === t && c.food != null);
    const foods = base.length ? base : extra.map(c => c.food);
    let html = '<p class="small" style="margin:6px 0">' + foods.length + ' cards in the ' + (base.length ? 'base ' : '') + 'deck. Food numbers: ' + foods.slice().sort((a, b) => a - b).map(fmtFood).join(', ') + '.' +
      (base.length && extra.length ? ' Flight adds ' + extra.length + ': ' + extra.map(c => fmtFood(c.food)).join(', ') + '.' : '') +
      (extra.length && extra[0].est ? ' <span class="muted">(estimated food numbers)</span>' : '') +
      (extra.length && extra[0].event ? ' Event card: played from the hand, never as a trait.' : '') + '</p>';
    return html + labStats(t);
  }
  function labStats(t) {
    const L = window.EvoLab;
    if (!(L && L.traits[t])) return '';
    const x = L.traits[t];
    return '<p class="small" style="margin:4px 0">In ' + L.games + ' Hard-vs-Hard games, a species with ' + esc(t) + ' ate <b>' + x.food.toFixed(2) + '</b> food a round (all species: ' + L.base.food.toFixed(2) + ') and lived <b>' + x.life.toFixed(1) + '</b> rounds (all: ' + L.base.life.toFixed(1) + ').</p>';
  }
  vLab.addEventListener('click', e => {
    const t = e.target;
    const tab = t.closest('[data-lt]');
    if (tab) { ui.labTab = tab.dataset.lt; renderLab(); return; }
    const tr = t.closest('[data-trait]');
    if (tr) { const tt = tr.dataset.trait; sheet(tt, '<div style="display:flex;justify-content:center;padding:6px 0">' + bigTrait(tt) + '</div>' + traitStatsHtml(tt)); return; }
    const pair = t.closest('[data-pair]');
    if (pair) { pairSheet(pair.dataset.pair); return; }
    const cb = t.closest('[data-calc]');
    if (cb) { calcClick(cb.dataset.calc); return; }
  });
  function renderLab() {
    const tabs = [['traits', 'Traits'], ['pairs', 'Pairs'], ['attack', 'Can it eat?'], ['food', 'Food deck']];
    let body = '';
    if (ui.labTab === 'pairs') body = pairsHtml();
    else if (ui.labTab === 'attack') body = calcHtml();
    else if (ui.labTab === 'food') body = foodHtml();
    else body = traitsHtml();
    vLab.innerHTML = '<div class="lab"><div class="seg">' + tabs.map(([k, l]) => '<button aria-pressed="' + (ui.labTab === k) + '" data-lt="' + k + '">' + l + '</button>').join('') + '</div><div class="body">' + body + '</div></div>';
  }
  function traitsHtml() {
    const L = window.EvoLab;
    const rows = TRAITS.map(t => ({ t, x: L && L.traits[t] && L.traits[t].n >= L.minN ? L.traits[t] : null }));
    if (L) rows.sort((a, b) => (b.x ? b.x.food : 0) - (a.x ? a.x.food : 0));
    const lo = L ? Math.min(...rows.map(r => r.x ? r.x.food : 9)) : 0, hi = L ? Math.max(...rows.map(r => r.x ? r.x.food : 0)) : 1;
    return '<div class="panel"><div class="row"><span class="label grow">Food a round, by trait</span>' + qBtn('From simulated games between Hard computers: average food eaten per round by species that carry the trait. Traits that protect (like Hard Shell) score by keeping the species alive, so look at "lived" too.') + '</div>' +
      rows.map(r => '<div class="trow" data-trait="' + esc(r.t) + '"><span class="ic" style="' + famStyle(r.t) + ';background:var(--paper)">' + A.icon(r.t) + '</span><span class="nm">' + esc(r.t) + '</span>' +
        (r.x ? '<span class="bar"><i style="width:' + ((r.x.food - lo) / (hi - lo + 1e-9) * 100).toFixed(0) + '%;background:' + heat(r.x.food, lo, hi) + '"></i></span><span class="v">' + r.x.food.toFixed(2) + '</span><span class="v muted" style="width:48px">' + r.x.life.toFixed(1) + 'r</span>' : '<span class="grow muted small">' + (L ? 'too few examples' : FOOD[r.t].length + ' cards') + '</span>') + '</div>').join('') +
      (L ? '<p class="muted small" style="margin:6px 0 0">' + L.games + ' games · r = rounds a species lived</p>' : '') + '</div>';
  }
  function pairsHtml() {
    const L = window.EvoLab;
    if (!L || !L.pairs) return '<div class="panel muted">No data yet.</div>';
    const n = TRAITS.length;
    let lo = Infinity, hi = -Infinity;
    for (const k in L.pairs) { const d = L.pairs[k].lift; if (L.pairs[k].n >= L.minN) { lo = Math.min(lo, d); hi = Math.max(hi, d); } }
    const lim = Math.max(Math.abs(lo), Math.abs(hi), 0.1);
    let cells = '<div class="hdr"></div>' + TRAITS.map(t => '<div class="hdr" title="' + esc(t) + '">' + A.icon(t) + '</div>').join('');
    TRAITS.forEach((a, i) => {
      cells += '<div class="hdr" title="' + esc(a) + '">' + A.icon(a) + '</div>';
      TRAITS.forEach((b, j) => {
        if (i === j) { cells += '<div class="c" style="background:#222838"></div>'; return; }
        const k = i < j ? a + '|' + b : b + '|' + a;
        const x = L.pairs[k];
        if (!x || x.n < L.minN) { cells += '<div class="c" style="background:#1d2130"></div>'; return; }
        cells += '<div class="c" data-pair="' + esc(k) + '" style="background:' + heat(x.lift, -lim, lim) + '">' + (Math.abs(x.lift) >= 0.1 ? (x.lift > 0 ? '+' : '−') : '') + '</div>';
      });
    });
    const top = Object.keys(L.pairs).filter(k => L.pairs[k].n >= L.minN).sort((a, b) => L.pairs[b].lift - L.pairs[a].lift).slice(0, 6);
    return '<div class="panel"><div class="row"><span class="label grow">Trait pairs on one species</span>' + qBtn('Green = the two traits together ate more food per round than you would expect from each trait alone (simulated Hard-vs-Hard games). Grey = too few examples. Tap a square for numbers.') + '</div>' +
      '<div class="heat" style="grid-template-columns:repeat(' + (n + 1) + ',minmax(0,1fr));margin-top:8px">' + cells + '</div></div>' +
      '<div class="panel"><span class="label">Best pairs</span>' + top.map(k => '<div class="trow" data-pair="' + esc(k) + '"><span class="nm" style="width:auto;flex:1">' + esc(k.replace('|', ' + ')) + '</span><span class="v" style="color:' + heat(L.pairs[k].lift, -lim, lim) + '">' + (L.pairs[k].lift > 0 ? '+' : '') + L.pairs[k].lift.toFixed(2) + '</span></div>').join('') + '</div>';
  }
  function pairSheet(k) {
    const L = window.EvoLab; const x = L && L.pairs[k];
    if (!x) return;
    const [a, b] = k.split('|');
    sheet(a + ' + ' + b, '<div style="display:flex;gap:8px;justify-content:center">' + bigTrait(a) + bigTrait(b) + '</div>' +
      '<p class="small">Together: <b>' + x.food.toFixed(2) + '</b> food a round over ' + x.n + ' species. Expected from each alone: ' + (x.food - x.lift).toFixed(2) + '. Difference: <b>' + (x.lift > 0 ? '+' : '') + x.lift.toFixed(2) + '</b>.</p>');
  }
  // the real-table companion: settle "can it eat that?" arguments
  function calcState() {
    if (!ui.calc) ui.calc = { a: { body: 3, pop: 2, traits: ['Carnivore'] }, d: { body: 2, pop: 2, traits: [] }, left: [], right: [], rightBody: 1 };
    return ui.calc;
  }
  function calcHtml() {
    const c = calcState();
    const ATT = ['Carnivore', 'Ambush', 'Climbing', 'Pack Hunting', 'Intelligence'];
    const DEF = ['Hard Shell', 'Climbing', 'Burrowing', 'Defensive Herding', 'Horns', 'Symbiosis'];
    const side = (k, title, list) => '<div class="side"><span class="label">' + title + '</span>' +
      '<div class="stepper">Body <button data-calc="' + k + '.body.-">−</button><b>' + c[k].body + '</b><button data-calc="' + k + '.body.+">+</button></div>' +
      '<div class="stepper">Pop <button data-calc="' + k + '.pop.-">−</button><b>' + c[k].pop + '</b><button data-calc="' + k + '.pop.+">+</button></div>' +
      (k === 'd' ? '<div class="stepper">Food <button data-calc="d.food.-">−</button><b>' + (c.d.food || 0) + '</b><button data-calc="d.food.+">+</button></div>' : '') +
      '<div class="tpick">' + list.map(t => '<button aria-pressed="' + (c[k].traits.indexOf(t) >= 0) + '" data-calc="' + k + '.t.' + esc(t) + '">' + A.icon(t) + esc(t) + '</button>').join('') + '</div></div>';
    const r = calcResult(c);
    return '<div class="panel"><div class="row"><span class="label grow">At the real table</span>' + qBtn('Set up the attacker and the target to check whether the attack is allowed, with the reason. Uses the same rules as the game engine.') + '</div>' +
      '<div class="verdict ' + (r.ok ? 'yes' : 'no') + '" style="margin:6px 0">' + (r.ok ? 'Yes, it can attack' : 'No') + '</div><p class="small" style="margin:0 0 8px">' + esc(r.ok ? calcEats(c, r) : r.why) + '</p>' +
      '<div class="calc">' + side('a', 'Carnivore', ATT) + side('d', 'Target', DEF) + '</div>' +
      '<div class="row small" style="margin-top:8px;flex-wrap:wrap"><span class="muted">Target’s neighbours:</span>' +
      '<div class="tpick"><button aria-pressed="' + (c.left.indexOf('Warning Call') >= 0) + '" data-calc="n.left">' + A.icon('Warning Call') + 'Warning Call left</button>' +
      '<button aria-pressed="' + (c.right.indexOf('Warning Call') >= 0) + '" data-calc="n.right">' + A.icon('Warning Call') + 'Warning Call right</button></div>' +
      '<div class="stepper">Right size <button data-calc="rb.-">−</button><b>' + c.rightBody + '</b><button data-calc="rb.+">+</button></div></div></div>';
  }
  function calcClick(k) {
    const c = calcState();
    const parts = k.split('.');
    if (parts[0] === 'n') { const arr = c[parts[1]]; const i = arr.indexOf('Warning Call'); if (i >= 0) arr.splice(i, 1); else arr.push('Warning Call'); }
    else if (parts[0] === 'rb') c.rightBody = Math.max(1, Math.min(6, c.rightBody + (parts[1] === '+' ? 1 : -1)));
    else if (parts[1] === 't') { const list = c[parts[0]].traits; const t = parts.slice(2).join('.'); const i = list.indexOf(t); if (i >= 0) list.splice(i, 1); else if (t !== 'Carnivore') list.push(t); }
    else { const o = c[parts[0]]; const f = parts[1]; const lo = f === 'food' ? 0 : 1; o[f] = Math.max(lo, Math.min(f === 'food' ? o.pop : 6, (o[f] || 0) + (parts[2] === '+' ? 1 : -1))); if (o.food > o.pop) o.food = o.pop; }
    renderLab();
  }
  function calcEats(c, r) {
    const horns = c.d.traits.indexOf('Horns') >= 0 && !(r.intel && r.intel.indexOf('Horns') >= 0);
    const hunger = Math.max(0, c.a.pop - (horns ? 1 : 0));
    const meat = Math.min(c.d.body, hunger);
    return (r.intel ? 'With Intelligence: discard ' + r.intel.length + ' card' + (r.intel.length > 1 ? 's' : '') + ' to switch off ' + r.intel.join(' + ') + '. ' : '') +
      (meat ? 'It eats ' + meat + ' meat' + (meat < c.d.body ? ' (as much as it is hungry for)' : '') : 'It dies to Horns before it eats') + (horns ? ', and loses 1 population to Horns.' : '.');
  }
  // build a tiny engine state from the calculator and ask the engine
  function calcResult(c) {
    const idOf = t => EvoCards.ALL.findIndex(x => x.trait === t);
    const mk = (o, food) => ({ id: 0, body: o.body, pop: o.pop, food: Math.min(food || 0, o.pop), fat: 0, traits: o.traits.map(idOf), hidden: [] });
    const A1 = mk(c.a); A1.id = 1;
    const D = mk(c.d, c.d.food); D.id = 2;
    const row = [];
    if (c.left.length) row.push({ id: 3, body: 1, pop: 1, food: 0, fat: 0, traits: [idOf('Warning Call')], hidden: [] });
    row.push(D);
    row.push({ id: 4, body: c.rightBody, pop: 1, food: 0, fat: 0, traits: c.right.length ? [idOf('Warning Call')] : [], hidden: [] });
    const s = { players: [{ species: [A1] }, { species: row }] };
    const ti = row.indexOf(D);
    const why = E.attackBlock(s, 0, 0, 1, ti);
    if (why && c.a.traits.indexOf('Intelligence') >= 0) {
      const need = E.intelNeeded(s, 0, 0, 1, ti, 7);
      if (need && need.length) return { ok: true, why: '', intel: need };
    }
    return { ok: !why, why };
  }
  function foodHtml() {
    const all = BASE_DECK.map(c => c.food);
    const vals = [...new Set(all)].sort((a, b) => a - b);
    const cnt = vals.map(x => all.filter(y => y === x).length);
    const mx = Math.max(...cnt);
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    const L = window.EvoLab;
    const W = 320, H = 120, bw = W / vals.length;
    const svg = '<svg viewBox="0 0 ' + W + ' ' + (H + 18) + '">' + vals.map((x, i) => '<rect x="' + (i * bw + 2).toFixed(1) + '" y="' + (H - cnt[i] / mx * H).toFixed(1) + '" width="' + (bw - 4).toFixed(1) + '" height="' + (cnt[i] / mx * H).toFixed(1) + '" rx="2" fill="' + (x < 0 ? '#d0574a' : '#5fae5a') + '"/>' +
      '<text x="' + (i * bw + bw / 2).toFixed(1) + '" y="' + (H + 13) + '" fill="#969db4" font-size="10" text-anchor="middle">' + fmtFood(x) + '</text>' +
      '<text x="' + (i * bw + bw / 2).toFixed(1) + '" y="' + (H - cnt[i] / mx * H - 3).toFixed(1) + '" fill="#e8eaf0" font-size="9" text-anchor="middle">' + cnt[i] + '</text>').join('') + '</svg>';
    const byN = [2, 3, 4, 5, 6].map(n => { const d = O.sumDist(all, n); const m = d.reduce((a, x) => a + x.sum * x.p, 0); const p0 = d.reduce((a, x) => a + (x.sum <= 0 ? x.p : 0), 0); return { n, m, p0 }; });
    return '<div class="panel"><div class="row"><span class="label grow">Food numbers in the deck</span>' + qBtn('Every card has a food number. The cards placed at the watering hole each round add up to the plant food for that round.') + '</div>' +
      '<div class="chart" style="margin-top:8px">' + svg + '</div><p class="small" style="margin:6px 0 0">' + BASE_DECK.length + ' cards · average <b>' + fmtFood(+mean.toFixed(2)) + '</b> per card</p></div>' +
      '<div class="panel"><div class="row"><span class="label grow">Plant food per round</span>' + qBtn('If every player picked a random card as food. Exact math over the whole deck.') + '</div>' +
      '<table class="turns"><tr><th>Players</th><th>Average food</th><th>No food at all</th>' + (L && L.holeByN ? '<th>Hard computers</th>' : '') + '</tr>' + byN.map(x => '<tr><td>' + x.n + '</td><td class="n">' + x.m.toFixed(1) + '</td><td class="n">' + pct(x.p0) + '</td>' + (L && L.holeByN && L.holeByN[x.n] != null ? '<td class="n">' + L.holeByN[x.n].toFixed(1) + '</td>' : (L && L.holeByN ? '<td></td>' : '')) + '</tr>').join('') + '</table></div>';
  }

  // ================================================================== STUDY
  const vStudy = $('#v-study');
  vStudy.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g && g.dataset.go === 'play') showTab('play', true); });
  function renderStudy() {
    const live = isLocal() && store.game && store.game.state;
    const src = store.last && (!live || store.game.saved) ? store.last : live ? { view: E.view(store.game.state, ME), notes: store.game.notes } : null;
    if (!src) { vStudy.innerHTML = '<div class="setup"><div class="panel"><b>Nothing to study yet</b><p class="muted small" style="margin:0">Play a game; each round’s numbers and your choices next to the Hard computer’s show up here.</p><button class="btn primary" data-go="play">Play</button></div></div>'; return; }
    const v = src.view, notes = src.notes || [];
    const me = ME < v.players.length ? ME : 0;
    const feedN = notes.filter(n => n.k === 'feed');
    const lost = feedN.reduce((a, n) => a + n.lost, 0);
    const agree = feedN.filter(n => n.lost < 0.01).length;
    const foodAgree = notes.filter(n => n.k === 'food' && n.same).length, foodN = notes.filter(n => n.k === 'food').length;
    const sc = v.over && v.result ? v.result.scores[me] : null;
    const head = '<div class="panel s-head"><div class="sum"><span class="big">' + (v.over ? (v.result.winners.indexOf(me) >= 0 ? 'Won' : 'Lost') : 'Round ' + v.round) + '</span>' +
      (sc ? '<span>' + sc.total + ' points (' + sc.food + ' food · ' + sc.pop + ' pop · ' + sc.traits + ' traits)</span>' : '') + '</div>' +
      (feedN.length ? '<p class="small" style="margin:6px 0 0">Feeding: you matched the Hard computer <b>' + agree + ' of ' + feedN.length + '</b> times; points lost <b style="color:' + heat(-lost, -6, 0) + '">' + lost.toFixed(1) + '</b> ' + qBtn('Points lost = how much better the Hard computer’s choice looked than yours, judged one step ahead (food now, population safe, rivals’ food). Small numbers are noise.') + '</p>' : '') +
      (foodN ? '<p class="small" style="margin:4px 0 0">Food cards: same pick as Hard <b>' + foodAgree + ' of ' + foodN + '</b>.</p>' : '') + '</div>';
    const chart = '<div class="panel s-chart"><span class="label">Score race</span><div class="chart">' + raceSvg(v) + '</div></div>';
    const rounds = (v.hist || []).filter(h => h.scores);
    const list = '<div class="s-list scroll"><table class="turns"><tr><th>R</th><th>Food in</th><th>You ate</th><th>Lost</th><th>Your choices</th></tr>' +
      rounds.map(h => {
        const ns = notes.filter(n => n.r === h.round);
        return '<tr><td class="n">' + h.round + '</td><td class="n">' + (h.added == null ? '' : fmtFood(h.added)) + '</td><td class="n">' + (h.eaten ? h.eaten[me] : '') + '</td><td class="n">' + (h.popLost ? h.popLost[me] : '') + '</td><td>' +
          ns.map(n => n.k === 'feed' ? (n.lost < 0.01 ? '<span class="ok">✓</span> ' + n.mine : '<span class="no">−' + n.lost.toFixed(1) + '</span> ' + n.mine + '<br><span class="muted">Hard: ' + n.best + '</span>') :
            n.k === 'food' ? (n.same ? '<span class="ok">✓</span> ' : '') + esc(n.mine) + (n.same ? '' : '<br><span class="muted">Hard: ' + esc(n.best) + '</span>') : esc(n.mine)).join('<br>') + '</td></tr>';
      }).join('') + '</table></div>';
    vStudy.innerHTML = '<div class="study">' + head + chart + list + '</div>';
  }
  function raceSvg(v) {
    const rounds = (v.hist || []).filter(h => h.scores);
    if (rounds.length < 1) return '<p class="muted small">After the first round.</p>';
    const W = 340, H = 150, n = v.players.length;
    const mx = Math.max(5, ...rounds.map(h => Math.max(...h.scores)));
    const x = i => 24 + (rounds.length === 1 ? 0 : i * (W - 34) / (rounds.length - 1));
    const y = val => H - 8 - val / mx * (H - 20);
    let out = '<svg viewBox="0 0 ' + W + ' ' + H + '"><line x1="24" y1="' + (H - 8) + '" x2="' + W + '" y2="' + (H - 8) + '" stroke="#2a3042"/>';
    out += '<text x="2" y="' + (y(mx) + 4) + '" fill="#969db4" font-size="10">' + mx + '</text>';
    for (let p = 0; p < n; p++) {
      const pts = rounds.map((h, i) => x(i).toFixed(1) + ',' + y(h.scores[p]).toFixed(1)).join(' ');
      out += '<polyline points="' + pts + '" fill="none" stroke="' + COLORS[p % 6] + '" stroke-width="' + (p === ME ? 3 : 1.6) + '" stroke-linejoin="round"/>';
    }
    return out + '</svg><div class="row small" style="flex-wrap:wrap;gap:4px 10px">' + v.players.map((pl, p) => '<span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + COLORS[p % 6] + '"></span> ' + esc(p === ME ? 'You' : pl.name) + '</span>').join('') + '</div>';
  }

  // ================================================================== SETTINGS
  const vSet = $('#v-settings');
  function renderSettings() {
    const st = store.settings;
    const sw = (k, title, sub) => '<label class="setrow"><span class="grow"><b>' + title + '</b><span>' + sub + '</span></span><span class="switch"><input type="checkbox" data-sw="' + k + '"' + (st[k] ? ' checked' : '') + '><span></span></span></label>';
    vSet.innerHTML = '<div class="set scroll"><div class="panel">' +
      sw('odds', 'Food odds', 'Watering-hole forecast on the table') +
      sw('threat', 'Threat marks', 'Red count = carnivores that can eat it') +
      sw('hints', 'Hint button', 'Shows what the Hard computer would do') +
      sw('quick', 'Quick Play', 'Everyone plays cards at once (always on with 6)') +
      '<div class="setrow"><span class="grow"><b>Computer speed</b><span>Feeding turns on this device</span></span></div>' +
      '<div class="seg" data-speed>' + ['slow', 'normal', 'fast'].map(k => '<button aria-pressed="' + (st.speed === k) + '" data-v="' + k + '">' + cap(k) + '</button>').join('') + '</div>' +
      '<div class="setrow"><span class="grow"><b>Name</b><span>Shown to friends online</span></span><input class="txt" id="set-name" maxlength="20" style="width:140px" value="' + esc(st.name) + '" placeholder="You"></div></div>' +
      '<div class="panel" id="set-fx"><span class="label">Sound &amp; effects</span></div>' +
      (COACH && TU ? '<div class="panel"><div class="row"><span class="label grow">How to play</span></div><div class="row" style="margin-top:8px"><button class="btn grow" data-s="rules">Rules</button><button class="btn grow" data-s="tut">Replay tutorial</button></div>' +
        (PF() ? '<button class="btn pf-open" data-s="stats" style="width:100%;margin-top:8px">' + window.Profile.avatarSVG(window.Profile.avatar, 22) + 'My stats</button>' : '') :
        '<div class="panel"><div class="row"><span class="label grow">Rules</span></div><div class="small" style="display:flex;flex-direction:column;gap:6px;margin-top:6px">' + RULES_HTML + '</div>') +
      '<p class="muted small" style="margin:8px 0 0">Base game, 2nd printing (2015): 129 cards, 17 traits, 2–6 players. Our own words and drawings.</p></div>' +
      '<div class="panel"><div class="row"><span class="label grow">How strong are the computers?</span></div><p class="small" style="margin:6px 0 0">' + esc(strengthNote()) + '</p></div>' +
      '<p class="ver">Evolution Lab ' + VERSION + ' · <a href="../">All games</a></p></div>';
    if (FXL) FXL.renderSettings($('#set-fx'));
  }
  vSet.addEventListener('change', e => {
    const k = e.target.dataset.sw;
    if (k) { store.settings[k] = e.target.checked; save(); }
    if (e.target.id === 'set-name') { store.settings.name = cut(e.target.value.trim(), 20); save(); }
  });
  vSet.addEventListener('click', e => {
    const b = e.target.closest('[data-speed] button');
    if (b) { store.settings.speed = b.dataset.v; save(); renderSettings(); }
    const x = e.target.closest('[data-s]');
    if (x) { const k = x.dataset.s; if (k === 'rules') openRules(); else if (k === 'stats') openStats(); else if (k === 'tut') { const go = () => startTutorial(); if (leaving() || chalOpen('g')) askLeave('g', 'Start the guided game? The game on the table counts as a loss.', 'Start', go); else go(); } }
  });

  // ------------------------------------------------------------------ boot
  if (EP) EP.init(startDaily);
  if (window.Profile) window.Profile.onChange(what => { if ((what === 'me' || what === 'result' || what === 'reset' || what === 'import') && ui.tab !== 'play') render(); else if (what !== 'open' && what !== 'close' && !table && ui.tab === 'play') renderPlay(); });
  if (COACH && TU) {
    tour = COACH.tour({
      id: TUT_ID,
      steps: TU.steps({
        me: 0,
        v: () => (isLocal() && store.game && store.game.tut ? curView() : null),
        myTurn: () => { const x = isLocal() && store.game && store.game.tut ? curView() : null; return !!x && x.toAct.indexOf(ME) >= 0; },
        draft: () => ui.draft, sel: () => ui.sel, mode: () => ui.mode,
      }),
      pauseIf: () => ui.tab !== 'play' || ui.cards || !isLocal() || !(store.game && store.game.tut) || overlayOpen() || !!(window.Profile && window.Profile.isOpen()),
    });
  }
  // a new version reloads by itself only at a quiet moment (home-screen app, shared _pwa kit)
  if (window.PWA) window.PWA.safeToReload = () => {
    if (store.online || ui.online || (table && table.online)) return false;
    if (overlayOpen() || (COACH && COACH.rulesOpen()) || (window.Profile && window.Profile.isOpen())) return false;
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return false;
    if (ui.cards) return true;
    if (tour && store.game && store.game.tut && tour.current() >= 0) return false;
    return !table || !!(store.game && store.game.state.over) || ui.tab !== 'play';
  };
  const startTab = (location.hash || '').slice(1);
  // opening the site shows the versions, with Continue for the game you left; #play and an online room go straight in
  const maps = startTab !== 'play' && !store.online;
  try { history.replaceState(maps ? { tab: 'play', cards: 1 } : { tab: 'play' }, '', urlOf('play', maps)); } catch (e) { /* file:// */ }
  if (['lab', 'study', 'settings'].includes(startTab)) showTab(startTab, true); else showTab('play', false, maps);
  if (store.online) {
    ui.online = true;
    // the room is gone: what the site opens with otherwise
    const gone = () => {
      store.online = false; ui.online = false; save();
      if (startTab !== 'play' && ui.tab === 'play') { showTab('play', false, true); try { history.replaceState({ tab: 'play', cards: 1 }, '', urlOf('play', true)); } catch (e) { /* file:// */ } } else renderPlay();
    };
    loadOnline().then(room => room.resume()).then(ok => { if (ok) { save(); renderPlay(); } else gone(); }).catch(gone);
  }
  if (tour && store.game && store.game.tut && !store.game.state.over) tour.resume(); // carry on after a reload
  else offerTutorial();
  window.__evo = { store, E, B, get table() { return table; }, get tour() { return tour; }, undo: undoMove, canUndo, startTutorial, startDaily, openRules, openStats, showTab,
    // tests: draw the online lobby from a made-up room (the real one needs the server)
    lobby(snap) { net.snap = snap; ui.online = true; renderPlay(); } };
})();
