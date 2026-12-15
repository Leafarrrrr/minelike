/* Minelike - board, HUD, input and the animations for every engine event (the detonation chain lives here). */
(function (ML) {
  'use strict';
  const E = ML.engine, FX = ML.fx, SFX = ML.sfx, C = ML.CONST, ST = E.ST, SV = ML.solver;
  const UI = ML.ui = {};
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  UI.$ = $; UI.$$ = $$;
  UI.busy = false; UI.mode = 'dig'; UI.armedTool = -1;
  let tiles = [], builtFor = null, cursor = -1, chordArm = -1, chordTimer = 0, detArm = false, detTimer = 0, pending = -1;
  let shownScore = 0, shownChips = 0, shownMult = 1;

  // ---------------------------------------------------------------- small helpers
  UI.toast = function (text, cls, ms) {
    const box = $('#toasts');
    while (box.children.length > 2) box.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'toast ' + (cls || '');
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, ms || 2600);
  };
  const once = {};
  UI.tipOnce = function (key, text, cls) { if (once[key] || (UI.P && UI.P.tips && UI.P.tips[key])) return; once[key] = true; if (UI.P) { UI.P.tips = UI.P.tips || {}; UI.P.tips[key] = 1; UI.saveProfile(); } UI.toast(text, cls || 'gold', 4200); };
  const centreOf = (i) => tiles[i] ? FX.centre(tiles[i]) : { x: innerWidth / 2, y: innerHeight / 2 };
  const isGrass = (s) => s === ST.HID || s === ST.FLAG || s === ST.SURE || s === ST.FIZZ;
  UI.mineColor = (type) => (ML.MINES[type] || ML.MINES.plain).color;

  // ---------------------------------------------------------------- HUD
  UI.renderHud = function () {
    const S = UI.S; if (!S) return;
    const F = S.field, B = ML.BLINDS[S.blind], boss = E.bossOf(F.boss);
    const chip = $('#field-chip');
    chip.classList.toggle('boss', !!boss);
    chip.innerHTML = (boss ? ML.icon(boss.icon) : '') + `<span class="ante">Ante ${S.ante}${S.ante <= C.antes ? '/' + C.antes : ''}</span><span class="fname">${boss ? boss.name : B.name}</span>`;
    $('#money').textContent = '$' + S.money;
    $('#target').textContent = ML.fmt(F.target);
    const detonating = S.phase === 'won' || S.phase === 'over' || UI.detonating;
    const lbl = $('.score-now .lbl');
    if (!detonating) {
      const pv = E.preview(S);
      shownChips = pv.chips; shownMult = pv.mult; shownScore = pv.chips * pv.mult;
      $('#chips').textContent = ML.fmt(pv.chips);
      $('#mult').textContent = ML.fmtMult(pv.mult);
      $('#score').textContent = ML.fmt(shownScore);
      lbl.textContent = F.gen ? 'If flags are right' : 'Score';
      setGoal(shownScore / F.target);
    }
    renderDigs(); renderFuses(); renderDet();
  };
  function setGoal(k) {
    const bar = $('.goal-bar');
    $('#goal-fill').style.width = Math.max(0, Math.min(100, k * 100)).toFixed(1) + '%';
    bar.classList.toggle('full', k >= 1);
    $('.score-now').classList.toggle('win', k >= 1);
  }
  function renderDigs() {
    const S = UI.S, F = S.field, el = $('#digs');
    let html = ML.icon('shovel');
    if (!F.gen) html += `<span class="pip free"></span>`;
    for (let k = 0; k < F.digsMax; k++) html += `<span class="pip${k >= F.digsLeft ? ' used' : ''}"></span>`;
    html += `<span class="dn">${F.digsLeft}</span>`;
    el.innerHTML = html;
    el.classList.toggle('none', F.gen && F.digsLeft === 0 && S.phase === 'field');
    el.setAttribute('aria-label', F.gen ? F.digsLeft + ' digs left' : 'First dig is free, then ' + F.digsLeft + ' digs');
  }
  function renderFuses(burnIdx) {
    const S = UI.S, el = $('#fuses');
    let html = '';
    for (let k = 0; k < S.maxFuses; k++) html += ML.icon(k < S.fuses ? 'bomb' : 'fuseOut', (k < S.fuses ? '' : 'out') + (k === burnIdx ? ' burn' : ''));
    el.innerHTML = html;
    el.setAttribute('aria-label', S.fuses + ' of ' + S.maxFuses + ' fuses left');
  }
  function renderDet() {
    const S = UI.S, F = S.field, b = $('#btn-det');
    const can = S.phase === 'field' && !UI.busy;
    b.disabled = !can;
    b.classList.toggle('armed', detArm && can);
    b.classList.toggle('ready', can && !detArm && (F.digsLeft === 0 || E.safeLeft(F) === 0));
    b.innerHTML = ML.icon('det') + `<span>${detArm ? 'Tap again' : 'Detonate'}</span>`;
  }
  UI.renderDock = function () {
    const S = UI.S; if (!S) return;
    let jh = '';
    for (let k = 0; k < C.maxJokers; k++) {
      const j = S.jokers[k];
      if (!j) { jh += `<div class="jk empty" aria-hidden="true"></div>`; continue; }
      const J = ML.JOKERS[j.id], v = J.now ? J.now(S, j) : '';
      jh += `<button class="jk" data-uid="${j.uid}" style="--rc:var(--c-${['', 'common', 'uncommon', 'rare'][J.rarity]})" title="${J.name}: ${J.desc}" aria-label="${J.name}: ${J.desc}">${ML.icon(J.icon)}<span class="jn">${J.name}</span>${v && /^[+x]/.test(v) ? `<span class="val">${v}</span>` : ''}</button>`;
    }
    $('#jokers').innerHTML = jh;
    let th = '';
    for (let k = 0; k < C.maxTools; k++) {
      const t = S.tools[k];
      th += t ? `<button class="tool${UI.armedTool === k ? ' on' : ''}" data-k="${k}" aria-label="${ML.GOODS[t.id].name}">${ML.icon(ML.GOODS[t.id].icon)}</button>` : `<div class="tool empty" aria-hidden="true"></div>`;
    }
    $('#tools').innerHTML = th;
    $('#btn-bag').innerHTML = ML.icon('bag') + `<span class="cnt">${S.bag.length}</span>`;
    $$('.mode-b').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.mode === UI.mode));
      b.innerHTML = b.dataset.mode === 'dig' ? ML.icon('shovel') + '<span>Dig</span>' : ML.FLAG_SVG.replace('flag-ic', 'ic') + '<span>Flag</span>';
    });
  };
  UI.renderAll = function () { buildBoard(); UI.paintAll(); UI.renderHud(); UI.renderDock(); UI.fitBoard(); UI.showIntroBanner(); };

  // ---------------------------------------------------------------- board
  function buildBoard() {
    const F = UI.S.field, board = $('#board');
    if (builtFor === F && tiles.length === F.N) return;
    builtFor = F;
    board.style.setProperty('--w', F.W);
    board.className = 'board';
    let html = '';
    for (let i = 0; i < F.N; i++) {
      const r = (i / F.W) | 0, c = i % F.W;
      html += `<div class="t${(r + c) % 2 ? ' b' : ''}" data-i="${i}" role="gridcell"></div>`;
    }
    board.innerHTML = html;
    tiles = $$('.t', board);
    cursor = -1;
    UI.fitBoard();
  }
  UI.forceRebuild = () => { builtFor = null; };
  UI.fitBoard = function () {
    const S = UI.S; if (!S || !$('#scr-game').classList.contains('on')) return;
    const F = S.field, area = $('#board-area');
    const aw = area.clientWidth - 14, ah = area.clientHeight - 14;
    if (aw <= 0 || ah <= 0) return;
    const ts = Math.max(18, Math.min(62, Math.floor(Math.min(aw / F.W, ah / F.H))));
    $('#board').style.setProperty('--ts', ts + 'px');
  };
  function paintTile(i, o) {
    o = o || {};
    const F = UI.S.field, el = tiles[i]; if (!el) return;
    const s = F.st[i], r = (i / F.W) | 0, c = i % F.W;
    let cls = 't' + ((r + c) % 2 ? ' b' : ''), html = '';
    if (s === ST.OPEN) {
      cls += ' o';
      const n = F.num[i];
      if (F.fog[i]) html = `<span class="n fog${o.fresh ? ' new' : ''}">?</span>`;
      else if (n > 0) { html = `<span class="n n${n}${o.fresh ? ' new' : ''}">${n}</span>`; cls += ' cn'; }
      const nb = [[r - 1, c, 'eT'], [r + 1, c, 'eB'], [r, c - 1, 'eL'], [r, c + 1, 'eR']];
      for (const [rr, cc, k] of nb) if (rr >= 0 && rr < F.H && cc >= 0 && cc < F.W && isGrass(F.st[rr * F.W + cc])) cls += ' ' + k;
    } else if (s === ST.FLAG || s === ST.SURE) {
      cls += s === ST.SURE ? ' s' : ' f';
      html = o.fresh ? ML.FLAG_SVG.replace('flag-ic', 'flag-ic new') : ML.FLAG_SVG;
    } else if (s === ST.FIZZ) { cls += ' z'; html = ML.FLAG_SVG; }
    else if (s === ST.DUG) { cls += ' x'; html = ML.mineSvg(F.mine[i]); }
    else if (s === ST.BLAST) { cls += ' bl'; html = ML.mineSvg(F.mine[i]); }
    else if (s === ST.WENT) { cls += ' w det-on'; html = ML.mineSvg(F.mine[i]); }
    else if (o.reveal && F.mine[i]) { cls += ' x'; html = ML.mineSvg(F.mine[i]); }
    if (s === ST.HID && F.hint[i]) cls += ' h';
    if (i === cursor) cls += ' cur';
    el.className = cls;
    el.innerHTML = html;
    el.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}: ` + (s === ST.OPEN ? (F.fog[i] ? 'hidden number' : F.num[i] ? String(F.num[i]) : 'blank')
      : s === ST.FLAG ? 'flag' : s === ST.SURE ? 'sure flag' : s === ST.WENT ? 'mine, went off' : s === ST.DUG ? 'mine, dug up' : s === ST.BLAST ? 'mine, blown out' : s === ST.FIZZ ? 'wrong flag' : 'grass'));
  }
  UI.paintTile = paintTile;
  UI.paintAll = function () { const F = UI.S.field; for (let i = 0; i < F.N; i++) paintTile(i); };
  function repaintAround(cells) {
    const F = UI.S.field, nb = SV.neighbours(F.W, F.H), set = new Set();
    for (const i of cells) { set.add(i); for (const j of nb[i]) set.add(j); }
    for (const i of set) if (F.st[i] === ST.OPEN) paintTile(i);
  }

  // ---------------------------------------------------------------- banner
  UI.showIntroBanner = function () {
    const S = UI.S, F = S.field, ban = $('#banner');
    if (S.phase !== 'intro') { if (!ban.classList.contains('result')) ban.hidden = true; return; }
    const boss = E.bossOf(F.boss), B = ML.BLINDS[S.blind];
    ban.className = 'banner';
    ban.innerHTML = `<h2>${boss ? boss.name : B.name}</h2><div class="big-t">${ML.fmt(F.target)}</div><p>Score this much to clear it.</p>` +
      (boss ? `<div class="boss-rule">${ML.icon(boss.icon)}<span>${boss.desc}</span></div>` : '') +
      `<p>${F.total} mines in ${F.W}&times;${F.H}.${S.ante === 1 && S.blind === 0 ? '' : ' $' + B.reward + ' if you clear it.'}</p>` +
      `<p class="hint">Tap any tile to start. Your first dig is free.</p>`;
    ban.hidden = false;
  };
  function hideBanner() {
    const ban = $('#banner'); if (ban.hidden) return;
    ban.classList.add('out');
    setTimeout(() => { ban.hidden = true; ban.classList.remove('out'); }, 220);
  }
  function resultBanner(won, score, target, title) {
    const ban = $('#banner');
    ban.className = 'banner result ' + (won ? 'win' : 'lose');
    ban.innerHTML = title ? `<h2>${title}</h2><p>The run is over.</p>`
      : won
        ? `<h2>Field cleared!</h2><div class="big-t">${ML.fmt(score)}</div><p>needed ${ML.fmt(target)}</p>`
        : `<h2>Short by ${ML.fmt(target - score)}</h2><div class="big-t">${ML.fmt(score)}</div><p>needed ${ML.fmt(target)}</p>`;
    ban.hidden = false;
  }
  UI.clearResult = function () { const b = $('#banner'); b.classList.remove('result', 'win', 'lose'); b.hidden = true; };

  // ---------------------------------------------------------------- input
  function disarm() {
    if (chordArm >= 0) { const F = UI.S.field; for (const j of SV.neighbours(F.W, F.H)[chordArm]) if (tiles[j]) tiles[j].classList.remove('cp'); }
    chordArm = -1; clearTimeout(chordTimer);
    if (detArm) { detArm = false; clearTimeout(detTimer); renderDet(); }
  }
  UI.disarm = disarm;
  function setCursor(i) {
    if (cursor >= 0 && tiles[cursor]) tiles[cursor].classList.remove('cur');
    cursor = i;
    if (i >= 0 && tiles[i]) { tiles[i].classList.add('cur'); }
  }
  UI.setMode = function (m) { UI.mode = m; UI.renderDock(); SFX.ui(); };

  async function onTap(i) {
    const S = UI.S; if (!S || UI.busy) return;
    const F = S.field;
    if (S.phase !== 'intro' && S.phase !== 'field') return;
    if (UI.armedTool >= 0) { await useToolAt(i); return; }
    const s = F.st[i];
    if (s === ST.OPEN) { if (chordArm !== i) disarm(); await tryChord(i); return; }
    disarm();
    if (UI.mode === 'flag' && F.gen) { toggleFlag(i); return; }
    if (s === ST.HID) {
      if (UI.P.settings.twoTap && F.gen && pending !== i) { pending = i; setCursor(i); SFX.select(0); return; }
      pending = -1;
      await digAt(i);
    } else if (s === ST.FLAG) {
      UI.tipOnce('flagged', UI.touch ? 'That tile is flagged. Long-press it to take the flag off.' : 'That tile is flagged. Right-click it to take the flag off.', '');
    }
  }
  function onLong(i) {
    const S = UI.S; if (!S || UI.busy) return;
    if (UI.armedTool >= 0) return;
    if (S.phase === 'intro') { UI.toast('Dig first. Your first dig is free.'); return; }
    if (S.phase !== 'field') return;
    disarm();
    const s = S.field.st[i];
    if (s === ST.HID || s === ST.FLAG) toggleFlag(i);
    else if (s === ST.OPEN) tryChord(i);
  }
  function toggleFlag(i) {
    const S = UI.S, r = E.flag(S, i);
    if (!r) return;
    const c = centreOf(i);
    SFX.flag(r.on, c.x); FX.haptic(r.on ? 14 : 6);
    paintTile(i, { fresh: r.on });
    if (r.on) FX.burst(c.x, c.y - 6, ['#aad751', '#8fbf3f'], 4, { speed: 120, up: 120, life: 0.35, size: 5 });
    UI.renderHud(); UI.save();
    if (r.on) UI.tipOnce('flag1', 'Flags are free. Each right one is +1 Mult when you detonate. Wrong ones cost 2.');
  }
  async function digAt(i) {
    const S = UI.S, F = S.field;
    if (F.gen && F.digsLeft < 1) {
      SFX.bad(); FX.pop($('#digs'), 'bump');
      UI.toast('No digs left. Flag the mines you can find, then Detonate.', 'warn');
      return;
    }
    const first = !F.gen;
    const ev = E.dig(S, i, Date.now());
    if (!ev) return;
    if (first) { hideBanner(); UI.startTimer(); }
    await UI.play(ev, { from: i });
    after();
    if (first) UI.tipOnce('first', 'Long-press grass to flag a mine. Tap a number twice to chord.');
  }
  async function tryChord(i) {
    const S = UI.S, F = S.field;
    const info = E.chordInfo(S, i);
    if (!info || !info.cells.length) return;
    if (!info.ok) {
      if (info.flags < info.need) UI.toast(`Flag ${info.need - info.flags} more around this ${info.need} to open the rest in one dig.`);
      else UI.toast(`This ${info.need} has ${info.flags} flags around it. One of them must be wrong.`, 'warn');
      return;
    }
    if (!info.afford) { SFX.bad(); UI.toast(`A chord costs ${info.cost} dig${info.cost > 1 ? 's' : ''}. You have ${F.digsLeft}.`, 'warn'); return; }
    if (chordArm !== i) {
      disarm();
      chordArm = i;
      for (const j of info.cells) tiles[j].classList.add('cp');
      SFX.select(1);
      UI.toast(`Tap the ${info.need} again: opens ${info.cells.length} tile${info.cells.length > 1 ? 's' : ''} for ${info.cost} dig${info.cost > 1 ? 's' : ''}.`, '', 2200);
      chordTimer = setTimeout(disarm, 3500);
      return;
    }
    disarm();
    const ev = E.chord(S, i);
    if (!ev) return;
    await UI.play(ev, { from: i, chord: true });
    after();
  }
  function after() {
    const S = UI.S, F = S.field;
    UI.renderHud(); UI.renderDock(); UI.save();
    if (S.phase === 'over') { UI.stopTimer(); UI.onFieldDone(); return; }
    if (S.phase === 'field') {
      if (E.safeLeft(F) === 0) UI.tipOnce('clear' + S.ante + S.blind, 'Every safe tile is open! Flag the rest, then Detonate.');
      else if (F.digsLeft === 0) UI.tipOnce('nodigs', 'Out of digs. Flag every mine you can prove, then Detonate.');
    }
  }
  UI.after = after;

  // tools
  UI.useTool = async function (k) {
    const S = UI.S, t = S.tools[k]; if (!t || UI.busy) return;
    if (S.phase !== 'field' && S.phase !== 'intro') { UI.toast('Use tools while you dig a field.'); return; }
    if (E.rules(S).toolsLocked) { SFX.bad(); UI.toast('The Locked Shed: tools are locked on this field.', 'warn'); return; }
    if (E.toolNeedsTarget(t.id)) {
      if (!S.field.gen) { UI.toast('Dig first, then pick a tile for the ' + ML.GOODS[t.id].name + '.'); return; }
      UI.armedTool = UI.armedTool === k ? -1 : k;
      UI.renderDock();
      if (UI.armedTool >= 0) UI.toast('Pick a tile for the ' + ML.GOODS[t.id].name + '. Tap the tool again to cancel.', '', 3000);
      return;
    }
    const ev = E.useTool(S, k);
    if (!ev || ev.err) return;
    await UI.play(ev, {});
    after();
  };
  async function useToolAt(i) {
    const S = UI.S, k = UI.armedTool;
    UI.armedTool = -1;
    const ev = E.useTool(S, k, i);
    UI.renderDock();
    if (!ev) return;
    if (ev.err === 'cell') { UI.toast('Pick a tile that is still grass.'); UI.armedTool = k; UI.renderDock(); return; }
    if (ev.err) return;
    await UI.play(ev, { from: i });
    after();
  }

  function initInput() {
    const board = $('#board');
    let press = null;
    board.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('.t'); if (!t || e.button === 2) return;
      SFX.unlock();
      UI.touch = e.pointerType !== 'mouse';
      if (press) clearTimeout(press.timer);
      press = { i: +t.dataset.i, x: e.clientX, y: e.clientY, long: false, timer: 0 };
      if (e.pointerType !== 'mouse') press.timer = setTimeout(() => { if (press) { press.long = true; onLong(press.i); } }, 360);
    });
    board.addEventListener('pointermove', (e) => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 16) { clearTimeout(press.timer); press = null; }
    });
    board.addEventListener('pointerup', (e) => {
      if (!press) return;
      clearTimeout(press.timer);
      const p = press; press = null;
      if (p.long) return;
      const t = e.target.closest('.t');
      onTap(t ? +t.dataset.i : p.i);
    });
    board.addEventListener('pointercancel', () => { if (press) clearTimeout(press.timer); press = null; });
    board.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const t = e.target.closest('.t'); if (!t) return;
      if (UI.touch) return; // long-press already handled it
      onLong(+t.dataset.i);
    });
    $('#btn-det').addEventListener('click', () => UI.detonatePressed());
    $('#mode').addEventListener('click', (e) => { const b = e.target.closest('.mode-b'); if (b) { disarm(); UI.setMode(b.dataset.mode); } });
    $('#tools').addEventListener('click', (e) => { const b = e.target.closest('.tool[data-k]'); if (b) UI.openTool(+b.dataset.k); });
    $('#jokers').addEventListener('click', (e) => { const b = e.target.closest('.jk[data-uid]'); if (b) UI.openJoker(+b.dataset.uid); });
    $('#btn-bag').addEventListener('click', () => UI.openBag());
    $('#field-chip').addEventListener('click', () => UI.openFieldInfo());
    $('#btn-menu').addEventListener('click', () => UI.openMenu());
    $('#btn-menu').innerHTML = ML.icon('menu');
    addEventListener('keydown', (e) => {
      if (!UI.S || !$('#scr-game').classList.contains('on')) return;
      if ($('.modal-back')) { if (e.key === 'Escape') UI.closeModal(); return; }
      const F = UI.S.field;
      if (e.key === 'Escape') { disarm(); if (UI.armedTool >= 0) { UI.armedTool = -1; UI.renderDock(); } return; }
      const mv = { ArrowUp: -F.W, ArrowDown: F.W, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (mv) {
        e.preventDefault();
        let n = cursor < 0 ? ((F.H / 2) | 0) * F.W + ((F.W / 2) | 0) : cursor + mv;
        if (e.key === 'ArrowLeft' && cursor % F.W === 0) n = cursor;
        if (e.key === 'ArrowRight' && cursor % F.W === F.W - 1) n = cursor;
        if (n >= 0 && n < F.N) setCursor(n);
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0) { e.preventDefault(); onTap(cursor); }
      else if ((e.key === 'f' || e.key === 'F') && cursor >= 0) onLong(cursor);
      else if (e.key === 'd' || e.key === 'D') UI.detonatePressed();
    });
    addEventListener('resize', () => UI.fitBoard());
    if (window.ResizeObserver) new ResizeObserver(() => UI.fitBoard()).observe($('#board-area'));
  }
  UI.initInput = initInput;
  UI._tap = onTap; UI._long = onLong;

  // ---------------------------------------------------------------- ticking boss
  let timerInt = 0, lastSec = -1;
  UI.startTimer = function () {
    clearInterval(timerInt);
    const el = $('#timer');
    const S = UI.S;
    if (!S || !E.rules(S).timer || !S.field.gen) { el.hidden = true; return; }
    el.hidden = false;
    const tick = () => {
      const S2 = UI.S;
      if (!S2 || S2.phase !== 'field') { clearInterval(timerInt); el.hidden = S2 && S2.phase === 'field' ? false : true; return; }
      const left = E.timeLeft(S2, Date.now());
      if (left == null) return;
      const sec = Math.ceil(left / 1000);
      el.textContent = '0:' + String(Math.max(0, sec)).padStart(2, '0');
      el.classList.toggle('low', sec <= 10);
      if (sec !== lastSec && sec <= 10 && sec > 0) SFX.tick(sec <= 5);
      lastSec = sec;
      if (left <= 0 && !UI.busy && !$('.modal-back')) { clearInterval(timerInt); UI.toast('Time! Everything goes off.', 'warn'); UI.detonate(); }
    };
    tick();
    timerInt = setInterval(tick, 250);
  };
  UI.stopTimer = function () { clearInterval(timerInt); $('#timer').hidden = true; };

  // ---------------------------------------------------------------- detonate
  UI.detonatePressed = function () {
    const S = UI.S; if (!S || S.phase !== 'field' || UI.busy) return;
    const F = S.field;
    const early = F.digsLeft > 0 && E.safeLeft(F) > 0;
    if (early && !detArm) {
      detArm = true; renderDet(); SFX.select(2);
      UI.toast(`You still have ${F.digsLeft} dig${F.digsLeft > 1 ? 's' : ''} (worth $${F.digsLeft * (1 + E.has(S, 'purse'))} unused). Tap again to detonate.`, '', 2800);
      clearTimeout(detTimer); detTimer = setTimeout(() => { detArm = false; renderDet(); }, 3200);
      return;
    }
    UI.detonate();
  };
  UI.detonate = async function () {
    const S = UI.S;
    disarm(); UI.armedTool = -1;
    if (S.phase !== 'field' || UI.busy) return;
    UI.stopTimer();
    const ev = E.detonate(S, { now: Date.now() });
    if (!ev) return;
    UI.detonating = true;
    UI.save();
    await UI.play(ev, {});
    UI.detonating = false;
    UI.renderDock();
    UI.save();
    UI.onFieldDone();
  };

  // ---------------------------------------------------------------- playing events
  const chipsEl = () => $('#chips'), multEl = () => $('#mult'), scoreEl = () => $('#score');
  function setChips(v) { shownChips = v; chipsEl().textContent = ML.fmt(v); FX.pop($('.cm.chips'), 'bump', 300); }
  function setMult(v) { shownMult = v; multEl().textContent = ML.fmtMult(v); FX.pop($('.cm.mult'), 'bump', 300); }
  function jokerEl(uid) { return $(`.jk[data-uid="${uid}"]`) || $(`.jk[data-uid]`); }
  function jokerElById(id) { const S = UI.S, j = S.jokers.find(x => x.id === id); return j ? $(`.jk[data-uid="${j.uid}"]`) : null; }

  UI.play = async function (events, ctx) {
    if (!events || !events.length) return;
    ctx = ctx || {};
    UI.busy = true; renderDet();
    const skip = () => { FX.skip = true; };
    if (events.some(e => e.t === 'detStart')) { document.addEventListener('pointerdown', skip, { once: true }); }
    try {
      for (let k = 0; k < events.length; k++) await playOne(events[k], ctx, events);
    } catch (err) { console.error(err); }
    finally {
      document.removeEventListener('pointerdown', skip);
      FX.skip = false; UI.busy = false;
    }
    UI.renderHud();
  };

  async function playOne(e, ctx, all) {
    const S = UI.S, F = S.field;
    switch (e.t) {
      case 'start': break;
      case 'open': {
        const fc = centreOf(e.from != null ? e.from : e.cells[0].i);
        if (e.dig) { if (ctx.chord) SFX.chord(fc.x); else SFX.dig(fc.x); FX.haptic(8); }
        FX.burst(fc.x, fc.y, ['#aad751', '#a2d149', '#8fbf3f', '#c8a27c'], 10, { speed: 220, up: 160, life: 0.5, size: 7 });
        const byD = new Map();
        for (const c of e.cells) { if (!byD.has(c.d)) byD.set(c.d, []); byD.get(c.d).push(c); }
        const depths = Array.from(byD.keys()).sort((a, b) => a - b);
        const stepMs = Math.max(12, Math.min(38, 460 / Math.max(1, depths.length)));
        let k = 0, sampled = 0;
        const every = Math.max(1, Math.round(e.cells.length / 40));
        for (const d of depths) {
          for (const c of byD.get(d)) {
            paintTile(c.i, { fresh: true });
            if ((sampled++ % every) === 0) { const p = centreOf(c.i); FX.burst(p.x, p.y, ['#aad751', '#a2d149', '#9ccc65'], 3, { speed: 140, up: 140, life: 0.4, size: 5 }); }
          }
          if (depths.length > 1) SFX.tile(k, fc.x);
          k++;
          if (depths.length > 1) await FX.wait(stepMs);
        }
        repaintAround(e.cells.map(c => c.i));
        if (e.cells.length >= 12) SFX.rustle(Math.min(10, e.cells.length / 6));
        const gained = e.chips;
        if (gained > 0) {
          FX.float('+' + ML.fmt(gained) + ' Chips', fc.x, fc.y - 10, 'chips' + (gained >= 60 ? ' huge' : ''));
          SFX.chips(Math.min(12, Math.floor(gained / 10)), fc.x);
        }
        if (e.bonus > 0) { const je = jokerElById('cartographer'); if (je) FX.pop(je, 'fire', 420); FX.float('Double Chips!', fc.x, fc.y - 40, 'chips'); }
        await FX.countTo(chipsEl(), shownChips, e.total, 300);
        shownChips = e.total; FX.pop($('.cm.chips'), 'bump', 300);
        UI.renderHud();
        break;
      }
      case 'boom': {
        const el = tiles[e.i], c = centreOf(e.i);
        paintTile(e.i); el.classList.add('flash');
        FX.shake(0.8); FX.haptic([40, 30, 80]);
        FX.burst(c.x, c.y, ['#ff7043', '#ffca28', '#6d4c41', '#3e2723', '#ff5722'], 46, { speed: 460, up: 220, life: 0.85, size: 8 });
        FX.burst(c.x, c.y, '#ffe0b2', 16, { speed: 600, up: 0, g: 0, life: 0.3, size: 10, shape: 'spark' });
        FX.ring(c.x, c.y, '#ffab91', 120, 0.5, 10);
        SFX.boom(c.x);
        if (e.fuse) {
          renderFuses(S.fuses);
          UI.toast(S.fuses > 0 ? `Boom! A fuse burnt out. ${S.fuses} left.` : 'Boom! That was your last fuse.', 'warn', 3000);
        } else if (e.saved === 'steel') UI.toast('A Steel mine. No fuse lost.', 'gold');
        else if (e.saved === 'insurance') { const je = jokerElById('insurance'); if (je) FX.pop(je, 'fire', 420); UI.toast('Insurance paid out. No fuse lost.', 'gold'); }
        await FX.wait(520);
        break;
      }
      case 'dead': {
        await FX.wait(300);
        $('#board').classList.add('lost');
        for (let i = 0; i < F.N; i++) if ((F.st[i] === ST.HID || F.st[i] === ST.FLAG) && F.mine[i]) paintTile(i, { reveal: true });
        SFX.lose();
        resultBanner(false, 0, 0, 'Out of fuses');
        await FX.wait(1100);
        break;
      }
      case 'tool': {
        const c = e.i != null ? centreOf(e.i) : FX.centre($('#tools'));
        if (e.id === 'spade') { SFX.spade(); FX.pop($('#digs'), 'bump'); FX.float('+1 dig', c.x, c.y - 20, 'chips'); renderDigs(); await FX.wait(250); }
        else if (e.id === 'probe') { SFX.probe(); FX.ring(c.x, c.y, '#ffffff', 40, 0.35, 4); await FX.wait(200); }
        else if (e.id === 'sonar') {
          SFX.sonar();
          for (let r = 0; r < 3; r++) setTimeout(() => FX.ring(c.x, c.y, '#b2ff59', 90, 0.7, 5), r * 160);
          await FX.wait(300);
          for (const j of e.sure) paintTile(j, { fresh: true });
          for (const j of e.safe) paintTile(j);
          if (e.sure.length) SFX.flag(true, c.x);
          UI.toast(e.sure.length ? `Sonar found ${e.sure.length} mine${e.sure.length > 1 ? 's' : ''}. They're flagged for sure.` : 'Sonar: no mines there.', 'gold');
          await FX.wait(300);
        } else if (e.id === 'dynamite') {
          SFX.lit(); await FX.wait(350);
          SFX.boom(c.x); FX.shake(0.6); FX.haptic([30, 20, 60]);
          FX.burst(c.x, c.y, ['#ff7043', '#ffca28', '#6d4c41', '#d32f2f'], 50, { speed: 480, up: 200, life: 0.8, size: 8 });
          FX.ring(c.x, c.y, '#ffcc80', 130, 0.5, 12);
          for (const j of e.blasted) paintTile(j);
          if (e.blasted.length) UI.toast(`${e.blasted.length} mine${e.blasted.length > 1 ? 's' : ''} blown out. They go off with your flags.`, 'gold');
          await FX.wait(300);
        }
        break;
      }
      case 'sure': for (const j of e.cells) paintTile(j, { fresh: true }); SFX.flag(true); UI.toast('A mine! It gets a sure flag.', 'gold'); await FX.wait(250); break;

      // ---- the detonation
      case 'detStart': {
        $('#board').classList.add('det');
        $('.score-now .lbl').textContent = 'Score';
        setMult(1); shownChips = e.chips; chipsEl().textContent = ML.fmt(e.chips);
        scoreEl().textContent = '0'; setGoal(0);
        SFX.lit();
        await FX.wait(e.count ? 380 : 200);
        break;
      }
      case 'pop': {
        const c = centreOf(e.i), M = ML.MINES[e.type] || ML.MINES.plain;
        if (e.rep === 0) paintTile(e.i); else FX.pop(tiles[e.i], 'flash', 220);
        const n = e.k + e.rep;
        FX.burst(c.x, c.y, [M.color, M.core, '#fff3e0', '#ffcc80'], 22, { speed: 330, up: 160, life: 0.6, size: 7 });
        FX.burst(c.x, c.y, '#fff8e1', 8, { speed: 420, up: 0, g: 0, life: 0.22, size: 8, shape: 'spark' });
        FX.ring(c.x, c.y, M.color, 64, 0.42, 8);
        FX.shake(Math.min(0.42, 0.1 + n * 0.012)); FX.haptic(10);
        SFX.pop(n - 1, c.x);
        const mbox = FX.centre($('.cm.mult'));
        for (const p of e.parts) {
          let from = c;
          if (p.src === 'joker') { const je = jokerEl(p.uid); if (je) { FX.pop(je, 'fire', 420); from = FX.centre(je); } SFX.joker(n, from.x); }
          if (p.money) { FX.float('+$' + p.money, from.x, from.y - 18, 'money'); SFX.coin(n); $('#money').textContent = '$' + e.money; FX.pop($('#money'), 'bump', 350); }
          if (p.xmult) FX.fly('x' + ML.fmtMult(p.xmult), from, mbox, 'x', 360);
          else if (p.mult) FX.fly('+' + ML.fmtMult(p.mult), from, mbox, '', 360);
          if (p.src === 'lucky' && p.mult) FX.float('Lucky!', c.x, c.y - 30, 'money');
        }
        const gap = Math.max(95, 300 * Math.pow(0.9, n));
        await FX.wait(Math.min(260, gap));
        setMult(e.mult);
        if (e.parts.some(p => p.xmult)) SFX.xmult(n); else SFX.mult(Math.min(14, n));
        scoreEl().textContent = ML.fmt(Math.floor(shownChips * e.mult));
        setGoal(shownChips * e.mult / F.target);
        await FX.wait(Math.max(0, gap - 200));
        break;
      }
      case 'fizzle': {
        const c = centreOf(e.i);
        paintTile(e.i);
        FX.burst(c.x, c.y, ['#9e9e9e', '#bdbdbd', '#757575'], 14, { speed: 120, up: 80, g: -120, life: 0.9, size: 9, shape: 'dot' });
        SFX.fizzle(c.x); FX.haptic(4);
        if (e.pen) { FX.float('-' + e.pen + ' Mult', c.x, c.y - 12, 'bad'); }
        else FX.float('Wrong, but free', c.x, c.y - 12, 'money');
        await FX.wait(220);
        setMult(e.mult);
        scoreEl().textContent = ML.fmt(Math.floor(shownChips * e.mult));
        await FX.wait(200);
        break;
      }
      case 'shatter': {
        const c = centreOf(e.i);
        SFX.shatter(); FX.burst(c.x, c.y, ['#e0f7fa', '#48e6f1', '#b2ebf2'], 26, { speed: 380, up: 120, life: 0.6, size: 6, shape: 'blade' });
        FX.float('Shattered', c.x, c.y + 20, 'bad');
        await FX.wait(260);
        break;
      }
      case 'bonus': {
        const je = jokerElById(e.id), from = je ? FX.centre(je) : FX.centre($('.cm.mult'));
        if (je) FX.pop(je, 'fire', 420);
        SFX.joker(4, from.x);
        await FX.fly('+' + e.mult, from, FX.centre($('.cm.mult')), '', 380);
        setMult(e.totalMult); SFX.mult(6);
        scoreEl().textContent = ML.fmt(Math.floor(shownChips * e.totalMult));
        await FX.wait(160);
        break;
      }
      case 'joker': {
        const je = jokerEl(e.uid), from = je ? FX.centre(je) : FX.centre($('.cm.mult'));
        if (je) FX.pop(je, 'fire', 420);
        const k = all.indexOf(e);
        SFX.joker(k % 8, from.x);
        if (e.chips) {
          await FX.fly('+' + ML.fmt(e.chips), from, FX.centre($('.cm.chips')), 'chips', 380);
          setChips(e.totalChips); SFX.chips(8);
        }
        if (e.mult) { await FX.fly('+' + ML.fmtMult(e.mult), from, FX.centre($('.cm.mult')), '', 380); setMult(e.totalMult); SFX.mult(8); }
        if (e.xmult) { await FX.fly('x' + ML.fmtMult(e.xmult), from, FX.centre($('.cm.mult')), 'x', 380); setMult(e.totalMult); SFX.xmult(6); FX.shake(0.25); }
        scoreEl().textContent = ML.fmt(Math.floor(shownChips * shownMult));
        setGoal(shownChips * shownMult / F.target);
        await FX.wait(200);
        break;
      }
      case 'final': {
        await FX.wait(150);
        const big = e.won && e.score >= e.target * 2;
        SFX.total(e.won);
        FX.shake(e.won ? 0.5 : 0.15);
        await FX.countTo(scoreEl(), 0, e.score, e.won ? 700 : 500);
        setGoal(e.score / e.target);
        const board = $('#board');
        board.classList.remove('det');
        if (e.won) {
          board.classList.add('won');
          await sweepWin();
          const bc = FX.centre($('#board-frame'));
          FX.confetti(bc.x, bc.y - 40, ['#aad751', '#ffd54f', '#e5c29f', '#ff7043', '#48e6f1', '#b648f2'], big ? 200 : 120);
          SFX.win(); FX.haptic([20, 40, 20]);
        } else {
          board.classList.add('lost');
          for (let i = 0; i < F.N; i++) if (F.st[i] === ST.HID && F.mine[i]) paintTile(i, { reveal: true });
          SFX.lose(); FX.haptic(80);
        }
        resultBanner(e.won, e.score, e.target);
        await FX.wait(e.won ? 1100 : 1300);
        break;
      }
      default: break;
    }
  }
  // After a win the rest of the field blows open in a wave from the middle.
  async function sweepWin() {
    const F = UI.S.field;
    const cx = (F.W - 1) / 2, cy = (F.H - 1) / 2, rest = [];
    for (let i = 0; i < F.N; i++) if (F.st[i] === ST.HID || F.st[i] === ST.FLAG) rest.push(i);
    if (!rest.length) return;
    rest.sort((a, b) => Math.hypot(a % F.W - cx, ((a / F.W) | 0) - cy) - Math.hypot(b % F.W - cx, ((b / F.W) | 0) - cy));
    SFX.rustle(10);
    const batch = Math.max(1, Math.ceil(rest.length / 10));
    for (let k = 0; k < rest.length; k += batch) {
      for (const i of rest.slice(k, k + batch)) {
        const el = tiles[i];
        if (F.mine[i]) { el.className = el.className.replace(/\b(f|s)\b/g, '') + ' x'; el.innerHTML = ML.mineSvg(F.mine[i]); }
        else { el.classList.add('o'); el.innerHTML = F.num[i] && !F.fog[i] ? `<span class="n n${F.num[i]} new">${F.num[i]}</span>` : ''; }
        if (Math.random() < 0.35) { const p = centreOf(i); FX.burst(p.x, p.y, ['#aad751', '#a2d149'], 3, { speed: 160, up: 160, life: 0.4, size: 5 }); }
      }
      await FX.wait(30);
    }
  }
})(window.ML = window.ML || {});
