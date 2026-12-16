/* Minelike - shared dialogs, field flow, inventory and pause menu. */
(function (ML) {
  'use strict';
  const E = ML.engine, FX = ML.fx, SFX = ML.sfx, C = ML.CONST, UI = ML.ui;
  const $ = UI.$;
  const RC = ['', 'common', 'uncommon', 'rare'];

  // ---------------------------------------------------------------- modal plumbing
  UI.modal = function (html, opts) {
    opts = opts || {};
    UI.closeModal(true);
    $('#toasts').replaceChildren();
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal ${opts.cls || ''}" role="dialog" aria-modal="true">${html}</div>`;
    $('#modal-root').appendChild(back);
    const m = back.firstChild;
    $('.screen.on').inert = true;
    m.addEventListener('keydown', e => {
      if (e.key === 'Escape' && opts.dismiss !== false) {
        e.preventDefault();
        UI.closeModal();
      }
    });
    if (opts.dismiss !== false) back.addEventListener('click', (e) => { if (e.target === back) UI.closeModal(); });
    m.addEventListener('click', (e) => { if (e.target.closest('[data-act="close"]')) UI.closeModal(); });
    UI.onModalClose = opts.onClose || null;
    const first = m.querySelector('button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
    return m;
  };
  UI.closeModal = function (instant) {
    UI.$$('.screen[inert]').forEach(s => { s.inert = false; });
    const backs = document.querySelectorAll('.modal-back');
    backs.forEach(b => {
      if (instant) { b.remove(); return; }
      b.inert = true;
      b.firstChild.classList.add('closing');
      b.style.transition = 'opacity .18s'; b.style.opacity = '0';
      setTimeout(() => b.remove(), 170);
    });
    const cb = UI.onModalClose; UI.onModalClose = null;
    if (cb && !instant) cb();
  };
  const twoStep = (btn, label, fn) => {
    let armed = false, t = 0;
    btn.addEventListener('click', () => {
      if (!armed) { armed = true; const old = btn.textContent; btn.textContent = label; t = setTimeout(() => { armed = false; btn.textContent = old; }, 3000); return; }
      clearTimeout(t); fn();
    });
  };

  // ---------------------------------------------------------------- end of a field
  UI.onFieldDone = function () {
    const S = UI.S;
    if (S.phase === 'won') {
      if (E.isFinalWin(S)) { UI.onRunEnd('won'); UI.showVictory(); }
      else UI.showCashout();
    } else if (S.phase === 'over') { UI.onRunEnd('lost'); UI.showRunOver(); }
  };

  UI.showCashout = function () {
    const S = UI.S, c = E.cashout(S), r = S.result;
    UI.warmShop();
    const html = `<h2>Field cleared</h2><p class="sub">You scored ${ML.fmt(r.score)}. You needed ${ML.fmt(r.target)}.</p>
      <div class="lines">${c.lines.map((l, k) => `<div class="line" style="animation:sheetIn .3s ${0.08 * k + 0.1}s both"><span>${l.label}</span><b>+$${l.amount}</b></div>`).join('')}
      <div class="line total"><span>Total</span><b>+$${c.total}</b></div></div>
      ${r.money ? `<p class="sub">Your mines also paid $${r.money} as they went off.</p>` : ''}
      <div class="modal-actions"><button class="btn go big" data-act="collect">${ML.icon('coin')} Collect $${c.total}</button></div>`;
    const m = UI.modal(html, { dismiss: false });
    c.lines.forEach((l, k) => setTimeout(() => SFX.coin(k * 2), 120 + 90 * k));
    m.querySelector('[data-act="collect"]').addEventListener('click', () => {
      if (S.phase !== 'won') return;
      E.collect(S); SFX.money(); FX.pop($('#money'), 'bump', 350);
      UI.renderHud(); UI.save();
      UI.openShop();
    });
  };

  UI.nextField = function () {
    const S = UI.S;
    if (!E.nextField(S)) return;
    $('#toasts').replaceChildren();
    UI.mode = 'dig'; UI.armedTool = -1;
    UI.forceRebuild();
    UI.clearResult();
    UI.renderAll();
    UI.save();
    SFX.whoosh();
    if (S.field.boss) { setTimeout(() => { SFX.boss(); FX.shake(0.35); FX.haptic(60); }, 200); }
  };

  // ---------------------------------------------------------------- run over / victory
  function statsHtml(S) {
    return `<div class="stat-grid">
      <div class="stat"><b>${S.ante}</b><span>Ante reached</span></div>
      <div class="stat"><b>${S.stats.fields}</b><span>Fields cleared</span></div>
      <div class="stat"><b>${ML.fmt(S.stats.best)}</b><span>Best detonation</span></div>
      <div class="stat"><b>${S.stats.detonated}</b><span>Mines set off</span></div></div>`;
  }
  UI.showVictory = function () {
    const S = UI.S;
    FX.confetti(innerWidth / 2, innerHeight / 3, ['#ffd54f', '#aad751', '#48e6f1', '#ff7043', '#b648f2'], 220);
    const m = UI.modal(`<div class="info-head">${ML.icon('trophy')}<div><h2>You beat The Motherlode!</h2><p class="sub">All 8 antes cleared.</p></div></div>${statsHtml(S)}
      <p>Keep going for as long as you can. The fields keep getting harder.</p>
      <div class="modal-actions"><button class="btn ghost" data-act="new">New run</button><button class="btn go" data-act="more">Keep going</button></div>`, { dismiss: false });
    m.querySelector('[data-act="new"]').addEventListener('click', () => UI.chooseMap(true, UI.showVictory));
    m.querySelector('[data-act="more"]').addEventListener('click', () => { E.keepGoing(S); UI.save(); UI.showCashout(); });
  };

  // ---------------------------------------------------------------- jokers and tools
  UI.openJoker = function (uid, back) {
    const S = UI.S, j = S.jokers.find(x => x.uid === uid); if (!j) return;
    const J = ML.JOKERS[j.id], k = S.jokers.indexOf(j), now = J.now ? J.now(S, j) : '';
    const m = UI.modal(`<button class="modal-x" data-act="close" aria-label="Close">${ML.icon('close')}</button>
      <div class="info-head">${UI.portrait(j.id)}<div><span class="rar" style="--rc:var(--c-${RC[J.rarity]})">${ML.RARITY[J.rarity].name} joker</span><h2>${J.name}</h2></div></div>
      <p>${J.desc}</p>${now ? `<p class="sub">Right now: <b>${now}</b></p>` : ''}
      <p class="sub">Jokers fire in order, first slot first. Put x Mult jokers last.</p>
      <div class="modal-actions"><button class="btn ghost" data-act="left" ${k === 0 ? 'disabled' : ''}>${ML.icon('left')} Move</button><button class="btn ghost" data-act="right" ${k === S.jokers.length - 1 ? 'disabled' : ''}>Move ${ML.icon('right')}</button></div>
      <div class="modal-actions"><button class="btn hot" data-act="sell">Sell for $${E.sellValue(j)}</button></div>`, { onClose: back && (() => setTimeout(() => UI.openShop(), 10)) });
    const move = (d) => { if (E.moveJoker(S, uid, d)) { SFX.select(d > 0 ? 2 : 0); UI.renderDock(); UI.save(); UI.openJoker(uid, back); } };
    m.querySelector('[data-act="left"]').addEventListener('click', () => move(-1));
    m.querySelector('[data-act="right"]').addEventListener('click', () => move(1));
    twoStep(m.querySelector('[data-act="sell"]'), 'Tap again to sell', () => {
      if (UI.busy) return;
      const v = E.sell(S, uid); SFX.sell();
      UI.toast(`Sold ${J.name} for $${v}.`, 'gold');
      UI.renderDock(); UI.renderHud(); UI.save();
      UI.closeModal();
    });
  };
  UI.openTool = function (k) {
    const S = UI.S, t = S.tools[k]; if (!t) return;
    if (UI.armedTool === k) { UI.armedTool = -1; UI.renderDock(); UI.toast('Cancelled.'); return; }
    const G = ML.GOODS[t.id];
    const m = UI.modal(`<button class="modal-x" data-act="close" aria-label="Close">${ML.icon('close')}</button>
      <div class="info-head">${ML.icon(G.icon)}<div><span class="rar" style="--rc:#8d6e63">Tool</span><h2>${G.name}</h2></div></div>
      <p>${G.desc}</p>
      <div class="modal-actions"><button class="btn ghost" data-act="drop">Throw away</button><button class="btn go" data-act="use">${E.toolNeedsTarget(t.id) ? 'Pick a tile' : 'Use it'}</button></div>`);
    m.querySelector('[data-act="use"]').addEventListener('click', () => { UI.closeModal(true); UI.useTool(k); });
    twoStep(m.querySelector('[data-act="drop"]'), 'Tap again to throw away', () => { E.dropTool(S, k); UI.renderDock(); UI.save(); UI.closeModal(); });
  };

  // ---------------------------------------------------------------- bag, field info
  UI.openBag = function () {
    const S = UI.S, counts = E.bagCounts(S);
    const items = ML.MINE_ORDER.filter(t => counts[t] > 0 || t === 'plain').map(t => `<div class="bag-item">${ML.mineSvg(t)}<div><b>${counts[t]}</b> ${ML.MINES[t].name}${counts[t] === 1 ? '' : 's'}<span>${ML.MINES[t].desc}</span></div></div>`).join('');
    const lv = S.levels.map((L, n) => `<div class="lv">${ML.icon('n' + n)}<div><b>${ML.numBase(n) * L} Chips</b><span>${ML.NUM_NAMES[n]} · level ${L}</span></div></div>`).slice(0, 9).join('');
    UI.modal(`<button class="modal-x" data-act="close" aria-label="Close">${ML.icon('close')}</button>
      <h2>Your bag: ${S.bag.length} mines</h2><p class="sub">${ML.mapFor(S.map).name}. Every mine in your bag is buried in every field. More mines make fields harder, but each one you flag is more Mult.</p>
      <div class="bag-grid">${items}</div>
      <h3>What tiles score</h3><div class="levels">${lv}</div>
      <p class="sub">Digs per field: ${E.rules(S).digs} (plus a free first dig). Fuses: ${S.fuses} of ${S.maxFuses}.</p>`);
  };
  UI.openFieldInfo = function () {
    const S = UI.S, F = S.field;
    const rows = [0, 1, 2].map(b => {
      const bossId = b === 2 ? S.bosses[S.ante - 1] : null, boss = E.bossOf(bossId);
      const done = b < S.blind || (b === S.blind && (S.phase === 'won' || S.phase === 'shop'));
      return `<div class="line"><span>${done ? ML.icon('check') + ' ' : ''}${boss ? boss.name : ML.BLINDS[b].name}${boss ? `<br><span class="sub">${boss.desc}</span>` : ''}</span><b>${ML.fmt(E.target(S, S.ante, b))}</b></div>`;
    }).join('');
    UI.modal(`<button class="modal-x" data-act="close" aria-label="Close">${ML.icon('close')}</button>
      <h2>Ante ${S.ante}${S.ante <= C.antes ? ' of ' + C.antes : ''}</h2>
      <p class="sub">Clear 3 fields per ante. Beat the score on each one, or the run ends.</p>
      <div class="lines">${rows}</div>
      <p class="sub">This field: ${F.total} mines in ${F.W}&times;${F.H}${F.extra ? ` (${F.extra} extra)` : ''}. Wrong flags cost ${E.rules(S).wrongFlag} Mult.</p>`);
  };

  // ---------------------------------------------------------------- help, settings, menu
  UI.openHelp = function () {
    UI.modal(`<button class="modal-x" data-act="close" aria-label="Close">${ML.icon('close')}</button><h2>How to play</h2>
      <ul class="help-list">
        <li>${ML.icon('shovel')}<span><b>Tap grass to dig.</b> A number tells you how many mines touch that tile. Your first dig on each field is free, then you get 5.</span></li>
        <li>${ML.FLAG_SVG.replace('flag-ic', 'ic')}<span><b>Long-press to flag a mine</b> (or switch to Flag, or right-click). Flags are free.</span></li>
        <li>${ML.icon('n2')}<span><b>Tap a number twice to chord:</b> if all its mines are flagged, it opens every other tile around it for one dig.</span></li>
        <li>${ML.icon('det')}<span><b>Detonate</b> when you're done. Each right flag goes off for <b>+1 Mult</b>. Each wrong one costs 2.</span></li>
        <li>${ML.icon('coin')}<span><b>Score = Chips &times; Mult.</b> Every tile you open adds its number in Chips (blanks add 1). Beat the target to clear the field.</span></li>
        <li>${ML.icon('bomb')}<span><b>Dig up a mine and a fuse burns out.</b> Lose all 3 and the run ends. Fields never need a guess: there's always a safe move you can work out.</span></li>
        <li>${ML.icon('bag')}<span><b>The mines are yours.</b> Pick a map for your starting bag. Every field buries the whole bag. In the shop, take a voucher, open a pack or buy a joker. Tap the shop menu for supplies and selling.</span></li>
        <li>${ML.icon('crown')}<span>3 fields per ante, 8 antes. The third field of each ante is a boss with its own rule.</span></li>
      </ul>
      <div class="modal-actions"><button class="btn go" data-act="close">Got it</button></div>`);
  };
  UI.openMenu = function () {
    if (UI.busy) return;
    const S = UI.S;
    const m = UI.modal(`<button class="modal-x" data-act="close" aria-label="Close">${ML.icon('close')}</button><h2>Paused</h2>
      <p class="sub">${ML.mapFor(S.map).name} · Run seed ${S.seed}. Your run saves as you play.</p>
      <div class="menu-list">
        <button class="btn go" data-act="close">Resume</button>
        <button class="btn" data-act="help">How to play</button>
        <button class="btn" data-act="settings">Settings</button>
        <button class="btn" data-act="title">Save and go to title</button>
        <button class="btn ghost" data-act="abandon">Abandon this run</button>
      </div>`);
    m.querySelector('[data-act="help"]').addEventListener('click', () => UI.openHelp());
    m.querySelector('[data-act="settings"]').addEventListener('click', () => UI.openSettings(UI.openMenu));
    m.querySelector('[data-act="title"]').addEventListener('click', () => { UI.save(); UI.closeModal(); UI.stopTimer(); UI.S = null; UI.toTitle(); });
    twoStep(m.querySelector('[data-act="abandon"]'), 'Tap again: this run is lost', () => { UI.closeModal(); UI.abandon(); });
  };
})(window.ML = window.ML || {});
