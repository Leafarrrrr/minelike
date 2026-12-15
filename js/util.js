/* Minelike - shared helpers (no DOM). Classic script: attaches to window.ML */
(function (ML) {
  'use strict';

  // Seeded RNG (mulberry32). The state lives in an object so a run can be saved and resumed exactly.
  ML.rand = function (st) {
    let t = (st.rng = (st.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  ML.randInt = (st, n) => Math.floor(ML.rand(st) * n);
  ML.pick = (st, arr) => arr[ML.randInt(st, arr.length)];
  ML.shuffle = function (st, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = ML.randInt(st, i + 1);
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  ML.weighted = function (st, entries) { // [[item, weight], ...]
    let sum = 0; for (const e of entries) sum += e[1];
    let x = ML.rand(st) * sum;
    for (const e of entries) { x -= e[1]; if (x < 0) return e[0]; }
    return entries[entries.length - 1][0];
  };

  ML.hashSeed = function (str) { // string -> uint32
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
  ML.makeSeed = function () {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 7; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  };

  ML.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  ML.clone = (o) => JSON.parse(JSON.stringify(o));

  // Numbers: commas up to a hundred billion, then short scientific form.
  ML.fmt = function (n) {
    if (n == null || !isFinite(n)) return n === Infinity ? 'INF' : '0';
    const neg = n < 0; n = Math.abs(n);
    let s;
    if (n >= 1e11) {
      const e = Math.floor(Math.log10(n));
      s = (n / Math.pow(10, e)).toFixed(2) + 'e' + e;
    } else {
      s = Math.floor(n).toLocaleString('en-AU');
    }
    return (neg ? '-' : '') + s;
  };
  ML.fmtMult = function (m) {
    if (m >= 1e11) return ML.fmt(m);
    if (Math.abs(m - Math.round(m)) < 1e-9) return ML.fmt(Math.round(m));
    if (m >= 100) return ML.fmt(Math.round(m));
    return (Math.round(m * 100) / 100).toString();
  };
  ML.niceRound = function (x) {
    if (x < 1000) return Math.round(x / 10) * 10;
    const p = Math.pow(10, Math.floor(Math.log10(x)) - 1);
    return Math.round(x / p) * p;
  };
})(window.ML = window.ML || {});
