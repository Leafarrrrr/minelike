/* Minelike - pay day, the cash-out after a cleared field. The look and timing live in css/payday.css.
   This builds the scene from the real numbers, fits it under the HUD, plays the sounds on cue, lets a
   tap skip ahead, then flies the coins into the wallet and hands over to the shop. */
(function (ML) {
  'use strict';
  const E = ML.engine, FX = ML.fx, SFX = ML.sfx, C = ML.CONST, UI = ML.ui;
  const $ = UI.$;
  const WIDE = matchMedia('(orientation: landscape) and (min-width: 820px) and (min-height: 520px)');
  const TOP_H = 250, TILT = [-4, 2, -2, 3];
  let seen = false, dispose = null;

  const FAN = 'M131 131L131 22M131 131L68 40M131 131L194 40M131 131L34 82M131 131L228 82';
  const COINS = [[6, 30, -16], [30, 22, 0], [18, 42, 10], [38, 44, 24]]
    .map(([l, t, r]) => `<img src="art/coin.webp" alt="" style="left:${l}px;top:${t}px;transform:rotate(${r}deg)">`).join('');
  const PAID = `<svg class="pd-paid" viewBox="0 0 176 84" aria-hidden="true"><g filter="url(#pdInkF)">
      <rect x="5" y="5" width="166" height="74" rx="13" fill="none" stroke="#d3302a" stroke-width="7"/>
      <rect x="14" y="14" width="148" height="56" rx="8" fill="none" stroke="#d3302a" stroke-width="2.5"/>
      <text x="88" y="63" text-anchor="middle" font-family="Pop, Rubik, sans-serif" font-size="52" letter-spacing="6" fill="#d3302a">PAID</text></g></svg>`;
  const STAMPER = `<svg class="pd-stamper" viewBox="0 0 140 150" aria-hidden="true">
      <ellipse cx="70" cy="30" rx="34" ry="27" fill="#b5652f" stroke="#2b101c" stroke-width="4"/><ellipse cx="58" cy="19" rx="12" ry="7" fill="#ffc787"/>
      <rect x="56" y="52" width="28" height="48" rx="6" fill="#8a4a25" stroke="#2b101c" stroke-width="4"/><path d="M62 58V94" stroke="#c47a3c" stroke-width="4" stroke-linecap="round"/>
      <rect x="12" y="96" width="116" height="28" rx="6" fill="#6b3a22" stroke="#2b101c" stroke-width="4"/><path d="M20 103H120" stroke="#a3643a" stroke-width="3" stroke-linecap="round"/>
      <rect x="16" y="122" width="108" height="22" rx="4" fill="#d6362a" stroke="#2b101c" stroke-width="4"/></svg>`;
  const SPLAT = [[20, 40, -26, -8], [120, 20, 28, -14], [70, 60, 6, 20], [130, 52, 24, 14], [8, 14, -20, -18]]
    .map(([l, t, x, y]) => `<i style="left:${l}px;top:${t}px;--dx:${x}px;--dy:${y}px"></i>`).join('');
  const DEFS = `<svg class="pd-defs" aria-hidden="true" focusable="false"><defs>
      <linearGradient id="pdBrass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a0"/><stop offset=".5" stop-color="#f0b83a"/><stop offset="1" stop-color="#a86a1c"/></linearGradient>
      <filter id="pdInkF" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="4" result="n"/>
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.2 2.05" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>
    </defs></svg>`;

  // Big scores are shortened so the header line never runs into the coin window.
  function short(n) {
    n = n || 0;
    if (n < 1e6 || n >= 1e11) return ML.fmt(n);
    const b = n >= 1e9, v = n / (b ? 1e9 : 1e6);
    return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : String(Math.floor(v))) + (b ? 'B' : 'M');
  }
  function rowsOf(c, boss) {
    return c.lines.map(l => {
      if (l.kind === 'digs') return { name: 'Digs left over', note: `${l.n} × $${l.per}`, amount: l.amount };
      if (l.kind === 'interest') return { name: 'Interest', note: `$1 per $${C.interestPer} you hold, up to $${C.interestMax}`, amount: l.amount };
      if (l.kind === 'clear') return { name: boss ? 'Boss beaten' : 'Field cleared', note: 'Base pay', amount: l.amount };
      return { name: l.label, note: '', amount: l.amount };
    });
  }
  function setMoney(v) {
    const el = $('#money'); if (!el) return;
    const t = '$' + v;
    if (el.textContent !== t) el.textContent = t;
    el.classList.toggle('many', t.length >= 4);
  }

  function sceneHtml(o) {
    const rows = o.rows.map((w, i) => `<div class="pd-row" style="--i:${i};--r:${TILT[i % TILT.length]}deg"><span>${w.name}${w.note ? `<small>${w.note}</small>` : ''}</span><b>$${w.amount}</b></div>`).join('');
    return `${DEFS}<div class="pd-shake" style="${o.vars}">
      <div class="pd-top">
        <div class="pd-sign"><div><b class="pd-o">Payday!</b></div></div>
        <div class="pd-win" aria-hidden="true"><div class="pd-holes">${'<i></i>'.repeat(12)}</div></div>
        <svg class="pd-fan" viewBox="0 0 262 131" aria-hidden="true">
          <path d="${FAN}" fill="none" stroke="#2b101c" stroke-width="6" stroke-linecap="round"/><path d="${FAN}" fill="none" stroke="url(#pdBrass)" stroke-width="3" stroke-linecap="round"/>
          <path d="M40 131A91 91 0 0 1 222 131" fill="none" stroke="#2b101c" stroke-width="7"/><path d="M40 131A91 91 0 0 1 222 131" fill="none" stroke="url(#pdBrass)" stroke-width="3.5"/>
          <circle cx="131" cy="131" r="20" fill="url(#pdBrass)" stroke="#2b101c" stroke-width="3.5"/></svg>
        <div class="pd-mole" aria-hidden="true"><img src="art/mole.webp" alt=""><img class="pd-wink" src="art/wink.webp" alt=""></div>
        <div class="pd-counter" aria-hidden="true"></div>
        <i class="pd-spark" style="left:64px;top:96px;animation-delay:2.6s"></i>
      </div>
      <div class="pd-bot" style="height:${o.botH}px">
        <div class="pd-slot" style="height:${o.envH + 46}px">
          <div class="pd-env" data-act="tear" style="--env-h:${o.envH}px;--sum-t:${o.sumT}px">
            <div class="pd-envwrap">
              <div class="pd-paper">
                <div class="pd-torn"></div>
                <div class="pd-head"><small>MINELIKE MINING CO.</small><b>Pay packet</b><em>Ante ${o.ante} · ${o.field}</em><em${o.long ? ' class="pd-long"' : ''}>Scored <b>${o.score}</b> · needed ${o.target}</em></div>
                <div class="pd-peek" aria-hidden="true">${COINS}<i class="pd-spark" style="left:48px;top:8px;animation-delay:2s"></i></div>
                <div class="pd-rows">${rows}</div>
                <div class="pd-sum"><span>Total</span><b>$${o.total}</b></div>
                ${PAID}
                ${o.paid ? `<div class="pd-note">Mines already paid <b>$${o.paid}</b> on the way</div>` : ''}
              </div>
              <div class="pd-strip" aria-hidden="true"><span>Tear here to open</span><i class="pd-tab"><em>Pull</em></i></div>
              ${STAMPER}
              <div class="pd-splat" aria-hidden="true">${SPLAT}</div>
            </div>
          </div>
        </div>
        <button class="pd-go" data-act="collect" style="top:${o.envH + 54}px" aria-label="Tear it open and collect $${o.total}">Tear it open <img src="art/coin.webp" alt="">$${o.total}</button>
      </div>
    </div>`;
  }

  UI.showCashout = function () {
    const S = UI.S; if (!S) return;
    if (dispose) dispose();
    const c = E.cashout(S), r = S.result || {}, F = S.field;
    UI.warmShop();
    const boss = E.bossOf(F.boss), B = ML.BLINDS[S.blind];
    const rows = rowsOf(c, boss), n = rows.length, paid = r.money || 0, total = c.total;
    // The whole show the first time each visit, on the first field of a run and after a boss; quicker otherwise.
    const full = !seen || (S.stats && S.stats.fields <= 1) || !!boss;
    seen = true;
    const calm = FX.calm, speed = FX.speed || 1;
    const ts = (full ? 1 : 0.62) / speed, tc = (full ? 1 : 0.8) / speed;
    const tTotal = 0.62 + n * 0.16, tStamper = Math.max(0.8, tTotal - 0.1), tSlam = tStamper + 0.441, tGo = tSlam + 0.28;
    const envH = 206 + 38 * n + (paid ? 22 : 0), sumT = 138 + 38 * n, botH = envH + 128;
    const score = short(r.score), target = short(r.target);
    const vars = `--ts:${ts.toFixed(3)};--tc:${tc.toFixed(3)};--t-total:${tTotal.toFixed(3)}s;--t-stamper:${tStamper.toFixed(3)}s;--t-slam:${tSlam.toFixed(3)}s;--t-go:${tGo.toFixed(3)}s`;
    const m = UI.modal(sceneHtml({ vars, botH, envH, sumT, ante: S.ante, field: boss ? boss.name : B.name, score, target,
      long: (score + target).length > 12, rows, total, paid }), { dismiss: false, cls: 'payday', backCls: 'pd-back' });
    const back = m.parentElement;
    m.setAttribute('aria-label', `Pay packet: $${total}`);
    const layer = document.createElement('div');
    layer.className = 'pd-fly'; layer.setAttribute('aria-hidden', 'true');
    back.appendChild(layer);
    const top = $('.pd-top', m), bot = $('.pd-bot', m), slot = $('.pd-slot', m);
    const live = () => back.isConnected && UI.S === S;
    let K = 1;

    // ---------------------------------------------------------------- fit under the HUD
    function fit() {
      if (!back.isConnected) { removeEventListener('resize', fit); return; }
      let L = 0, T = 0;
      if (WIDE.matches) { const h = $('#hud'); if (h) L = Math.max(0, Math.round(h.getBoundingClientRect().right + 12)); }
      else { const h = $('#scr-game .hud-top'); if (h) T = Math.max(0, Math.round(h.getBoundingClientRect().bottom)); }
      // Plain left/top (not custom properties) so placing it doesn't restyle the whole packet again.
      m.style.left = L + 'px'; m.style.top = T + 'px';
      const W = m.clientWidth, A = m.clientHeight - (parseFloat(getComputedStyle(m).paddingBottom) || 0) - 6;
      const kw = Math.min(W / 390, 1.3);
      // The packet keeps its size first; the window above gives way on short screens.
      const kp = Math.max(0.5, Math.min(kw, A / (botH + TOP_H * 0.62)));
      const kt = Math.max(0.38, Math.min(kp, (A - botH * kp) / TOP_H));
      const y0 = Math.max(0, Math.min(60, (A - TOP_H * kt - botH * kp) / 2));
      top.style.transform = `translate(${((W - 390 * kt) / 2).toFixed(1)}px, ${y0.toFixed(1)}px) scale(${kt.toFixed(4)})`;
      bot.style.transform = `translate(${((W - 390 * kp) / 2).toFixed(1)}px, ${(y0 + TOP_H * kt).toFixed(1)}px) scale(${kp.toFixed(4)})`;
      K = kp;
    }
    fit();
    addEventListener('resize', fit);

    // ---------------------------------------------------------------- the intro
    const timers = [];
    const after = (sec, scale, fn) => { timers.push(setTimeout(() => { if (live()) fn(); }, sec * 1000 * scale)); };
    const clear = () => { timers.splice(0).forEach(clearTimeout); };
    dispose = () => { clear(); removeEventListener('resize', fit); dispose = null; };
    let ready = false, slammed = false, going = false, handed = false, skippedAt = -1e9;
    function slam() {
      if (slammed) return; slammed = true;
      SFX.stamp(); FX.shake(0.2); FX.haptic(30);
      const p = $('.pd-paid', m).getBoundingClientRect();
      if (p.width) FX.burst(p.left + p.width * 0.45, p.top + p.height * 0.55, ['#d3302a', '#ffe9c4', '#c98d5a'], 12, { speed: 230, up: 40, life: 0.42, size: 5, jitter: 40 });
    }
    function settle() {
      if (ready) return; ready = true;
      slot.classList.add('pd-out');
      m.classList.add('pd-ready');
    }
    function finishAll() {
      if (!m.getAnimations) return;
      for (const a of m.getAnimations({ subtree: true })) {
        const end = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming().endTime : Infinity;
        if (end !== Infinity) { try { a.finish(); } catch (e) { /* already done */ } }
      }
    }
    function skipIntro() {
      if (ready) return;
      clear();
      finishAll();
      if (!slammed) slam();
      settle();
    }
    if (calm) {
      settle();
      after(0.05, 1, () => SFX.stamp());
    } else {
      after(0.02, ts, () => SFX.whoosh());
      after(0.18, ts, () => SFX.slide());
      after(0.78, ts, () => slot.classList.add('pd-out'));
      rows.forEach((_, i) => after(0.66 + i * 0.16, ts, () => SFX.ink(i)));
      after(tTotal + 0.04, ts, () => SFX.ink(n + 1));
      after(tSlam, ts, slam);
      after(tGo, ts, settle);
    }

    // ---------------------------------------------------------------- tear it open
    let coins = [], landed = 0, before = S.money, gain = 0, N = 0;
    function handoff() {
      if (handed) return; handed = true;
      if (dispose) dispose();
      coins.forEach(k => { try { k.a.cancel(); } catch (e) { /* gone */ } k.el.remove(); });
      coins = [];
      if (!live()) return;
      setMoney(S.money);
      // Keep the pay office under the shop while it fades in, then drop it.
      back.classList.remove('modal-back'); m.classList.remove('modal');
      back.classList.add('pd-ghost'); back.inert = true;
      UI.openShop();
      setTimeout(() => back.remove(), 480);
    }
    function wallet() {
      const w = $('#money').getBoundingClientRect();
      return { x: w.left + w.width * 0.32, y: w.top + w.height / 2 };
    }
    function finale() {
      const w = wallet();
      setMoney(before + gain);
      SFX.money(); FX.haptic(16);
      FX.ring(w.x, w.y, '#ffe37a', 64, 0.45, 6);
      FX.burst(w.x, w.y, ['#ffd54f', '#fff1a6', '#ffb300'], 16, { speed: 240, up: 60, life: 0.5, size: 6, shape: 'dot' });
      FX.float('+$' + gain, w.x + 10, w.y + 44, 'money huge');
      after(0.32, tc, handoff);
    }
    function land(k) {
      if (!live() || handed) return;
      landed++;
      setMoney(before + Math.round(gain * landed / N));
      SFX.coin(Math.min(landed, 12));
      FX.pop($('#money'), 'bump', 240);
      if (landed >= N) finale();
    }
    function launch() {
      const p = $('.pd-peek', m).getBoundingClientRect(), w = wallet();
      const from = { x: p.left + p.width / 2, y: p.top + p.height / 2 };
      SFX.whoosh();
      for (let k = 0; k < N; k++) {
        const el = document.createElement('i');
        el.className = 'pd-coin';
        el.style.setProperty('--cs', Math.round(30 * K) + 'px');
        el.style.left = from.x.toFixed(1) + 'px'; el.style.top = from.y.toFixed(1) + 'px';
        layer.appendChild(el);
        const sx = (k % 2 ? 1 : -1) * (16 + Math.random() * 48) * K, sy = -(34 + Math.random() * 66) * K;
        const dx = w.x - from.x, dy = w.y - from.y, spin = (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 360);
        const a = el.animate([
          { transform: 'translate(0,0) scale(.45) rotate(0deg)', opacity: 0, easing: 'cubic-bezier(.2,.8,.4,1)' },
          { transform: `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) scale(1.12) rotate(${(spin * 0.3).toFixed(0)}deg)`, opacity: 1, offset: 0.32, easing: 'cubic-bezier(.55,0,.85,.4)' },
          { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(.72) rotate(${spin.toFixed(0)}deg)`, opacity: 1 },
        ], { duration: 560 * tc, delay: k * 50 * tc, fill: 'both' });
        const coin = { el, a };
        a.onfinish = () => { el.remove(); coins = coins.filter(x => x !== coin); land(k); };
        coins.push(coin);
      }
    }
    function collect() {
      if (going || !live() || S.phase !== 'won') return;
      if (!ready) skipIntro();
      going = true;
      before = S.money;
      const got = E.collect(S);
      if (!got) { going = false; return; }
      gain = S.money - before;
      UI.save();
      m.classList.add('pd-going');
      if (calm) {
        setMoney(S.money); SFX.money();
        after(0.25, 1, handoff);
        return;
      }
      N = Math.max(3, Math.min(10, gain));
      SFX.ui();
      after(0.05, tc, () => SFX.rip());
      after(0.38, tc, launch);
      // If the page stops drawing (screen locked, tab hidden), still finish.
      after(0.38 + N * 0.05 + 0.56 + 1.2, tc, () => { if (!handed) { setMoney(S.money); handoff(); } });
    }
    function skipCollect() {
      if (handed) return;
      setMoney(S.money); SFX.money();
      handoff();
    }

    // A tap during the intro jumps to the finished packet. Taps that open the packet or hurry the coins
    // act on click, so the shop never appears under a finger that's still down.
    back.addEventListener('pointerdown', () => {
      if (live() && !ready) { skipIntro(); skippedAt = performance.now(); }
    });
    back.addEventListener('click', (e) => {
      if (!live()) return;
      if (going) { skipCollect(); return; }
      if (!e.target.closest('[data-act="collect"], [data-act="tear"]')) return;
      if (performance.now() - skippedAt < 300) return;
      collect();
    });
  };
})(window.ML = window.ML || {});
