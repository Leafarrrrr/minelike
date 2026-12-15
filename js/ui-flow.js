/* Minelike - modals and the run flow: cash-out, shop, run over, victory, help, settings, bag, jokers, tools, menu. */
(function (ML) {
  'use strict';
  const E = ML.engine, FX = ML.fx, SFX = ML.sfx, C = ML.CONST, UI = ML.ui;
  const $ = UI.$;
  const RC = ['', 'common', 'uncommon', 'rare'];

  // ---------------------------------------------------------------- modal plumbing
  UI.modal = function (html, opts) {
    opts = opts || {};
    UI.closeModal(true);
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal ${opts.cls || ''}" role="dialog" aria-modal="true">${html}</div>`;
    $('#modal-root').appendChild(back);
    const m = back.firstChild;
    if (opts.dismiss !== false) back.addEventListener('click', (e) => { if (e.target === back) UI.closeModal(); });
    m.addEventListener('click', (e) => { if (e.target.closest('[data-act="close"]')) UI.closeModal(); });
    UI.onModalClose = opts.onClose || null;
    setTimeout(() => { const f = m.querySelector('.btn.go, .btn, button'); if (f && !UI.touch) f.focus({ preventScroll: true }); }, 30);
    return m;
  };
  UI.closeModal = function (instant) {
    const backs = document.querySelectorAll('.modal-back');
    backs.forEach(b => {
      if (instant) { b.remove(); return; }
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

  // ---------------------------------------------------------------- shop
  function goodKind(G) { return { tool: 'Tool', fuse: 'Fuse', mine: 'Bag', survey: 'Survey' }[G.kind]; }
  function goodNote(S, id) {
    const G = ML.GOODS[id], counts = E.bagCounts(S);
    if (G.kind === 'mine') return `You have ${S.bag.length} mines, ${counts.plain} plain.`;
    if (G.kind === 'survey') return `Now level ${S.levels[G.n]}: ${ML.numBase(G.n) * S.levels[G.n]} Chips each.`;
    if (G.kind === 'fuse') return `You have ${S.fuses} of ${S.maxFuses}.`;
    if (G.kind === 'tool') return `Tools: ${S.tools.length} of ${C.maxTools}.`;
    return '';
  }
  UI.openShop = function () {
    const S = UI.S;
    UI.clearResult();
    const m = UI.modal('', { dismiss: false, cls: 'shop' });
    const nextInfo = () => {
      const blind = (S.blind + 1) % 3, ante = S.ante + (blind === 0 ? 1 : 0);
      const B = ML.BLINDS[blind];
      let boss = null;
      if (blind === 2) { const id = S.bosses[ante - 1]; boss = id ? E.bossOf(id) : null; }
      const t = E.target(S, ante, blind);
      return `Next: <b>Ante ${ante} · ${boss ? boss.name : B.name}</b>. Score <b>${ML.fmt(t)}</b> to clear it.` + (boss ? ` <b>${boss.desc}</b>` : '');
    };
    const offerHtml = (kind, o, k) => {
      if (kind === 'joker') {
        const J = ML.JOKERS[o.id];
        return `<div class="offer${o.sold ? ' sold' : ''}" style="--rc:var(--c-${RC[J.rarity]})">
          <div class="o-top">${ML.icon(J.icon)}<div><div class="o-kind">Joker · ${ML.RARITY[J.rarity].name}</div><div class="o-name">${J.name}</div></div></div>
          <div class="o-desc">${J.desc}</div>
          <button class="btn go" data-buy="joker:${k}" ${o.sold ? 'disabled' : ''}>${o.sold ? 'Bought' : 'Buy $' + o.cost}</button></div>`;
      }
      const G = ML.GOODS[o.id];
      return `<div class="offer${o.sold ? ' sold' : ''}" style="--rc:${G.kind === 'tool' ? '#8d6e63' : G.kind === 'mine' ? '#db3236' : G.kind === 'survey' ? '#1976d2' : '#455a64'}">
        <div class="o-top">${ML.icon(G.icon)}<div><div class="o-kind">${goodKind(G)}</div><div class="o-name">${G.name}</div></div></div>
        <div class="o-desc">${G.desc}</div><div class="o-kind">${goodNote(S, o.id)}</div>
        <button class="btn go" data-buy="good:${k}" ${o.sold ? 'disabled' : ''}>${o.sold ? 'Bought' : 'Buy $' + o.cost}</button></div>`;
    };
    const render = () => {
      if (!S.shop) return;
      const owned = S.jokers.map(j => { const J = ML.JOKERS[j.id]; return `<button class="jk" data-uid="${j.uid}" style="--rc:var(--c-${RC[J.rarity]})">${ML.icon(J.icon)}<span class="jn">${J.name}</span></button>`; }).join('')
        + Array.from({ length: C.maxJokers - S.jokers.length }, () => '<div class="jk empty"></div>').join('');
      m.innerHTML = `<div class="shop-head"><h2>Shop</h2><div class="money">$${S.money}</div></div>
        <h3>Jokers <span class="sub">${S.jokers.length} of ${C.maxJokers}</span></h3>
        <div class="offers">${S.shop.jokers.map((o, k) => offerHtml('joker', o, k)).join('') || '<p class="sub">No jokers left to offer.</p>'}</div>
        <h3>Goods</h3>
        <div class="offers">${S.shop.goods.map((o, k) => offerHtml('good', o, k)).join('')}</div>
        <h3>Your jokers <span class="sub">tap one to move or sell it</span></h3>
        <div class="owned">${owned}</div>
        <p class="next-info">${nextInfo()}</p>
        <div class="shop-foot"><button class="btn ghost" data-act="reroll">Reroll $${E.rerollCost(S)}</button><button class="btn go" data-act="next">Next field ${ML.icon('right')}</button></div>`;
    };
    render();
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-buy]');
      if (b && !b.disabled) {
        const [kind, k] = b.dataset.buy.split(':');
        const o = (kind === 'joker' ? S.shop.jokers : S.shop.goods)[+k];
        const res = E.buy(S, kind, +k);
        if (!res.ok) {
          SFX.bad();
          UI.toast({ money: 'Not enough money.', jokers: 'Your joker slots are full. Sell one first.', tools: 'Your tool slots are full. Use or throw one away first.', fuses: 'Your fuses are already full.', plain: 'You have no plain mines left to change.', min: 'Your bag needs at least 5 mines.' }[res.why] || "Can't buy that.", 'warn');
          return;
        }
        SFX.buy(); FX.haptic(15);
        const p = FX.centre(b);
        FX.burst(p.x, p.y, ['#ffd54f', '#aad751', '#fff'], 18, { speed: 260, up: 180, life: 0.6, size: 7 });
        if (kind === 'joker') UI.toast(ML.JOKERS[o.id].name + ' joined your jokers.', 'gold');
        else {
          const G = ML.GOODS[o.id];
          if (G.kind === 'mine' && res.changed) UI.toast(`A plain mine became a ${ML.MINES[G.to].name}.`, 'gold');
          else if (G.kind === 'mine' && res.added) UI.toast(`${res.added.length} mines added. Your bag has ${S.bag.length}.`, 'gold');
          else if (G.kind === 'mine' && res.removed) UI.toast(`A plain mine is gone. Your bag has ${S.bag.length}.`, 'gold');
          else if (G.kind === 'survey') UI.toast(`${ML.NUM_NAMES[G.n]} are level ${res.level} now.`, 'gold');
          else if (G.kind === 'fuse') UI.toast('Fuse restored.', 'gold');
          else UI.toast(G.name + ' is in your tools.', 'gold');
        }
        render(); UI.renderDock(); UI.renderHud(); UI.save();
        return;
      }
      const act = e.target.closest('[data-act]');
      if (act && act.dataset.act === 'reroll') {
        if (!E.reroll(S)) { SFX.bad(); UI.toast('Not enough money to reroll.', 'warn'); return; }
        SFX.whoosh(); render(); UI.renderHud(); UI.save();
        return;
      }
      if (act && act.dataset.act === 'next') {
        UI.closeModal();
        UI.nextField();
        return;
      }
      const jk = e.target.closest('.jk[data-uid]');
      if (jk) UI.openJoker(+jk.dataset.uid, render);
    });
  };
  UI.nextField = function () {
    const S = UI.S;
    if (!E.nextField(S)) return;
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
  UI.showRunOver = function () {
    const S = UI.S, r = S.result || {};
    const why = r.lost === 'fuses' ? 'All three fuses burnt out.' : `You scored ${ML.fmt(r.score || 0)}. The field needed ${ML.fmt(r.target || 0)}.`;
    const m = UI.modal(`<h2>Run over</h2><p>${why}</p>${statsHtml(S)}<p class="sub">Seed ${S.seed}</p>
      <div class="modal-actions"><button class="btn ghost" data-act="title">Title</button><button class="btn go" data-act="new">New run</button></div>`, { dismiss: false });
    m.querySelector('[data-act="title"]').addEventListener('click', () => { UI.closeModal(); UI.S = null; UI.toTitle(); });
    m.querySelector('[data-act="new"]').addEventListener('click', () => { UI.closeModal(); UI.startRun({}); });
  };
  UI.showVictory = function () {
    const S = UI.S;
    FX.confetti(innerWidth / 2, innerHeight / 3, ['#ffd54f', '#aad751', '#48e6f1', '#ff7043', '#b648f2'], 220);
    const m = UI.modal(`<div class="info-head">${ML.icon('trophy')}<div><h2>You beat The Motherlode!</h2><p class="sub">All 8 antes cleared.</p></div></div>${statsHtml(S)}
      <p>Keep going for as long as you can. The fields keep getting harder.</p>
      <div class="modal-actions"><button class="btn ghost" data-act="new">New run</button><button class="btn go" data-act="more">Keep going</button></div>`, { dismiss: false });
    m.querySelector('[data-act="new"]').addEventListener('click', () => { UI.closeModal(); UI.startRun({}); });
    m.querySelector('[data-act="more"]').addEventListener('click', () => { E.keepGoing(S); UI.save(); UI.showCashout(); });
  };

  // ---------------------------------------------------------------- jokers and tools
  UI.openJoker = function (uid, back) {
    const S = UI.S, j = S.jokers.find(x => x.uid === uid); if (!j) return;
    const J = ML.JOKERS[j.id], k = S.jokers.indexOf(j), now = J.now ? J.now(S, j) : '';
    const m = UI.modal(`<button class="modal-x" data-act="close" aria-label="Close">${ML.icon('close')}</button>
      <div class="info-head">${ML.icon(J.icon)}<div><span class="rar" style="--rc:var(--c-${RC[J.rarity]})">${ML.RARITY[J.rarity].name} joker</span><h2>${J.name}</h2></div></div>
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
      <h2>Your bag: ${S.bag.length} mines</h2><p class="sub">Every mine in your bag is buried in every field. More mines make fields harder, but each one you flag is more Mult.</p>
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
        <li>${ML.icon('bag')}<span><b>The mines are yours.</b> Your bag is buried in every field. In the shop, add mines, turn them into Gold or Glass, and buy jokers.</span></li>
        <li>${ML.icon('crown')}<span>3 fields per ante, 8 antes. The third field of each ante is a boss with its own rule.</span></li>
      </ul>
      <div class="modal-actions"><button class="btn go" data-act="close">Got it</button></div>`);
  };
  UI.openSettings = function () {
    const s = UI.P.settings;
    const tog = (key, label, note) => `<div class="set-row"><span>${label}${note ? `<br><span class="sub">${note}</span>` : ''}</span><button class="toggle" data-key="${key}" aria-pressed="${!!s[key]}" aria-label="${label}"></button></div>`;
    const m = UI.modal(`<button class="modal-x" data-act="close" aria-label="Close">${ML.icon('close')}</button><h2>Settings</h2>
      <div class="set-row"><span>Volume</span><input type="range" min="0" max="1" step="0.05" value="${s.volume}" id="set-vol" aria-label="Volume"></div>
      ${tog('vibrate', 'Vibration', 'On Android phones')}
      ${tog('shake', 'Screen shake')}
      ${tog('twoTap', 'Tap twice to dig', 'Stops a slip of the finger costing a dig')}
      ${tog('calm', 'Calm mode', 'Fewer effects and no shake')}
      <div class="set-row"><span>Game speed</span><div class="seg" id="set-speed">${[1, 1.5, 2].map(v => `<button data-v="${v}" aria-pressed="${s.speed === v}">${v}x</button>`).join('')}</div></div>
      <div class="modal-actions"><button class="btn ghost" data-act="reset">Reset all progress</button></div>`);
    m.querySelector('#set-vol').addEventListener('input', (e) => { s.volume = +e.target.value; UI.applySettings(); UI.saveProfile(); });
    m.querySelector('#set-vol').addEventListener('change', () => SFX.ui());
    m.querySelectorAll('.toggle').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.key; s[k] = !s[k]; b.setAttribute('aria-pressed', String(s[k])); UI.applySettings(); UI.saveProfile(); SFX.ui();
      if (k === 'vibrate' && s[k]) FX.haptic(30);
    }));
    m.querySelector('#set-speed').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      s.speed = +b.dataset.v; UI.applySettings(); UI.saveProfile(); SFX.ui();
      m.querySelectorAll('#set-speed button').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.v === s.speed)));
    });
    twoStep(m.querySelector('[data-act="reset"]'), 'Tap again: wipe runs, stats and settings', () => { UI.closeModal(); UI.resetProgress(); });
  };
  UI.openMenu = function () {
    const S = UI.S;
    const m = UI.modal(`<button class="modal-x" data-act="close" aria-label="Close">${ML.icon('close')}</button><h2>Paused</h2>
      <p class="sub">Run seed ${S.seed}. Your run saves as you play.</p>
      <div class="menu-list">
        <button class="btn go" data-act="close">Resume</button>
        <button class="btn" data-act="help">How to play</button>
        <button class="btn" data-act="settings">Settings</button>
        <button class="btn" data-act="title">Save and go to title</button>
        <button class="btn ghost" data-act="abandon">Abandon this run</button>
      </div>`);
    m.querySelector('[data-act="help"]').addEventListener('click', () => UI.openHelp());
    m.querySelector('[data-act="settings"]').addEventListener('click', () => UI.openSettings());
    m.querySelector('[data-act="title"]').addEventListener('click', () => { UI.save(); UI.closeModal(); UI.stopTimer(); UI.S = null; UI.toTitle(); });
    twoStep(m.querySelector('[data-act="abandon"]'), 'Tap again: this run is lost', () => { UI.closeModal(); UI.abandon(); });
  };
})(window.ML = window.ML || {});
