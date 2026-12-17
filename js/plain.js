/* Minelike - the Mining Co. screens: the pause lamp room, the bag's specimen crate, WANTED posters for
   crew, the tool roll, the railway departures board, the safety signs, the Gazette for a win, the
   service record and the DANGER sign over the plunger for the two things you can't undo.
   Each screen is a column of rows drawn at 390 design px with stretchy gaps between them. The column
   fills the space under the HUD (or the whole screen) and only scales down when it can't fit. A tap
   during an entrance finishes it, closing always works at once, and later visits play quicker.
   Looks and timing live in css/plain.css and css/plain-more.css. */
(function (ML) {
  'use strict';
  const E = ML.engine, FX = ML.fx, SFX = ML.sfx, C = ML.CONST, UI = ML.ui;
  const $ = UI.$, $$ = UI.$$;
  const WIDE = matchMedia('(orientation: landscape) and (min-width: 820px) and (min-height: 520px)');
  const seen = new Set();
  const art = (id, cls) => `<img${cls ? ` class="${cls}"` : ''} src="art/${id}.webp" alt="" draggable="false">`;
  const many = (n, one, more) => `${ML.fmt(n)} ${n === 1 ? one : (more || one + 's')}`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const XBOLT = `<button class="ps-x" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="#2b101c" stroke-width="4" stroke-linecap="round"/></svg></button>`;
  const ARROW = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="#351d22" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  // Shared paint for the inline drawings: brass, the helmet and its lamp, trophy gold.
  document.body.insertAdjacentHTML('beforeend', `<svg class="ps-defs" aria-hidden="true" focusable="false"><defs>
    <linearGradient id="psBrass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset=".45" stop-color="#e6b040"/><stop offset="1" stop-color="#9c6418"/></linearGradient>
    <linearGradient id="psHelm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset=".6" stop-color="#ffc21f"/><stop offset="1" stop-color="#e09a10"/></linearGradient>
    <radialGradient id="psLens" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff6b0"/><stop offset="1" stop-color="#ffcf3f"/></radialGradient>
    <linearGradient id="psGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6b0"/><stop offset=".4" stop-color="#ffd23f"/><stop offset="1" stop-color="#d08a10"/></linearGradient>
  </defs></svg>`);

  // ---------------------------------------------------------------- the host
  // o: where ('below' sits under the HUD during a game, otherwise full screen), label, dismiss, onClose,
  //    repeat (how much quicker later visits play), ready (s: from then on taps act normally),
  //    bg / over (full-bleed layers behind and above the stage), kMin (smallest scale before scrolling).
  function open(name, html, o) {
    o = o || {};
    const below = o.where === 'below' && $('#scr-game').classList.contains('on');
    const m = UI.modal(`<i class="ps-probe"></i><div class="ps-bg" aria-hidden="true">${o.bg || ''}</div><div class="ps-size"></div>`
      + `<div class="ps-stage">${html}</div>${o.over ? `<div class="ps-over" aria-hidden="true">${o.over}</div>` : ''}`,
    { cls: `ps ps-${name} ${below ? 'ps-below' : 'ps-full'}`, backCls: 'ps-back', dismiss: o.dismiss, onClose: o.onClose });
    const back = m.parentElement;
    if (o.label) m.setAttribute('aria-label', o.label);
    const stage = $('.ps-stage', m), size = $('.ps-size', m), probe = $('.ps-probe', m);
    const first = !seen.has(name);
    seen.add(name);
    const rate = (first ? 1 : o.repeat || 1) * (FX.speed || 1);
    const s = { m, back, stage, rate, first, k: 1, ready: false };
    s.live = () => back.isConnected && !back.inert;

    // Only plain properties change here (no custom properties on big containers), so fitting doesn't
    // make the browser restyle the whole screen again after its first style pass.
    const sbEls = $$('[data-sb]', stage);
    s.fit = function () {
      if (!back.isConnected) { removeEventListener('resize', s.fit); return; }
      let L = 0, T = 0;
      if (below) {
        if (WIDE.matches) { const h = $('#hud'); if (h) L = Math.max(0, Math.round(h.getBoundingClientRect().right + 12)); }
        else { const h = $('#scr-game .hud-top'); if (h) T = Math.max(0, Math.round(h.getBoundingClientRect().bottom)); }
      }
      m.style.left = L + 'px';
      m.style.top = T + 'px';
      const pc = getComputedStyle(probe);
      const st = below ? 0 : parseFloat(pc.paddingTop) || 0, sb = parseFloat(pc.paddingBottom) || 0;
      const W = m.clientWidth, A = m.clientHeight - st;
      const k0 = Math.min(W / 390, o.kMax || 1.25), kMin = Math.min(k0, o.kMin || 0.8);
      const measure = (k) => {
        const pad = (sb / k).toFixed(1) + 'px';
        stage.style.paddingBottom = pad;
        sbEls.forEach((el) => { if (el.style.getPropertyValue('--ps-sb') !== pad) el.style.setProperty('--ps-sb', pad); });
        stage.style.height = 'auto';
        return stage.offsetHeight;
      };
      let k = k0, need = measure(k);
      if (need * k > A) { k = Math.max(kMin, A / need); need = measure(k); k = Math.max(kMin, Math.min(k0, A / need)); }
      const H = Math.max(need, A / k);
      stage.style.height = H.toFixed(1) + 'px';
      stage.style.transform = `translate(${((W - 390 * k) / 2).toFixed(1)}px, ${st.toFixed(1)}px) scale(${k.toFixed(4)})`;
      const scroll = H * k > A + 1;
      m.classList.toggle('ps-scroll', scroll);
      size.style.height = scroll ? Math.ceil(H * k + st) + 'px' : '0px';
      s.k = k;
    };
    s.fit();
    addEventListener('resize', s.fit);

    // Entrance timing: later visits and a faster game speed run the same show quicker.
    if (rate !== 1 && m.getAnimations) {
      for (const a of m.getAnimations({ subtree: true })) {
        const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : null;
        if (t && t.iterations !== Infinity) a.playbackRate = rate;
      }
    }
    const timers = [];
    s.after = (sec, fn) => { timers.push(setTimeout(() => { if (s.live()) fn(); }, sec * 1000 / rate)); };
    const settle = () => { s.ready = true; m.classList.add('ps-ready'); };
    if (FX.calm) settle(); else s.after(o.ready || 0.8, settle);
    s.skip = function () {
      if (s.ready) return;
      timers.splice(0).forEach(clearTimeout);
      if (m.getAnimations) {
        for (const a of m.getAnimations({ subtree: true })) {
          const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
          if (t && t.endTime !== Infinity) { try { a.finish(); } catch (e) { /* already done */ } }
        }
      }
      settle();
    };
    // A tap during the entrance finishes it (and is used up), except on close controls, which always work.
    let skippedAt = -1e9;
    back.addEventListener('pointerdown', (e) => {
      if (s.ready || !s.live() || e.target.closest('[data-act="close"]')) return;
      s.skip(); skippedAt = performance.now();
    }, true);
    back.addEventListener('click', (e) => {
      if (performance.now() - skippedAt < 450) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    return s;
  }

  // Tap twice for anything you can't undo: the first tap swaps the words and gives the button a shake.
  function twice(btn, armed, fn) {
    const lab = btn.querySelector('[data-lab]') || btn, old = lab.innerHTML;
    let on = false, t = 0;
    btn.addEventListener('click', () => {
      if (on) { clearTimeout(t); on = false; fn(); return; }
      on = true; lab.innerHTML = armed; btn.classList.add('ps-armed');
      SFX.select(1); FX.haptic(12);
      if (btn.animate && !FX.calm) btn.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px) rotate(-1deg)' }, { transform: 'translateX(4px) rotate(1deg)' }, { transform: 'translateX(0)' }], { duration: 300, composite: 'add' });
      t = setTimeout(() => { on = false; lab.innerHTML = old; btn.classList.remove('ps-armed'); }, 3000);
    });
  }
  // Centre of an element in stage coordinates (offsets ignore the stage's own scale).
  function centreIn(el, root) {
    let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
    for (let n = el; n && n !== root; n = n.offsetParent) { x += n.offsetLeft + (n.offsetParent ? n.offsetParent.clientLeft : 0); y += n.offsetTop + (n.offsetParent ? n.offsetParent.clientTop : 0); }
    return { x, y };
  }

  // ---------------------------------------------------------------- pause: the lamp room
  const LAMP = `<svg viewBox="0 0 128 150" aria-hidden="true">
    <circle cx="64" cy="8" r="7" fill="url(#psBrass)" stroke="#2b101c" stroke-width="3"/>
    <path d="M64 12v14a9 9 0 1 1-9 9" fill="none" stroke="#2b101c" stroke-width="7" stroke-linecap="round"/>
    <path d="M64 12v14a9 9 0 1 1-9 9" fill="none" stroke="url(#psBrass)" stroke-width="3" stroke-linecap="round"/>
    <path d="M60 44c-30 4-48 26-49 58h106c-1-32-24-56-57-58z" fill="url(#psHelm)" stroke="#2b101c" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M56 46c-4 18-4 38-2 56M72 46c4 18 4 38 2 56" stroke="#e8a412" stroke-width="7" fill="none"/>
    <path d="M30 68c6-10 14-16 24-19" stroke="#fff6b8" stroke-width="5" stroke-linecap="round" fill="none" opacity=".8"/>
    <rect x="3" y="98" width="122" height="17" rx="8.5" fill="url(#psHelm)" stroke="#2b101c" stroke-width="4.5"/>
    <circle cx="64" cy="78" r="21" fill="#3a2a2a" stroke="#2b101c" stroke-width="4"/>
    <circle cx="64" cy="78" r="15" fill="url(#psLens)"/><circle cx="58" cy="72" r="4.5" fill="#fff"/></svg>`;
  const HOOK = `<svg viewBox="0 0 30 40" aria-hidden="true"><circle cx="15" cy="7" r="6" fill="url(#psBrass)" stroke="#2b101c" stroke-width="3"/>
    <path d="M15 12v10a6 6 0 1 0 6 6" fill="none" stroke="#2b101c" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M15 12v10a6 6 0 1 0 6 6" fill="none" stroke="url(#psBrass)" stroke-width="2.8" stroke-linecap="round"/></svg>`;
  const MUG = `<svg class="pz-steam" viewBox="0 0 26 36" aria-hidden="true"><path d="M8 34c-6-6 6-10 0-17s6-10 2-16M18 34c-5-6 5-9 0-15" fill="none" stroke="#fff4e0" stroke-width="3" stroke-linecap="round"/></svg>
    <svg viewBox="0 0 46 50" aria-hidden="true"><path d="M34 18h4a7 7 0 0 1 0 14h-4" fill="none" stroke="#2b101c" stroke-width="7"/><path d="M34 18h4a7 7 0 0 1 0 14h-4" fill="none" stroke="#e8e0d0" stroke-width="3.5"/>
    <path d="M5 12h31v28a8 8 0 0 1-8 8H13a8 8 0 0 1-8-8z" fill="#f4efe4" stroke="#2b101c" stroke-width="3.5"/><path d="M5 22h31" stroke="#4f8fd8" stroke-width="5"/><ellipse cx="20.5" cy="12.5" rx="15" ry="3.5" fill="#6b3a20" stroke="#2b101c" stroke-width="3"/></svg>`;
  const PLAY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l12 8-12 8z" fill="#efff98" stroke="#2b101c" stroke-width="2.4" stroke-linejoin="round"/></svg>`;

  // Brass hooks on the wall above each tag. They stay put while the tags swing in under them.
  // All the measuring happens before any hook goes in, so the layout is worked out once.
  function hang(m) {
    const spots = [];
    $$('.pz-tag', m).forEach((t) => {
      (t.classList.contains('two') ? [0.16, 0.84] : [0.5]).forEach((f) => spots.push([t.parentElement, t.offsetLeft + t.offsetWidth * f, t.offsetTop - 24]));
    });
    spots.forEach(([row, x, y]) => {
      const h = document.createElement('i');
      h.className = 'pz-hook';
      h.innerHTML = HOOK;
      h.style.left = x.toFixed(1) + 'px';
      h.style.top = y + 'px';
      row.appendChild(h);
    });
  }

  UI.openMenu = function () {
    if (UI.busy) return;
    const S = UI.S; if (!S) return;
    const s = open('pause', `
      <div class="ps-row pz-top">
        <div class="pz-lamp" aria-hidden="true">${LAMP}</div>
        <div class="pz-sign"><i class="ps-nail" style="left:12px"></i><i class="ps-nail" style="right:12px"></i>
          <b class="ps-o2" role="heading" aria-level="2">On break</b><em>${esc(ML.mapFor(S.map).name)}<i>Run seed ${esc(S.seed)}</i></em><i class="pz-chip"></i></div>
      </div>
      <i class="ps-gap" style="--g0:4px;--g1:30px"></i>
      <div class="ps-row pz-r1"><button class="pz-tag pz-go two" data-act="close"><span><b>Back to work</b><small>Pick up where you left off</small></span><span class="pz-arr">${PLAY}</span></button></div>
      <i class="ps-gap" style="--g0:4px;--g1:26px"></i>
      <div class="ps-row pz-r2"><button class="pz-tag pz-help" data-act="help">${art('book')}<b>How to play</b></button><button class="pz-tag pz-set" data-act="settings">${art('gear')}<b>Settings</b></button></div>
      <i class="ps-gap" style="--g0:4px;--g1:26px"></i>
      <div class="ps-row pz-r3"><button class="pz-tag pz-off two" data-act="title">${art('moon')}<span><b>Clock off</b><small>Save and go to the title screen</small></span><span class="pz-no" aria-hidden="true">NO. 07</span></button></div>
      <i class="ps-push" style="--g0:10px"></i>
      <div class="ps-row pz-bot"><i class="pz-tape"></i>
        <button class="pz-tag pz-quit two" data-act="abandon">${art('bomb')}<span data-lab><b>Quit this run</b><small>Tap twice.<br>It's lost for good.</small></span></button>
        <div class="pz-mug" aria-hidden="true">${MUG}</div><div class="pz-mole" data-sb aria-hidden="true">${art('wink')}</div>
      </div>`, { where: 'below', label: 'Paused', repeat: 1.8, ready: 0.8, bg: '<i class="pz-glow"></i>' });
    hang(s.m);
    SFX.whoosh();
    [0.55, 0.68, 0.9].forEach((t) => s.after(t, () => SFX.tick()));
    $('[data-act="help"]', s.m).onclick = () => UI.openHelp(UI.openMenu);
    $('[data-act="settings"]', s.m).onclick = () => UI.openSettings(UI.openMenu);
    $('[data-act="title"]', s.m).onclick = () => { UI.save(); UI.closeModal(); UI.stopTimer(); UI.S = null; UI.toTitle(); };
    twice($('[data-act="abandon"]', s.m), '<b>Tap again</b><small>This run is lost<br>for good.</small>', () => { UI.closeModal(); UI.abandon(); });
  };

  // ---------------------------------------------------------------- bag: the specimen crate
  const BLURB = {
    plain: '+1 Mult when it goes off.', gold: '+1 Mult and +$3 when it goes off.', glass: 'x2 Mult. 1 in 4 shatters for good.',
    steel: '+1 Mult. Never costs a fuse.', lucky: '+1 Mult. May add +5 Mult or pay $10.', twin: 'Goes off twice.',
  };
  const WAVE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15.5c2-2.4 4-2.4 6 0s4 2.4 6 0" fill="none" stroke="#a1887f" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="8.6" r="1.8" fill="#a1887f"/></svg>`;
  const BRACKETS = ['left:-3px;top:-3px;border-radius:10px 0 6px 0', 'right:-3px;top:-3px;border-radius:0 10px 0 6px', 'left:-3px;bottom:-3px;border-radius:0 6px 0 10px', 'right:-3px;bottom:-3px;border-radius:6px 0 10px 0']
    .map((st) => `<i class="bg-brk" style="${st}"></i>`).join('');

  UI.openBag = function () {
    const S = UI.S; if (!S) return;
    const counts = E.bagCounts(S), R = E.rules(S);
    const types = ML.MINE_ORDER.filter((t) => counts[t] > 0 || t === 'plain');
    const tilt = [-1.2, 1, 0.8, -1.4, 1.2, -0.6];
    const cubbies = types.map((t, k) => `<div class="bg-slot" style="--d:${(0.4 + k * 0.12).toFixed(2)}s;--r:${tilt[k]}deg">
        <i class="bg-pocket"></i><div class="bg-spec">${ML.mineSvg(t)}</div><span class="bg-n ps-o2">&times;${counts[t]}</span>
        <div class="bg-lab ps-paper"><b>${ML.MINES[t].name}${counts[t] === 1 ? '' : 's'}</b><span>${BLURB[t] || ML.MINES[t].desc}</span></div></div>`).join('');
    const tiles = S.levels.slice(0, 9).map((L, n) => `<div class="bg-tile" style="--k:${n}"><i style="color:${ML.NUM_COLORS[n]}">${n || WAVE}</i>`
      + `<b>${ML.fmt(ML.numBase(n) * L)}</b><span>${n ? 'LV ' + L : 'BLANK'}</span></div>`).join('');
    const fuses = Array.from({ length: S.maxFuses }, (_, i) => ML.icon('fuse', i < S.fuses ? '' : 'off')).join('');
    const s = open('bag', `
      <div class="ps-row bg-top"><div class="bg-sack" aria-hidden="true">${art('bag')}</div>
        <div class="bg-tag ps-kraft"><small>Your bag</small><b role="heading" aria-level="2">${many(S.bag.length, 'mine')}</b><em>Every one is buried in every field.</em></div>${XBOLT}</div>
      <i class="ps-gap" style="--g0:6px;--g1:22px"></i>
      <div class="ps-row bg-crate"><span class="ps-stencil">${esc(ML.mapFor(S.map).name)} &middot; specimens</span>${BRACKETS}<div class="bg-foam">${cubbies}</div></div>
      <i class="ps-gap" style="--g0:10px;--g1:28px"></i>
      <div class="ps-row bg-shelf"><div class="bg-sign">What tiles score<small>Chips per tile you open</small></div><div class="bg-board">${tiles}</div></div>
      <i class="ps-gap" style="--g0:10px;--g1:24px"></i>
      <div class="ps-row bg-plates">
        <div class="bg-plate" style="--d:1.05s">${art('shovel')}<div><b>${many(R.digs, 'dig')}</b><small>a field, plus a<br>free first dig</small></div></div>
        <div class="bg-plate" style="--d:1.12s"><div><b>${S.fuses} of ${S.maxFuses}</b><small>fuses left</small></div><div class="bg-fuses" aria-hidden="true">${fuses}</div></div>
      </div>
      <i class="ps-push" style="--g0:10px"></i>`, { where: 'below', label: `Your bag: ${many(S.bag.length, 'mine')}`, repeat: 1.6, ready: 0.7 });
    // Each mine flies out of the mouth of the sack into its cubby.
    const mouth = { x: 80, y: 70 };
    const specs = $$('.bg-spec', s.m), at = specs.map((el) => centreIn(el, s.stage));
    specs.forEach((el, k) => {
      el.style.setProperty('--dx', Math.round(mouth.x - at[k].x) + 'px');
      el.style.setProperty('--dy', Math.round(mouth.y - at[k].y) + 'px');
      s.after(0.4 + k * 0.12 + 0.58, () => SFX.pop(k + 2));
    });
    SFX.rustle(2);
    s.after(0.9, () => SFX.tick());
  };

  // ---------------------------------------------------------------- crew: the WANTED poster
  const PUFFS = [['left:-12px;top:-10px', -18, -12], ['right:-12px;top:-10px', 18, -12], ['left:-12px;bottom:-10px', -18, 12], ['right:-12px;bottom:-10px', 18, 12]]
    .map(([p, x, y]) => `<i class="wp-puff" style="${p};--px:${x}px;--py:${y}px"></i>`).join('');

  UI.openJoker = function (uid) {
    const S = UI.S; if (!S) return;
    const j = S.jokers.find((x) => x.uid === uid); if (!j) return;
    const J = ML.JOKERS[j.id], R = ML.RARITY[J.rarity], now = J.now ? J.now(S, j) : '', sell = E.sellValue(j);
    const s = open('joker', `
      <div class="ps-row jk-top">${XBOLT}</div>
      <div class="ps-row wp">
        <div class="wp-paper" aria-hidden="true"><i></i></div><i class="wp-fold"></i>
        <div class="wp-h" aria-hidden="true">WANTED</div>
        <div class="wp-rule">${R.name} crew</div>
        <div class="wp-photo">${UI.portrait(j.id)}</div>
        <div class="wp-name" role="heading" aria-level="2">${esc(J.name)}</div>
        <div class="wp-known"><small>KNOWN FOR</small><span class="wp-desc">${J.desc}</span>${now ? `<em>Right now: ${now}</em>` : ''}</div>
        <div class="wp-reward"><small>REWARD<br>IF SOLD</small><b class="ps-o2">$${sell}</b></div>
        <i class="wp-tack"></i>${PUFFS}
      </div>
      <i class="ps-gap" style="--g0:12px;--g1:30px"></i>
      <div class="ps-row lu"><div class="lu-cap"><b>Work order</b>slot 1 goes first &middot; put &times;Mult crew last</div><i class="lu-light"></i><div class="lu-row" role="list" aria-label="Work order"></div></div>
      <i class="ps-gap" style="--g0:10px;--g1:22px"></i>
      <div class="ps-row jk-keys">
        <button class="ps-cream" data-act="left" aria-label="Move left">${ARROW('M15 5l-7 7 7 7')}</button>
        <button class="ps-red" data-act="sell"><span data-lab>Sell for $${sell}<small>tap twice</small></span></button>
        <button class="ps-cream" data-act="right" aria-label="Move right">${ARROW('M9 5l7 7-7 7')}</button>
      </div>
      <i class="ps-push" style="--g0:14px"></i>`, { where: 'full', label: `${J.name}, ${R.name.toLowerCase()} crew`, repeat: 1.6, ready: 0.6 });
    const row = $('.lu-row', s.m), light = $('.lu-light', s.m), L = $('[data-act="left"]', s.m), Rt = $('[data-act="right"]', s.m);
    function lineup(moved) {
      const k = S.jokers.findIndex((x) => x.uid === uid), had = document.activeElement;
      row.innerHTML = Array.from({ length: C.maxJokers }, (_, i) => {
        const x = S.jokers[i];
        return `<div class="lu-slot${i === k ? ' me' : ''}${i === k && moved ? ' moved' : ''}" role="listitem" aria-label="Slot ${i + 1}: ${x ? esc(ML.JOKERS[x.id].name) : 'empty'}">`
          + `${x ? `<div class="lu-card">${UI.portrait(x.id)}</div>` : '<i class="lu-empty"></i>'}<span class="lu-no">${i + 1}</span></div>`;
      }).join('');
      const me = $('.lu-slot.me', row);
      if (me) light.style.left = (row.offsetLeft + me.offsetLeft + me.offsetWidth / 2).toFixed(1) + 'px';
      L.disabled = k <= 0;
      Rt.disabled = k < 0 || k >= S.jokers.length - 1;
      // Reaching the end disables the arrow you just pressed; keep focus inside the poster.
      if (had === L && L.disabled) (Rt.disabled ? $('[data-act="sell"]', s.m) : Rt).focus({ preventScroll: true });
      if (had === Rt && Rt.disabled) (L.disabled ? $('[data-act="sell"]', s.m) : L).focus({ preventScroll: true });
    }
    lineup(false);
    const move = (d) => {
      if (UI.busy || !E.moveJoker(S, uid, d)) return;
      SFX.select(d > 0 ? 2 : 0); FX.haptic(8);
      UI.renderDock(); UI.save();
      lineup(true);
    };
    L.onclick = () => move(-1);
    Rt.onclick = () => move(1);
    let sold = false;
    twice($('[data-act="sell"]', s.m), `Tap again<small>to sell for $${sell}</small>`, () => {
      if (UI.busy || sold || !S.jokers.some((x) => x.uid === uid)) return;
      sold = true;
      const v = E.sell(S, uid);
      SFX.sell(); FX.haptic(20);
      UI.renderDock(); UI.renderHud(); UI.save();
      $('.wp', s.m).classList.add('wp-gone');
      UI.toast(`Sold ${J.name} for $${v}.`, 'gold');
      setTimeout(() => { if (s.live()) UI.closeModal(); }, FX.calm ? 0 : 260);
    });
    SFX.whoosh();
    s.after(0.45, () => { SFX.rustle(5); FX.haptic(10); });
    s.after(0.52, () => SFX.tick(true));
    s.after(0.62, () => SFX.joker(1));
    s.after(0.9, () => SFX.ink(4));
  };

  // ---------------------------------------------------------------- tools: the tool roll
  const FLAG = () => ML.FLAG_SVG.replace('flag-ic', 'ic');
  const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.3 6.6-1.6-4.4 5.3 4.4 5.3-6.6-1.6L12 22l-2.2-6.3-6.6 1.6L7.6 12 3.2 6.7l6.6 1.6z" fill="#ffd23f" stroke="#2b101c" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  const TOOL = {
    probe: { face: '#3f6e8c', sound: 'probe', note: "You pick the tile. Doesn't use a dig.", cells: [0, 0, 0, 0, 'flag', 0, 0, 0, 0] },
    sonar: { sound: 'sonar', note: "You tap the middle of the square. Doesn't use a dig.", cells: [0, 'flag', 0, 0, 0, 0, 'flag', 0, 0] },
    dynamite: { face: '#a8321f', sound: 'lit', note: "You tap the middle of the square. Doesn't use a dig.", cells: ['open', 'mine', 'open', 'open', 'blast', 'open', 'open', 'open', 'mine'] },
    spade: { face: '#7a4e2c', sound: 'spade', note: 'Works at once, on this field only.', cells: null },
    detector: { face: '#3d6b45', sound: 'sonar', note: 'Works at once, after your first dig. Finds mines anywhere on the field.', cells: [0, 'flag', 0, 0, 0, 0, 0, 0, 'flag'] },
    canary: { face: '#b8860b', sound: 'spade', note: 'Works at once, on this field only.', cells: [0, 0, 0, 0, 'mine', 0, 0, 0, 0] },
  };
  const SCREWS = '<i class="sonar-screw" style="left:50%;top:10px"></i><i class="sonar-screw" style="left:50%;top:auto;bottom:0;margin-bottom:5px"></i>'
    + '<i class="sonar-screw" style="left:10px;top:50%"></i><i class="sonar-screw" style="left:auto;right:0;margin-right:5px;top:50%"></i>';
  function toolHero(t, T, G) {
    if (t.id === 'sonar') {
      return `<div class="sonar">${SCREWS}<div class="sonar-face"><i class="sonar-sweep"></i><i class="sonar-blip" style="left:68%;top:34%;--b:1s"></i>`
        + '<i class="sonar-blip" style="left:36%;top:66%;--b:1.55s"></i><i class="sonar-glint"></i></div></div>';
    }
    return `<div class="sonar">${SCREWS}<div class="tl-face" style="--face:${T.face}">${ML.icon(G.icon)}<i class="sonar-glint"></i></div></div>`;
  }
  function toolDiagram(T) {
    if (!T.cells) return '<div class="tl-plus" aria-hidden="true"><b>+1</b><span><i></i><i></i><i></i><i></i><i></i><i></i></span></div>';
    return `<div class="tl-grid" aria-hidden="true">${T.cells.map((c, i) => {
      const f = `style="--f:${(1 + i * 0.05).toFixed(2)}s"`;
      const inner = c === 'flag' ? FLAG() : c === 'mine' ? ML.mineSvg('plain') : c === 'blast' ? STAR : '';
      const cls = [i === 4 ? 'mid' : '', c === 'open' || c === 'mine' || c === 'blast' ? 'open' : ''].join(' ').trim();
      return `<i class="${cls}" ${f}>${inner.replace('<svg', `<svg ${f}`)}</i>`;
    }).join('')}</div>`;
  }

  UI.openTool = function (k) {
    const S = UI.S, t = S && S.tools[k]; if (!t) return;
    if (UI.armedTool === k) { UI.armedTool = -1; UI.renderDock(); UI.toast('Cancelled.'); return; }
    const G = ML.GOODS[t.id], T = TOOL[t.id] || TOOL.probe;
    const pockets = Array.from({ length: C.maxTools }, (_, i) => {
      const o = S.tools[i], P = o && ML.GOODS[o.id];
      return `<div class="tr-pk" style="left:${44 + i * 150}px;--d:${(0.3 + i * 0.12).toFixed(2)}s"><small>0${i + 1}</small>${i === k ? '<i class="tr-ghost"></i>' : ''}<b>${P ? esc(P.name) : 'Empty'}</b></div>`;
    }).join('');
    const peeks = S.tools.map((o, i) => (i === k || i >= C.maxTools) ? '' : `<span class="tr-peek" style="left:${114 + i * 150}px" aria-hidden="true">${ML.icon(ML.GOODS[o.id].icon)}</span>`).join('');
    const s = open('tool', `
      <div class="ps-row tl-top"><div class="tl-hero" aria-hidden="true"><i class="tl-halo"></i>${toolHero(t, T, G)}</div>${XBOLT}</div>
      <div class="ps-row tl-labrow"><div class="tl-label"><b role="heading" aria-level="2">${esc(G.name)}</b><small>Tool &middot; slot ${k + 1} of ${C.maxTools}</small></div></div>
      <i class="ps-gap" style="--g0:8px;--g1:22px"></i>
      <div class="ps-row tl-card ps-kraft">${toolDiagram(T)}<span class="tl-desc">${G.desc}</span><span class="tl-note">${T.note}</span></div>
      <i class="ps-gap" style="--g0:14px;--g1:30px"></i>
      <div class="ps-row tr"><div class="tr-cloth"></div>${peeks}${pockets}<i class="tr-cyl"></i><i class="tr-strap"></i></div>
      <i class="ps-gap" style="--g0:12px;--g1:26px"></i>
      <div class="ps-row tl-keys">
        <button class="ps-cream" data-act="drop"><span data-lab>Throw away<small>tap twice</small></span></button>
        <button class="ps-key" data-act="use">${E.toolNeedsTarget(t.id) ? 'Pick a tile' : 'Use it'}</button>
      </div>
      <i class="ps-push" style="--g0:14px"></i>`, { where: 'full', label: `${G.name}, tool`, repeat: 1.6, ready: 0.55 });
    // The tool jumps up out of its own pocket.
    const hero = $('.tl-hero', s.m), pk = $$('.tr-pk', s.m)[k];
    if (hero && pk) {
      const a = centreIn(hero, s.stage), b = centreIn(pk, s.stage);
      hero.style.setProperty('--fx', Math.round(b.x - a.x) + 'px');
      hero.style.setProperty('--fy', Math.round(b.y - 24 - a.y) + 'px');
    }
    SFX.rustle(1);
    s.after(0.3, () => SFX.whoosh());
    s.after(0.75, () => { const f = SFX[T.sound]; if (f) f(); });
    $('[data-act="use"]', s.m).onclick = () => { UI.closeModal(true); UI.useTool(k); };
    twice($('[data-act="drop"]', s.m), 'Tap again<small>to throw it away</small>', () => { E.dropTool(S, k); SFX.rustle(3); UI.renderDock(); UI.save(); UI.closeModal(); });
  };

  // ---------------------------------------------------------------- field info: the departures board
  const CROWN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18h16l1-10-5 4-4-7-4 7-5-4z" fill="#fff4cf" stroke="#2b101c" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
  const HILLS = `<svg class="db-hills" viewBox="0 0 360 132" preserveAspectRatio="none" aria-hidden="true"><path d="M0 98 L40 70 L70 86 L110 52 L150 84 L190 60 L232 88 L270 48 L310 80 L360 62 V132 H0z" fill="#dfe8c8"/><path d="M0 112 Q60 92 120 108 T240 104 T360 100 V132 H0z" fill="#c9dba8"/></svg>`;
  const FLAPS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
  // Five flaps for a target: 99999 fits as is, bigger ones shorten to 123K, 1.2M, 45B.
  function flap5(n) {
    n = Math.max(0, Math.floor(n || 0));
    if (n < 1e5) return String(n);
    const [v, u] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']].find(([x]) => n >= x);
    const x = n / v;
    return (x < 10 ? x.toFixed(1).replace(/\.0$/, '') : String(Math.floor(x))) + u;
  }

  UI.openFieldInfo = function () {
    const S = UI.S; if (!S) return;
    const F = S.field, R = E.rules(S), at = Math.min(S.ante, C.antes);
    const boss = E.bossOf(S.bosses[S.ante - 1]);
    let seed = 7;
    const rnd = () => FLAPS[(seed = (seed * 31 + 11) % 997) % FLAPS.length];
    const cells = (txt, n, cls, row, col0, right) => '<div class="db-grp" aria-hidden="true">' + [...(right ? txt.padStart(n) : txt.padEnd(n)).slice(0, n)].map((ch, i) => {
      const t = (0.6 + row * 0.15 + (col0 + i) * 0.02).toFixed(3), blank = ch === ' ';
      return `<span class="db-c ${cls}" style="--t:${t}s" data-r="${blank ? '' : rnd()}">${blank ? '' : esc(ch)}</span>`;
    }).join('') + '</div>';
    const rows = [0, 1, 2].map((b) => {
      const done = b < S.blind || (b === S.blind && (S.phase === 'won' || S.phase === 'shop'));
      const now = !done && b === S.blind, target = E.target(S, S.ante, b);
      const st = done ? ['DONE', 'grn'] : now ? ['NOW', 'yel'] : b === 2 ? ['BOSS', 'red'] : ['NEXT', ''];
      return `<div class="db-row${now ? ' now' : ''}" role="listitem" aria-label="${ML.BLINDS[b].name}, target ${ML.fmt(target)}, ${st[0].toLowerCase()}">`
        + `${cells(ML.BLINDS[b].name.toUpperCase(), 11, b === 2 ? 'red' : '', b, 0)}${cells(flap5(target), 5, now ? 'yel' : '', b, 11, true)}${cells(st[0], 4, st[1], b, 16, true)}</div>`;
    }).join('');
    const span = 356 - 60, xAt = (a) => 30 + span * (a - 1) / (C.antes - 1);
    const stops = Array.from({ length: C.antes }, (_, n) => {
      const a = n + 1, cls = [a === at ? 'on' : '', a === C.antes ? 'end' : ''].join(' ');
      return `<i class="db-stop ${cls}" style="left:${xAt(a).toFixed(1)}px;--d:${(0.3 + n * 0.06).toFixed(2)}s">${a === C.antes ? CROWN + '<span>The Motherlode</span>' : a}</i>`;
    }).join('');
    const mines = F.total != null ? F.total : S.bag.length + (F.extra || 0);
    const plaques = [['Mines', ML.fmt(mines), F.extra ? `incl. ${F.extra} extra` : 'your whole bag'], ['Size', `${F.W}&times;${F.H}`, 'tiles'], ['Wrong flag', `&minus;${R.wrongFlag}`, 'Mult each']]
      .map((x, n) => `<div class="db-tile" style="--d:${(1.15 + n * 0.07).toFixed(2)}s"><small>${x[0]}</small><b>${x[1]}</b><span>${x[2]}</span></div>`).join('');
    const ante = S.ante > C.antes ? `Ante ${S.ante} &middot; endless` : `Ante ${S.ante} of ${C.antes}`;
    const s = open('field', `
      <div class="ps-row db-top"><div class="db-head" role="heading" aria-level="2"><b class="ps-o2">Departures</b><small>Minelike<br>mine railway</small></div>${XBOLT}</div>
      <i class="ps-gap" style="--g0:6px;--g1:18px"></i>
      <div class="ps-row db-route">${HILLS}<small>Your run</small><em>${ante}</em><div class="db-track"><i style="--w:${((at - 1) / (C.antes - 1) * 100).toFixed(1)}%"></i></div>`
      + `${stops}<i class="db-cart" style="left:${xAt(at).toFixed(1)}px">${art('cart')}</i></div>
      <i class="ps-gap" style="--g0:30px;--g1:40px"></i>
      <div class="ps-row db-board"><div class="db-cols" aria-hidden="true"><span>FIELD</span><span>TARGET</span><span>STATUS</span></div><div role="list" aria-label="Fields this ante">${rows}</div>`
      + `${boss ? `<div class="db-rule">${ML.icon(boss.icon || 'crown')}<b>${esc(boss.name)}</b><span>${boss.desc}</span></div>` : ''}</div>
      <i class="ps-gap" style="--g0:12px;--g1:24px"></i>
      <div class="ps-row db-plaque">${plaques}</div>
      <i class="ps-gap" style="--g0:12px;--g1:22px"></i>
      <div class="ps-row db-warn"><b>3 fields per ante</b><span>Miss a target and the run ends.</span></div>
      <i class="ps-push" style="--g0:10px"></i>`, { where: 'below', label: `Ante ${S.ante}: fields and targets`, repeat: 1.6, ready: 0.8 });
    SFX.slide();
    for (let n = 0; n < 5; n++) s.after(0.45 + n * 0.21, () => SFX.tick(n % 2 === 1));
    if (boss) s.after(1.2, () => SFX.ink(2));
  };

  // ---------------------------------------------------------------- how to play: safety signs
  const TRI = `<svg class="tri" viewBox="0 0 60 60" aria-hidden="true"><path d="M30 8l24 42H6z" fill="#ffd23f" stroke="#2b101c" stroke-width="3.5" stroke-linejoin="round"/></svg>`;
  const SIGNS = [
    ['#2f8a3a', art('shovel'), 'Tap grass to dig', 'A number counts the mines touching it. Your first dig is free, then you get 5.', 9, -0.8],
    ['#2a5aa8', art('flag'), 'Long-press to flag', 'Or switch to Flag, or right-click. Flags are free.', -12, 0.7],
    ['#2a5aa8', '<span class="hp-num">2</span><span class="hp-tap">2&times;</span>', 'Tap a number twice', 'If all its mines are flagged, it opens every tile around it for one dig.', 11, -0.5],
    ['#e8642e', art('plunger'), 'Detonate when done', 'Each right flag goes off for +1 Mult. Each wrong one costs 2.', -10, 0.6],
    ['#c8352a', TRI + art('bomb', 'hp-bomb'), 'Dig up a mine, lose a fuse', "Lose all 3 and the run ends. You never need to guess: there's always a safe move.", 12, -0.7],
    ['#7a3fb0', art('bag'), 'The mines are yours', 'Your map picks your starting bag, and every field buries the whole bag.', -9, 0.5],
    ['#b06a1c', art('coin'), 'Shop between fields', 'Take a voucher, open a pack or hire crew. The shop menu has supplies and selling.', -11, 0.6],
    ['#2b2a3a', art('trophy'), '3 fields an ante, 8 antes', 'The third field of each ante is a boss with its own rule.', 10, -0.4],
  ];

  UI.openHelp = function (onClose) {
    const s = open('help', `
      <div class="ps-row hp-top"><div class="hp-head" role="heading" aria-level="2"><b class="ps-o2">How to play</b><small>Site<br>rules</small></div>${XBOLT}</div>
      <div class="hp-wall" tabindex="0" aria-label="Site rules">
        <div class="hp-sign big" style="--d:.12s;--r0:-10deg;--rest:-.6deg"><b>THE BIG ONE</b>
          <div class="hp-eq" aria-label="Score equals Chips times Mult"><span class="hp-pill sc">Score</span><i>=</i><span class="hp-pill ch">Chips</span><i>&times;</i><span class="hp-pill mu">Mult</span></div>
          <span>Every tile you open adds its number in Chips (blanks add 1). Beat the target to clear the field.</span></div>
        ${SIGNS.map((g, k) => `<div class="hp-sign" style="--c:${g[0]};--d:${(0.25 + k * 0.11).toFixed(2)}s;--r0:${g[4]}deg;--rest:${g[5]}deg"><span class="hp-pic" aria-hidden="true">${g[1]}</span><div><b>${g[2]}</b><span>${g[3]}</span></div></div>`).join('')}
      </div>
      <div class="ps-row hp-foot"><span class="hp-more" aria-hidden="true"></span><button class="ps-key hp-go" data-act="close">Got it</button></div>`,
    { where: 'below', label: 'How to play', repeat: 1.5, ready: 0.6, onClose, kMin: 0.85 });
    const wall = $('.hp-wall', s.m), more = $('.hp-more', s.m), signs = $$('.hp-sign', s.m);
    // Signs further down the wall swing in as you scroll to them.
    if (!FX.calm && 'IntersectionObserver' in window) {
      let n = 0;
      const io = new IntersectionObserver((list) => {
        for (const e of list) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          e.target.style.setProperty('--d2', ((n++ % 3) * 0.08).toFixed(2) + 's');
          e.target.classList.replace('hp-wait', 'hp-in');
          SFX.tick();
        }
      }, { root: wall, threshold: 0.25 });
      const later = signs.filter((g) => g.offsetTop > wall.clientHeight - 20);
      later.forEach((g) => { g.classList.add('hp-wait'); io.observe(g); });
    }
    const count = () => {
      const edge = wall.scrollTop + wall.clientHeight - 30;
      const left = signs.filter((g) => g.offsetTop + g.offsetHeight / 2 > edge).length;
      more.textContent = left ? `${left} more sign${left === 1 ? '' : 's'} below \u2193` : '';
      more.classList.toggle('gone', !left);
    };
    count();
    wall.addEventListener('scroll', count, { passive: true });
    SFX.whoosh();
    signs.forEach((g, k) => { if (!g.classList.contains('hp-wait')) s.after(0.4 + k * 0.11, () => SFX.tick(k % 2 === 1)); });
  };

  // ---------------------------------------------------------------- victory: the Gazette
  const TROPHY = `<svg class="gz-trophy" viewBox="0 0 100 112" aria-hidden="true">
    <path d="M22 14c-14 0-16 22 6 30M78 14c14 0 16 22-6 30" fill="none" stroke="#2b101c" stroke-width="9" stroke-linecap="round"/>
    <path d="M22 14c-14 0-16 22 6 30M78 14c14 0 16 22-6 30" fill="none" stroke="url(#psGold)" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M20 8h60v22c0 20-14 34-30 34S20 50 20 30z" fill="url(#psGold)" stroke="#2b101c" stroke-width="4" stroke-linejoin="round"/>
    <path d="M44 64h12v18H44z" fill="#e8a412" stroke="#2b101c" stroke-width="4"/>
    <rect x="26" y="82" width="48" height="14" rx="3" fill="url(#psGold)" stroke="#2b101c" stroke-width="4"/>
    <rect x="18" y="96" width="64" height="12" rx="3" fill="#8e5029" stroke="#2b101c" stroke-width="4"/>
    <path d="M33 16v14c0 9 4 16 10 20" fill="none" stroke="#fffbe0" stroke-width="5" stroke-linecap="round" opacity=".85"/>
    <path d="M50 22l3.6 7.4 8.1 1.2-5.9 5.7 1.4 8.1L50 40.6l-7.2 3.8 1.4-8.1-5.9-5.7 8.1-1.2z" fill="#fff4cf" stroke="#b07a10" stroke-width="1.5"/></svg>`;
  const CONFETTI = ['#ffd54f', '#aad751', '#48e6f1', '#ff7043', '#b648f2', '#fff4cf'];

  UI.showVictory = function () {
    const S = UI.S; if (!S) return;
    const P = UI.P, map = ML.mapFor(S.map);
    let date = '';
    try { date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { date = new Date().toDateString(); }
    const stats = [[S.ante, 'antes cleared', 'All eight. Experts stunned.'], [S.stats.fields, 'fields dug up', 'Not one guess needed.'],
      [S.stats.best, 'biggest blast', 'Heard three valleys over.'], [S.stats.detonated, 'mines set off', 'Windows rattled in town.']];
    const conf = FX.calm ? '' : Array.from({ length: 26 }, (_, i) => `<i class="gz-conf" style="left:${(i * 37) % 100}%;background:${CONFETTI[i % CONFETTI.length]};`
      + `--s:${(3.2 + (i % 5) * 0.5).toFixed(1)}s;--d:${(-(i * 0.41) % 4).toFixed(2)}s;--rot:${(i % 2 ? 1 : -1) * (360 + i * 40)}deg"></i>`).join('');
    const s = open('victory', `
      <i class="ps-gap" style="--g0:10px;--g1:40px"></i>
      <div class="ps-row gz-paper">
        <div class="gz-top"><span class="gz-extra">Extra!</span><span>Vol. ${ML.fmt(P.runs)} &middot; Late edition</span><span>Price: one dig</span></div>
        <div class="gz-mast">The Minelike Gazette</div>
        <div class="gz-line"><span>${esc(date)}</span><span>${esc(map.name)} edition</span></div>
        <div class="gz-head" role="heading" aria-level="2">Mole strikes<br><span>the Motherlode!</span></div>
        <div class="gz-photo" style="background-image:url(art/land-${map.id}.webp)" aria-hidden="true">${art('cart', 'gz-cart')}${TROPHY}
          <i class="ps-spark" style="left:188px;top:24px;animation-delay:1.4s"></i><i class="ps-spark" style="left:262px;top:54px;animation-delay:1.9s"></i><i class="gz-flash"></i></div>
        <div class="gz-cap">Our hero, pictured in the cart yard moments after the last blast. "I just kept flagging," says the mole.</div>
        <div class="gz-cols">${stats.map((x, k) => `<div class="gz-st" style="--d:${(1.15 + k * 0.1).toFixed(2)}s"><b>${ML.fmt(x[0])}</b><span>${x[1]}</span><em>${x[2]}</em></div>`).join('')}</div>
        <div class="gz-out"><b>OUTLOOK</b><span>The fields only get harder from here. Keep digging as long as you can.</span></div>
      </div>
      <i class="ps-push" style="--g0:14px"></i>
      <div class="ps-row gz-keys"><button class="ps-cream" data-act="new">New run</button><button class="ps-key" data-act="more">Keep digging</button></div>
      <i class="ps-gap" style="--g0:14px;--g1:34px"></i>`,
    { where: 'full', label: 'You beat The Motherlode!', dismiss: false, repeat: 1.6, ready: 1.1, bg: `<i class="gz-rays"></i>${conf}`, over: '<i class="gz-white"></i>' });
    SFX.whoosh();
    s.after(0.95, () => {
      SFX.total(true); FX.haptic([20, 40, 20]);
      const p = $('.gz-photo', s.m).getBoundingClientRect();
      FX.confetti(p.left + p.width / 2, p.top + p.height / 2, CONFETTI, 150);
    });
    s.after(1.2, () => SFX.stamp());
    stats.forEach((_, k) => s.after(1.15 + k * 0.1, () => SFX.ink(k)));
    $('[data-act="new"]', s.m).onclick = () => UI.chooseMap(true, UI.showVictory);
    $('[data-act="more"]', s.m).onclick = () => { E.keepGoing(S); UI.save(); UI.showCashout(); };
  };

  // ---------------------------------------------------------------- run records: the service record
  const CLIP = `<svg class="rc-clip" viewBox="0 0 26 64" aria-hidden="true"><path d="M8 50V10a5 5 0 0 1 10 0v38a8 8 0 0 1-16 0V16" fill="none" stroke="#2b101c" stroke-width="6" stroke-linecap="round"/>
    <path d="M8 50V10a5 5 0 0 1 10 0v38a8 8 0 0 1-16 0V16" fill="none" stroke="#c9cdd0" stroke-width="2.8" stroke-linecap="round"/></svg>`;

  UI.showRecords = function () {
    const P = UI.P;
    const rows = [['SHIFTS WORKED', P.runs, 'runs started'], ['MOTHERLODES', P.wins, 'runs won'], ['DEEPEST ANTE', P.bestAnte, 'of ' + C.antes], ['BIGGEST BLAST', P.bestScore, 'best detonation']];
    const rank = P.wins >= 6 ? 'Mine boss' : P.wins >= 3 ? 'Foreman' : P.wins >= 1 ? 'Prospector' : 'New hire';
    const remark = !P.runs ? 'Fresh off the train. No shifts yet.' : P.wins ? 'Digs well. Flags even better.' : 'Keen. Still hunting the Motherlode.';
    const s = open('records', `
      <i class="ps-gap" style="--g0:40px;--g1:96px"></i>
      <div class="ps-row rc-box">
        <div class="rc-slot"><div class="rc-card">
          <div class="rc-tab" aria-hidden="true">RECORDS</div><div class="rc-co">MINELIKE MINING CO.</div>
          <div class="rc-title" role="heading" aria-level="2">Service record</div>
          <div class="rc-name">NAME: THE MOLE<br>POST: CHIEF DIGGER</div>
          <div class="rc-photo" aria-hidden="true">${art('mole')}<span>ID 0001</span></div>${CLIP}
          <div class="rc-rows">${rows.map((r, k) => `<div class="rc-row" style="--d:${(0.95 + k * 0.32).toFixed(2)}s"><span class="lab" style="--w:${(r[0].length * 9.6 + 2).toFixed(0)}px">${r[0]}<small>${r[2]}</small></span>`
            + `<i class="dots"></i><b class="val">${ML.fmt(r[1])}</b></div>`).join('')}</div>
          <div class="rc-rem"><b>REMARKS:</b> ${remark}</div>
          <div class="rc-stamp">${rank}<small>${many(P.wins, 'motherlode')}</small></div>
        </div></div>
        <div class="rc-drawer" aria-hidden="true"><div class="rc-holder"><span>STAFF &middot; MA&ndash;MO</span></div><i class="rc-pull"></i></div>
      </div>
      <i class="ps-push" style="--g0:14px"></i>
      <div class="ps-row rc-foot"><button class="ps-key rc-done" data-act="close">Done</button></div>
      <i class="ps-gap" style="--g0:14px;--g1:34px"></i>`, { where: 'full', label: 'Run records', repeat: 1.6, ready: 1.1 });
    SFX.slide();
    s.after(0.3, () => SFX.whoosh());
    rows.forEach((_, k) => s.after(0.95 + k * 0.32 + 0.5, () => SFX.ink(k)));
    s.after(2.4, () => { SFX.stamp(); FX.haptic(25); });
  };

  // ---------------------------------------------------------------- the DANGER sign over the plunger
  // For the two things you can't undo. Hold the plunger down (or tap it twice) to go ahead; the
  // green key backs out. o: zone, q, p, ticket, label, key, fire, onClose.
  const WIRES = `<svg class="cf-wires" viewBox="0 0 396 220" aria-hidden="true">
    <path d="M116 22C92 12 62 40 72 84S22 160-14 176" fill="none" stroke="#2b101c" stroke-width="10" stroke-linecap="round"/>
    <path d="M116 22C92 12 62 40 72 84S22 160-14 176" fill="none" stroke="#e8402e" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M280 22C304 12 334 40 324 84S374 160 410 176" fill="none" stroke="#2b101c" stroke-width="10" stroke-linecap="round"/>
    <path d="M280 22C304 12 334 40 324 84S374 160 410 176" fill="none" stroke="#4a4048" stroke-width="5.5" stroke-linecap="round"/></svg>`;
  const CHEV = (side) => `<svg class="cf-chev ${side}" viewBox="0 0 22 30" aria-hidden="true"><path d="M3 4l8 8 8-8M3 16l8 8 8-8" fill="none" stroke="#2b101c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`
    + '<path d="M3 4l8 8 8-8M3 16l8 8 8-8" fill="none" stroke="#ffd23f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const STARBURST = (() => {
    const pts = [];
    for (let k = 0; k < 28; k++) {
      const a = k / 28 * Math.PI * 2, r = k % 2 ? 46 : 80 + (k % 4 ? 0 : 8);
      pts.push((115 + Math.cos(a) * r * 1.3).toFixed(1) + ' ' + (85 + Math.sin(a) * r * 0.95).toFixed(1));
    }
    return 'M' + pts.join('L') + 'Z';
  })();
  const DUST = [[-130, -6, 58], [-96, -34, 50], [-58, -58, 44], [-22, -16, 52], [24, -22, 50], [60, -56, 44], [98, -30, 50], [134, -4, 58], [-160, 10, 44], [164, 12, 44]]
    .map(([x, y, z]) => `<i class="cf-puff" style="left:${(195 + x * 0.35).toFixed(0)}px;--x:${x}px;--y:${y}px;--s:${z}px"></i>`).join('');
  const HOLD_MS = 650;

  function confirmBlast(o) {
    const s = open('confirm', `
      <div class="ps-row cf-hang"><i class="cf-chain l"></i><i class="cf-chain r"></i>
        <div class="cf-mclip" aria-hidden="true">${art('mole', 'cf-mole')}</div>
        <div class="cf-sign"><div class="cf-plate">
          <div class="cf-band" aria-hidden="true"><span class="cf-oval">DANGER</span></div>
          <div class="cf-zone">${o.zone} &middot; keep clear</div>
          <div class="cf-q" role="heading" aria-level="2">${o.q}</div>
          <div class="cf-p">${o.p}</div>
          ${o.ticket ? `<div class="cf-tk">${o.ticket}</div>` : '<div class="cf-noline"></div>'}
        </div></div>
      </div>
      <i class="ps-gap" style="--g0:12px;--g1:44px"></i>
      <div class="ps-row cf-det">${WIRES}
        <div class="cf-plg" aria-hidden="true"><div class="cf-plg-in"><i class="cf-rod"></i><i class="cf-t"></i></div></div>${CHEV('l')}${CHEV('r')}
        <div class="cf-box" aria-hidden="true"><i class="cf-collar"></i><i class="cf-term l"></i><i class="cf-term r"></i>
          <div class="cf-lab"><b>${o.label}</b><small data-hint>HOLD TO PUSH &middot; NO UNDO</small></div><i class="cf-bolt" style="left:12px"></i><i class="cf-bolt" style="right:12px"></i></div>
        <button class="cf-push" aria-label="${o.label.toLowerCase()}: hold to push, or press twice. This can't be undone."></button>
        <div class="cf-boom" aria-hidden="true"><svg viewBox="0 0 230 170"><path d="${STARBURST}" fill="#ffd23f" stroke="#2b101c" stroke-width="5" stroke-linejoin="round"/></svg><b>BOOM!</b></div>${DUST}
      </div>
      <i class="ps-push" style="--g0:12px"></i>
      <div class="ps-row cf-keyrow"><button class="ps-key cf-keep" data-act="close">${art('shovel')}${o.key}</button></div>
      <i class="ps-gap" style="--g0:14px;--g1:34px"></i>`,
    { where: 'full', label: o.q, onClose: o.onClose, ready: 1, bg: '<i class="cf-pulse"></i>', over: '<i class="cf-white"></i><i class="cf-flash"></i>' });
    const det = $('.cf-det', s.m), push = $('.cf-push', s.m), hint = $('[data-hint]', s.m), hintText = hint.innerHTML;
    let holding = false, fired = false, t0 = 0, raf = 0, ticks = 0, armedUntil = 0, hintT = 0;
    const setP = (p) => det.style.setProperty('--p', p.toFixed(3));
    function loop() {
      raf = requestAnimationFrame(() => {
        if (!holding) return;
        const p = Math.min(1, (performance.now() - t0) / HOLD_MS);
        setP(p);
        const n = Math.floor(p * 4);
        if (n > ticks) { ticks = n; SFX.tick(n > 2); FX.haptic(6); }
        if (p >= 1) { holding = false; fire(); return; }
        loop();
      });
    }
    function release() {
      if (!holding) return;
      holding = false;
      cancelAnimationFrame(raf);
      s.m.classList.remove('cf-holding');
      setP(0);
    }
    function fire() {
      if (fired || !s.live()) return;
      fired = true;
      cancelAnimationFrame(raf);
      s.m.classList.remove('cf-holding');
      s.m.classList.add('cf-fire');
      SFX.boom(); FX.shake(0.6); FX.haptic([40, 30, 90]);
      const r = $('.cf-box', s.m).getBoundingClientRect();
      if (r.width) FX.burst(r.left + r.width / 2, r.top + r.height * 0.3, ['#ffd23f', '#ff7043', '#fff4cf', '#e8402e'], 26, { speed: 420, up: 160, life: 0.7, size: 7 });
      setTimeout(() => { if (back().isConnected) o.fire(); }, FX.calm ? 250 : 720);
    }
    const back = () => s.back;
    push.addEventListener('pointerdown', (e) => {
      if (fired || !s.ready || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      holding = true; ticks = 0; t0 = performance.now();
      try { push.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
      s.m.classList.add('cf-holding');
      loop();
    });
    push.addEventListener('pointerup', release);
    push.addEventListener('pointercancel', release);
    push.addEventListener('lostpointercapture', release);
    push.addEventListener('contextmenu', (e) => e.preventDefault());
    // A short tap (or Enter / Space) arms it; a second one within a few seconds pushes it.
    push.addEventListener('click', () => {
      if (fired || !s.ready) return;
      if (performance.now() < armedUntil) { fire(); return; }
      armedUntil = performance.now() + 2600;
      hint.textContent = 'TAP AGAIN OR HOLD IT DOWN';
      SFX.select(0); FX.haptic(10);
      const plg = $('.cf-plg-in', s.m);
      if (plg.animate && !FX.calm) plg.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(16px)' }, { transform: 'translateY(0)' }], { duration: 260, easing: 'ease-out', composite: 'add' });
      clearTimeout(hintT);
      hintT = setTimeout(() => { hint.innerHTML = hintText; }, 2600);
    });
    SFX.whoosh();
    s.after(0.5, () => SFX.rustle(4));
    s.after(0.62, () => SFX.tick(true));
    s.after(0.95, () => SFX.slide());
    return s;
  }

  // Starting a new map while a run is saved.
  UI.confirmReplace = function (mapName, launch, onClose) {
    const r = (UI.peekRun && UI.peekRun()) || UI.S;
    let ticket = '';
    if (r) {
      const n = (r.jokers || []).length;
      ticket = `${art('map')}<span><small>On the line</small><b>${esc(ML.mapFor(r.map).name)} &middot; Ante ${r.ante}</b>$${ML.fmt(r.money || 0)} &middot; ${n} crew &middot; ${many((r.bag || []).length, 'mine')}</span>`;
    }
    confirmBlast({ zone: 'Blasting zone', q: 'Replace saved run?', p: `Starting <b>${esc(mapName)}</b> will replace your current run.`, ticket,
      label: 'REPLACE RUN', key: 'Keep my run', fire: launch, onClose });
  };
  // Settings: reset all progress.
  UI.confirmReset = function (onClose) {
    const P = UI.P;
    confirmBlast({ zone: 'Demolition zone', q: 'Reset all progress?', p: 'This erases your saved run, records and settings on this device.',
      ticket: `${art('trophy')}<span><small>On the line</small><b>${many(P.runs, 'shift')} &middot; ${many(P.wins, 'Motherlode')}</b>Biggest blast ${ML.fmt(P.bestScore)} &middot; your settings</span>`,
      label: 'ERASE ALL', key: 'Keep everything', fire: UI.resetProgress, onClose });
  };

  // Fetch the pictures these screens use once the title screen is up, so nothing pops in late.
  const warm = () => setTimeout(() => { if (UI.warmArt) UI.warmArt(['wink', 'mole', 'book', 'gear', 'moon', 'bomb', 'shovel', 'flag', 'plunger', 'trophy', 'map', 'cart', 'bag', 'coin']); }, 1600);
  if (document.readyState === 'complete') warm(); else addEventListener('load', warm, { once: true });
})(window.ML = window.ML || {});
