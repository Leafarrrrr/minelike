/* Minelike - Field Shop. Only the engine owns the stock and settles trades. */
(function (ML) {
  'use strict';
  const UI = ML.ui, E = ML.engine, C = ML.CONST, FX = ML.fx, SFX = ML.sfx;
  const $ = UI.$, icon = ML.icon;
  const art = id => `<img src="art/${id}.webp" alt="" draggable="false">`;
  const coin = art('coin');
  const motion = () => !FX.calm && !FX.skip && !document.documentElement.classList.contains('calm')
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Hue, highlight, condition. Tap the card for its complete rule.
  const faces = {
    bearer: [12, '+6 Mult', 'if all flags are right'],
    gambler: [271, 'no Mult', 'Wrong flags cost'],
    chain: [212, '+2 Mult', 'per touching mine'],
    sapper: [27, '+2 Mult', 'per mine by a 3+'],
    shovel: [98, '+1 dig', 'on every field'],
    purse: [39, '$2 each', 'Unused digs pay'],
    corner: [186, '×2 Chips', 'on edge tiles'],
    ones: [222, '+4 Chips', 'for each 1'],
    twos: [143, '+5 Chips', 'for each 2'],
    blank: [164, '3 Chips', 'per blank tile'],
    insurance: [201, 'Save a fuse', 'on first mine dug'],
    lastgasp: [343, '×3 Chips', 'on your last dig'],
    cartographer: [84, '×2 Chips', 'for digs of 20+ tiles'],
    highroller: [332, '+1 Mult', 'per 4 or higher'],
    minimalist: [173, '+50 Chips', 'with 10 mines or less'],
    collector: [291, '+1 Mult', 'per 3 mines in bag'],
    steady: [5, '+3 Mult', 'per unused dig'],
    prospector: [43, '+2 Mult & $2', 'per Gold mine'],
    glassblower: [193, 'never shatter', 'Glass mines'],
    speed: [314, '+8 Mult', 'within 40 seconds'],
    hoarder: [50, '+1 Mult', 'per $4 held'],
    tally: [125, 'Gain +1 Mult', 'per mine-free clear'],
    squad: [247, '×2 Mult', 'for perfect flags'],
    daredevil: [357, '×1.5 Mult', 'per missing fuse'],
    echo: [277, 'goes off twice', 'Every 4th mine'],
    nitro: [231, '×1.5 Mult', 'for 8+ mines set off'],
  };
  UI.portrait = function (id) {
    const J = ML.JOKERS[id];
    const hue = faces[id] ? faces[id][0] : 285;
    return `<span class="jk-art jk-${id}" style="--jk-h:${hue}" aria-hidden="true">${icon(J ? J.icon : 'star')}</span>`;
  };

  function wallet(S) {
    return `<span class="sp-cash${S.money > 999 ? ' sp-rich' : ''}">${coin}$${ML.fmt(S.money)}</span>`;
  }
  const divider = title => `<h3 class="sp-divider"><span>${title}</span></h3>`;
  const price = o => `<span class="sp-price">${o.sold ? 'Sold' : coin + '$' + o.cost}</span>`;
  const disabled = yes => yes ? 'disabled' : '';
  const tone = id => ['sp-red', 'sp-violet', 'sp-blue'][ML.JOKERS[id].rarity - 1];
  function joker(o, k, S) {
    const J = ML.JOKERS[o.id], [, bonus, rule] = faces[o.id] || [0, '', J.desc];
    const flip = ['gambler', 'purse', 'echo', 'glassblower'].includes(o.id);
    const issue = E.shopIssue(S, 'joker', k);
    return `<div class="sp-stock ${tone(o.id)}${o.sold ? ' sp-sold' : ''}">
      <button class="sp-card" data-peek="joker:${k}" aria-label="${J.name}. ${J.desc} Details">
        ${UI.portrait(o.id)}
        <span class="sp-index" aria-hidden="true">JOKER</span><span class="sp-index" aria-hidden="true">JOKER</span>
        <span class="sp-ribbon${J.name.length > 12 ? ' sp-long' : ''}">${J.name}</span>
        <span class="sp-rule${flip ? ' sp-reverse' : ''}"><strong>${bonus}</strong>${rule}</span>
      </button>
      <button class="sp-buy-joker" data-buy="joker:${k}" ${disabled(issue)}
        aria-label="${o.sold ? 'Sold' : `Buy ${J.name} for $${o.cost}`}">${price(o)}</button>
    </div>`;
  }
  function packet(o, k, S) {
    const P = ML.PACKS[o.id];
    return `<button class="sp-packet${o.sold ? ' sp-sold' : ''}${S.money < o.cost ? ' sp-short' : ''}"
      data-pack="${k}" ${disabled(o.sold)} aria-label="${P.name}, ${o.sold ? 'sold' : `$${o.cost}. Preview ${o.choices.length} choices`}">
      ${art('pack-' + o.id)}${price(o)}
    </button>`;
  }
  function ticket(o, S) {
    const V = ML.VOUCHERS[o.id];
    return `<button class="sp-ticket${o.sold ? ' sp-sold' : ''}${S.money < o.cost ? ' sp-short' : ''}" data-peek="voucher:0" ${disabled(o.sold)}>
      <span class="sp-ticket-copy"><small>Voucher</small><span>${V.name}</span><b>${V.desc}</b></span>
      <span class="sp-stub">${o.sold ? icon('check') : '$' + o.cost}</span>
    </button>`;
  }
  const arrow = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" stroke="currentColor"
    stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;
  function stand(S) {
    const sh = S.shop, cost = E.rerollCost(S);
    return `<div class="sp-floor">
      <header class="sp-header">
        <button class="sp-menu" data-panel="goods" aria-label="Supplies, selling and next field" title="Supplies, selling and next field">${icon('menu')}</button>
        <h2><span>Ante ${S.ante}${S.ante <= C.antes ? '/' + C.antes : ''}</span>Field Shop</h2>
        ${art('wink')}
        <button class="sp-wallet" data-panel="jokers" aria-label="$${S.money}. Manage jokers and tools" title="Manage jokers and tools">${wallet(S)}</button>
      </header>
      ${ticket(sh.voucher, S)}
      ${divider('Booster Packs')}
      <div class="sp-pair">${sh.packs.map((o, k) => packet(o, k, S)).join('')}</div>
      ${divider('Jokers')}
      <div class="sp-pair sp-jokers">${sh.jokers.map((o, k) => joker(o, k, S)).join('')}</div>
      <footer class="sp-actions">
        <button class="sp-key" data-act="reroll" title="Refresh jokers and supplies" ${disabled(S.money < cost)}>
          ${arrow('M20 8a9 9 0 1 0 0 9 M20 3v5h-5')}Reroll <span>$${cost}</span>
        </button>
        <button class="sp-key sp-go" data-act="next">Next Field ${arrow('M3 12h18m-8-8 8 8-8 8')}</button>
      </footer>
    </div>`;
  }

  function nextField(S) {
    const blind = (S.blind + 1) % ML.BLINDS.length, ante = S.ante + (blind === 0 ? 1 : 0);
    const id = blind === 2 ? S.bosses[ante - 1] : null, boss = E.bossOf(id);
    const r = E.rules(S, id || null);
    const total = S.bag.length + Math.round(S.bag.length * r.extraMines);
    const size = E.fieldSize(S, total, ante, blind);
    return `<div class="sp-next">
      <b>Next: ${boss ? boss.name : ML.BLINDS[blind].name} · Ante ${ante}</b>
      <span>Target ${ML.fmt(E.target(S, ante, blind))} · ${size.W}×${size.H} ${art('bag')}${total} mines</span>
      <span>${art('shovel')}${r.digs} digs + free first dig · ${S.fuses}/${S.maxFuses} fuses</span>
      ${boss ? `<strong>${boss.desc}</strong>` : ''}
    </div>`;
  }
  const issues = { gone: 'Sold', tools: 'Tools full', jokers: 'Slots full', plain: 'No plain mines', min: '5 mine minimum', fuses: 'Fuses full', money: 'Short' };
  function supply(o, k, S) {
    const G = ML.GOODS[o.id], issue = E.shopIssue(S, 'good', k);
    let note;
    if (G.kind === 'tool') note = `Tool · ${S.tools.length}/${C.maxTools}`;
    if (G.kind === 'mine') note = `Bag · ${S.bag.length} mines · ${E.bagCounts(S).plain} plain`;
    if (G.kind === 'survey') note = `Level ${S.levels[G.n]} · ${ML.numBase(G.n) * S.levels[G.n]} Chips each`;
    if (G.kind === 'fuse') note = `Fuses · ${S.fuses}/${S.maxFuses}`;
    return `<section class="sp-item${o.sold ? ' sp-sold' : ''}">
      <div class="sp-line">${icon(G.icon)}<div><b>${G.name}</b><small>${note}</small></div>
        <button class="sp-key sp-go" data-buy="good:${k}" ${disabled(issue)}>${o.sold ? 'Sold' : '$' + o.cost}</button>
      </div>
      <p>${G.desc}${G.to ? ' ' + ML.MINES[G.to].desc : ''}</p>
      ${issue && !o.sold ? `<small>${issue === 'money' ? `Need $${o.cost - S.money} more` : issues[issue]}</small>` : ''}
    </section>`;
  }
  function slot(item, k, S, tools) {
    const { id, uid } = item, J = tools ? ML.GOODS[id] : ML.JOKERS[id];
    const count = tools ? S.tools.length : S.jokers.length;
    return `<section class="sp-item" data-uid="${uid}">
      <div class="sp-line">${tools ? icon(J.icon) : UI.portrait(id)}
        <div><b>${k + 1}. ${J.name}</b>${J.now ? `<small>${J.now(S, item)}</small>` : ''}</div>
      </div>
      <p>${J.desc}</p>
      <div class="sp-trade">
        <button class="sp-key" data-move="-1" aria-label="Move ${J.name} left" ${disabled(!k)}>${icon('left')}</button>
        <button class="sp-key" data-move="1" aria-label="Move ${J.name} right" ${disabled(k === count - 1)}>${icon('right')}</button>
        ${tools ? '<button class="sp-key" data-act="drop">Drop</button>' : ''}
        <button class="sp-key sp-sell" data-act="sell">Sell $${tools ? 1 : E.sellValue(item)}</button>
      </div>
    </section>`;
  }
  function bar(S, title) {
    return `<header class="sp-bar"><button class="sp-key" data-act="back" aria-label="Back to shop">${icon('left')}</button>
      <h2>${title}</h2>${wallet(S)}</header>`;
  }
  function drawer(S, tab) {
    const tools = tab === 'tools', items = S[tab];
    const tabs = { goods: 'Supplies', jokers: `Jokers ${S.jokers.length}/${C.maxJokers}`, tools: `Tools ${S.tools.length}/${C.maxTools}` };
    const body = tab === 'goods'
      ? S.shop.goods.map((o, k) => supply(o, k, S)).join('') + '<p>Reroll refreshes supplies and jokers only.</p>'
      : items.length ? (tools ? '' : '<p>Jokers fire left to right. Put × Mult last.</p>') + items.map((item, k) => slot(item, k, S, tools)).join('')
        : `<p>No ${tab} yet. ${tools ? 'Open a Tool Pack or check Supplies.' : 'Tap a joker in the shop to see its rules.'}</p>`;
    return `<div class="sp-drawer">${bar(S, 'Supplies & selling')}${nextField(S)}
      <nav>${Object.keys(tabs).map(t => `<button data-panel="${t}" aria-pressed="${t === tab}">${tabs[t]}</button>`).join('')}</nav>
      <div class="sp-list">${body}</div>
    </div>`;
  }
  function checkout(S, kind, k, o) {
    const issue = E.shopIssue(S, kind, k);
    if (issue === 'tools' || issue === 'jokers') {
      return `<button class="sp-key" data-panel="${issue}">${issues[issue]} · Manage ${issue} ${icon('right')}</button>`;
    }
    if (issue === 'money') return `<button class="sp-key" data-panel="jokers">Need $${o.cost - S.money} more · Sell ${icon('right')}</button>`;
    return `<button class="sp-key sp-go" data-buy="${kind}:${k}" ${disabled(issue || kind === 'pack')}>
      ${o.sold ? 'Sold' : `<span>${kind === 'pack' ? 'Choose one' : 'Buy'}</span> ${coin}$${o.cost}`}</button>`;
  }
  function detail(S, kind, k) {
    const isJoker = kind === 'joker', o = isJoker ? S.shop.jokers[k] : S.shop.voucher;
    const J = isJoker ? ML.JOKERS[o.id] : ML.VOUCHERS[o.id];
    const info = isJoker ? `${ML.RARITY[J.rarity].name} joker · ${S.jokers.length}/${C.maxJokers} slots used` : 'Voucher · Lasts this run';
    return `<div class="sp-detail">
      ${bar(S, isJoker ? 'Joker' : 'Voucher')}
      ${isJoker ? UI.portrait(o.id) : art('shovel')}
      <small>${info}</small><h2>${J.name}</h2><p>${J.desc}</p>
      ${checkout(S, kind, k, o)}
    </div>`;
  }
  function packView(S, k) {
    const o = S.shop.packs[k], mine = o.id === 'mine';
    const bonus = mine ? 'Add one special mine to your bag.' : `Take one tool and level up ${ML.NUM_NAMES[o.survey]} (+${ML.numBase(o.survey)} Chips each).`;
    const cards = o.choices.map((id, i) => {
      const R = mine ? ML.MINES[id] : ML.GOODS[id];
      return `<button class="sp-pick" data-pick="${i}" aria-pressed="false" style="--i:${i};--foil:${mine ? R.color : '#ba67ff'}">
        <span class="sp-medal">${mine ? ML.mineSvg(id) : icon(R.icon)}</span>
        <span><b>${R.name}</b>${R.desc}</span>${icon('check')}
      </button>`;
    }).join('');
    return `<div class="sp-preview sp-${o.id}">
      ${bar(S, ML.PACKS[o.id].name)}
      <div class="sp-intro"><h2>Pick 1 of ${o.choices.length} · $${o.cost}</h2><p>${bonus}</p></div>
      <div class="sp-choices">${cards}</div>
      <div class="sp-confirm"><p>Free to look. Pay only when you take a card.</p>${checkout(S, 'pack', k, o)}</div>
    </div>`;
  }
  function sparkle(el, color) {
    if (!motion()) return;
    const { x, y } = FX.centre(el);
    FX.ring(x, y, color, 70, .36, 4);
    FX.burst(x, y, [color, '#fff8de', '#ffd450'], 26, { speed: 265, up: 110, life: .57, size: 7 });
  }
  async function tear(view, id) {
    if (!motion()) { SFX.select(2); return; }
    view.insertAdjacentHTML('beforeend', `<div class="sp-tear" aria-hidden="true">
      <div class="sp-flare"></div><div class="sp-wrapper">${art('pack-' + id)}${art('pack-' + id)}<i></i></div>
    </div>`);
    const wrapper = $('.sp-wrapper', view), cards = $('.sp-choices', view);
    cards.inert = true;
    view.classList.add('sp-opening');
    SFX.rustle(1);
    await FX.wait(300);
    if (!view.isConnected) return;
    SFX.whoosh(); FX.haptic(12);
    view.classList.add('sp-rip');
    await FX.wait(180);
    if (!view.isConnected) return;
    SFX.pop(3); FX.haptic(22);
    sparkle(wrapper, id === 'mine' ? '#5aefff' : '#ff85fb');
    view.classList.remove('sp-opening');
    cards.classList.add('sp-deal');
    for (let i = 0; i < cards.children.length; i++) {
      await FX.wait(105);
      if (!view.isConnected) return;
      SFX.joker(i * 2);
    }
    cards.inert = false;
    $('.sp-tear', view).remove();
  }

  // The run cannot leave shop phase by dismissing the modal with Escape.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' && e.key !== 'Tab') return;
    const m = $('.modal.shop.full-page:not(.closing)');
    if (!m) return;
    if (e.key === 'Escape') {
      e.stopPropagation(); e.preventDefault();
      const back = $('[data-act="back"]', m);
      if (back) back.click();
    } else {
      const buttons = UI.$$('button:not(:disabled)', $('.sp-sheet', m) || m).filter(b => !b.closest('[inert]'));
      const i = buttons.indexOf(document.activeElement);
      if (i < 0 || (e.shiftKey ? i === 0 : i === buttons.length - 1)) {
        e.preventDefault();
        buttons[e.shiftKey ? buttons.length - 1 : 0].focus();
      }
    }
  }, true);

  UI.openShop = function () {
    const S = UI.S;
    if (!S || S.phase !== 'shop' || !S.shop) return;
    E.ensureShop(S);
    UI.clearResult(); UI.save();
    const m = UI.modal('<div class="sp-stage"></div>', { dismiss: false, cls: 'shop full-page' });
    m.setAttribute('aria-label', 'Field Shop');
    const stage = $('.sp-stage', m), opened = new Set();
    let tab, pick, lastFocus, confirm;
    const focus = el => { if (el && !UI.touch) el.focus({ preventScroll: true }); };
    function render() {
      tab = null; pick = -1; confirm = null;
      stage.innerHTML = stand(S);
    }
    function panel(html) {
      const sheet = $('.sp-sheet', stage);
      if (sheet) sheet.remove();
      else lastFocus = document.activeElement;
      $('.sp-floor', stage).inert = true;
      stage.insertAdjacentHTML('beforeend', `<div class="sp-sheet">${html}</div>`);
      confirm = null;
      focus($('[data-act="back"]', stage));
    }
    function back() {
      $('.sp-sheet', stage).remove();
      $('.sp-floor', stage).inert = false;
      tab = null; pick = -1; confirm = null;
      focus(lastFocus);
    }
    function showTab(name, scroll = 0) {
      tab = name;
      panel(drawer(S, name));
      $('.sp-list', stage).scrollTop = scroll;
      focus($(`nav [data-panel="${name}"]`, stage));
    }
    function update() {
      UI.save();
      const scroll = $('.sp-list', stage), current = tab;
        const top = scroll ? scroll.scrollTop : 0;
        render();
        if (current) showTab(current, top);
      else focus($('.sp-menu', stage));
      UI.renderDock(); UI.renderHud();
      if (motion()) FX.pop($('.sp-sheet .sp-cash', stage) || $('.sp-cash', stage), 'sp-bump', 330);
    }
    function purchase(b) {
      const [kind, index] = b.dataset.buy.split(':'), k = +index;
      const res = E.buy(S, kind, k, pick);
      if (!res.ok) { SFX.bad(); UI.toast(issues[res.why] || 'Choose a card first.', 'warn'); return; }
      let message;
      if (kind === 'pack') {
        const o = S.shop.packs[k];
        message = o.id === 'mine' ? `${ML.MINES[o.pick].name} added · ${S.bag.length} mines`
          : `${ML.GOODS[o.pick].name} added · ${ML.NUM_NAMES[o.survey]} now level ${S.levels[o.survey]}`;
      } else if (kind === 'joker') message = `${ML.JOKERS[res.id].name} joined your jokers.`;
      else if (kind === 'voucher') message = ML.VOUCHERS[res.id].desc;
      else {
        const G = ML.GOODS[res.id];
        if (res.changed) message = `A plain mine became a ${ML.MINES[G.to].name}.`;
        else if (res.level) message = `${ML.NUM_NAMES[G.n]} now score ${ML.numBase(G.n) * res.level} Chips each.`;
        else if (G.kind === 'mine') message = `${S.bag.length} mines in your bag.`;
        else message = G.kind === 'fuse' ? 'Fuse restored.' : `${G.name} added to tools.`;
      }
      sparkle(b, '#ffbc32'); update();
      SFX.buy(); FX.haptic(15); UI.toast(message, 'gold');
    }
    function trade(b, uid) {
      const tools = tab === 'tools', dir = +b.dataset.move;
      if (dir) {
        const move = tools ? E.moveTool : E.moveJoker;
        if (move(S, uid, dir)) { update(); SFX.select(dir + 1); }
        return;
      }
      if (confirm !== b) {
        if (confirm) confirm.textContent = confirm.dataset.label;
        b.dataset.label = b.textContent;
        confirm = b; b.textContent = 'Confirm?'; SFX.ui();
        setTimeout(() => {
          if (confirm === b) { b.textContent = b.dataset.label; confirm = null; }
        }, 2600);
        return;
      }
      const k = S[tab].findIndex(x => x.uid === uid);
      if (k < 0) return;
      if (b.dataset.act === 'drop') {
        E.dropTool(S, k); UI.toast('Tool dropped.'); SFX.rustle(1);
      } else {
        const value = tools ? E.sellTool(S, uid) : E.sell(S, uid);
        UI.toast(`Sold for $${value}.`, 'gold'); SFX.sell();
      }
      update();
    }
    render();
    $('.sp-floor', stage).classList.add('sp-arrive');
    focus($('.sp-menu', stage));
    m.addEventListener('click', e => {
      if (UI.S !== S || S.phase !== 'shop' || !m.isConnected) return;
      const b = e.target.closest('button');
      if (!b || b.disabled || b.closest('[inert]')) return;
      const d = b.dataset, row = b.closest('[data-uid]');
      if (d.act === 'back') { back(); SFX.ui(); }
      else if (d.panel) { showTab(d.panel); SFX.ui(); }
      else if (d.peek) {
        const [kind, k] = d.peek.split(':');
        panel(detail(S, kind, +k)); SFX.select(1);
      } else if (d.pack != null) {
        const k = +d.pack;
        pick = -1;
        panel(packView(S, k));
        if (!opened.has(k)) { opened.add(k); tear($('.sp-preview', stage), S.shop.packs[k].id); }
        else SFX.ui();
      } else if (d.pick != null) {
        pick = +d.pick;
        UI.$$('[data-pick]', stage).forEach(el => el.setAttribute('aria-pressed', String(el === b)));
        const buy = $('.sp-confirm [data-buy]', stage);
        if (buy) {
          buy.disabled = false;
          $('span', buy).textContent = `Take ${$('b', b).textContent}`;
        }
        SFX.select(pick + 1); FX.haptic(8);
      } else if (d.buy) purchase(b);
      else if (row) trade(b, +row.dataset.uid);
      else if (d.act === 'reroll' && E.reroll(S)) {
        update(); SFX.whoosh();
        if (motion()) $('.sp-jokers', stage).classList.add('sp-deal');
        UI.toast('New jokers and supplies.', 'gold', 1400);
      } else if (d.act === 'next') { UI.closeModal(); UI.nextField(); }
    });
  };
})(window.ML = window.ML || {});
