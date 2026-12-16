/* Minelike - Field Shop. Only the engine owns the stock and settles trades. */
(function (ML) {
  'use strict';
  const UI = ML.ui, E = ML.engine, C = ML.CONST, FX = ML.fx, SFX = ML.sfx;
  const $ = UI.$, $$ = UI.$$, icon = ML.icon;
  const art = (id, cls) => `<img${cls ? ` class="${cls}"` : ''} src="art/${id}.webp" alt="" draggable="false">`;
  const coin = art('coin');
  const motion = () => !FX.calm && !document.documentElement.classList.contains('calm')
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Every move runs on the compositor through WAAPI. An interrupted animation
  // still resolves, so nothing in the shop can hang waiting for one.
  function play(el, frames, opts) {
    if (!el || !el.animate) return Promise.resolve(null);
    const a = el.animate(frames, opts);
    return a.finished.then(() => a, () => a);
  }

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
  // One short line for the face of a pack card; the full rule shows under the fan.
  const blurbs = {
    gold: '+$3 when it goes off', glass: '×2 Mult, may shatter', steel: 'Never costs a fuse',
    lucky: 'Chance of +5 Mult or $10', twin: 'Goes off twice',
    probe: 'Check one tile', sonar: 'Flag mines in a 3×3', dynamite: 'Blast a 3×3 square', spade: '+1 dig on a field',
  };
  const glows = { mine: '#5aeaff', tool: '#ff9bfa' };

  // The shop's pictures are fetched and decoded ahead of time, and the shop waits for them,
  // so a slow phone network can never show an empty slot with only a price tag.
  const SHOP_ART = ['shop', 'voucher', 'pack-mine', 'pack-tool', 'coin', 'wink', 'bag', 'j-bearer', 'j-gambler', 'mole'];
  const warmed = new Map(), artReady = new Set();
  UI.warmArt = function (ids) {
    return Promise.all(ids.map(id => {
      if (warmed.has(id)) return warmed.get(id);
      const im = new Image();
      const loaded = new Promise((res, rej) => { im.onload = res; im.onerror = rej; });
      im.src = `art/${id}.webp`;
      // Safari can reject decode() on a picture that did load, so a failed decode still counts.
      const job = loaded.then(() => (im.decode ? im.decode().catch(() => {}) : null))
        .then(() => { artReady.add(id); return im; }, () => { warmed.delete(id); return null; });
      warmed.set(id, job);
      return job;
    }));
  };
  UI.warmShop = () => UI.warmArt(SHOP_ART);

  const cash = S => `<span class="sp-cash${S.money > 999 ? ' sp-rich' : ''}">${coin}$<b>${ML.fmt(S.money)}</b></span>`;
  const divider = title => `<h3 class="sp-divider"><span>${title}</span></h3>`;
  const tone = id => ['sp-red', 'sp-violet', 'sp-blue'][ML.JOKERS[id].rarity - 1];
  const verbs = { joker: 'Buy', pack: 'Open', voucher: 'Redeem' };
  const tag = (kind, k, o) => `<button class="sp-tag" data-buy="${kind}:${k}" tabindex="-1" aria-hidden="true">
    <span class="sp-verb">${verbs[kind]}</span><span class="sp-cost">${kind === 'voucher' ? '' : coin}$${o.cost}</span></button>`;
  const stamp = text => `<span class="sp-stamp" aria-hidden="true">${text}</span>`;
  const offerOf = (S, kind, k) => kind === 'joker' ? S.shop.jokers[k] : kind === 'pack' ? S.shop.packs[k] : S.shop.voucher;

  function joker(o, k) {
    const J = ML.JOKERS[o.id], [, bonus, rule] = faces[o.id] || [0, '', J.desc];
    const flip = ['gambler', 'purse', 'echo', 'glassblower'].includes(o.id);
    return `<div class="sp-slot sp-stock ${tone(o.id)}" data-slot="joker:${k}">
      <button class="sp-card" data-sel="joker:${k}" aria-label="${J.name} joker, $${o.cost}. ${J.desc}">
        ${UI.portrait(o.id)}
        <span class="sp-index" aria-hidden="true">JOKER</span><span class="sp-index" aria-hidden="true">JOKER</span>
        <span class="sp-ribbon${J.name.length > 12 ? ' sp-long' : ''}">${J.name}</span>
        <span class="sp-rule${flip ? ' sp-reverse' : ''}"><strong>${bonus}</strong>${rule}</span>
      </button>${tag('joker', k, o)}${stamp('Sold')}
    </div>`;
  }
  function packet(o, k) {
    const P = ML.PACKS[o.id];
    return `<div class="sp-slot sp-pack" data-slot="pack:${k}">
      <button class="sp-packet" data-sel="pack:${k}" aria-label="${P.name}, $${o.cost}. Choose 1 of ${o.choices.length}">${art('pack-' + o.id)}</button>
      ${tag('pack', k, o)}${stamp('Opened')}
    </div>`;
  }
  // The stub is its own layer so it can be torn off along the perforation.
  function ticket(o) {
    const V = ML.VOUCHERS[o.id];
    return `<div class="sp-slot sp-voucher" data-slot="voucher:0">
      <button class="sp-ticket" data-sel="voucher:0" aria-label="${V.name} voucher, $${o.cost}. ${V.desc}">
        <span class="sp-ticket-copy"><small>Voucher</small><span>${V.name}</span><b>${V.desc}</b></span>
      </button>
      <div class="sp-stubwrap"><span class="sp-stubart" aria-hidden="true"></span>${tag('voucher', 0, o)}</div>
      ${stamp('Redeemed')}
    </div>`;
  }
  const arrow = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" stroke="currentColor"
    stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;
  function stand(S) {
    const sh = S.shop;
    return `<div class="sp-floor">
      <header class="sp-header">
        <button class="sp-menu" data-panel="goods" aria-label="Supplies, selling and next field" title="Supplies, selling and next field">${icon('menu')}</button>
        <h2><span>Ante ${S.ante}${S.ante <= C.antes ? '/' + C.antes : ''}</span>Field Shop</h2>
        ${art('wink')}
        <button class="sp-wallet" data-panel="jokers" aria-label="Your money. Manage jokers and tools" title="Manage jokers and tools">${cash(S)}</button>
      </header>
      ${ticket(sh.voucher)}
      ${divider('Booster Packs')}
      <div class="sp-pair sp-packs">${sh.packs.map(packet).join('')}</div>
      ${divider('Jokers')}
      <div class="sp-pair sp-jokers">${sh.jokers.map(joker).join('')}</div>
      <div class="sp-owned"></div>
      <footer class="sp-actions">
        <button class="sp-key" data-act="reroll" title="Refresh jokers and supplies">
          ${arrow('M20 8a9 9 0 1 0 0 9 M20 3v5h-5')}Reroll <span class="sp-rr"></span>
        </button>
        <button class="sp-key sp-go" data-act="next">Next Field ${arrow('M3 12h18m-8-8 8 8-8 8')}</button>
      </footer>
    </div>
    <div class="sp-tip" role="status" hidden></div>`;
  }
  // Your jokers, tools and bag: where purchases land.
  function rail(S, hold) {
    const mini = (item, tool) => {
      const cls = 'sp-mini' + (tool ? ' sp-tool' : '');
      if (!item) return `<span class="${cls} sp-empty"></span>`;
      const face = tool ? icon(ML.GOODS[item.id].icon) : UI.portrait(item.id);
      return `<span class="${cls}${hold.uids.has(item.uid) ? ' sp-wait' : ''}" data-uid="${item.uid}">${face}</span>`;
    };
    const row = (items, n, tool) => Array.from({ length: n }, (_, k) => mini(items[k], tool)).join('');
    const bag = S.bag.length - hold.bag;
    return `<button class="sp-rail" data-panel="jokers" aria-label="Your jokers ${S.jokers.length} of ${C.maxJokers}, tools ${S.tools.length} of ${C.maxTools}, ${bag} mines in your bag. Manage">
      <span class="sp-jrow">${row(S.jokers, C.maxJokers)}</span>
      <span class="sp-trow">${row(S.tools, C.maxTools, true)}</span>
      <span class="sp-bagc"><span class="sp-bagi">${art('bag')}</span><b>${bag}</b></span>
    </button>`;
  }

  function preview(S) {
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
  const issues = { gone: 'Sold', tools: 'Tools full', jokers: 'Slots full', plain: 'No plain mines', min: '5 mine minimum',
    fuses: 'Fuses full', money: 'Short', pending: 'Take a card first', opened: 'Take a card first', choice: 'Pick a card first' };
  function why(S, kind, k, issue) {
    const o = offerOf(S, kind, k);
    if (issue === 'money') return `Need $${o.cost - S.money} more.`;
    if (issue === 'jokers') return 'Joker slots full. Tap your jokers below to sell one.';
    if (issue === 'tools') return 'Tool slots full. Tap your tools below to sell one.';
    return issues[issue] || '';
  }
  function tipHtml(S, kind, k) {
    const o = offerOf(S, kind, k), issue = E.shopIssue(S, kind, k);
    let type, name, desc, note = '';
    if (kind === 'joker') {
      const J = ML.JOKERS[o.id];
      type = `${ML.RARITY[J.rarity].name} joker`; name = J.name; desc = J.desc;
      note = `${S.jokers.length}/${C.maxJokers} joker slots used`;
    } else if (kind === 'pack') {
      type = 'Booster pack'; name = ML.PACKS[o.id].name;
      desc = o.id === 'mine' ? 'Choose 1 of 3 special mines to add to your bag.'
        : `Choose 1 of 3 tools. ${ML.NUM_NAMES[o.survey]} also level up (+${ML.numBase(o.survey)} Chips each).`;
      note = 'Once it’s open, you must take a card.';
    } else {
      const V = ML.VOUCHERS[o.id];
      type = 'Voucher · lasts the run'; name = V.name; desc = V.desc + '.';
    }
    const problem = issue && issue !== 'gone' ? why(S, kind, k, issue) : '';
    return `<small>${type}</small><b>${name}</b><p>${desc}</p>${note ? `<em>${note}</em>` : ''}${problem ? `<strong>${problem}</strong>` : ''}`;
  }
  function supply(o, k, S) {
    const G = ML.GOODS[o.id], issue = E.shopIssue(S, 'good', k);
    let note;
    if (G.kind === 'tool') note = `Tool · ${S.tools.length}/${C.maxTools}`;
    if (G.kind === 'mine') note = `Bag · ${S.bag.length} mines · ${E.bagCounts(S).plain} plain`;
    if (G.kind === 'survey') note = `Level ${S.levels[G.n]} · ${ML.numBase(G.n) * S.levels[G.n]} Chips each`;
    if (G.kind === 'fuse') note = `Fuses · ${S.fuses}/${S.maxFuses}`;
    return `<section class="sp-item${o.sold ? ' sp-sold' : ''}">
      <div class="sp-line">${icon(G.icon)}<div><b>${G.name}</b><small>${note}</small></div>
        <button class="sp-key sp-go" data-buy="good:${k}" ${issue ? 'disabled' : ''}>${o.sold ? 'Sold' : '$' + o.cost}</button>
      </div>
      <p>${G.desc}${G.to ? ' ' + ML.MINES[G.to].desc : ''}</p>
      ${issue && !o.sold ? `<small>${issue === 'money' ? `Need $${o.cost - S.money} more` : issues[issue]}</small>` : ''}
    </section>`;
  }
  function owned(item, k, S, tools) {
    const { id, uid } = item, J = tools ? ML.GOODS[id] : ML.JOKERS[id];
    const count = tools ? S.tools.length : S.jokers.length;
    return `<section class="sp-item" data-uid="${uid}">
      <div class="sp-line">${tools ? icon(J.icon) : UI.portrait(id)}
        <div><b>${k + 1}. ${J.name}</b>${J.now ? `<small>${J.now(S, item)}</small>` : ''}</div>
      </div>
      <p>${J.desc}</p>
      <div class="sp-trade">
        <button class="sp-key" data-move="-1" aria-label="Move ${J.name} left" ${k ? '' : 'disabled'}>${icon('left')}</button>
        <button class="sp-key" data-move="1" aria-label="Move ${J.name} right" ${k === count - 1 ? 'disabled' : ''}>${icon('right')}</button>
        ${tools ? '<button class="sp-key" data-act="drop">Drop</button>' : ''}
        <button class="sp-key sp-sell" data-act="sell">Sell $${tools ? 1 : E.sellValue(item)}</button>
      </div>
    </section>`;
  }
  function drawer(S, tab) {
    const tools = tab === 'tools', items = S[tab];
    const tabs = { goods: 'Supplies', jokers: `Jokers ${S.jokers.length}/${C.maxJokers}`, tools: `Tools ${S.tools.length}/${C.maxTools}` };
    const body = tab === 'goods'
      ? S.shop.goods.map((o, k) => supply(o, k, S)).join('') + '<p>Reroll refreshes supplies and jokers only.</p>'
      : items.length ? (tools ? '' : '<p>Jokers fire left to right. Put × Mult last.</p>') + items.map((item, k) => owned(item, k, S, tools)).join('')
        : `<p>No ${tab} yet. ${tools ? 'Open a Tool Pack or check Supplies.' : 'Tap a joker in the shop to see its rules.'}</p>`;
    return `<div class="sp-drawer">
      <header class="sp-bar"><button class="sp-key" data-act="back" aria-label="Back to shop">${icon('left')}</button>
        <h2>Supplies &amp; selling</h2>${cash(S)}</header>
      ${preview(S)}
      <nav>${Object.keys(tabs).map(t => `<button data-panel="${t}" aria-pressed="${t === tab}">${tabs[t]}</button>`).join('')}</nav>
      <div class="sp-list">${body}</div>
    </div>`;
  }
  function packHtml(o) {
    const mine = o.id === 'mine', P = ML.PACKS[o.id];
    const sub = mine ? 'Add one special mine to your bag.' : `Take one tool. ${ML.NUM_NAMES[o.survey]} level up too.`;
    const cards = o.choices.map((id, i) => {
      const R = mine ? ML.MINES[id] : ML.GOODS[id];
      return `<button class="sp-pc sp-down" data-pick="${i}" aria-pressed="false" style="--i:${i};--foil:${mine ? R.color : '#c77dff'}"
        aria-label="${R.name}. ${R.desc}"><span class="sp-pc-in">
          <span class="sp-face"><span class="sp-medal">${mine ? ML.mineSvg(id) : icon(R.icon)}</span><b>${R.name}</b><small>${blurbs[id] || ''}</small></span>
          <span class="sp-back"></span>
        </span></button>`;
    }).join('');
    return `<div class="sp-burst sp-${o.id}" role="dialog" aria-modal="true" aria-label="${P.name}: choose 1 of ${o.choices.length}">
      <div class="sp-vig" aria-hidden="true"></div><div class="sp-rays" aria-hidden="true"></div>
      <header class="sp-ohead"><small>${P.name}</small><h2>Choose 1</h2><p>${sub}</p></header>
      <div class="sp-wrap" aria-hidden="true">${art('pack-' + o.id, 'sp-top')}${art('pack-' + o.id, 'sp-bot')}<i></i></div>
      <div class="sp-fan">${cards}</div>
      <div class="sp-say" aria-live="polite"><b>Tap a card</b><p>You keep the one you take.</p></div>
      <button class="sp-key sp-go sp-take" data-take disabled>Take</button>
      <div class="sp-flash" aria-hidden="true"></div>
    </div>`;
  }
  function sparkle(el, color, n) {
    if (!motion() || !el) return;
    const { x, y } = FX.centre(el);
    FX.ring(x, y, color, 50, .36, 4);
    FX.burst(x, y, [color, '#fff8de', '#ffd450'], n || 22, { speed: 240, up: 100, life: .55, size: 6 });
  }
  function dust(el, delay) {
    if (!motion()) return;
    setTimeout(() => {
      if (!el.isConnected) return;
      const { x, y } = FX.centre($('.sp-stamp', el) || el);
      FX.burst(x, y, ['#ffe9c4', '#c98d5a', '#ffffff'], 16, { speed: 210, up: 50, life: .45, size: 5, jitter: 50 });
      SFX.pop(1);
    }, delay == null ? 190 : delay);
  }

  // Escape steps back (never out of an open pack) and Tab stays in the top layer.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' && e.key !== 'Tab') return;
    const m = $('.modal.shop.full-page:not(.closing)');
    if (!m) return;
    const layer = $('.sp-burst', m) || $('.sp-sheet', m) || m;
    if (e.key === 'Escape') {
      e.stopPropagation(); e.preventDefault();
      if (layer === m) m.dispatchEvent(new Event('sp-escape'));
      else if (!layer.classList.contains('sp-burst')) { const back = $('[data-act="back"]', layer); if (back) back.click(); }
      return;
    }
    const buttons = $$('button:not(:disabled)', layer).filter(b => b.tabIndex >= 0 && !b.closest('[inert]')
      && (layer !== m || !b.closest('.sp-sheet,.sp-burst')));
    if (!buttons.length) { e.preventDefault(); return; }
    const i = buttons.indexOf(document.activeElement);
    if (i < 0 || (e.shiftKey ? i === 0 : i === buttons.length - 1)) {
      e.preventDefault();
      buttons[e.shiftKey ? buttons.length - 1 : 0].focus();
    }
  }, true);

  UI.openShop = function () {
    const S = UI.S;
    if (!S || S.phase !== 'shop' || !S.shop) return;
    E.ensureShop(S);
    UI.clearResult(); UI.save();
    const m = UI.modal('<div class="sp-stage"></div>', { dismiss: false, cls: 'shop full-page' });
    m.setAttribute('aria-label', 'Field Shop');
    const stage = $('.sp-stage', m);
    const hold = { uids: new Set(), bag: 0 };
    let tab = null, lastFocus = null, confirm = null, sel = null, pack = null, railKey = '', shown = S.money;
    const live = () => m.isConnected && UI.S === S && S.phase === 'shop';
    const focus = el => { if (el && !UI.touch) el.focus({ preventScroll: true }); };
    const floor = () => $('.sp-floor', stage);
    const rect = el => {
      const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect();
      const x = r.left - s.left, y = r.top - s.top;
      return { x, y, w: r.width, h: r.height, cx: x + r.width / 2, cy: y + r.height / 2 };
    };

    // ---------------------------------------------------------------- money and the floor
    function count(el, to, ms) {
      const from = el._v == null ? to : el._v, token = el._t = (el._t || 0) + 1;
      if (!motion() || from === to) { el._v = to; el.textContent = ML.fmt(to); return; }
      const t0 = performance.now();
      const step = t => {
        if (el._t !== token) return;
        const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
        el._v = Math.round(from + (to - from) * e);
        el.textContent = ML.fmt(el._v);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      setTimeout(() => { if (el._t === token) { el._v = to; el.textContent = ML.fmt(to); } }, ms + 120);
    }
    function showMoney() {
      const from = shown, to = S.money;
      shown = to;
      $$('.sp-cash', m).forEach(c => {
        c.classList.toggle('sp-rich', to > 999);
        const b = $('b', c);
        if (b._v == null) b._v = from;
        count(b, to, 460);
      });
      const w = $('.sp-floor .sp-cash', stage);
      if (from === to || !w || !motion()) return;
      FX.pop(w, 'sp-bump', 330);
      const p = FX.centre(w), d = to - from;
      FX.float((d < 0 ? '−$' : '+$') + Math.abs(d), p.x, p.y + 46, d < 0 ? 'bad' : 'money', { rise: 30, dur: 820 });
    }
    function renderRail() {
      const box = $('.sp-owned', stage);
      if (!box) return;
      const key = [S.jokers.map(j => j.id + j.uid), S.tools.map(t => t.id + t.uid), S.bag.length - hold.bag, [...hold.uids]].join('|');
      if (key === railKey) return;
      railKey = key;
      box.innerHTML = rail(S, hold);
    }
    function refresh() {
      $$('.sp-floor [data-slot]', stage).forEach(slot => {
        const [kind, kk] = slot.dataset.slot.split(':'), k = +kk, o = offerOf(S, kind, k);
        if (!o) return;
        const issue = E.shopIssue(S, kind, k);
        slot.classList.toggle('sp-sold', !!o.sold);
        slot.classList.toggle('sp-short', issue === 'money');
        slot.classList.toggle('sp-full', issue === 'jokers' || issue === 'tools');
        $('[data-sel]', slot).disabled = !!o.sold;
      });
      const rr = $('[data-act="reroll"]', stage), cost = E.rerollCost(S);
      if (rr) { $('.sp-rr', rr).textContent = '$' + cost; rr.classList.toggle('sp-short', S.money < cost); }
      renderRail();
      showMoney();
      if (sel) placeTip();
    }
    function settle() { UI.save(); UI.renderDock(); UI.renderHud(); }

    // ---------------------------------------------------------------- selecting
    function placeTip(pop) {
      const tip = $('.sp-tip', stage);
      if (!sel || !tip) return;
      const [kind, k] = sel.dataset.slot.split(':');
      tip.innerHTML = tipHtml(S, kind, +k);
      tip.hidden = false;
      const box = rect($('[data-sel]', sel)), W = stage.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
      const lift = box.h * .06 + 12;
      const above = kind !== 'voucher' && box.y - lift - th > 6;
      const x = Math.max(8, Math.min(W - tw - 8, box.cx - tw / 2));
      tip.style.left = x + 'px';
      tip.style.top = (above ? box.y - lift - th : box.y + box.h + 14) + 'px';
      tip.dataset.side = above ? 'top' : 'bottom';
      tip.style.setProperty('--ax', Math.max(20, Math.min(tw - 20, box.cx - x)) + 'px');
      if (pop && motion()) FX.pop(tip, 'sp-pop', 320);
    }
    function select(slot) {
      if (sel === slot) { deselect(); SFX.ui(); return; }
      deselect(true);
      sel = slot;
      slot.classList.add('sp-on');
      const t = $('.sp-tag', slot);
      t.tabIndex = 0; t.removeAttribute('aria-hidden');
      placeTip(true);
      const [kind, k] = slot.dataset.slot.split(':');
      SFX.select(kind === 'joker' ? 3 + +k : kind === 'pack' ? 1 + +k : 5); FX.haptic(8);
      focus(t);
    }
    function deselect(quiet) {
      if (!sel) return;
      const slot = sel;
      sel = null;
      slot.classList.remove('sp-on');
      const t = $('.sp-tag', slot);
      if (t) { t.tabIndex = -1; t.setAttribute('aria-hidden', 'true'); }
      $('.sp-tip', stage).hidden = true;
      if (!quiet) focus($('[data-sel]', slot));
    }
    function reject(el, message) {
      SFX.bad(); FX.haptic([12, 40, 12]);
      if (el) FX.pop(el, 'sp-no', 420);
      const line = sel && $('.sp-tip strong', stage);
      if (line) FX.pop(line, 'sp-alert', 520);
      else if (message) UI.toast(message, 'warn', 2200);
    }

    // ---------------------------------------------------------------- buying
    function purchase(slot) {
      const [kind, kk] = slot.dataset.slot.split(':'), k = +kk;
      const issue = E.shopIssue(S, kind, k);
      if (issue) { reject(slot, why(S, kind, k, issue)); return; }
      if (kind === 'pack') { openPack(slot, k); return; }
      const res = E.buy(S, kind, k);
      if (!res.ok) { reject(slot, why(S, kind, k, res.why)); return; }
      SFX.buy(); FX.haptic(15);
      if (kind === 'joker') {
        const card = $('.sp-card', slot), from = rect(card);
        deselect(true);
        hold.uids.add(res.uid);
        slot.classList.add('sp-sold'); FX.pop(slot, 'sp-slam', 760); dust(slot);
        refresh(); settle();
        focus($('.sp-menu', stage));
        flyJoker(card, from, res.uid, slot);
      } else redeem(slot, res.id);
    }
    async function flyJoker(card, from, uid, slot) {
      const land = () => {
        hold.uids.delete(uid);
        if (!live()) return;
        renderRail();
        const mini = $(`.sp-mini[data-uid="${uid}"]`, stage);
        if (mini && motion()) { FX.pop(mini, 'sp-land', 540); sparkle(mini, '#ffd450', 16); }
        SFX.joker(3); FX.haptic(10);
      };
      const mini = $(`.sp-mini[data-uid="${uid}"]`, stage);
      if (!motion() || !mini) { land(); return; }
      const ghost = document.createElement('div');
      ghost.className = 'sp-ghost ' + ([...slot.classList].find(c => /^sp-(red|violet|blue)$/.test(c)) || '');
      const copy = card.cloneNode(true);
      delete copy.dataset.sel; copy.tabIndex = -1; copy.setAttribute('aria-hidden', 'true');
      ghost.appendChild(copy);
      Object.assign(ghost.style, { left: from.x + 'px', top: from.y + 'px', width: from.w + 'px', height: from.h + 'px' });
      stage.appendChild(ghost);
      const to = rect(mini), dx = to.cx - from.cx, dy = to.cy - from.cy, s = to.h / from.h;
      SFX.whoosh();
      await play(ghost, [
        { transform: 'none' },
        { transform: `translateY(${-from.h * .13}px) rotate(-7deg) scale(1.13)`, offset: .22 },
        { transform: `translate(${dx * .5}px,${dy * .5 - from.h * .38}px) rotate(10deg) scale(${(1 + s) / 2})`, offset: .62 },
        { transform: `translate(${dx}px,${dy}px) rotate(0deg) scale(${s})` },
      ], { duration: 780, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' });
      ghost.remove();
      land();
    }
    async function redeem(slot, id) {
      const V = ML.VOUCHERS[id], t = $('.sp-ticket', slot);
      const done = () => {
        deselect(true);
        slot.classList.add('sp-sold');
        refresh(); settle();
        if (!motion()) { UI.toast(`${V.name}: ${V.desc}.`, 'gold'); return; }
        FX.pop(slot, 'sp-slam', 760); dust(slot, 160);
        const p = FX.centre(t);
        sparkle(t, '#ffd450', 34);
        FX.float(V.desc + '!', p.x - 20, p.y - 6, 'money', { rise: 44, dur: 1300 });
        SFX.joker(6); FX.haptic([10, 30, 20]);
      };
      if (!motion()) { done(); return; }
      const r = t.getBoundingClientRect(), seam = r.left + r.width * .759;
      for (let k = 0; k < 4; k++) {
        FX.burst(seam, r.top + r.height * (.16 + k * .22), ['#fff4cf', '#ffcf6e', '#f05a46'], 5,
          { speed: 130, up: 40, life: .42, size: 4, angle: 0, spread: 2.4 });
      }
      SFX.rustle(5); FX.haptic(18);
      slot.classList.add('sp-tear');
      const fall = play($('.sp-stubwrap', slot), [
        { transform: 'none' },
        { transform: 'translate(1%,2%) rotate(6deg)', offset: .26 },
        { transform: 'translate(5%,30%) rotate(17deg)', opacity: 1, offset: .55 },
        { transform: 'translate(10%,160%) rotate(36deg)', opacity: 0 },
      ], { duration: 640, easing: 'cubic-bezier(.45,0,.65,1)', fill: 'forwards' });
      await new Promise(res => setTimeout(res, 230));
      if (!live()) return;
      done();
      const a = await fall;
      slot.classList.remove('sp-tear');
      if (a) a.cancel();
    }

    // ---------------------------------------------------------------- booster packs: pay, rip, pick
    function openPack(slot, k) {
      const res = E.openPack(S, k);
      if (!res.ok) { reject(slot, why(S, 'pack', k, res.why)); return; }
      UI.save();
      const img = $('.sp-packet img', slot), from = img ? rect(img) : null;
      deselect(true);
      SFX.buy(); FX.haptic(15);
      refresh();
      unwrap(k, from);
    }
    async function unwrap(k, from) {
      const o = S.shop.packs[k], glow = glows[o.id];
      const slot = $(`[data-slot="pack:${k}"]`, stage);
      if (slot) slot.classList.add('sp-out');
      deselect(true);
      floor().inert = true;
      stage.insertAdjacentHTML('beforeend', packHtml(o));
      const ov = $('.sp-burst', stage), wrap = $('.sp-wrap', ov), cards = $$('.sp-pc', ov);
      const P = pack = { k, ov, cards, choice: -1, ready: false, fast: false, taking: false, anims: new Set() };
      const gone = () => !ov.isConnected || pack !== P;
      const run = (el, frames, opts) => {
        if (!el || !el.animate) return Promise.resolve(null);
        const a = el.animate(frames, opts);
        if (P.fast) a.playbackRate = 5;
        P.anims.add(a);
        const end = () => { P.anims.delete(a); return a; };
        return a.finished.then(end, end);
      };
      const pause = ms => new Promise(res => setTimeout(res, P.fast ? 0 : ms));
      if (!motion()) {
        ov.classList.add('sp-resume');
        cards.forEach(c => c.classList.remove('sp-down'));
        ready(P);
        return;
      }
      ov.classList.add('sp-in');
      SFX.whoosh();
      if (from) {
        const to = rect(wrap);
        await run(wrap, [
          { transform: `translate(${from.cx - to.cx}px,${from.cy - to.cy}px) scale(${from.h / to.h})` },
          { transform: 'translateY(-3%) rotate(-3deg) scale(1.07)', offset: .72 },
          { transform: 'none' },
        ], { duration: 480, easing: 'cubic-bezier(.3,1.2,.5,1)' });
        if (gone()) return;
        // Three shakes, each harder, while light leaks out of the seam.
        for (let i = 0; i < 3; i++) {
          const a = 3 + i * 3.6, s = 1 + i * .04;
          ov.style.setProperty('--charge', String(i + 1));
          SFX.rustle(2 + i * 3); FX.haptic(8 + i * 9);
          const r = wrap.getBoundingClientRect();
          FX.burst(r.left + r.width / 2, r.top + r.height * .17, [glow, '#ffffff'], 4 + i * 5,
            { speed: 150 + i * 80, up: 90, life: .42, size: 4 + i, jitter: r.width * .55, shape: 'spark' });
          await run(wrap, [
            { transform: `scale(${s})` },
            { transform: `translateX(${-a * .5}px) rotate(${-a}deg) scale(${s + .02})` },
            { transform: `translateX(${a * .5}px) rotate(${a}deg) scale(${s + .03})` },
            { transform: `translateX(${-a * .3}px) rotate(${-a * .5}deg) scale(${s + .02})` },
            { transform: `scale(${s})` },
          ], { duration: 300 - i * 35, easing: 'ease-in-out' });
          if (gone()) return;
          await pause(120 - i * 35);
        }
        // Rip it open.
        ov.classList.add('sp-rip');
        SFX.whoosh(); SFX.pop(3); SFX.joker(8); FX.haptic([20, 30, 45]);
        const c = FX.centre(wrap);
        FX.ring(c.x, c.y, glow, 150, .5, 9);
        FX.burst(c.x, c.y, [glow, '#ffffff', '#ffe066'], 48, { speed: 520, up: 80, life: .75, size: 8 });
        FX.burst(c.x, c.y, '#ffffff', 16, { speed: 720, up: 0, g: 0, life: .3, size: 10, shape: 'spark' });
        run($('.sp-flash', ov), [{ opacity: 0 }, { opacity: .92, offset: .22 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
        run(ov, [{ transform: 'none' }, { transform: 'translate(4px,-3px)' }, { transform: 'translate(-4px,3px)' },
          { transform: 'translate(2px,1px)' }, { transform: 'none' }], { duration: 240 });
        run($('i', wrap), [{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: .55 },
          { transform: 'scaleX(1) scaleY(6)', opacity: 0 }], { duration: 230, fill: 'forwards' });
        run($('.sp-top', wrap), [{ transform: 'none' }, { transform: 'translate(48%,-70%) rotate(40deg)', opacity: 0 }],
          { duration: 560, delay: 80, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
        run($('.sp-bot', wrap), [{ transform: 'none' }, { transform: 'translateY(24%) scale(.86)', opacity: 0 }],
          { duration: 440, delay: 150, easing: 'ease-in', fill: 'forwards' });
        await pause(130);
        if (gone()) return;
      } else ov.classList.add('sp-resume');
      // The cards fly out face down and fan, then turn over one by one.
      const fan = $('.sp-fan', ov), c0 = rect(from ? wrap : fan);
      ov.classList.add('sp-deal');
      cards.forEach((card, i) => {
        const r = rect(card);
        run($('.sp-pc-in', card), [
          { transform: `translate(${c0.cx - r.cx}px,${c0.cy - r.cy}px) scale(.3) rotate(${(1 - i) * 30}deg)`, opacity: 0 },
          { opacity: 1, offset: .25 },
          { transform: 'none', opacity: 1 },
        ], { duration: 540, delay: i * 85, easing: 'cubic-bezier(.3,1.3,.45,1)', fill: 'backwards' });
      });
      SFX.rustle(4);
      await pause(480);
      if (gone()) return;
      const flipCard = async (card, i) => {
        const inner = $('.sp-pc-in', card);
        SFX.joker(2 + i * 3); FX.haptic(7);
        const half = await run(inner, [{ transform: 'perspective(800px) rotateY(0deg)' },
          { transform: 'perspective(800px) rotateY(90deg) scale(1.06)' }], { duration: 110, easing: 'ease-in', fill: 'forwards' });
        if (gone()) return;
        card.classList.remove('sp-down');
        card.classList.add('sp-shine');
        const back = run(inner, [{ transform: 'perspective(800px) rotateY(-90deg) scale(1.06)' },
          { transform: 'perspective(800px) rotateY(10deg) scale(1.04)', offset: .62 }, { transform: 'none' }],
        { duration: 300, easing: 'ease-out' });
        if (half) half.cancel();
        const p = FX.centre(card);
        FX.burst(p.x, p.y, [getComputedStyle(card).getPropertyValue('--foil').trim() || glow, '#fff8de'], 14,
          { speed: 220, up: 70, life: .45, size: 5 });
        await back;
      };
      await Promise.all(cards.map((card, i) => pause(i * 200).then(() => gone() ? null : flipCard(card, i))));
      if (gone()) return;
      ready(P);
    }
    function ready(P) {
      if (!P.ov.isConnected) return;
      P.anims.forEach(a => a.finish());
      P.ready = true;
      P.cards.forEach(c => c.classList.remove('sp-down'));
      P.ov.classList.add('sp-deal', 'sp-ready');
      focus(P.cards[0]);
    }
    function packClick(e) {
      const P = pack;
      if (!P || P.taking) return;
      if (!P.ready) {
        if (!P.fast) { P.fast = true; P.anims.forEach(a => { a.playbackRate = 5; }); }
        return;
      }
      const card = e.target.closest('[data-pick]');
      if (card) choose(P, card);
      else if (e.target.closest('[data-take]')) take(P);
    }
    function choose(P, card) {
      const i = +card.dataset.pick;
      if (P.choice === i) return;
      P.choice = i;
      P.cards.forEach(c => c.setAttribute('aria-pressed', String(c === card)));
      P.ov.classList.add('sp-picking');
      const o = S.shop.packs[P.k], id = o.choices[i], mine = o.id === 'mine';
      const R = mine ? ML.MINES[id] : ML.GOODS[id];
      const say = $('.sp-say', P.ov);
      say.innerHTML = `<b>${R.name}</b><p>${R.desc}</p><small>${mine
        ? `Goes in your bag · ${S.bag.length + 1} mines`
        : `Goes in a tool slot · ${ML.NUM_NAMES[o.survey]} level up too`}</small>`;
      const take = $('[data-take]', P.ov);
      take.disabled = false;
      take.textContent = 'Take ' + R.name;
      if (motion()) { FX.pop(say, 'sp-bump', 320); sparkle(card, card.style.getPropertyValue('--foil') || '#ffe066', 10); }
      SFX.select(i + 2); FX.haptic(8);
    }
    async function take(P) {
      const o = S.shop.packs[P.k], mine = o.id === 'mine';
      if (P.choice < 0) { SFX.bad(); FX.pop($('.sp-say', P.ov), 'sp-no', 420); return; }
      const res = E.pickPack(S, P.k, P.choice);
      if (!res.ok) { SFX.bad(); UI.toast(issues[res.why] || 'Pick a card first.', 'warn'); return; }
      P.taking = true;
      UI.save();
      const uid = mine ? 0 : S.tools[S.tools.length - 1].uid;
      if (mine) hold.bag++; else hold.uids.add(uid);
      renderRail();
      SFX.buy(); FX.haptic([12, 20, 24]);
      const card = P.cards[P.choice], foil = card.style.getPropertyValue('--foil') || '#ffe066';
      const finish = () => {
        if (mine) hold.bag--; else hold.uids.delete(uid);
        if (P.ov.isConnected) P.ov.remove();
        if (pack === P) pack = null;
        if (!live()) return;
        floor().inert = false;
        const slot = $(`[data-slot="pack:${P.k}"]`, stage);
        if (slot) slot.classList.remove('sp-out');
        refresh(); settle();
        if (slot && motion()) { FX.pop(slot, 'sp-slam', 760); dust(slot, 140); }
        const target = mine ? $('.sp-bagc', stage) : $(`.sp-mini[data-uid="${uid}"]`, stage);
        const words = mine ? `+1 ${ML.MINES[res.pick].short} mine` : `${ML.NUM_NAMES[o.survey]} now level ${S.levels[o.survey]}`;
        if (target && motion()) {
          FX.pop(target, 'sp-land', 540); sparkle(target, foil, 18);
          const p = FX.centre(target);
          FX.float(words, Math.min(p.x, innerWidth - 90), p.y - 26, 'money', { rise: 36, dur: 1200 });
        } else UI.toast(mine ? `${ML.MINES[res.pick].name} added · ${S.bag.length} mines` : `${ML.GOODS[res.pick].name} added · ${words}`, 'gold');
        SFX.joker(5); FX.haptic(12);
        focus($('.sp-menu', stage));
      };
      if (!motion()) { finish(); return; }
      const run = (el, frames, opts) => play(el, frames, opts);
      P.ov.classList.add('sp-leave');
      P.cards.forEach(c => {
        if (c === card) return;
        const p = FX.centre(c);
        FX.burst(p.x, p.y, ['#d9c7ff', '#8f7aa8', '#ffffff'], 12, { speed: 170, up: 40, life: .5, size: 5, jitter: 44 });
        run($('.sp-pc-in', c), [{ transform: 'none', opacity: 1 },
          { transform: `translateY(22%) scale(.66) rotate(${+c.dataset.pick < P.choice ? -18 : 18}deg)`, opacity: 0 }],
        { duration: 380, easing: 'ease-in', fill: 'forwards' });
      });
      const target = mine ? $('.sp-bagc .sp-bagi', stage) : $(`.sp-mini[data-uid="${uid}"]`, stage);
      if (target) {
        const now = getComputedStyle(card).transform, base = now === 'none' ? '' : now;
        const from = rect(card), to = rect(target);
        const dx = to.cx - from.cx, dy = to.cy - from.cy, s = Math.max(.12, to.h / from.h);
        card.style.transition = 'none';
        await run(card, [
          { transform: now },
          { transform: `${base} translateY(-7%) scale(1.14)`, offset: .2 },
          { transform: `translate(${dx * .45}px,${dy * .45 - 70}px) ${base} scale(${(1 + s) / 2}) rotate(-10deg)`, offset: .55 },
          { transform: `translate(${dx}px,${dy}px) ${base} scale(${s}) rotate(12deg)`, opacity: .9 },
        ], { duration: 820, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' });
      } else await new Promise(res => setTimeout(res, 300));
      finish();
    }

    // ---------------------------------------------------------------- reroll and the drawer
    function reroll(btn) {
      const cost = E.rerollCost(S);
      if (!E.reroll(S)) { reject(btn, `Need $${cost - S.money} more to reroll.`); return; }
      deselect(true);
      SFX.whoosh(); FX.haptic(10);
      const row = $('.sp-jokers', stage);
      if (motion()) {
        const r = rect(row), ghost = row.cloneNode(true);
        ghost.classList.remove('sp-redeal');
        $$('[data-slot],[data-sel],[data-buy]', ghost).forEach(el => { delete el.dataset.slot; delete el.dataset.sel; delete el.dataset.buy; });
        ghost.classList.add('sp-ghostrow'); ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
        Object.assign(ghost.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
        stage.appendChild(ghost);
        Promise.all([...ghost.children].map((c, i) => play(c, [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${i ? 8 : -8}%,-6%) rotate(${i ? 6 : -6}deg)`, opacity: 1, offset: .3 },
          { transform: `translate(${i ? 70 : -70}%,55%) rotate(${i ? 38 : -38}deg) scale(.7)`, opacity: 0 },
        ], { duration: 420, delay: i * 50, easing: 'cubic-bezier(.5,0,.75,.4)', fill: 'forwards' }))).then(() => ghost.remove());
        row.classList.remove('sp-redeal'); void row.offsetWidth;
        row.classList.add('sp-redeal');
        setTimeout(() => row.classList.remove('sp-redeal'), 1100);
        setTimeout(() => SFX.joker(1), 260); setTimeout(() => SFX.joker(3), 360);
      }
      row.innerHTML = S.shop.jokers.map(joker).join('');
      refresh(); settle();
    }
    function panel(html) {
      const sheet = $('.sp-sheet', stage);
      if (sheet) sheet.innerHTML = html;
      else {
        lastFocus = document.activeElement;
        floor().inert = true;
        stage.insertAdjacentHTML('beforeend', `<div class="sp-sheet">${html}</div>`);
      }
      confirm = null;
      focus($('[data-act="back"]', stage));
    }
    function back() {
      const sheet = $('.sp-sheet', stage);
      if (sheet) sheet.remove();
      floor().inert = false;
      tab = null; confirm = null;
      focus(lastFocus);
    }
    function showTab(name, scroll = 0) {
      tab = name;
      panel(drawer(S, name));
      $('.sp-list', stage).scrollTop = scroll;
      focus($(`nav [data-panel="${name}"]`, stage));
    }
    function redraw() {
      if (tab) { const list = $('.sp-list', stage); showTab(tab, list ? list.scrollTop : 0); }
      refresh(); settle();
    }
    function buyGood(b) {
      const k = +b.dataset.buy.split(':')[1];
      const res = E.buy(S, 'good', k);
      if (!res.ok) { SFX.bad(); UI.toast(issues[res.why] || 'Not right now.', 'warn'); return; }
      const G = ML.GOODS[res.id];
      let message;
      if (res.changed) message = `A plain mine became a ${ML.MINES[G.to].name}.`;
      else if (res.level) message = `${ML.NUM_NAMES[G.n]} now score ${ML.numBase(G.n) * res.level} Chips each.`;
      else if (G.kind === 'mine') message = `${S.bag.length} mines in your bag.`;
      else message = G.kind === 'fuse' ? 'Fuse restored.' : `${G.name} added to tools.`;
      sparkle(b, '#ffbc32'); redraw();
      SFX.buy(); FX.haptic(15); UI.toast(message, 'gold');
    }
    function trade(b, uid) {
      const tools = tab === 'tools', dir = +b.dataset.move;
      if (dir) {
        const move = tools ? E.moveTool : E.moveJoker;
        if (move(S, uid, dir)) { redraw(); SFX.select(dir + 1); }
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
        SFX.sell(); FX.haptic(12);
        if (!motion()) UI.toast(`Sold for $${value}.`, 'gold');
      }
      redraw();
    }

    // ---------------------------------------------------------------- wiring
    stage.innerHTML = stand(S);
    refresh();
    let revealed = false;
    const reveal = () => {
      if (revealed || !live()) return;
      revealed = true;
      stage.classList.remove('sp-loading');
      if (motion()) {
        const f = floor();
        f.classList.add('sp-arrive');
        setTimeout(() => f.classList.remove('sp-arrive'), 1300);
        [180, 300, 420].forEach((ms, i) => setTimeout(() => { if (live()) SFX.select(i * 2); }, ms));
      }
      const pending = E.pendingPack(S);
      if (pending >= 0) unwrap(pending, null);
      else focus($('.sp-menu', stage));
    };
    if (SHOP_ART.every(id => artReady.has(id))) reveal();
    else {
      stage.classList.add('sp-loading');
      UI.warmShop().then(reveal);
      setTimeout(reveal, 2500);
    }
    m.addEventListener('sp-escape', () => { if (sel) { deselect(); SFX.ui(); } });
    const onResize = () => {
      if (!m.isConnected) { removeEventListener('resize', onResize); return; }
      if (sel) placeTip();
    };
    addEventListener('resize', onResize);
    m.addEventListener('click', e => {
      if (!live()) return;
      if (pack) { packClick(e); return; }
      const b = e.target.closest('button');
      if (b && (b.disabled || b.closest('[inert]'))) return;
      const d = b ? b.dataset : {};
      if ($('.sp-sheet', stage)) {
        if (!b) return;
        const row = b.closest('[data-uid]');
        if (d.act === 'back') { back(); SFX.ui(); }
        else if (d.panel) { showTab(d.panel); SFX.ui(); }
        else if (d.buy) buyGood(b);
        else if (row) trade(b, +row.dataset.uid);
        return;
      }
      if (e.target.closest('.sp-tip')) return;
      const slot = e.target.closest('[data-slot]');
      if (slot && slot.classList.contains('sp-tear')) return;
      if (slot && d.buy && slot === sel) { purchase(slot); return; }
      if (slot && !slot.classList.contains('sp-sold') && !slot.classList.contains('sp-out')) { select(slot); return; }
      if (d.panel) { deselect(true); showTab(d.panel); SFX.ui(); return; }
      if (d.act === 'reroll') { reroll(b); return; }
      if (d.act === 'next') { deselect(true); UI.closeModal(); UI.nextField(); return; }
      if (sel) { deselect(); SFX.ui(); }
    });
  };
})(window.ML = window.ML || {});
