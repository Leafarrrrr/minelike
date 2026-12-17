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
  let held = null, heldGen = 0;

  // ---------------------------------------------------------------- small helpers
  UI.toast = function (text, cls, ms) {
    const box = $('#toasts');
    box.replaceChildren();
    const el = document.createElement('div');
    el.className = 'toast ' + (cls || '');
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, ms || 2600);
  };
  const once = {};
  UI.tipOnce = function (key, text, cls) { if (once[key] || (UI.P && UI.P.tips && UI.P.tips[key])) return; once[key] = true; if (UI.P) { UI.P.tips = UI.P.tips || {}; UI.P.tips[key] = 1; UI.saveProfile(); } UI.toast(text, cls || 'gold', 4200); };
  const centreOf = (i) => tiles[i] ? FX.centre(tiles[i]) : { x: innerWidth / 2, y: innerHeight / 2 };
  // Centres of many tiles from one measurement of the board, so a flood doesn't force a layout per tile.
  function tileCentres() {
    const F = UI.S.field, board = $('#board'), r = board && board.getBoundingClientRect();
    if (!r || !r.width) return centreOf;
    const ts = r.width / F.W;
    return (i) => ({ x: r.left + (i % F.W + 0.5) * ts, y: r.top + (((i / F.W) | 0) + 0.5) * ts });
  }
  const isGrass = (s) => s === ST.HID || s === ST.FLAG || s === ST.SURE || s === ST.FIZZ;
  UI.mineColor = (type) => (ML.MINES[type] || ML.MINES.plain).color;
  // Writes that skip themselves when nothing changed, so a re-render doesn't touch the DOM.
  const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const setAttr = (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };

  // ---------------------------------------------------------------- HUD
  // Pops run on the Web Animations API. A new pop on the same element starts from the pose on screen,
  // so quick repeats never snap back to rest, and no class timer is left to cut a later pop short.
  const EASE = 'cubic-bezier(.23, 1, .32, 1)';
  const keys = (list) => list.map(([transform, offset]) => ({ transform, offset, easing: EASE }));
  const BUMP = keys([['scale(1)', 0], ['scale(1.12)', 0.35], ['scale(1)', 1]]);
  const KICK = keys([['none', 0], ['translateY(-2px) scale(1.045)', 0.36], ['none', 1]]);
  const JFIRE = keys([['translateY(0) rotate(0)', 0], ['translateY(-8px) rotate(-4deg) scale(1.08)', 0.3], ['translateY(0) rotate(3deg)', 0.65], ['none', 1]]);
  const pops = new WeakMap(), flashes = new WeakMap();
  function kick(el, frames, ms, easing) {
    if (!el || !el.animate || FX.calm || FX.skip) return null;
    const old = pops.get(el);
    if (old && old.playState === 'running') {
      const from = getComputedStyle(el).transform;
      old.cancel();
      if (from && from !== 'none') frames = [Object.assign({}, frames[0], { transform: from })].concat(frames.slice(1));
    }
    const a = el.animate(frames, { duration: FX.dur(ms), easing: easing || 'linear' });
    pops.set(el, a);
    return a;
  }
  function flash(el) {
    if (!el || !el.animate || FX.calm || FX.skip) return;
    const old = flashes.get(el); if (old) old.cancel();
    flashes.set(el, el.animate([{ filter: 'brightness(2.6)' }, { filter: 'none' }], { duration: FX.dur(220), easing: 'linear' }));
  }
  // A small reaction never cuts off a bigger one (a hop can't interrupt a duck or a cheer).
  const MOODS = {
    hop: [1, 330, ['none', 'scale(1.08,.9)', 'translateY(-12%) rotate(-6deg)', 'none']],
    peek: [2, 580, ['translateY(50%) scale(.8)', 'translateY(-8%) rotate(-5deg)', 'rotate(3deg)', 'none']],
    duck: [3, 580, ['none', 'translateY(24%) rotate(10deg) scale(.85)', 'translateY(20%) rotate(-8deg)', 'none']],
    cheer: [3, 580, ['none', 'translateY(-22%) rotate(-10deg)', 'none', 'translateY(-12%) rotate(9deg)', 'none']]
  };
  let moleAnim = null, moleRank = 0;
  function mole(mood) {
    const [rank, ms, poses] = MOODS[mood];
    if (moleAnim && moleAnim.playState === 'running' && rank < moleRank) return;
    const a = kick($('.field-mole'), poses.map(transform => ({ transform })), ms, 'ease-out');
    if (a) { moleAnim = a; moleRank = rank; }
  }
  // Count-ups run beside the game instead of holding up the next tap. A newer count on the same
  // element carries on from the number on screen, so a value never runs backwards.
  const counts = new WeakMap();
  function stopCount(el) { const job = counts.get(el); if (job) { job.live = false; counts.delete(el); } }
  function countUp(el, from, to, ms, done) {
    const old = counts.get(el);
    if (old) { from = old.cur; stopCount(el); }
    const text = ML.fmt(to), d = FX.dur(ms);
    if (d <= 16 || from === to || FX.calm || document.hidden) { setText(el, text); if (done) done(); return; }
    const job = { cur: from, text, live: true }, t0 = performance.now();
    counts.set(el, job);
    const finish = () => {
      if (!job.live) return;
      stopCount(el); job.cur = to; setText(el, text);
      if (done) done();
    };
    const step = (t) => {
      if (!job.live) return;
      const k = Math.max(0, Math.min(1, (t - t0) / d));
      if (k >= 1 || FX.skip) { finish(); return; }
      job.cur = from + (to - from) * (1 - Math.pow(1 - k, 3));
      setText(el, ML.fmt(job.cur));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(finish, d + 150);
  }
  // FX.wait and FX.fly only look at FX.skip when they start. Wrapped, they also end the moment a tap
  // asks to skip, so a waiting tap never sits out the rest of a long pause.
  const wakers = new Set();
  function skippable(p) {
    if (FX.skip) return p;
    return new Promise((res) => { const done = () => { wakers.delete(done); res(); }; wakers.add(done); p.then(done, done); });
  }
  const wait = (ms) => skippable(FX.wait(ms));
  function skipNow() { FX.skip = true; for (const w of Array.from(wakers)) w(); }
  // Reserve room for the final value before a count-up, not on each frame.
  function sizeNumber(el, text) {
    el.style.setProperty('--digits', text.length);
    el.parentElement.classList.toggle('long-value', text.length > 5);
  }
  function number(el, text) {
    const job = counts.get(el);
    if (job) { if (job.text === text) return; stopCount(el); }
    if (el.textContent === text) return;
    sizeNumber(el, text);
    el.textContent = text;
  }
  function money(n) {
    const el = $('#money'), text = '$' + n;
    if (el.textContent === text) return;
    el.classList.toggle('many', text.length >= 4);
    el.textContent = text;
  }
  function score(v, ms) {
    const el = $('#score'), text = ML.fmt(v);
    if (ms && v > shownScore) { sizeNumber(el, text); countUp(el, shownScore, v, ms); }
    else number(el, text);
    if (v !== shownScore && v > 0) {
      kick(el, [{ transform: 'none' }, { transform: v > shownScore ? 'scale(1.16) rotate(-3deg)' : 'scale(.87)' }, { transform: 'none' }], 260, 'ease-out');
    }
    shownScore = v;
    setGoal(v / UI.S.field.target);
  }
  UI.renderHud = function () {
    const S = UI.S; if (!S) return;
    const F = S.field, B = ML.BLINDS[S.blind], boss = E.bossOf(F.boss);
    const chip = $('#field-chip');
    chip.classList.toggle('boss', !!boss);
    const ante = `Ante ${S.ante}${S.ante <= C.antes ? '/' + C.antes : ''}`, name = boss ? boss.name : B.name;
    const anteEl = $('.ante', chip), anteHtml = ante + (boss ? ' ' + ML.icon(boss.icon) + ' Boss' : '');
    if (anteEl._html !== anteHtml) { anteEl.innerHTML = anteHtml; anteEl._html = anteHtml; }
    setText($('.fname', chip), name);
    chip.classList.toggle('long-name', name.length > 11);
    setAttr(chip, 'aria-label', `${ante}, ${name}. ${boss ? boss.desc + ' ' : ''}Field details`);
    money(S.money);
    number($('#target'), ML.fmt(F.target));
    const detonating = S.phase === 'won' || S.phase === 'over' || UI.detonating;
    const lbl = $('.score-now .lbl');
    if (!detonating) {
      const pv = E.preview(S);
      if (shownMult !== pv.mult && F.gen) kick($('#mult'), BUMP, 270);
      shownChips = pv.chips; shownMult = pv.mult;
      number($('#chips'), ML.fmt(pv.chips));
      number($('#mult'), ML.fmtMult(pv.mult));
      setText(lbl, F.gen ? 'If flags are right' : 'Score');
      score(pv.chips * pv.mult);
    } else if (!UI.detonating && S.result && S.result.score != null) {
      setText(lbl, 'Score');
      number($('#chips'), ML.fmt(S.result.chips));
      number($('#mult'), ML.fmtMult(S.result.mult));
      score(S.result.score);
    }
    renderDigs(); renderFuses(); renderDet();
  };
  function setGoal(k) {
    const bar = $('.goal-bar');
    $('#goal-fill').style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`;
    if (k >= 1 && !bar.classList.contains('full')) mole('cheer');
    bar.classList.toggle('full', k >= 1);
    $('.score-now').classList.toggle('win', k >= 1);
  }
  function renderDigs() {
    const S = UI.S, F = S.field, el = $('#digs');
    const row = $('.pip-row', el);
    if (row.childElementCount !== F.digsMax) row.innerHTML = '<span class="pip"></span>'.repeat(F.digsMax);
    for (let k = 0; k < F.digsMax; k++) row.children[k].classList.toggle('used', k >= F.digsLeft);
    el.classList.toggle('none', F.gen && F.digsLeft === 0 && S.phase === 'field');
    const title = F.gen ? F.digsLeft + ' digs left' : 'First dig is free, then ' + F.digsLeft + ' digs';
    if (el.title !== title) el.title = title;
    setAttr(el, 'aria-label', title);
  }
  function renderFuses(burnIdx) {
    const S = UI.S, el = $('#fuses');
    const row = $('.fuse-row', el);
    if (row.childElementCount !== S.maxFuses) row.innerHTML = '<span class="field-icon bomb"></span>'.repeat(S.maxFuses);
    for (let k = 0; k < S.maxFuses; k++) {
      row.children[k].classList.toggle('out', k >= S.fuses);
      if (k === burnIdx) FX.pop(row.children[k], 'burn', 550);
    }
    setAttr(el, 'aria-label', S.fuses + ' of ' + S.maxFuses + ' fuses left');
  }
  function renderDet() {
    const S = UI.S, F = S.field, b = $('#btn-det');
    // Stays live while a dig plays out (a press waits its turn), so it doesn't flash disabled on every dig.
    const can = S.phase === 'field';
    if (b.disabled === can) b.disabled = !can;
    b.classList.toggle('armed', detArm && can);
    b.classList.toggle('ready', can && !detArm && (F.digsLeft === 0 || E.safeLeft(F) === 0));
    setText($('.det-label', b), detArm && can ? 'Tap again' : 'Detonate');
  }
  // An empty crew slot shows a hard hat waiting for someone to wear it.
  const jester = `<svg viewBox="0 0 24 20" aria-hidden="true" fill="currentColor">
    <path d="M3.4 14.4a8.6 8.6 0 0 1 17.2 0z"/><rect x="1.2" y="13.6" width="21.6" height="3.6" rx="1.8"/>
    <rect x="10.6" y="4.2" width="2.8" height="8.6" rx="1.2" opacity=".45"/>
  </svg>`;
  UI.renderDock = function () {
    const S = UI.S; if (!S) return;
    setText($('#joker-count'), `${S.jokers.length}/${C.maxJokers}`);
    setText($('#tool-count'), `${S.tools.length}/${C.maxTools}`);
    // Rebuild a row only when its cards changed: a rebuild reloads the art and restarts every animation in it.
    const jbox = $('#jokers'), tbox = $('#tools');
    const jsig = C.maxJokers + '|' + S.jokers.map(j => j.uid + ':' + j.id + ':' + UI.portrait(j.id)).join('|');
    if (jbox._sig !== jsig || jbox._first !== jbox.firstElementChild) {
      let jh = '';
      for (let k = 0; k < C.maxJokers; k++) {
        const j = S.jokers[k];
        if (!j) { jh += `<div class="jk empty" aria-hidden="true">${jester}</div>`; continue; }
        const J = ML.JOKERS[j.id], v = J.now ? J.now(S, j) : '';
        jh += `<button class="jk" data-uid="${j.uid}" style="--rc:var(--c-${['', 'common', 'uncommon', 'rare'][J.rarity]})" title="${J.name}: ${J.desc}" aria-label="${J.name}: ${J.desc} ${v}">${UI.portrait(j.id)}<span class="jn">${J.name}</span>${v && /^[+x]/.test(v) ? `<span class="val">${v}</span>` : ''}</button>`;
      }
      jbox.innerHTML = jh;
      jbox._sig = jsig; jbox._first = jbox.firstElementChild;
    } else {
      S.jokers.forEach((j, k) => {
        const b = jbox.children[k], J = ML.JOKERS[j.id], v = J.now ? J.now(S, j) : '';
        if (!b) return;
        setAttr(b, 'aria-label', `${J.name}: ${J.desc} ${v}`);
        let val = $('.val', b);
        if (v && /^[+x]/.test(v)) {
          if (!val) { val = document.createElement('span'); val.className = 'val'; b.appendChild(val); }
          setText(val, v);
        } else if (val) val.remove();
      });
    }
    const tsig = C.maxTools + '|' + S.tools.map(t => t ? t.uid + ':' + t.id : '-').join('|');
    if (tbox._sig !== tsig || tbox._first !== tbox.firstElementChild) {
      let th = '';
      for (let k = 0; k < C.maxTools; k++) {
        const t = S.tools[k];
        th += t ? `<button class="tool${UI.armedTool === k ? ' on' : ''}" data-k="${k}" aria-pressed="${UI.armedTool === k}" aria-label="${ML.GOODS[t.id].name}" title="${ML.GOODS[t.id].name}">${ML.icon(ML.GOODS[t.id].icon)}</button>` : `<div class="tool empty" aria-hidden="true">+</div>`;
      }
      tbox.innerHTML = th;
      tbox._sig = tsig; tbox._first = tbox.firstElementChild;
    } else {
      for (const b of tbox.children) {
        if (!b.dataset.k) continue;
        const on = UI.armedTool === +b.dataset.k;
        b.classList.toggle('on', on);
        setAttr(b, 'aria-pressed', String(on));
      }
    }
    setText($('#btn-bag .cnt'), String(S.bag.length));
    setAttr($('#btn-bag'), 'aria-label', `Your bag: ${S.bag.length} mines`);
    $$('.mode-b').forEach(b => setAttr(b, 'aria-pressed', String(b.dataset.mode === UI.mode)));
  };
  UI.renderAll = function () { buildBoard(); UI.paintAll(); UI.renderHud(); UI.renderDock(); UI.fitBoard(); UI.showIntroBanner(); };

  // ---------------------------------------------------------------- board
  function buildBoard() {
    const F = UI.S.field, board = $('#board');
    if (builtFor === F && tiles.length === F.N) return;
    clearTimeout(chordTimer); clearTimeout(detTimer);
    pending = chordArm = cursor = -1; detArm = false;
    dropHeld();
    builtFor = F;
    board.style.setProperty('--w', F.W);
    board.removeAttribute('aria-activedescendant');
    const arrive = !F.gen && !FX.calm;
    board.className = arrive ? 'board arriving' : 'board';
    let html = '';
    for (let i = 0; i < F.N; i++) {
      const r = (i / F.W) | 0, c = i % F.W;
      const delay = Math.round(230 * (r + c) / (F.W + F.H - 2));
      if (c === 0) html += '<div class="terrain-row" role="row">';
      html += `<div class="t" id="tile-${i}" data-i="${i}" role="gridcell" style="--lag:${delay}ms"></div>`;
      if (c === F.W - 1) html += '</div>';
    }
    board.innerHTML = html;
    tiles = $$('.t', board);
    $('.terrain-scroll').scrollTop = $('.terrain-scroll').scrollLeft = 0;
    if (arrive) mole('peek');
  }
  UI.forceRebuild = () => { builtFor = null; };
  UI.fitBoard = function () {
    const S = UI.S; if (!S || !$('#scr-game').classList.contains('on')) return;
    const F = S.field, area = $('#board-area');
    // The rim takes four pixels per side. Pan only when tiles would get too small.
    const aw = area.clientWidth - 8, ah = area.clientHeight - 8;
    if (aw <= 0 || ah <= 0) return;
    const ts = Math.max(20, Math.min(72, Math.floor(Math.min(aw / F.W, ah / F.H))));
    area.classList.toggle('pan', ts * F.H > ah || ts * F.W > aw);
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
      if (F.fog[i]) html = `<span class="n fog">?</span>`;
      else if (n > 0) { html = `<span class="n n${n}">${n}</span>`; cls += ' cn'; }
      const nb = [[r - 1, c, 'eT'], [r + 1, c, 'eB'], [r, c - 1, 'eL'], [r, c + 1, 'eR']];
      for (const [rr, cc, k] of nb) if (rr >= 0 && rr < F.H && cc >= 0 && cc < F.W && isGrass(F.st[rr * F.W + cc])) cls += ' ' + k;
    } else if (s === ST.FLAG || s === ST.SURE || s === ST.FIZZ) {
      cls += s === ST.SURE ? ' s' : s === ST.FLAG ? ' f' : ' z';
      // A background-image span: an <img> per flag reloads and flickers on iOS each time it is re-inserted.
      html = '<span class="flag-ic"></span>';
    } else if (s === ST.DUG) { cls += ' x'; html = ML.mineSvg(F.mine[i]); }
    else if (s === ST.BLAST) { cls += ' bl'; html = ML.mineSvg(F.mine[i]); }
    else if (s === ST.WENT) { cls += ' w det-on'; html = ML.mineSvg(F.mine[i]); }
    else if (o.reveal && F.mine[i]) { cls += ' x'; html = ML.mineSvg(F.mine[i]); }
    if (s === ST.HID && F.hint[i]) cls += ' h';
    if (isGrass(s) && s !== ST.FIZZ && !o.reveal) cls += ' turf';
    if (i === cursor) cls += ' cur';
    if (el.className !== cls) el.className = cls;
    // Only rebuild the inside when it shows something else (or should play its entrance again).
    if (o.fresh || el._html !== html) {
      el.innerHTML = o.fresh && html && !FX.calm ? html.replace(/class="(n|flag-ic)\b/, 'class="$1 new') : html;
      el._html = html;
    }
    setAttr(el, 'aria-label', `Row ${r + 1}, column ${c + 1}: ` + (s === ST.OPEN ? (F.fog[i] ? 'hidden number' : F.num[i] ? String(F.num[i]) : 'blank')
      : s === ST.FLAG ? 'flag' : s === ST.SURE ? 'sure flag' : s === ST.WENT ? 'mine, went off' : s === ST.DUG ? 'mine, dug up' : s === ST.BLAST ? 'mine, blown out' : s === ST.FIZZ ? 'wrong flag' : F.hint[i] ? 'safe grass' : 'grass'));
  }
  UI.paintTile = paintTile;
  UI.paintAll = function () { const F = UI.S.field; for (let i = 0; i < F.N; i++) paintTile(i); };
  function repaintAround(cells) {
    const F = UI.S.field, nb = SV.neighbours(F.W, F.H), fresh = new Set(cells), edges = new Set();
    for (const i of cells) for (const j of nb[i]) if (!fresh.has(j) && F.st[j] === ST.OPEN) edges.add(j);
    for (const i of edges) paintTile(i);
  }

  // ---------------------------------------------------------------- banner
  UI.showIntroBanner = function () {
    const S = UI.S, F = S.field, ban = $('#banner');
    if (S.phase !== 'intro') { if (!ban.classList.contains('result')) ban.hidden = true; return; }
    const boss = E.bossOf(F.boss), B = ML.BLINDS[S.blind];
    ban.className = 'banner intro';
    ban.innerHTML = (boss ? `<div class="boss-rule">${ML.icon(boss.icon)}<span>${boss.desc}</span></div>` : '') +
      `<h2>Tap a tile. First dig is free!</h2>` +
      `<p>${F.total} mines in ${F.W}&times;${F.H} · Score <b>${ML.fmt(F.target)}</b> to earn $${B.reward}</p>`;
    ban.hidden = false;
  };
  function hideBanner() {
    const ban = $('#banner'); if (ban.hidden) return;
    ban.classList.add('out');
    setTimeout(() => { if (ban.classList.contains('out')) { ban.hidden = true; ban.classList.remove('out'); } }, 220);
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
    if (i >= 0 && tiles[i]) {
      tiles[i].classList.add('cur');
      $('#board').setAttribute('aria-activedescendant', tiles[i].id);
      if ($('#board-area').classList.contains('pan')) tiles[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else $('#board').removeAttribute('aria-activedescendant');
  }
  UI.setMode = function (m) { UI.mode = m; UI.renderDock(); SFX.ui(); };

  // A tap or long-press made while an animation plays is kept (the newest one wins), the animation is
  // fast-forwarded, and the input is applied as soon as the board is free, if it still makes sense then.
  function hold(kind, i) {
    const S = UI.S; if (!S || UI.detonating || !E.canAct(S)) return;
    if (kind === 'det' && S.phase !== 'field') return;
    const F = S.field;
    if (held && held.kind === kind && held.i === i && held.F === F && held.mode === UI.mode && kind === 'tap' && UI.armedTool < 0) held.n = 2;
    else held = { kind, i, n: 1, S, F, st: i >= 0 ? F.st[i] : -1, mode: UI.mode, tool: UI.armedTool };
    heldGen++;
    skipNow();
  }
  function dropHeld() { held = null; heldGen++; }
  async function runHeld() {
    const q = held; if (!q || UI.busy) return;
    held = null;
    const gen = ++heldGen;
    const ok = () => gen === heldGen && !UI.busy && !UI.detonating && UI.S === q.S && UI.S.field === q.F && E.canAct(q.S) &&
      UI.mode === q.mode && UI.armedTool === q.tool && !$('.modal-back') && $('#scr-game').classList.contains('on');
    for (let n = 0; n < q.n && ok(); n++) {
      if (q.kind === 'det') { UI.detonatePressed(true); break; }
      if (q.kind === 'menu') { UI.openMenu(); break; }
      // Never apply it twice to a tile that changed under the first one (a dig, a flag).
      if (q.F.st[q.i] !== q.st) break;
      if (q.kind === 'long') onLong(q.i, true);
      else await onTap(q.i, true);
    }
  }

  async function onTap(i, replay) {
    const S = UI.S; if (!S) return;
    if (UI.busy) { hold('tap', i); return; }
    if (!replay) dropHeld();
    const F = S.field;
    if (S.phase !== 'intro' && S.phase !== 'field') return;
    $('#board').classList.remove('arriving');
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
  function onLong(i, replay) {
    const S = UI.S; if (!S) return;
    if (UI.busy) { hold('long', i); return; }
    if (!replay) dropHeld();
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
    if (r.on) {
      mole('hop');
      FX.burst(c.x, c.y - 6, ['#b7ef55', '#ffed8a'], 4, { speed: 120, up: 120, life: 0.35, size: 5 });
    }
    UI.renderHud(); UI.save();
    if (r.on) UI.tipOnce('flag1', 'Right flag: +1 Mult. Wrong flag: −2 Mult.');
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
    if (first) UI.tipOnce('first', UI.touch ? 'Hold a tile to flag it. Double-tap a clue to dig.' : 'Right-click to flag. Double-click a clue to dig.');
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
    if (ev && ev.err === 'first') { UI.toast('Dig first, then use the ' + ML.GOODS[t.id].name + '.'); return; }
    if (ev && ev.err === 'none') { UI.toast('No hidden mines left for the ' + ML.GOODS[t.id].name + ' to find.'); return; }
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
    // A missing art file must never make a flagged cell look diggable: fall back to the drawn flag.
    const art = new Image();
    art.onerror = () => document.documentElement.classList.add('no-flag-art');
    art.src = 'art/flag.webp';
    // Drop the entrance class once it has played, so the pop can never replay on a later restyle.
    board.addEventListener('animationend', (e) => { if (e.target.classList.contains('new')) e.target.classList.remove('new'); });
    const middle = () => Math.floor(UI.S.field.H / 2) * UI.S.field.W + Math.floor(UI.S.field.W / 2);
    board.addEventListener('focus', () => { if (cursor < 0 && board.matches(':focus-visible')) setCursor(middle()); });
    let press = null;
    function release() {
      if (!press) return;
      clearTimeout(press.timer);
      press.tile.classList.remove('down');
      press = null;
    }
    board.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('.t'); if (!t || e.button === 2) return;
      SFX.unlock();
      UI.touch = e.pointerType !== 'mouse';
      release();
      board.classList.remove('arriving');
      t.classList.add('down');
      press = { i: +t.dataset.i, tile: t, x: e.clientX, y: e.clientY, long: false, timer: 0 };
      if (e.pointerType !== 'mouse') press.timer = setTimeout(() => { if (press) { press.long = true; onLong(press.i); } }, 360);
    });
    board.addEventListener('pointermove', (e) => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 16) release();
    });
    board.addEventListener('pointerup', (e) => {
      if (!press) return;
      const p = press; release();
      if (p.long) return;
      const t = e.target.closest('.t');
      onTap(t ? +t.dataset.i : p.i);
    });
    board.addEventListener('pointercancel', release);
    board.addEventListener('pointerleave', release);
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
    $('#btn-menu').addEventListener('click', () => { if (UI.busy) hold('menu', -1); else UI.openMenu(); });
    $('#btn-menu').innerHTML = ML.icon('menu');
    addEventListener('keydown', (e) => {
      if (!UI.S || !$('#scr-game').classList.contains('on')) return;
      if ($('.modal-back') || e.defaultPrevented) return;
      const F = UI.S.field;
      if (e.key === 'Escape') { disarm(); if (UI.armedTool >= 0) { UI.armedTool = -1; UI.renderDock(); } return; }
      const mv = { ArrowUp: -F.W, ArrowDown: F.W, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (mv) {
        e.preventDefault();
        let n = cursor < 0 ? middle() : cursor + mv;
        if (e.key === 'ArrowLeft' && cursor % F.W === 0) n = cursor;
        if (e.key === 'ArrowRight' && cursor % F.W === F.W - 1) n = cursor;
        if (n >= 0 && n < F.N) { setCursor(n); board.focus({ preventScroll: true }); }
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0 && !e.target.closest('button')) { e.preventDefault(); onTap(cursor); }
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
      el.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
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
  UI.detonatePressed = function (replay) {
    const S = UI.S; if (!S || S.phase !== 'field') return;
    if (UI.busy) { hold('det', -1); return; }
    if (!replay) dropHeld();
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
    dropHeld();
    UI.stopTimer();
    $('#toasts').replaceChildren();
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
  function setChips(v) { shownChips = v; number(chipsEl(), ML.fmt(v)); kick($('.cm.chips'), KICK, 280); }
  function setMult(v) { shownMult = v; number(multEl(), ML.fmtMult(v)); kick($('.cm.mult'), KICK, 280); }
  function jokerEl(uid) { return $(`.jk[data-uid="${uid}"]`) || $(`.jk[data-uid]`); }
  function jokerElById(id) { const S = UI.S, j = S.jokers.find(x => x.id === id); return j ? $(`.jk[data-uid="${j.uid}"]`) : null; }

  UI.play = async function (events, ctx) {
    if (!events || !events.length) return;
    ctx = ctx || {};
    UI.busy = true; renderDet();
    const skip = () => skipNow();
    if (events.some(e => e.t === 'detStart')) { document.addEventListener('pointerdown', skip, { once: true }); }
    try {
      for (let k = 0; k < events.length; k++) await playOne(events[k], ctx, events);
    } catch (err) { console.error(err); }
    finally {
      document.removeEventListener('pointerdown', skip);
      FX.skip = false; UI.busy = false;
    }
    UI.renderHud();
    if (held) setTimeout(runHeld, 0);
  };

  async function playOne(e, ctx, all) {
    const S = UI.S, F = S.field;
    switch (e.t) {
      case 'start': break;
      case 'open': {
        const at = tileCentres(), fc = at(e.from != null ? e.from : e.cells[0].i);
        mole('hop');
        if (e.dig) { if (ctx.chord) SFX.chord(fc.x); else SFX.dig(fc.x); FX.haptic(8); }
        FX.burst(fc.x, fc.y, ['#aad751', '#a2d149', '#8fbf3f', '#c8a27c'], 10, { speed: 220, up: 160, life: 0.5, size: 7 });
        const byD = new Map();
        for (const c of e.cells) { if (!byD.has(c.d)) byD.set(c.d, []); byD.get(c.d).push(c); }
        const depths = Array.from(byD.keys()).sort((a, b) => a - b);
        let sampled = 0;
        const every = Math.max(1, Math.round(e.cells.length / 40));
        await cascade(depths.length, (k) => {
          for (const c of byD.get(depths[k])) {
            paintTile(c.i, { fresh: true });
            if ((sampled++ % every) === 0) { const p = at(c.i); FX.burst(p.x, p.y, ['#aad751', '#a2d149', '#9ccc65'], 3, { speed: 140, up: 140, life: 0.4, size: 5 }); }
          }
        }, (k) => SFX.tile(k, fc.x));
        repaintAround(e.cells.map(c => c.i));
        if (e.cells.length >= 12) SFX.rustle(Math.min(10, e.cells.length / 6));
        const gained = e.chips;
        if (gained > 0) {
          FX.float('+' + ML.fmt(gained) + ' Chips', fc.x, fc.y - 10, 'chips' + (gained >= 60 ? ' huge' : ''));
          SFX.chips(Math.min(12, Math.floor(gained / 10)), fc.x);
        }
        if (e.bonus > 0) { kick(jokerElById('cartographer'), JFIRE, 420); FX.float('Double Chips!', fc.x, fc.y - 40, 'chips'); }
        // The count-up runs on its own: the next tap never waits for it.
        const from = shownChips;
        shownChips = e.total;
        sizeNumber(chipsEl(), ML.fmt(e.total));
        countUp(chipsEl(), from, e.total, 180, () => kick($('.cm.chips'), KICK, 280));
        if (S.phase === 'field') { const pv = E.preview(S); score(pv.chips * pv.mult, 180); }
        UI.renderHud();
        break;
      }
      case 'boom': {
        mole('duck');
        const el = tiles[e.i], c = centreOf(e.i);
        paintTile(e.i); flash(el);
        FX.shake(0.8); FX.haptic([40, 30, 80]);
        FX.burst(c.x, c.y, ['#ff7043', '#ffca28', '#6d4c41', '#3e2723', '#ff5722'], 46, { speed: 460, up: 220, life: 0.85, size: 8 });
        FX.burst(c.x, c.y, '#ffe0b2', 16, { speed: 600, up: 0, g: 0, life: 0.3, size: 10, shape: 'spark' });
        FX.ring(c.x, c.y, '#ffab91', 120, 0.5, 10);
        SFX.boom(c.x);
        if (e.fuse) {
          renderFuses(S.fuses);
          UI.toast(S.fuses > 0 ? `Boom! A fuse burnt out. ${S.fuses} left.` : 'Boom! That was your last fuse.', 'warn', 3000);
        } else if (e.saved === 'steel') UI.toast('A Steel mine. No fuse lost.', 'gold');
        else if (e.saved === 'canary') { FX.float('Canary!', c.x, c.y - 30, 'money'); UI.toast('The canary sang in time. No fuse lost.', 'gold'); }
        else if (e.saved === 'insurance') { kick(jokerElById('insurance'), JFIRE, 420); UI.toast('Insurance paid out. No fuse lost.', 'gold'); }
        await wait(520);
        break;
      }
      case 'dead': {
        await wait(300);
        $('#board').classList.add('lost');
        for (let i = 0; i < F.N; i++) if ((F.st[i] === ST.HID || F.st[i] === ST.FLAG) && F.mine[i]) paintTile(i, { reveal: true });
        SFX.lose();
        resultBanner(false, 0, 0, 'Out of fuses');
        await wait(1100);
        break;
      }
      case 'tool': {
        const c = e.i != null ? centreOf(e.i) : FX.centre($('#tools'));
        if (e.id === 'spade') { SFX.spade(); FX.pop($('#digs'), 'bump'); FX.float('+1 dig', c.x, c.y - 20, 'chips'); renderDigs(); await wait(250); }
        else if (e.id === 'canary') {
          SFX.spade(); FX.pop($('#fuses'), 'bump'); FX.float('Canary on watch', c.x, c.y - 20, 'money');
          UI.toast('The next mine you dig up on this field costs no fuse.', 'gold'); await wait(250);
        } else if (e.id === 'detector') {
          SFX.sonar();
          for (const j of e.sure) { const p = centreOf(j); FX.ring(p.x, p.y, '#b2ff59', 60, 0.55, 5); }
          await wait(280);
          for (const j of e.sure) paintTile(j, { fresh: true });
          SFX.flag(true);
          UI.toast(`The detector found ${e.sure.length} mine${e.sure.length > 1 ? 's' : ''}. They're flagged for sure.`, 'gold');
          await wait(300);
        }
        else if (e.id === 'probe') { SFX.probe(); FX.ring(c.x, c.y, '#ffffff', 40, 0.35, 4); await wait(200); }
        else if (e.id === 'sonar') {
          SFX.sonar();
          for (let r = 0; r < 3; r++) setTimeout(() => FX.ring(c.x, c.y, '#b2ff59', 90, 0.7, 5), r * 160);
          await wait(300);
          for (const j of e.sure) paintTile(j, { fresh: true });
          for (const j of e.safe) paintTile(j);
          if (e.sure.length) SFX.flag(true, c.x);
          UI.toast(e.sure.length ? `Sonar found ${e.sure.length} mine${e.sure.length > 1 ? 's' : ''}. They're flagged for sure.` : 'Sonar: no mines there.', 'gold');
          await wait(300);
        } else if (e.id === 'dynamite') {
          SFX.lit(); await wait(350);
          SFX.boom(c.x); FX.shake(0.6); FX.haptic([30, 20, 60]);
          FX.burst(c.x, c.y, ['#ff7043', '#ffca28', '#6d4c41', '#d32f2f'], 50, { speed: 480, up: 200, life: 0.8, size: 8 });
          FX.ring(c.x, c.y, '#ffcc80', 130, 0.5, 12);
          for (const j of e.blasted) paintTile(j);
          if (e.blasted.length) UI.toast(`${e.blasted.length} mine${e.blasted.length > 1 ? 's' : ''} blown out. They go off with your flags.`, 'gold');
          await wait(300);
        }
        break;
      }
      case 'sure': for (const j of e.cells) paintTile(j, { fresh: true }); SFX.flag(true); UI.toast('A mine! It gets a sure flag.', 'gold'); await wait(250); break;

      // ---- the detonation
      case 'detStart': {
        $('#board').classList.add('det');
        mole('duck');
        $('.score-now .lbl').textContent = 'Score';
        setMult(1); shownChips = e.chips; number(chipsEl(), ML.fmt(e.chips));
        score(0);
        SFX.lit();
        await wait(e.count ? 380 : 200);
        break;
      }
      case 'pop': {
        const c = centreOf(e.i), M = ML.MINES[e.type] || ML.MINES.plain;
        if (e.rep === 0) paintTile(e.i); else flash(tiles[e.i]);
        const n = e.k + e.rep;
        FX.burst(c.x, c.y, [M.color, M.core, '#fff3e0', '#ffcc80'], 22, { speed: 330, up: 160, life: 0.6, size: 7 });
        FX.burst(c.x, c.y, '#fff8e1', 8, { speed: 420, up: 0, g: 0, life: 0.22, size: 8, shape: 'spark' });
        FX.ring(c.x, c.y, M.color, 64, 0.42, 8);
        FX.shake(Math.min(0.42, 0.1 + n * 0.012)); FX.haptic(10);
        SFX.pop(n - 1, c.x);
        const mbox = FX.centre($('.cm.mult'));
        for (const p of e.parts) {
          let from = c;
          if (p.src === 'joker') { const je = jokerEl(p.uid); if (je) { kick(je, JFIRE, 420); from = FX.centre(je); } SFX.joker(n, from.x); }
          if (p.money) { FX.float('+$' + p.money, from.x, from.y - 18, 'money'); SFX.coin(n); money(e.money); kick($('#money'), BUMP, 350); }
          if (p.xmult) FX.fly('x' + ML.fmtMult(p.xmult), from, mbox, 'x', 360);
          else if (p.mult) FX.fly('+' + ML.fmtMult(p.mult), from, mbox, '', 360);
          if (p.src === 'lucky' && p.mult) FX.float('Lucky!', c.x, c.y - 30, 'money');
        }
        const gap = Math.max(95, 300 * Math.pow(0.9, n));
        await wait(Math.min(260, gap));
        setMult(e.mult);
        if (e.parts.some(p => p.xmult)) SFX.xmult(n); else SFX.mult(Math.min(14, n));
        score(Math.floor(shownChips * e.mult));
        await wait(Math.max(0, gap - 200));
        break;
      }
      case 'fizzle': {
        const c = centreOf(e.i);
        paintTile(e.i);
        FX.burst(c.x, c.y, ['#9e9e9e', '#bdbdbd', '#757575'], 14, { speed: 120, up: 80, g: -120, life: 0.9, size: 9, shape: 'dot' });
        SFX.fizzle(c.x); FX.haptic(4);
        if (e.pen) { FX.float('-' + e.pen + ' Mult', c.x, c.y - 12, 'bad'); }
        else FX.float('Wrong, but free', c.x, c.y - 12, 'money');
        await wait(220);
        setMult(e.mult);
        score(Math.floor(shownChips * e.mult));
        await wait(200);
        break;
      }
      case 'shatter': {
        const c = centreOf(e.i);
        SFX.shatter(); FX.burst(c.x, c.y, ['#e0f7fa', '#48e6f1', '#b2ebf2'], 26, { speed: 380, up: 120, life: 0.6, size: 6, shape: 'blade' });
        FX.float('Shattered', c.x, c.y + 20, 'bad');
        await wait(260);
        break;
      }
      case 'bonus': {
        const je = jokerElById(e.id), from = je ? FX.centre(je) : FX.centre($('.cm.mult'));
        kick(je, JFIRE, 420);
        SFX.joker(4, from.x);
        await skippable(FX.fly('+' + e.mult, from, FX.centre($('.cm.mult')), '', 380));
        setMult(e.totalMult); SFX.mult(6);
        score(Math.floor(shownChips * e.totalMult));
        await wait(160);
        break;
      }
      case 'joker': {
        const je = jokerEl(e.uid), from = je ? FX.centre(je) : FX.centre($('.cm.mult'));
        kick(je, JFIRE, 420);
        const k = all.indexOf(e);
        SFX.joker(k % 8, from.x);
        if (e.chips) {
          await skippable(FX.fly('+' + ML.fmt(e.chips), from, FX.centre($('.cm.chips')), 'chips', 380));
          setChips(e.totalChips); SFX.chips(8);
        }
        if (e.mult) { await skippable(FX.fly('+' + ML.fmtMult(e.mult), from, FX.centre($('.cm.mult')), '', 380)); setMult(e.totalMult); SFX.mult(8); }
        if (e.xmult) { await skippable(FX.fly('x' + ML.fmtMult(e.xmult), from, FX.centre($('.cm.mult')), 'x', 380)); setMult(e.totalMult); SFX.xmult(6); FX.shake(0.25); }
        score(Math.floor(shownChips * shownMult));
        await wait(200);
        break;
      }
      case 'final': {
        await wait(150);
        const big = e.won && e.score >= e.target * 2, sEl = scoreEl();
        SFX.total(e.won);
        FX.shake(e.won ? 0.5 : 0.15);
        sizeNumber(sEl, ML.fmt(e.score));
        stopCount(sEl);
        // Carry on from the running score the pops built up. Restarting at 0 looked like the score dropped.
        if (shownScore !== e.score) await FX.countTo(sEl, shownScore, e.score, FX.calm ? 1 : e.won ? 700 : 500);
        kick(sEl, [{ transform: 'none' }, { transform: 'scale(1.22) rotate(-3deg)' }, { transform: 'none' }], 360, 'ease-out');
        score(e.score);
        mole(e.won ? 'cheer' : 'duck');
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
        await wait(e.won ? 1100 : 1300);
        break;
      }
      default: break;
    }
  }
  // A flood opens ring by ring, the whole of it in under ~280 ms. Each frame paints every ring that is due,
  // so a slow frame never stretches it; skipping (a tap) paints the rest at once.
  function cascade(n, paint, tick) {
    let k = 0;
    const upTo = (m) => { if (m <= k) return; while (k < m) paint(k++); if (n > 1) tick(k - 1); };
    const total = FX.dur(Math.min(260, 34 * (n - 1)));
    if (n <= 1 || total <= 16 || FX.calm || document.hidden) { upTo(n); return Promise.resolve(); }
    upTo(1);
    const t0 = performance.now();
    return new Promise((done) => {
      let over = false;
      const end = () => { if (over) return; over = true; upTo(n); done(); };
      const step = (t) => {
        if (over) return;
        upTo(FX.skip ? n : Math.min(n, 1 + Math.floor(Math.max(0, t - t0) / total * (n - 1))));
        if (k >= n) end(); else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      setTimeout(end, total + 250);
    });
  }
  // After a win the rest of the field blows open in a wave from the middle.
  async function sweepWin() {
    const F = UI.S.field;
    const cx = (F.W - 1) / 2, cy = (F.H - 1) / 2, rest = [];
    for (let i = 0; i < F.N; i++) if (F.st[i] === ST.HID || F.st[i] === ST.FLAG) rest.push(i);
    if (!rest.length) return;
    rest.sort((a, b) => Math.hypot(a % F.W - cx, ((a / F.W) | 0) - cy) - Math.hypot(b % F.W - cx, ((b / F.W) | 0) - cy));
    SFX.rustle(10);
    const at = tileCentres();
    const batch = Math.max(1, Math.ceil(rest.length / 10));
    for (let k = 0; k < rest.length; k += batch) {
      for (const i of rest.slice(k, k + batch)) {
        const el = tiles[i];
        el.classList.remove('turf', 'h');
        if (F.mine[i]) { el.className = el.className.replace(/\b(f|s)\b/g, '') + ' x'; el.innerHTML = ML.mineSvg(F.mine[i]); }
        else { el.classList.add('o'); el.innerHTML = F.num[i] && !F.fog[i] ? `<span class="n n${F.num[i]}${FX.calm ? '' : ' new'}">${F.num[i]}</span>` : ''; }
        el._html = null;
        if (Math.random() < 0.35) { const p = at(i); FX.burst(p.x, p.y, ['#aad751', '#a2d149'], 3, { speed: 160, up: 160, life: 0.4, size: 5 }); }
      }
      await wait(30);
    }
  }
})(window.ML = window.ML || {});
