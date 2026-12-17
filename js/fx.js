/* Minelike - juice: particles, rings, floating numbers, trauma shake, timing with game speed. */
(function (ML) {
  'use strict';
  const FX = ML.fx = {};
  FX.speed = 1;
  FX.skip = false;
  FX.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  FX.shakeAmt = 1;
  FX.vibrate = true;

  let canvas, g2, parts = [], rings = [], raf = 0, lastT = 0, dpr = 1;
  let shakeEl = null, trauma = 0, shakeT = 0;

  FX.init = function () {
    canvas = document.getElementById('fx');
    g2 = canvas.getContext('2d');
    shakeEl = document.getElementById('shake');
    resize();
    addEventListener('resize', resize);
  };
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
    canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px';
    g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  FX.wait = (ms) => new Promise(res => setTimeout(res, FX.skip ? 0 : Math.max(0, ms / FX.speed)));
  FX.dur = (ms) => FX.skip ? 1 : ms / FX.speed;
  FX.haptic = function (p) {
    if (!FX.vibrate || !navigator.vibrate) return;
    try { navigator.vibrate(p); } catch (e) { /* needs a tap first */ }
  };

  function kick() { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }
  // opts: speed, up, g (gravity), life, size, shape ('sq' | 'dot' | 'blade' | 'spark'), drag
  FX.burst = function (x, y, color, n, opts) {
    opts = opts || {};
    const count = FX.calm ? Math.ceil(n / 3) : n;
    for (let k = 0; k < count; k++) {
      const a = opts.angle != null ? opts.angle + (Math.random() - 0.5) * (opts.spread || 1) : Math.random() * Math.PI * 2;
      const sp = (opts.speed || 260) * (0.35 + Math.random() * 0.8);
      parts.push({
        x: x + (Math.random() - 0.5) * (opts.jitter || 0), y: y + (Math.random() - 0.5) * (opts.jitter || 0),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up == null ? 120 : opts.up), g: opts.g == null ? 900 : opts.g,
        life: (opts.life || 0.6) * (0.6 + Math.random() * 0.6), age: 0, size: (opts.size || 7) * (0.5 + Math.random() * 0.8),
        color: Array.isArray(color) ? color[k % color.length] : color, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
        shape: opts.shape || 'sq', drag: opts.drag == null ? 0.25 : opts.drag,
      });
    }
    if (parts.length > 1100) parts.splice(0, parts.length - 1100);
    kick();
  };
  // An expanding shock ring (detonations, sonar).
  FX.ring = function (x, y, color, r1, life, width) {
    if (FX.calm) return;
    rings.push({ x, y, color, r1: r1 || 60, life: life || 0.45, age: 0, w: width || 6 });
    kick();
  };
  FX.confetti = function (cx, cy, colors, n) {
    for (let k = 0; k < (FX.calm ? 30 : n || 140); k++) {
      const c = colors[k % colors.length];
      FX.burst(cx + (Math.random() - 0.5) * 220, cy + (Math.random() - 0.5) * 60, c, 1, { speed: 700, up: 380, life: 1.6, size: 9, g: 700 });
    }
  };
  function frame(t) {
    // A frame's timestamp can be slightly older than the kick that asked for it.
    const dt = Math.max(0, Math.min(0.05, (t - lastT) / 1000)); lastT = Math.max(lastT, t);
    try { draw(dt); } catch (err) { parts = []; rings = []; console.error(err); }
    if (parts.length || rings.length || trauma > 0) raf = requestAnimationFrame(frame);
    else { raf = 0; g2.clearRect(0, 0, innerWidth, innerHeight); if (shakeEl) shakeEl.style.transform = ''; }
  }
  function draw(dt) {
    g2.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.age += dt;
      if (r.age >= r.life) { rings.splice(i, 1); continue; }
      const k = Math.max(0, r.age / r.life), e = 1 - Math.pow(1 - k, 3);
      g2.globalAlpha = (1 - k) * 0.9;
      g2.strokeStyle = r.color; g2.lineWidth = r.w * (1 - k) + 1;
      g2.beginPath(); g2.arc(r.x, r.y, Math.max(0, 4 + r.r1 * e), 0, Math.PI * 2); g2.stroke();
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age >= p.life) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.vy += p.g * dt; p.vx *= Math.pow(p.drag, dt); p.vy *= Math.pow(0.6, dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      const k = Math.min(1, 1 - p.age / p.life);
      g2.globalAlpha = Math.min(1, k * 1.6);
      g2.fillStyle = p.color;
      const s = Math.max(0.1, p.size * (0.5 + k * 0.5));
      if (p.shape === 'dot') { g2.beginPath(); g2.arc(p.x, p.y, s / 2, 0, Math.PI * 2); g2.fill(); }
      else if (p.shape === 'spark') {
        g2.strokeStyle = p.color; g2.lineWidth = Math.max(1, s / 3); g2.beginPath();
        g2.moveTo(p.x, p.y); g2.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); g2.stroke();
      } else {
        g2.save(); g2.translate(p.x, p.y); g2.rotate(p.rot);
        if (p.shape === 'blade') g2.fillRect(-s / 6, -s / 2, s / 3, s); else g2.fillRect(-s / 2, -s / 2, s, s);
        g2.restore();
      }
    }
    g2.globalAlpha = 1;
    if (shakeEl) {
      if (trauma > 0) {
        shakeT += dt;
        trauma = Math.max(0, trauma - 1.3 * dt);
        const s = trauma * trauma * FX.shakeAmt;
        const n1 = noise(shakeT * 24), n2 = noise(shakeT * 24 + 71), n3 = noise(shakeT * 24 + 137);
        shakeEl.style.transform = `translate(${(12 * s * n1).toFixed(2)}px, ${(10 * s * n2).toFixed(2)}px) rotate(${(0.7 * s * n3).toFixed(3)}deg)`;
      } else if (shakeEl.style.transform) shakeEl.style.transform = '';
    }
  }
  const P = Array.from({ length: 256 }, () => Math.random() * 2 - 1);
  function noise(x) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return P[i & 255] * (1 - u) + P[(i + 1) & 255] * u; }

  FX.shake = function (amount) {
    if (FX.calm || FX.shakeAmt <= 0) return;
    trauma = Math.min(1, trauma + amount);
    kick();
  };

  FX.float = function (text, x, y, cls, opts) {
    opts = opts || {};
    const el = document.createElement('div');
    el.className = 'floater ' + (cls || '');
    el.textContent = text;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    document.body.appendChild(el);
    // Near a screen edge, keep the whole word on screen (measured only there, so busy chains stay cheap).
    const vw = document.documentElement.clientWidth;
    if (x < 110 || x > vw - 110) {
      const half = el.offsetWidth * 0.6 + 6;
      if (half * 2 < vw) el.style.left = Math.min(Math.max(x, half), vw - half) + 'px';
    }
    const rise = opts.rise == null ? 46 : opts.rise;
    const d = FX.dur(opts.dur || 900);
    const a = el.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.18)', opacity: 1, offset: 0.14 },
      { transform: `translate(-50%,calc(-50% - ${rise * 0.6}px)) scale(1)`, opacity: 1, offset: 0.6 },
      { transform: `translate(-50%,calc(-50% - ${rise}px)) scale(.96)`, opacity: 0 },
    ], { duration: Math.max(60, d), easing: 'cubic-bezier(.23,1,.32,1)' });
    a.onfinish = () => el.remove();
    return el;
  };
  // A pill that flies from a source to a target (mines and jokers feeding the Mult box).
  FX.fly = function (text, from, to, cls, dur) {
    const el = document.createElement('div');
    el.className = 'flyer ' + (cls || '');
    el.textContent = text;
    el.style.left = from.x + 'px'; el.style.top = from.y + 'px';
    document.body.appendChild(el);
    const dx = to.x - from.x, dy = to.y - from.y;
    const d = FX.dur(dur || 420);
    const a = el.animate([
      { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 1, offset: 0.18 },
      { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 30}px)) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.7)`, opacity: 0.2 },
    ], { duration: Math.max(60, d), easing: 'cubic-bezier(.77,0,.175,1)' });
    return new Promise(res => { a.onfinish = () => { el.remove(); res(); }; });
  };
  FX.pop = function (el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), FX.dur(ms || 400) + 30);
  };
  FX.centre = function (el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  FX.countTo = function (el, from, to, ms, fmt) {
    fmt = fmt || ML.fmt;
    const d = FX.dur(ms || 400);
    if (d <= 16 || from === to || document.hidden) { el.textContent = fmt(to); return Promise.resolve(); }
    const t0 = performance.now();
    return new Promise(res => {
      let done = false;
      const finish = () => { if (done) return; done = true; el.textContent = fmt(to); res(); };
      const stepf = (t) => {
        if (done) return;
        const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3);
        el.textContent = fmt(from + (to - from) * e);
        if (k < 1 && !FX.skip) requestAnimationFrame(stepf); else finish();
      };
      requestAnimationFrame(stepf);
      setTimeout(finish, d + 120); // finish even if the page stops drawing frames
    });
  };
})(window.ML = window.ML || {});
