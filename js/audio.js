/* Minelike - sound. Every effect is synthesised once, offline, into a short sample (a transient, a body and a tail),
   then played back with small pitch changes. The detonation chain climbs a scale. No audio files. */
(function (ML) {
  'use strict';
  const SR = 44100;
  let ctx = null, out = null, master = null, level = 0.7;
  const BUF = {}, last = {};
  let baked = null;

  // ---------------------------------------------------------------- offline synthesis kit
  let NOISE = null;
  function noise() {
    if (!NOISE) {
      NOISE = new AudioBuffer({ length: SR * 2, sampleRate: SR });
      const d = NOISE.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return NOISE;
  }
  function envGain(o, t, a, d, peak, hold) {
    const g = new GainNode(o, { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (hold) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + (hold || 0) + d);
    return g;
  }
  function tone(o, out, p) {
    const t = p.t || 0, a = p.a || 0.002, d = p.d || 0.2;
    const os = new OscillatorNode(o, { type: p.type || 'sine', frequency: p.f, detune: p.detune || 0 });
    if (p.f1) os.frequency.exponentialRampToValueAtTime(p.f1, t + (p.bend || d * 0.6));
    const g = envGain(o, t, a, d, p.peak == null ? 1 : p.peak, p.hold);
    let n = os.connect(g);
    if (p.lp) n = n.connect(new BiquadFilterNode(o, { type: 'lowpass', frequency: p.lp, Q: p.q || 0.7 }));
    n.connect(out);
    os.start(t); os.stop(t + a + (p.hold || 0) + d + 0.02);
  }
  function hiss(o, out, p) {
    const t = p.t || 0, a = p.a || 0.001, d = p.d || 0.1;
    const s = new AudioBufferSourceNode(o, { buffer: noise(), playbackRate: p.rate || 1, loop: true });
    const f = new BiquadFilterNode(o, { type: p.type || 'bandpass', frequency: p.f || 2000, Q: p.q || 1 });
    if (p.f1) f.frequency.exponentialRampToValueAtTime(p.f1, t + a + d);
    const g = envGain(o, t, a, d, p.peak == null ? 1 : p.peak, p.hold);
    let n = s.connect(f).connect(g);
    if (p.am) {
      const lfo = new OscillatorNode(o, { type: 'square', frequency: p.am });
      const amg = new GainNode(o, { gain: 0.5 }), sum = new GainNode(o, { gain: 0.5 });
      lfo.connect(amg).connect(sum.gain); n = n.connect(sum); lfo.start(t); lfo.stop(t + a + d + 0.02);
    }
    n.connect(out);
    s.start(t, Math.random() * 1.5); s.stop(t + a + (p.hold || 0) + d + 0.02);
  }
  function modal(o, out, p) {
    for (const [r, amp, dec] of p.parts) tone(o, out, { f: p.f * r, t: p.t || 0, a: p.a || 0.0008, d: dec * (p.len || 1), peak: (p.peak || 1) * amp });
  }
  function bell(o, out, p) {
    const t = p.t || 0, d = p.d || 0.9, f = p.f;
    const car = new OscillatorNode(o, { frequency: f }), mod = new OscillatorNode(o, { frequency: f * (p.ratio || 3.5) });
    const mg = new GainNode(o, { gain: f * (p.index || 2) });
    mg.gain.setValueAtTime(f * (p.index || 2), t);
    mg.gain.exponentialRampToValueAtTime(Math.max(1, f * 0.04), t + d * 0.8);
    mod.connect(mg).connect(car.frequency);
    const g = envGain(o, t, p.a || 0.002, d, p.peak == null ? 1 : p.peak);
    car.connect(g).connect(out);
    car.start(t); mod.start(t); car.stop(t + d + 0.05); mod.stop(t + d + 0.05);
    tone(o, out, { f: f * 2, t, d: d * 0.5, peak: (p.peak == null ? 1 : p.peak) * 0.18 });
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const CHIP = [[1, 1, 0.035], [1.47, 0.7, 0.03], [2.09, 0.5, 0.024], [2.95, 0.35, 0.018]];
  const COIN = [[1, 1, 0.42], [2.32, 0.5, 0.26], [4.25, 0.28, 0.16], [6.63, 0.16, 0.09]];
  const shards = (o, out, n, spread, lo, hi, peak) => { for (let k = 0; k < n; k++) tone(o, out, { f: rnd(lo, hi), t: Math.pow(Math.random(), 1.6) * spread, a: 0.0008, d: rnd(0.03, 0.12), peak: peak * rnd(0.4, 1) }); };
  const crackle = (o, out, n, spread, t0, peak) => { for (let k = 0; k < n; k++) hiss(o, out, { t: (t0 || 0) + Math.random() * spread, type: 'highpass', f: rnd(2000, 5000), d: rnd(0.004, 0.014), peak: peak * rnd(0.3, 1) }); };
  const N = { C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760, B6: 1975.53, C7: 2093, E7: 2637.02, G7: 3135.96 };

  const DEFS = {
    // digging
    dig: [0.3, (o, out) => {
      tone(o, out, { f: 150, f1: 55, bend: 0.08, d: 0.16, peak: 1 });
      hiss(o, out, { type: 'lowpass', f: 900, d: 0.09, peak: 0.8 });
      hiss(o, out, { f: 1800, q: 0.9, d: 0.035, peak: 0.45 });
      crackle(o, out, 6, 0.06, 0.01, 0.25);
    }],
    tile: [0.09, (o, out) => {
      modal(o, out, { f: 1250, parts: [[1, 1, 0.03], [1.9, 0.45, 0.02], [2.8, 0.25, 0.014]] });
      hiss(o, out, { type: 'highpass', f: 3500, d: 0.008, peak: 0.35 });
    }],
    rustle: [0.22, (o, out) => { hiss(o, out, { f: 2200, f1: 5200, a: 0.01, d: 0.12, q: 1.1, peak: 0.7 }); crackle(o, out, 5, 0.1, 0, 0.2); }],
    flag: [0.16, (o, out) => {
      hiss(o, out, { f: 2400, q: 2.2, d: 0.03, peak: 0.9 });
      tone(o, out, { type: 'triangle', f: 820, f1: 1240, bend: 0.03, d: 0.07, peak: 0.55 });
      tone(o, out, { f: 260, f1: 140, bend: 0.03, d: 0.05, peak: 0.4 });
    }],
    unflag: [0.14, (o, out) => { tone(o, out, { type: 'triangle', f: 1150, f1: 700, bend: 0.05, d: 0.07, peak: 0.45 }); hiss(o, out, { f: 1800, q: 1.5, d: 0.025, peak: 0.4 }); }],
    chord: [0.36, (o, out) => {
      for (let k = 0; k < 2; k++) { tone(o, out, { t: k * 0.07, f: 160, f1: 60, bend: 0.07, d: 0.13, peak: 0.9 }); hiss(o, out, { t: k * 0.07, type: 'lowpass', f: 1100, d: 0.07, peak: 0.6 }); }
      modal(o, out, { t: 0.07, f: 1400, parts: [[1, 0.5, 0.03], [2.1, 0.25, 0.02]] });
    }],
    // a mine you dug up
    boom: [1.4, (o, out) => {
      tone(o, out, { f: 95, f1: 26, bend: 0.45, d: 0.75, peak: 1 });
      hiss(o, out, { type: 'lowpass', f: 1600, f1: 140, d: 0.8, peak: 1 });
      hiss(o, out, { f: 500, q: 0.6, a: 0.005, d: 0.3, peak: 0.6 });
      crackle(o, out, 26, 0.7, 0.03, 0.4);
      tone(o, out, { f: 48, d: 1.1, peak: 0.5, lp: 120 });
    }],
    // one mine in the detonation chain: a punchy blast with a pitched ring on top, so the chain climbs
    pop: [0.6, (o, out) => {
      tone(o, out, { f: 170, f1: 50, bend: 0.14, d: 0.26, peak: 1 });
      hiss(o, out, { type: 'lowpass', f: 3200, f1: 300, d: 0.24, peak: 0.85 });
      crackle(o, out, 9, 0.2, 0.02, 0.3);
      bell(o, out, { t: 0.004, f: N.C6, ratio: 2.01, index: 1.1, d: 0.32, peak: 0.42 });
    }],
    fizzle: [0.6, (o, out) => {
      hiss(o, out, { f: 1600, f1: 500, q: 1.4, a: 0.01, d: 0.42, peak: 0.8, am: 34 });
      tone(o, out, { type: 'square', f: 330, f1: 110, bend: 0.35, d: 0.38, peak: 0.25, lp: 900 });
    }],
    shatter: [0.55, (o, out) => { shards(o, out, 26, 0.16, 2500, 9500, 0.32); hiss(o, out, { type: 'highpass', f: 3800, d: 0.22, peak: 0.45 }); }],
    // scoring
    chips: [0.26, (o, out) => {
      modal(o, out, { f: 2350, parts: CHIP }); modal(o, out, { t: 0.014, f: 2700, parts: CHIP, peak: 0.7 });
      hiss(o, out, { f: 5200, q: 1.2, d: 0.012, peak: 0.45 });
    }],
    mult: [0.3, (o, out) => {
      tone(o, out, { f: 980, f1: 430, bend: 0.06, d: 0.13, peak: 0.85 });
      tone(o, out, { type: 'triangle', f: 660, d: 0.11, peak: 0.3 });
      hiss(o, out, { type: 'highpass', f: 3500, d: 0.012, peak: 0.35 });
    }],
    xmult: [0.7, (o, out) => {
      tone(o, out, { f: 115, f1: 38, bend: 0.25, d: 0.4, peak: 1 });
      modal(o, out, { f: 330, parts: [[1, 1, 0.3], [2.43, 0.7, 0.22], [3.97, 0.5, 0.16], [5.81, 0.4, 0.11], [7.2, 0.3, 0.08]], peak: 0.5 });
      hiss(o, out, { type: 'lowpass', f: 2600, d: 0.22, peak: 0.5 });
      bell(o, out, { t: 0.01, f: N.A5, ratio: 1.4, index: 3, d: 0.35, peak: 0.35 });
    }],
    joker: [0.36, (o, out) => {
      tone(o, out, { f: 300, f1: 760, bend: 0.08, d: 0.22, peak: 0.85 });
      tone(o, out, { type: 'triangle', f: 600, f1: 1520, bend: 0.08, d: 0.16, peak: 0.18 });
      modal(o, out, { f: 1700, parts: [[1, 0.5, 0.02]] });
    }],
    coin: [0.6, (o, out) => { modal(o, out, { f: N.C7, parts: COIN }); hiss(o, out, { type: 'highpass', f: 6500, d: 0.008, peak: 0.4 }); }],
    money: [0.75, (o, out) => {
      modal(o, out, { f: N.C7, parts: COIN, peak: 0.85 }); modal(o, out, { t: 0.075, f: N.E7, parts: COIN });
      hiss(o, out, { type: 'highpass', f: 6500, d: 0.008, peak: 0.35 }); hiss(o, out, { t: 0.075, type: 'highpass', f: 6500, d: 0.008, peak: 0.35 });
    }],
    total: [0.9, (o, out) => {
      tone(o, out, { f: 125, f1: 42, bend: 0.2, d: 0.42, peak: 1 });
      hiss(o, out, { type: 'lowpass', f: 1400, d: 0.24, peak: 0.6 });
      modal(o, out, { t: 0.005, f: N.G6, parts: [[1, 0.6, 0.55], [2.01, 0.3, 0.38], [3.02, 0.2, 0.26]], peak: 0.4 });
    }],
    finale: [2.2, (o, out) => {
      tone(o, out, { f: 80, f1: 22, bend: 0.8, d: 1.4, peak: 1 });
      hiss(o, out, { type: 'lowpass', f: 2400, f1: 120, d: 1.3, peak: 1 });
      hiss(o, out, { f: 700, f1: 5000, a: 0.08, d: 0.5, q: 0.7, peak: 0.3 });
      crackle(o, out, 40, 1.2, 0.05, 0.35);
      [N.C6, N.E6, N.G6, N.C7].forEach((f, k) => bell(o, out, { t: 0.12 + k * 0.07, f, ratio: 3.5, index: 1.3, d: 1.1, peak: 0.3 }));
    }],
    // ui and shop
    ui: [0.08, (o, out) => { modal(o, out, { f: 2500, parts: [[1, 1, 0.018], [1.6, 0.5, 0.012]] }); hiss(o, out, { type: 'highpass', f: 5000, d: 0.006, peak: 0.3 }); tone(o, out, { f: 1250, d: 0.02, peak: 0.25 }); }],
    select: [0.14, (o, out) => { tone(o, out, { type: 'triangle', f: 880, f1: 1180, bend: 0.04, d: 0.08, peak: 0.6 }); modal(o, out, { f: 2600, parts: [[1, 0.4, 0.012]] }); }],
    bad: [0.3, (o, out) => { tone(o, out, { f: 230, f1: 150, bend: 0.12, d: 0.18, peak: 0.85, lp: 1400 }); tone(o, out, { type: 'square', f: 112, d: 0.13, peak: 0.18, lp: 600 }); }],
    buy: [1.0, (o, out) => {
      tone(o, out, { f: 130, f1: 60, bend: 0.08, d: 0.12, peak: 0.6 });
      hiss(o, out, { f: 1800, q: 0.7, d: 0.04, peak: 0.4 });
      for (let k = 0; k < 4; k++) modal(o, out, { t: 0.02 + k * rnd(0.03, 0.05), f: rnd(2000, 2900), parts: COIN, peak: rnd(0.35, 0.6), len: 0.6 });
      bell(o, out, { t: 0.12, f: N.E7, ratio: 3.01, index: 1.2, d: 0.7, peak: 0.55 });
      bell(o, out, { t: 0.2, f: N.G7, ratio: 3.01, index: 1.2, d: 0.75, peak: 0.5 });
    }],
    sell: [0.6, (o, out) => {
      modal(o, out, { f: N.E7, parts: COIN, peak: 0.8, len: 0.7 }); modal(o, out, { t: 0.08, f: N.C7, parts: COIN, peak: 0.8, len: 0.8 });
      hiss(o, out, { f: 900, f1: 3000, a: 0.03, d: 0.18, q: 0.8, peak: 0.3 });
    }],
    whoosh: [0.4, (o, out) => { hiss(o, out, { f: 450, f1: 2800, a: 0.09, d: 0.25, q: 0.8, peak: 0.75 }); }],
    win: [1.8, (o, out) => {
      [N.C6, N.E6, N.G6, N.C7].forEach((f, k) => bell(o, out, { t: k * 0.085, f, ratio: 3.5, index: 1.5, d: 0.9, peak: 0.55 }));
      [N.C5, N.E5, N.G5].forEach(f => tone(o, out, { type: 'triangle', f, t: 0.32, a: 0.08, hold: 0.25, d: 0.9, peak: 0.16 }));
      shards(o, out, 22, 0.9, 3000, 9000, 0.12);
    }],
    lose: [1.6, (o, out) => {
      [784, 659.25, 523.25, 392].forEach((f, k) => tone(o, out, { type: 'triangle', f, f1: f * 0.97, t: k * 0.2, a: 0.01, d: 0.42, peak: 0.45, lp: 2200 }));
      tone(o, out, { f: 90, f1: 38, t: 0.78, bend: 0.3, d: 0.55, peak: 0.8 });
    }],
    boss: [1.8, (o, out) => {
      modal(o, out, { f: 78, parts: [[1, 1, 1.5], [1.48, 0.7, 1.15], [2.14, 0.5, 0.85], [2.97, 0.4, 0.62], [4.11, 0.3, 0.42], [5.3, 0.2, 0.3]] });
      tone(o, out, { f: 110, f1: 40, bend: 0.5, d: 0.8, peak: 0.6 });
      hiss(o, out, { type: 'lowpass', f: 380, a: 0.15, d: 1, peak: 0.45 });
    }],
    // tools
    sonar: [1.2, (o, out) => { bell(o, out, { f: 1400, ratio: 1.0, index: 0.4, d: 0.9, peak: 0.7 }); bell(o, out, { t: 0.22, f: 1400, ratio: 1.0, index: 0.3, d: 0.7, peak: 0.25 }); }],
    probe: [0.3, (o, out) => { hiss(o, out, { type: 'highpass', f: 4000, d: 0.01, peak: 0.5 }); tone(o, out, { type: 'triangle', f: 700, f1: 1500, bend: 0.1, d: 0.16, peak: 0.6 }); }],
    spade: [0.45, (o, out) => { hiss(o, out, { f: 1500, f1: 500, a: 0.02, d: 0.22, q: 1.3, peak: 0.8 }); tone(o, out, { t: 0.2, f: 150, f1: 60, bend: 0.07, d: 0.13, peak: 0.8 }); }],
    lit: [0.5, (o, out) => { hiss(o, out, { f: 3000, q: 1.2, a: 0.02, d: 0.4, peak: 0.6, am: 47 }); }],
    tick: [0.06, (o, out) => { modal(o, out, { f: 1900, parts: [[1, 1, 0.02], [1.7, 0.4, 0.012]] }); }],
    // pay day: the packet slides under the window, the lines are inked, the PAID stamp slams, the strip tears
    slide: [0.42, (o, out) => {
      hiss(o, out, { f: 1300, f1: 2900, a: 0.03, d: 0.26, q: 0.75, peak: 0.55 });
      hiss(o, out, { type: 'lowpass', f: 700, a: 0.02, d: 0.2, peak: 0.35 });
      tone(o, out, { t: 0.27, f: 190, f1: 95, bend: 0.05, d: 0.09, peak: 0.55 });
      hiss(o, out, { t: 0.27, type: 'lowpass', f: 1500, d: 0.04, peak: 0.4 });
    }],
    ink: [0.16, (o, out) => {
      tone(o, out, { f: 330, f1: 150, bend: 0.03, d: 0.07, peak: 0.75 });
      hiss(o, out, { type: 'lowpass', f: 1600, d: 0.03, peak: 0.5 });
      modal(o, out, { f: 900, parts: [[1, 0.25, 0.02], [2.3, 0.12, 0.012]] });
    }],
    stamp: [0.7, (o, out) => {
      tone(o, out, { f: 130, f1: 44, bend: 0.12, d: 0.32, peak: 1 });
      modal(o, out, { f: 240, parts: [[1, 1, 0.13], [2.32, 0.55, 0.08], [3.9, 0.3, 0.05], [5.4, 0.18, 0.03]], peak: 0.8 });
      hiss(o, out, { type: 'lowpass', f: 2200, f1: 400, d: 0.12, peak: 0.85 });
      crackle(o, out, 7, 0.05, 0.004, 0.25);
    }],
    rip: [0.45, (o, out) => {
      hiss(o, out, { f: 1700, f1: 4600, a: 0.012, d: 0.24, q: 1.3, peak: 0.85, am: 62 });
      hiss(o, out, { type: 'highpass', f: 3200, a: 0.01, d: 0.2, peak: 0.35 });
      crackle(o, out, 16, 0.24, 0, 0.35);
    }],
  };
  const MIX = {
    dig: [0.8, 0.03], tile: [0.22, 0.02], rustle: [0.3, 0.04], flag: [0.55, 0.02], unflag: [0.4, 0], chord: [0.75, 0.04],
    boom: [0.95, 0.2], pop: [0.72, 0.12], fizzle: [0.5, 0.06], shatter: [0.5, 0.15], chips: [0.45, 0.05], mult: [0.45, 0.05],
    xmult: [0.7, 0.12], joker: [0.5, 0.08], coin: [0.34, 0.12], money: [0.45, 0.12], total: [0.75, 0.12], finale: [0.9, 0.25],
    ui: [0.32, 0], select: [0.34, 0.05], bad: [0.42, 0], buy: [0.62, 0.15], sell: [0.5, 0.12], whoosh: [0.38, 0.08],
    win: [0.62, 0.25], lose: [0.55, 0.2], boss: [0.75, 0.25], sonar: [0.5, 0.3], probe: [0.45, 0.05], spade: [0.55, 0.04],
    lit: [0.4, 0.02], tick: [0.3, 0], slide: [0.42, 0.04], ink: [0.4, 0.03], stamp: [0.85, 0.1], rip: [0.55, 0.04],
  };

  function level1(buf) {
    const d = buf.getChannelData(0), win = Math.floor(SR * 0.03);
    let peak = 0, best = 0, acc = 0;
    for (let i = 0; i < d.length; i++) {
      const v = d[i]; if (Math.abs(v) > peak) peak = Math.abs(v);
      acc += v * v; if (i >= win) acc -= d[i - win] * d[i - win];
      if (i >= win && acc > best) best = acc;
    }
    const rms = Math.sqrt(Math.max(best, 1e-12) / win);
    const k = Math.min(0.3 / rms, 0.97 / Math.max(peak, 1e-6));
    for (let i = 0; i < d.length; i++) d[i] *= k;
    const fade = Math.min(d.length, Math.floor(SR * 0.006));
    for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  }
  // A small bright room (Schroeder reverb), baked into the sample so playback costs almost nothing.
  function addRoom(d, amt) {
    const wet = new Float32Array(d.length);
    for (const n of [1116, 1188, 1277, 1356]) {
      const L = n, buf = new Float32Array(L); let idx = 0, lp = 0;
      for (let i = 0; i < d.length; i++) {
        const y = buf[idx]; lp = y * 0.7 + lp * 0.3;
        buf[idx] = d[i] * 0.015 + lp * 0.8; wet[i] += y;
        if (++idx >= L) idx = 0;
      }
    }
    for (const n of [556, 441]) {
      const L = n, buf = new Float32Array(L); let idx = 0;
      for (let i = 0; i < d.length; i++) {
        const bo = buf[idx], x = wet[i];
        wet[i] = bo - x; buf[idx] = x + bo * 0.5;
        if (++idx >= L) idx = 0;
      }
    }
    for (let i = 0; i < d.length; i++) d[i] += wet[i] * amt;
  }
  async function bakeOne(OAC, name) {
    const [sec, build] = DEFS[name], rev = (MIX[name] || [0, 0])[1];
    const o = new OAC(1, Math.ceil(SR * (sec + (rev > 0 ? 0.8 : 0))), SR);
    build(o, o.destination);
    const buf0 = await o.startRendering();
    if (rev > 0) addRoom(buf0.getChannelData(0), rev * 9);
    const d = buf0.getChannelData(0); let end = d.length - 1;
    while (end > 0 && Math.abs(d[end]) < 0.0004) end--;
    const len = Math.max(32, Math.min(d.length, end + Math.floor(SR * 0.02)));
    const buf = new AudioBuffer({ length: len, sampleRate: SR });
    buf.copyToChannel(d.subarray(0, len), 0);
    level1(buf);
    BUF[name] = buf;
  }
  function bake() {
    if (baked) return baked;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC || typeof AudioBuffer === 'undefined') return (baked = Promise.resolve());
    const names = Object.keys(DEFS);
    baked = (async () => {
      for (let i = 0; i < names.length; i += 6) {
        await Promise.all(names.slice(i, i + 6).map(n => bakeOne(OAC, n).catch(e => console.warn('sound', n, e))));
      }
    })();
    return baked;
  }
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = new GainNode(ctx, { gain: level });
      const comp = new DynamicsCompressorNode(ctx, { threshold: -12, knee: 10, ratio: 4, attack: 0.002, release: 0.18 });
      master.connect(comp).connect(ctx.destination);
      out = master;
    } catch (e) { ctx = null; return false; }
    bake();
    return true;
  }
  const limit = (key, ms) => {
    const now = performance.now();
    if (last[key] && now - last[key] < ms) return false;
    last[key] = now; return true;
  };
  function play(name, p) {
    p = p || {};
    if (!ctx || level <= 0.001) return;
    if (ctx.state === 'suspended') ctx.resume();
    const buf = BUF[name]; if (!buf) return;
    if (!limit(name + (p.key || ''), p.gap == null ? 30 : p.gap)) return;
    const m = MIX[name] || [0.5, 0];
    const v = p.vary == null ? 0.04 : p.vary;
    const src = new AudioBufferSourceNode(ctx, { buffer: buf, playbackRate: (p.rate || 1) * (1 + (Math.random() * 2 - 1) * v) });
    const g = new GainNode(ctx, { gain: m[0] * (p.vol == null ? 1 : p.vol) });
    let n = src.connect(g);
    if (p.pan && ctx.createStereoPanner) n = n.connect(new StereoPannerNode(ctx, { pan: Math.max(-1, Math.min(1, p.pan)) }));
    n.connect(out);
    src.start(ctx.currentTime + (p.at || 0));
  }
  // The chain climbs a major pentatonic scale, so long chains sound like a tune, not a siren.
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
  const step = (k, from) => Math.pow(2, (PENTA[Math.max(0, Math.min(PENTA.length - 1, k | 0))] + (from || 0)) / 12);
  const climb = (k, from) => Math.pow(2, ((from || 0) + Math.min(14, Math.max(0, k | 0))) / 12);
  const panOf = (x) => x == null || typeof innerWidth === 'undefined' ? 0 : ((x / innerWidth) * 2 - 1) * 0.5;

  ML.sfx = {
    unlock: ensure,
    prepare: bake,
    setVolume(v) { level = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.02); },
    get on() { return level > 0.001; },
    dig(x) { play('dig', { gap: 40, pan: panOf(x) }); },
    tile(k, x) { play('tile', { key: k % 3, gap: 18, rate: climb(k, -2), vary: 0.02, pan: panOf(x), vol: 0.9 }); },
    rustle(k) { play('rustle', { gap: 60, rate: 0.9 + Math.min(10, k || 0) * 0.04 }); },
    flag(on, x) { play(on ? 'flag' : 'unflag', { gap: 30, pan: panOf(x) }); },
    chord(x) { play('chord', { gap: 60, pan: panOf(x) }); },
    boom(x) { play('boom', { gap: 80, pan: panOf(x) }); },
    pop(k, x) { play('pop', { key: k % 4, gap: 0, rate: step(Math.min(15, k), -5), vary: 0.01, pan: panOf(x) }); },
    fizzle(x) { play('fizzle', { gap: 60, pan: panOf(x) }); },
    shatter() { play('shatter', { gap: 80 }); },
    chips(k, x) { play('chips', { rate: climb(k, -3), vary: 0.02, pan: panOf(x) }); },
    mult(k, x) { play('mult', { rate: climb(k, -2), vary: 0.02, pan: panOf(x) }); },
    xmult(k) { play('xmult', { rate: climb(k, -4), vary: 0.02, gap: 40 }); },
    joker(k, x) { play('joker', { rate: climb((k || 0) * 2, -2), vary: 0.015, gap: 20, pan: panOf(x) }); },
    money() { play('money', { gap: 60 }); },
    coin(k) { play('coin', { rate: climb(k, -7), vary: 0.01, gap: 25, vol: 0.85 }); },
    total(big) { play(big ? 'finale' : 'total', { gap: 80 }); },
    ui() { play('ui', { gap: 40 }); },
    select(k) { play('select', { rate: step(k || 0, 0), gap: 30, vary: 0.01 }); },
    bad() { play('bad', { gap: 120 }); },
    buy() { play('buy', { gap: 80 }); },
    sell() { play('sell', { gap: 80 }); },
    whoosh() { play('whoosh', { gap: 60 }); },
    win() { play('win', { gap: 300 }); },
    lose() { play('lose', { gap: 300 }); },
    boss() { play('boss', { gap: 300 }); },
    sonar() { play('sonar', { gap: 100 }); },
    probe() { play('probe', { gap: 60 }); },
    spade() { play('spade', { gap: 60 }); },
    lit() { play('lit', { gap: 100 }); },
    tick(hi) { play('tick', { gap: 200, rate: hi ? 1.5 : 1 }); },
    slide() { play('slide', { gap: 120 }); },
    ink(k) { play('ink', { rate: climb((k || 0) * 2, -1), vary: 0.02, gap: 40 }); },
    stamp() { play('stamp', { gap: 200 }); },
    rip() { play('rip', { gap: 200 }); },
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'complete') setTimeout(bake, 400); else addEventListener('load', () => setTimeout(bake, 400));
  }
})(window.ML = window.ML || {});
