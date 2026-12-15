/* Minelike - boot, profile, save/continue, title screen, debug hooks for automated tests. */
(function (ML) {
  'use strict';
  const E = ML.engine, FX = ML.fx, SFX = ML.sfx, UI = ML.ui, C = ML.CONST;
  const $ = UI.$, $$ = UI.$$;
  const PKEY = 'minelike.profile.v1', RKEY = 'minelike.run.v1';
  const DEFAULTS = {
    settings: { volume: 0.7, vibrate: true, shake: true, speed: 1, twoTap: false, calm: false },
    runs: 0, wins: 0, bestAnte: 0, bestScore: 0, tips: {},
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function merge(base, over) {
    for (const k in over) {
      if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object') merge(base[k], over[k]);
      else base[k] = over[k];
    }
    return base;
  }
  function loadProfile() {
    try { return merge(clone(DEFAULTS), JSON.parse(localStorage.getItem(PKEY)) || {}); } catch (e) { return clone(DEFAULTS); }
  }
  UI.saveProfile = function () { try { localStorage.setItem(PKEY, JSON.stringify(UI.P)); } catch (e) { /* storage blocked */ } };
  UI.save = function () {
    const S = UI.S; if (!S) return;
    try {
      if (S.phase === 'over') localStorage.removeItem(RKEY);
      else {
        // the Ticking boss's clock is kept as "time left" so it doesn't run while the game is closed
        const F = S.field, left = E.timeLeft(S, Date.now());
        if (left != null) F.pausedLeft = left;
        localStorage.setItem(RKEY, JSON.stringify(S));
      }
    } catch (e) { /* ignore */ }
  };
  function loadRun() {
    try {
      const s = JSON.parse(localStorage.getItem(RKEY));
      if (s && s.v === 1 && s.phase !== 'over' && s.field) return E.upgradeSave(s);
    } catch (e) { /* ignore */ }
    return null;
  }

  UI.applySettings = function () {
    const s = UI.P.settings;
    SFX.setVolume(s.volume);
    FX.shakeAmt = s.shake ? 1 : 0; FX.speed = s.speed || 1; FX.vibrate = s.vibrate !== false;
    FX.calm = !!s.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.toggle('calm', !!s.calm);
  };

  function absorb() {
    const S = UI.S, P = UI.P;
    P.bestAnte = Math.max(P.bestAnte, S.ante);
    P.bestScore = Math.max(P.bestScore, S.stats.best);
  }
  UI.onRunEnd = function (kind) {
    const S = UI.S, P = UI.P;
    absorb();
    if (kind === 'won' && !S.wonCounted) { S.wonCounted = true; P.wins++; }
    UI.saveProfile();
    if (kind === 'lost') { try { localStorage.removeItem(RKEY); } catch (e) { /* ignore */ } } else UI.save();
  };

  // ---------------------------------------------------------------- screens
  function show(name) { $$('.screen').forEach(s => s.classList.toggle('on', s.id === 'scr-' + name)); }
  UI.toTitle = function () { UI.closeModal(true); UI.stopTimer(); show('title'); renderTitle(); };
  UI.startRun = function (opts) {
    UI.closeModal(true);
    UI.S = E.newRun(opts || {});
    UI.P.runs++; UI.saveProfile();
    UI.mode = 'dig'; UI.armedTool = -1;
    show('game');
    UI.forceRebuild(); UI.clearResult();
    UI.renderAll();
    UI.save();
    if (UI.P.runs <= 1) setTimeout(() => UI.openHelp(), 350);
  };
  UI.abandon = function () { try { localStorage.removeItem(RKEY); } catch (e) { /* ignore */ } UI.S = null; UI.toTitle(); };
  UI.resetProgress = function () {
    try { localStorage.removeItem(PKEY); localStorage.removeItem(RKEY); } catch (e) { /* ignore */ }
    UI.P = clone(DEFAULTS); UI.saveProfile(); UI.applySettings();
    UI.S = null; UI.toTitle();
  };
  function continueRun() {
    const s = loadRun(); if (!s) { renderTitle(); return; }
    UI.S = s;
    const F = s.field;
    if (F.pausedLeft != null && F.gen) { const r = E.rules(s); F.firstAt = Date.now() - (r.timer * 1000 - F.pausedLeft); }
    UI.mode = 'dig'; UI.armedTool = -1;
    show('game');
    UI.forceRebuild(); UI.clearResult();
    UI.renderAll();
    if (s.phase === 'field') UI.startTimer();
    if (s.phase === 'won') { if (E.isFinalWin(s)) UI.showVictory(); else UI.showCashout(); }
    else if (s.phase === 'shop') UI.openShop();
  }

  // The logo digs itself open: 8 tiles spelling MINE / LIKE in minesweeper number colours.
  const LOGO = [['M', 1], ['I', 2], ['N', 3], ['E', 4], ['L', 5], ['I', 6], ['K', 1], ['E', 3]];
  function renderTitle() {
    const logo = $('#logo');
    logo.innerHTML = LOGO.map(([ch, n], k) => `<span class="lt${(Math.floor(k / 4) + k) % 2 ? ' b' : ''}" style="--c:${ML.NUM_COLORS[n]}">${ch}</span>`).join('');
    const cells = $$('.lt', logo);
    const order = [0, 1, 4, 2, 5, 3, 6, 7];
    order.forEach((k, s) => setTimeout(() => { cells[k].classList.add('open'); if (SFX.on) SFX.tile(s); }, FX.calm ? 0 : 250 + s * 90));
    const saved = loadRun();
    const cb = $('#btn-continue');
    cb.hidden = !saved;
    if (saved) cb.textContent = 'Continue run · Ante ' + saved.ante;
    const P = UI.P;
    $('#title-stats').innerHTML = P.runs ? `<span><b>${P.runs}</b>runs</span><span><b>${P.wins}</b>wins</span><span><b>${P.bestAnte}</b>best ante</span><span><b>${ML.fmt(P.bestScore)}</b>best score</span>` : '';
  }

  // ---------------------------------------------------------------- debug helpers (automated tests)
  ML.debug = {
    get state() { return UI.S; },
    async step() {
      const S = UI.S;
      if (!S || UI.busy) return false;
      const mb = document.querySelector('.modal-back');
      if (mb) {
        if (S.phase === 'shop') {
          const buy = mb.querySelector('[data-buy^="joker"]:not([disabled])');
          if (buy && S.jokers.length < C.maxJokers) { const k = +buy.dataset.buy.split(':')[1]; if (S.money >= S.shop.jokers[k].cost) { buy.click(); await FX.wait(30); return true; } }
        }
        const b = ['collect', 'next', 'more', 'new'].map(a => mb.querySelector(`[data-act="${a}"]`)).find(Boolean) || mb.querySelector('.modal-actions .btn.go');
        if (b) { b.click(); await FX.wait(250); return true; }
        return false;
      }
      if (S.phase !== 'intro' && S.phase !== 'field') return false;
      const a = E.botAction(S);
      if (!a) return false;
      if (a.a === 'flags') { for (const i of a.cells) { UI.mode = 'flag'; await UI._tap(i); } UI.mode = 'dig'; UI.renderDock(); return true; }
      if (a.a === 'dig') { UI.mode = 'dig'; await UI._tap(a.i); return true; }
      if (a.a === 'chord') { await UI._tap(a.i); await UI._tap(a.i); return true; }
      if (a.a === 'tool') { await UI.useTool(a.k); if (UI.armedTool >= 0) await UI._tap(a.i); return true; }
      if (a.a === 'detonate') { await UI.detonate(); return true; }
      return false;
    },
    async auto(n) { for (let k = 0; k < (n || 50); k++) { if (!(await ML.debug.step())) return k; await FX.wait(20); } return n; },
    give(id) { const S = UI.S; if (!ML.JOKERS[id] || S.jokers.length >= C.maxJokers) return false; S.jokers.push({ uid: S.nextUid++, id, cost: ML.JOKERS[id].cost, data: JSON.parse(JSON.stringify(ML.JOKERS[id].data || {})) }); UI.renderDock(); return true; },
    money(n) { UI.S.money = n; UI.renderHud(); },
    mines(type, n) { const S = UI.S; for (let k = 0; k < n; k++) S.bag.push({ uid: S.nextUid++, type: type || 'plain' }); UI.renderDock(); },
  };

  // ---------------------------------------------------------------- no zooming
  // iPhones can still zoom in on a quick double tap (tapping a number twice to chord is one) and stay zoomed
  // until you pinch out. The board runs on pointer events, so its touches never need the browser's default.
  function guardZoom() {
    let lastEnd = 0, lastX = -99, lastY = -99;
    document.addEventListener('touchend', (e) => {
      const t = e.changedTouches && e.changedTouches[0];
      const x = t ? t.clientX : 0, y = t ? t.clientY : 0, now = Date.now();
      const quick = now - lastEnd < 350 && Math.hypot(x - lastX, y - lastY) < 40;
      lastEnd = now; lastX = x; lastY = y;
      if (!e.cancelable || !e.target.closest) return;
      if (e.target.closest('#board-area')) { e.preventDefault(); return; }
      if (quick && !e.target.closest('button, input, select, textarea, a, label')) e.preventDefault();
    }, { passive: false });
    const inGame = () => $('#scr-game').classList.contains('on');
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => { if (inGame()) e.preventDefault(); }, { passive: false });
    document.addEventListener('dblclick', (e) => { if (e.target.closest && e.target.closest('#board-area')) e.preventDefault(); });
    // If the page still ends up zoomed in, re-applying the viewport limits snaps it back.
    const vv = window.visualViewport, meta = document.querySelector('meta[name="viewport"]');
    if (!vv || !meta) return;
    const base = meta.getAttribute('content');
    let busy = false;
    vv.addEventListener('resize', () => {
      if (busy || vv.scale <= 1.02) return;
      busy = true;
      meta.setAttribute('content', base.replace('maximum-scale=1', 'maximum-scale=1.0001'));
      setTimeout(() => { meta.setAttribute('content', base); busy = false; }, 400);
    });
  }

  // ---------------------------------------------------------------- boot
  function boot() {
    UI.P = loadProfile();
    FX.init();
    UI.initInput();
    guardZoom();
    UI.applySettings();
    $('#btn-new').addEventListener('click', () => { SFX.unlock(); SFX.ui(); UI.startRun({}); });
    $('#btn-continue').addEventListener('click', () => { SFX.unlock(); SFX.ui(); continueRun(); });
    $('#btn-howto').addEventListener('click', () => { SFX.unlock(); UI.openHelp(); });
    $('#btn-settings-t').addEventListener('click', () => { SFX.unlock(); UI.openSettings(); });
    addEventListener('pointerdown', () => SFX.unlock(), { once: true });
    addEventListener('keydown', () => SFX.unlock(), { once: true });
    // iPhones only let sound start from a finished tap, so keep trying on every tap until it's running.
    addEventListener('touchend', () => SFX.unlock(), { passive: true });
    addEventListener('click', () => SFX.unlock());
    document.addEventListener('visibilitychange', () => {
      const S = UI.S;
      if (!S) return;
      if (document.hidden) UI.save();
      else if (S.phase === 'field' && S.field.pausedLeft != null && E.rules(S).timer) {
        const r = E.rules(S); S.field.firstAt = Date.now() - (r.timer * 1000 - S.field.pausedLeft);
      }
    });
    addEventListener('pagehide', () => UI.save());
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => UI.fitBoard());
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* offline cache is optional */ }));
    }
    UI.toTitle();
  }
  boot();
})(window.ML = window.ML || {});
