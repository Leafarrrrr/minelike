/* Minelike - the rules: runs, fields, digging, flags, the detonation chain and the shop. No DOM.
   Actions return a list of events for the UI to animate. The state is plain JSON, so a run saves and resumes exactly. */
(function (ML) {
  'use strict';
  const C = ML.CONST, SV = ML.solver;
  const E = ML.engine = {};
  const rnd = (S) => ML.rand(S);

  // Cell states
  const HID = 0, OPEN = 1, FLAG = 2, SURE = 3, DUG = 4, BLAST = 5, WENT = 6, FIZZ = 7;
  E.ST = { HID, OPEN, FLAG, SURE, DUG, BLAST, WENT, FIZZ };

  E.has = (S, id) => S.jokers.reduce((n, j) => n + (j.id === id ? 1 : 0), 0);

  // ---------------------------------------------------------------- run setup
  E.newRun = function (opts) {
    opts = opts || {};
    const map = ML.mapFor(opts.map);
    const seed = String(opts.seed || ML.makeSeed()).toUpperCase().slice(0, 12);
    const S = {
      v: 1, seed, map: map.id, rng: ML.hashSeed(seed),
      ante: 1, blind: 0, phase: 'intro', endless: false,
      money: C.startMoney, fuses: C.fuses, maxFuses: C.fuses,
      bag: [], jokers: [], tools: [],
      levels: [1, 1, 1, 1, 1, 1, 1, 1, 1],
      bosses: [], nextUid: 1,
      field: null, shop: null, result: null,
      stats: { fields: 0, detonated: 0, best: 0, dug: 0, wrong: 0 },
      seen: { jokers: {}, bosses: {} },
    };
    S.bag = ML.startingBag(map).map(type => ({ uid: S.nextUid++, type }));
    const pool = ML.shuffle(S, ML.BOSS_IDS.slice());
    for (let a = 1; a < C.antes; a++) S.bosses.push(pool[(a - 1) % pool.length]);
    S.bosses.push('motherlode');
    E.startField(S);
    return S;
  };
  E.upgradeSave = function (S) {
    S.map = ML.mapFor(S.map).id;
    E.ensureShop(S);
    return S;
  };

  E.bossId = function (S) {
    if (S.blind !== 2) return null;
    while (S.bosses.length < S.ante) S.bosses.push(ML.pick(S, ML.BOSS_IDS));
    return S.bosses[S.ante - 1];
  };
  E.bossOf = (id) => !id ? null : id === 'motherlode' ? ML.FINAL_BOSS : ML.BOSSES[id];
  E.boss = (S) => E.bossOf(S.field ? S.field.boss : E.bossId(S));

  E.rules = function (S, bossId) {
    const r = { digs: C.digs, chordCost: 1, wrongFlag: C.wrongFlag, fog: 0, extraMines: 0, silentOnes: false, toolsLocked: false, timer: 0 };
    if (S.overtime) r.digs++;
    for (const j of S.jokers) { const J = ML.JOKERS[j.id]; if (J.rules) J.rules(r); }
    const b = E.bossOf(bossId !== undefined ? bossId : (S.field && S.field.boss !== undefined ? S.field.boss : E.bossId(S)));
    if (b) b.rules(r);
    return r;
  };

  E.target = function (S, ante, blind) {
    ante = ante || S.ante; blind = blind == null ? S.blind : blind;
    const base = ante <= C.antes ? ML.ANTE_BASE[ante - 1] : ML.ANTE_BASE[C.antes - 1] * Math.pow(1.8, ante - C.antes);
    return ML.niceRound(base * ML.BLINDS[blind].mult);
  };

  E.fieldSize = function (S, mines, ante, blind) {
    ante = ante || S.ante; blind = blind == null ? S.blind : blind;
    const sz = ML.SIZES[Math.min(ML.SIZES.length - 1, ante - 1)];
    let W = sz[0], H = sz[1] + (blind === 2 ? 1 : 0);
    while (mines > W * H * C.maxDensity) {
      if (H < 16 && (H - W < 4 || W >= 12)) H++;
      else if (W < 12) W++;
      else break;
    }
    return { W, H };
  };

  E.startField = function (S) {
    const boss = E.bossId(S);
    const rules = E.rules(S, boss);
    const extra = Math.round(S.bag.length * (rules.extraMines || 0));
    const total = S.bag.length + extra;
    const { W, H } = E.fieldSize(S, total);
    const N = W * H;
    S.field = {
      W, H, N, total, extra, boss, gen: false, guessFree: true,
      mine: new Array(N).fill(''), muid: new Array(N).fill(0), num: new Array(N).fill(0),
      st: new Array(N).fill(HID), fog: new Array(N).fill(0), hint: new Array(N).fill(0),
      digsMax: rules.digs, digsLeft: rules.digs, digs: 0,
      chips: 0, bonusMult: 0, lastDigChips: 0, opened: 0,
      minesDug: 0, insured: false, firstAt: 0,
      target: E.target(S), blind: S.blind, ante: S.ante,
    };
    S.phase = 'intro';
    S.result = null;
    if (boss) S.seen.bosses[boss] = true;
  };

  // ---------------------------------------------------------------- making a guess-free field around the first dig
  function generate(S, F, first, rules) {
    const N = F.N, nb = SV.neighbours(F.W, F.H);
    const safe = new Set([first].concat(nb[first]));
    if (N - safe.size < F.total) { safe.clear(); safe.add(first); }
    const cand = [];
    for (let i = 0; i < N; i++) if (!safe.has(i)) cand.push(i);
    const total = Math.min(F.total, cand.length);
    const noFog = new Array(N).fill(0);
    let best = null;
    for (let t = 0; t < 250; t++) {
      ML.shuffle(S, cand);
      const isMine = new Uint8Array(N);
      for (let k = 0; k < total; k++) isMine[cand[k]] = 1;
      const num = new Array(N).fill(0);
      for (let i = 0; i < N; i++) { if (isMine[i]) continue; let n = 0; for (const j of nb[i]) n += isMine[j]; num[i] = n; }
      const res = SV.solvable(F.W, F.H, isMine, num, noFog, first, total);
      if (!best || res.opened > best.res.opened) best = { isMine, num, res };
      if (res.solved) break;
    }
    // The Fog: hide numbers one at a time, keeping only the ones the field can do without.
    const fog = new Array(N).fill(0);
    if (rules.fog && best.res.solved) {
      const numbered = [];
      for (let i = 0; i < N; i++) if (!best.isMine[i] && best.num[i] > 0 && !safe.has(i)) numbered.push(i);
      ML.shuffle(S, numbered);
      const want = Math.round(numbered.length * rules.fog);
      let hidden = 0;
      for (const i of numbered) {
        if (hidden >= want) break;
        fog[i] = 1;
        if (SV.solvable(F.W, F.H, best.isMine, best.num, fog, first, total).solved) hidden++;
        else fog[i] = 0;
      }
    }
    const cells = [];
    for (let i = 0; i < N; i++) if (best.isMine[i]) cells.push(i);
    ML.shuffle(S, cells);
    const bag = ML.shuffle(S, S.bag.slice());
    cells.forEach((i, k) => { const m = bag[k]; F.mine[i] = m ? m.type : 'plain'; F.muid[i] = m ? m.uid : 0; });
    F.total = total;
    F.num = best.num; F.fog = fog; F.gen = true; F.guessFree = best.res.solved;
  }

  // ---------------------------------------------------------------- opening tiles
  const isEdge = (F, i) => { const r = (i / F.W) | 0, c = i % F.W; return r === 0 || c === 0 || r === F.H - 1 || c === F.W - 1; };
  function tileChips(S, F, i, rules) {
    const n = F.num[i];
    let chips = ML.numBase(n) * S.levels[n];
    const edge = isEdge(F, i);
    for (const j of S.jokers) { const J = ML.JOKERS[j.id]; if (J.tile) chips = J.tile({ S, F, i, n, edge, chips }, j); }
    if (rules.silentOnes && n === 1) chips = 0;
    return chips;
  }
  // Flood open from a hidden cell (flags stop the flood). Returns [{ i, d }] in breadth-first order.
  function flood(F, start, d0) {
    const nb = SV.neighbours(F.W, F.H), out = [];
    if (F.st[start] !== HID || F.mine[start]) return out;
    const q = [[start, d0 || 0]]; F.st[start] = OPEN;
    while (q.length) {
      const [i, d] = q.shift(); out.push({ i, d });
      if (F.num[i] !== 0) continue;
      for (const j of nb[i]) if (F.st[j] === HID && !F.mine[j]) { F.st[j] = OPEN; q.push([j, d + 1]); }
    }
    return out;
  }
  function scoreOpen(S, F, cells, ev, rules, isDig, from) {
    let chips = 0; const list = [];
    for (const { i, d } of cells) {
      const c = tileChips(S, F, i, rules);
      chips += c; F.hint[i] = 0;
      list.push({ i, d, n: F.num[i], chips: c });
    }
    let digChips = chips;
    if (isDig) for (const j of S.jokers) { const J = ML.JOKERS[j.id]; if (J.dig) digChips = J.dig({ S, F, opened: cells.length, chips: digChips }, j); }
    F.chips += digChips; F.opened += cells.length;
    if (isDig) F.lastDigChips = digChips;
    ev.push({ t: 'open', from, cells: list, chips: digChips, bonus: digChips - chips, total: F.chips, dig: !!isDig });
    return digChips;
  }
  function boom(S, F, i, ev) {
    F.st[i] = DUG; F.minesDug++; S.stats.dug++; F.hint[i] = 0;
    const type = F.mine[i];
    let fuse = type !== 'steel', saved = '';
    if (type === 'steel') saved = 'steel';
    else if (F.canary > 0) { F.canary--; fuse = false; saved = 'canary'; }
    else if (!F.insured && E.has(S, 'insurance')) { F.insured = true; fuse = false; saved = 'insurance'; }
    if (fuse) S.fuses = Math.max(0, S.fuses - 1);
    ev.push({ t: 'boom', i, type, fuse, saved, fuses: S.fuses });
    if (S.fuses <= 0) { S.phase = 'over'; S.result = { lost: 'fuses', won: false, target: F.target }; ev.push({ t: 'dead' }); }
  }

  E.safeLeft = function (F) { let n = 0; for (let i = 0; i < F.N; i++) if (!F.mine[i] && F.st[i] !== OPEN) n++; return n; };

  // ---------------------------------------------------------------- player actions
  E.canAct = (S) => S.phase === 'field' || S.phase === 'intro';

  E.dig = function (S, i, now) {
    const F = S.field;
    if (!E.canAct(S) || F.st[i] !== HID) return null;
    const rules = E.rules(S), ev = [];
    if (!F.gen) {
      generate(S, F, i, rules);
      S.phase = 'field'; F.firstAt = now || 0;
      ev.push({ t: 'start', free: true });
    } else {
      if (F.digsLeft < 1) return null;
      F.digsLeft--;
    }
    F.digs++;
    if (F.mine[i]) { F.lastDigChips = 0; boom(S, F, i, ev); }
    else scoreOpen(S, F, flood(F, i), ev, rules, true, i);
    return ev;
  };

  E.flag = function (S, i) {
    const F = S.field;
    if (S.phase !== 'field' || !F.gen) return null;
    if (F.st[i] === HID) { F.st[i] = FLAG; return { on: true }; }
    if (F.st[i] === FLAG) { F.st[i] = HID; return { on: false }; }
    return null;
  };

  // A number whose flags are all placed opens all its other neighbours for one dig.
  E.chordInfo = function (S, i) {
    const F = S.field;
    if (!F || !F.gen || F.st[i] !== OPEN || F.fog[i] || F.num[i] === 0) return null;
    const nb = SV.neighbours(F.W, F.H);
    let flags = 0; const cells = [];
    for (const j of nb[i]) { const s = F.st[j]; if (s === FLAG || s === SURE || s === DUG || s === BLAST) flags++; else if (s === HID) cells.push(j); }
    const cost = E.rules(S).chordCost;
    return { ok: flags === F.num[i] && cells.length > 0, flags, need: F.num[i], cells, cost, afford: F.digsLeft >= cost };
  };
  E.chord = function (S, i) {
    const info = E.chordInfo(S, i);
    if (S.phase !== 'field' || !info || !info.ok || !info.afford) return null;
    const F = S.field, rules = E.rules(S), ev = [];
    F.digsLeft -= info.cost; F.digs++;
    const opened = [];
    for (const j of info.cells) {
      if (F.st[j] !== HID) continue;
      if (F.mine[j]) { boom(S, F, j, ev); if (S.phase === 'over') return ev; continue; }
      for (const o of flood(F, j, 1)) opened.push(o);
    }
    if (opened.length) scoreOpen(S, F, opened, ev, rules, true, i);
    else F.lastDigChips = 0;
    return ev;
  };

  // ---------------------------------------------------------------- tools
  E.toolNeedsTarget = (id) => id === 'probe' || id === 'sonar' || id === 'dynamite';
  E.useTool = function (S, k, i) {
    const F = S.field, t = S.tools[k];
    if (!t || !E.canAct(S)) return null;
    const rules = E.rules(S);
    if (rules.toolsLocked) return { err: 'locked' };
    const ev = [];
    if (t.id === 'spade') {
      F.digsLeft++; F.digsMax++;
      ev.push({ t: 'tool', id: 'spade' });
    } else if (t.id === 'canary') {
      F.canary = (F.canary || 0) + 1;
      ev.push({ t: 'tool', id: 'canary' });
    } else if (t.id === 'detector') {
      if (!F.gen) return { err: 'first' };
      // Mines nobody has flagged come first; a flagged one can still be confirmed.
      const hidden = [], flagged = [];
      for (let j = 0; j < F.N; j++) if (F.mine[j]) { if (F.st[j] === HID) hidden.push(j); else if (F.st[j] === FLAG) flagged.push(j); }
      if (!hidden.length && !flagged.length) return { err: 'none' };
      const sure = ML.shuffle(S, hidden).concat(ML.shuffle(S, flagged)).slice(0, 2).sort((a, b) => a - b);
      for (const j of sure) F.st[j] = SURE;
      ev.push({ t: 'tool', id: 'detector', sure });
    } else {
      if (!F.gen) return { err: 'first' };
      if (i == null || i < 0 || i >= F.N) return null;
      const nb = SV.neighbours(F.W, F.H);
      if (t.id === 'probe') {
        if (F.st[i] !== HID && F.st[i] !== FLAG) return { err: 'cell' };
        ev.push({ t: 'tool', id: 'probe', i });
        if (F.mine[i]) { F.st[i] = SURE; ev.push({ t: 'sure', cells: [i] }); }
        else { F.st[i] = HID; scoreOpen(S, F, flood(F, i), ev, rules, false, i); }
      } else if (t.id === 'sonar') {
        const area = [i].concat(nb[i]), sure = [], safe = [];
        for (const j of area) {
          if (F.st[j] !== HID && F.st[j] !== FLAG) continue;
          if (F.mine[j]) { F.st[j] = SURE; sure.push(j); } else if (F.st[j] === HID) { F.hint[j] = 1; safe.push(j); }
        }
        ev.push({ t: 'tool', id: 'sonar', i, sure, safe });
      } else if (t.id === 'dynamite') {
        const area = [i].concat(nb[i]), blasted = [], opened = [];
        for (const j of area) {
          if (F.st[j] !== HID && F.st[j] !== FLAG && F.st[j] !== SURE) continue;
          if (F.mine[j]) { F.st[j] = BLAST; blasted.push(j); }
        }
        for (const j of area) {
          if (F.mine[j]) continue;
          if (F.st[j] === FLAG) F.st[j] = HID;
          if (F.st[j] === HID) for (const o of flood(F, j, j === i ? 0 : 1)) opened.push(o);
        }
        ev.push({ t: 'tool', id: 'dynamite', i, blasted });
        if (opened.length) scoreOpen(S, F, opened, ev, rules, false, i);
      }
    }
    S.tools.splice(k, 1);
    return ev;
  };

  E.timeLeft = function (S, now) {
    const F = S.field, r = E.rules(S);
    if (!r.timer || !F.gen || !F.firstAt) return null;
    return Math.max(0, r.timer * 1000 - (now - F.firstAt));
  };

  // ---------------------------------------------------------------- the detonation
  // Flags go off in chains: each group of touching flags in reading order, spreading out from its first flag.
  E.chainOrder = function (F) {
    const nb = SV.neighbours(F.W, F.H), inSet = new Uint8Array(F.N), seen = new Uint8Array(F.N), order = [];
    const set = [];
    for (let i = 0; i < F.N; i++) if (F.st[i] === FLAG || F.st[i] === SURE || F.st[i] === BLAST) { set.push(i); inSet[i] = 1; }
    for (const s of set) {
      if (seen[s]) continue;
      const q = [s]; seen[s] = 1;
      while (q.length) { const x = q.shift(); order.push(x); for (const j of nb[x]) if (inSet[j] && !seen[j]) { seen[j] = 1; q.push(j); } }
    }
    return order;
  };
  E.preview = function (S) {
    const F = S.field; let flags = 0;
    for (let i = 0; i < F.N; i++) if (F.st[i] === FLAG || F.st[i] === SURE || F.st[i] === BLAST) flags++;
    return { chips: F.chips, mult: 1 + flags, flags };
  };

  E.detonate = function (S, opts) {
    opts = opts || {};
    const F = S.field;
    if (S.phase !== 'field') return null;
    const rules = E.rules(S), nb = SV.neighbours(F.W, F.H);
    const order = E.chainOrder(F);
    const correct = new Uint8Array(F.N);
    for (const i of order) if (F.mine[i]) correct[i] = 1;
    let mult = 1, chips = F.chips, wrong = 0, went = 0, money = 0;
    const ev = [{ t: 'detStart', chips, mult, count: order.length }];
    const echo = E.has(S, 'echo') > 0, blower = E.has(S, 'glassblower') > 0, gambler = E.has(S, 'gambler') > 0;
    const shattered = [];
    for (const i of order) {
      if (!correct[i]) {
        wrong++;
        const pen = gambler ? 0 : rules.wrongFlag;
        mult = Math.max(1, mult - pen);
        F.st[i] = FIZZ;
        ev.push({ t: 'fizzle', i, pen, mult });
        continue;
      }
      went++;
      const type = F.mine[i];
      let times = type === 'twin' ? 2 : 1;
      if (echo && went % 4 === 0) times++;
      const touching = nb[i].some(j => correct[j]);
      const nearHigh = nb[i].some(j => F.st[j] === OPEN && !F.fog[j] && F.num[j] >= 3);
      F.st[i] = WENT;
      for (let t = 0; t < times; t++) {
        const parts = [];
        if (type === 'glass') { mult *= 2; parts.push({ src: 'mine', xmult: 2 }); }
        else { mult += 1; parts.push({ src: 'mine', mult: 1 }); }
        if (type === 'gold') { S.money += 3; money += 3; parts.push({ src: 'mine', money: 3 }); }
        if (type === 'lucky') {
          if (rnd(S) < 1 / 3) { mult += 5; parts.push({ src: 'lucky', mult: 5 }); }
          if (rnd(S) < 1 / 8) { S.money += 10; money += 10; parts.push({ src: 'lucky', money: 10 }); }
        }
        for (const j of S.jokers) {
          const J = ML.JOKERS[j.id]; if (!J.mine) continue;
          const r = J.mine({ S, F, i, type, touching, nearHigh }, j); if (!r) continue;
          if (r.mult) mult += r.mult;
          if (r.xmult) mult *= r.xmult;
          if (r.money) { S.money += r.money; money += r.money; }
          parts.push(Object.assign({ src: 'joker', id: j.id, uid: j.uid }, r));
        }
        ev.push({ t: 'pop', i, type, k: went, rep: t, parts, mult, money: S.money });
      }
      if (type === 'glass' && !blower && F.muid[i] && rnd(S) < 0.25) { shattered.push(F.muid[i]); ev.push({ t: 'shatter', i }); }
    }
    if (shattered.length) S.bag = S.bag.filter(m => shattered.indexOf(m.uid) < 0);
    if (F.bonusMult) { mult += F.bonusMult; ev.push({ t: 'bonus', id: 'highroller', mult: F.bonusMult, totalMult: mult }); }
    let allFlagged = true;
    for (let i = 0; i < F.N; i++) if (F.mine[i] && F.st[i] !== WENT) { allFlagged = false; break; }
    const fast = opts.fast != null ? !!opts.fast : (F.firstAt > 0 && opts.now > 0 && opts.now - F.firstAt <= 40000);
    for (const j of S.jokers) {
      const J = ML.JOKERS[j.id]; if (!J.end) continue;
      const r = J.end({ S, F, chips, mult, wrong, flags: order.length, allFlagged, digsLeft: F.digsLeft, fast, went }, j);
      if (!r) continue;
      if (r.chips) chips += r.chips;
      if (r.mult) mult += r.mult;
      if (r.xmult) mult *= r.xmult;
      ev.push({ t: 'joker', uid: j.uid, id: j.id, chips: r.chips || 0, mult: r.mult || 0, xmult: r.xmult || 0, totalChips: chips, totalMult: mult });
    }
    const score = Math.floor(chips * mult + 1e-9);
    const won = score >= F.target;
    for (const j of S.jokers) { const J = ML.JOKERS[j.id]; if (J.after) J.after({ S, F, won }, j); }
    S.stats.best = Math.max(S.stats.best, score);
    S.stats.detonated += went; S.stats.wrong += wrong;
    if (won) S.stats.fields++;
    S.result = { score, chips, mult, won, target: F.target, wrong, went, money, digsLeft: F.digsLeft, lost: won ? '' : 'score' };
    S.phase = won ? 'won' : 'over';
    ev.push({ t: 'final', chips, mult, score, target: F.target, won });
    return ev;
  };
  E.isFinalWin = (S) => S.phase === 'won' && S.ante === C.antes && S.blind === 2 && !S.endless;

  // ---------------------------------------------------------------- money and the shop
  E.cashout = function (S) {
    const F = S.field, B = ML.BLINDS[S.blind], lines = [];
    lines.push({ kind: 'clear', label: B.name + ' cleared', amount: B.reward });
    const per = 1 + E.has(S, 'purse');
    if (F.digsLeft > 0) lines.push({ kind: 'digs', n: F.digsLeft, per, label: F.digsLeft + ' unused dig' + (F.digsLeft > 1 ? 's' : '') + (per > 1 ? ' ($' + per + ' each)' : ''), amount: F.digsLeft * per });
    const interest = Math.min(C.interestMax, Math.floor(Math.max(0, S.money) / C.interestPer));
    if (interest > 0) lines.push({ kind: 'interest', label: 'Interest: $1 for every $5 you have (up to $5)', amount: interest });
    return { lines, total: lines.reduce((a, l) => a + l.amount, 0) };
  };
  E.collect = function (S) {
    if (S.phase !== 'won') return null;
    const c = E.cashout(S);
    S.money += c.total;
    E.openShop(S);
    return c;
  };

  function goodIssue(S, id) {
    const G = ML.GOODS[id];
    if (G.kind === 'fuse' && S.fuses >= S.maxFuses) return 'fuses';
    if (G.kind === 'mine' && !G.add) {
      if (!S.bag.some(m => m.type === 'plain')) return 'plain';
      if (G.remove && S.bag.length <= 5) return 'min';
    }
    return null;
  }
  // The card row: each slot is crew most of the time, otherwise a tool or a survey. Never the same card twice,
  // and a reroll never brings back what it just replaced.
  function rollCard(S, skip) {
    const type = ML.weighted(S, ML.ROW_WEIGHTS);
    if (type !== 'joker') {
      const pool = ML.goodWeights(type).filter(([id]) => !skip.has(id));
      if (pool.length) { const id = ML.weighted(S, pool); return { id, cost: ML.GOODS[id].cost, sold: false, type }; }
    }
    const rar = ML.weighted(S, [[1, ML.RARITY[1].w], [2, ML.RARITY[2].w], [3, ML.RARITY[3].w]]);
    const free = ML.JOKER_IDS.filter(id => !skip.has(id));
    const pool = free.filter(id => ML.JOKERS[id].rarity === rar);
    const id = ML.pick(S, pool.length ? pool : free);
    return { id, cost: ML.JOKERS[id].cost, sold: false };
  }
  function fillShop(S) {
    const sh = S.shop;
    const skip = new Set(S.jokers.concat(sh.jokers).map(j => j.id));
    sh.jokers = [];
    for (let k = 0; k < 2; k++) {
      const o = rollCard(S, skip);
      skip.add(o.id);
      sh.jokers.push(o);
    }
    const goods = ML.GOOD_WEIGHTS.filter(([id]) => !goodIssue(S, id));
    sh.goods = [];
    for (let k = 0; k < 3; k++) {
      const id = ML.weighted(S, goods);
      goods.splice(goods.findIndex(g => g[0] === id), 1);
      sh.goods.push({ id, cost: ML.GOODS[id].cost, sold: false });
    }
  }
  E.packCost = (id, size) => ML.PACKS[id].cost + ML.PACK_SIZES[size || 'normal'].extra;
  // One ticket and two random packs per stop (the first shop of a run always has a Crew Pack).
  // A separate seed lets old shops acquire these without touching the run RNG, existing inventory or sales.
  E.ensureShop = function (S) {
    const sh = S.shop;
    if (!sh || S.phase !== 'shop') return;
    if (!sh.voucher) {
      const id = S.overtime ? 'tuition' : 'overtime';
      sh.voucher = { id, cost: ML.VOUCHERS[id].cost, sold: false };
    }
    if (!sh.packs) {
      const st = { rng: ML.hashSeed(`${S.seed}:${S.ante}:${S.blind}:packs`) };
      const sizes = Object.keys(ML.PACK_SIZES).map(s => [s, ML.PACK_SIZES[s].w]);
      sh.packs = [];
      for (let k = 0; k < 2; k++) {
        const first = k === 0 && S.ante === 1 && S.blind === 0;
        const types = Object.keys(ML.PACKS).filter(id => !sh.packs.some(p => p.id === id)).map(id => [id, ML.PACKS[id].w]);
        const id = first ? 'joker' : ML.weighted(st, types);
        const size = first ? 'normal' : ML.weighted(st, sizes);
        sh.packs.push({ id, size, cost: E.packCost(id, size), sold: false });
      }
    }
  };
  E.openShop = function (S) {
    if (S.phase === 'shop' && S.shop) return E.ensureShop(S);
    S.phase = 'shop';
    S.shop = { jokers: [], goods: [], rerolls: 0 };
    fillShop(S);
    E.ensureShop(S);
  };
  E.rerollCost = (S) => C.reroll + (S.shop ? S.shop.rerolls : 0);
  E.reroll = function (S) {
    if (S.phase !== 'shop' || E.pendingPack(S) >= 0) return false;
    const c = E.rerollCost(S);
    if (S.money < c) return false;
    S.money -= c; S.shop.rerolls++;
    fillShop(S);
    return true;
  };
  function offer(sh, kind, k) {
    if (!Number.isInteger(k)) return;
    if (kind === 'joker') return sh.jokers[k];
    if (kind === 'good') return sh.goods[k];
    if (kind === 'voucher' && k === 0) return sh.voucher;
    if (kind === 'pack' && sh.packs) return sh.packs[k];
  }
  // A pack that has been paid for but not picked from. It blocks the rest of the shop.
  E.pendingPack = function (S) {
    const packs = S.phase === 'shop' && S.shop && S.shop.packs;
    return packs ? packs.findIndex(p => p.opened && !p.sold) : -1;
  };
  // What an offer puts in a slot: crew, a tool, or nothing (mines, surveys and charges apply straight away).
  const fillsSlot = (kind, o) => kind === 'joker' ? (o.type === 'tool' ? 'tools' : o.type ? null : 'jokers')
    : kind === 'good' ? (ML.GOODS[o.id].kind === 'tool' ? 'tools' : null)
      : kind === 'pack' ? (o.id === 'tool' ? 'tools' : o.id === 'joker' ? 'jokers' : null) : null;
  const slotsFull = (S, slots) => slots === 'tools' ? S.tools.length >= C.maxTools : slots === 'jokers' && S.jokers.length >= C.maxJokers;
  E.shopIssue = function (S, kind, k) {
    if (S.phase !== 'shop' || !S.shop) return 'phase';
    const o = offer(S.shop, kind, k);
    if (!o || o.sold) return 'gone';
    const open = E.pendingPack(S);
    if (open >= 0) return kind === 'pack' && k === open ? 'opened' : 'pending';
    if (kind === 'voucher' && o.id === 'overtime' && S.overtime) return 'gone';
    const slots = fillsSlot(kind, o);
    if (slotsFull(S, slots)) return slots;
    if (S.money < o.cost) return 'money';
    return kind === 'good' ? goodIssue(S, o.id) : null;
  };

  // ---- Dynamite Pack charges
  const rareFree = (S) => ML.JOKER_IDS.filter(id => ML.JOKERS[id].rarity === 3 && !S.jokers.some(j => j.id === id));
  E.chargeOk = function (S, id) {
    if (id === 'foolsgold') return S.bag.some(m => m.type === 'plain');
    if (id === 'ticket') return S.jokers.length < C.maxJokers && S.fuses > 1 && rareFree(S).length > 0;
    if (id === 'copycat') return S.jokers.length > 0;
    if (id === 'danger') return S.fuses > 1;
    return !!ML.CHARGES[id];
  };
  function hire(S, id) {
    const J = ML.JOKERS[id];
    const j = { uid: S.nextUid++, id, cost: J.cost, data: ML.clone(J.data || {}) };
    S.jokers.push(j); S.seen.jokers[id] = true;
    return j;
  }
  function applyCharge(S, id) {
    const r = { charge: id };
    if (id === 'grand') {
      for (let n = 0; n < S.levels.length; n++) S.levels[n]++;
    } else if (id === 'foolsgold') {
      r.changed = [];
      for (const m of S.bag) if (m.type === 'plain') { m.type = 'gold'; r.changed.push(m.uid); }
      r.lost = S.money; S.money = 0;
    } else if (id === 'ticket') {
      const j = hire(S, ML.pick(S, rareFree(S)));
      r.uid = j.uid; r.hired = j.id;
      S.fuses = Math.max(1, S.fuses - 1);
    } else if (id === 'copycat') {
      const src = ML.pick(S, S.jokers);
      const copy = Object.assign(ML.clone(src), { uid: S.nextUid++ });
      r.fired = S.jokers.filter(j => j !== src).map(j => j.id);
      r.copied = src.id; r.uid = copy.uid;
      S.jokers = [src, copy];
    } else if (id === 'cavein') {
      r.removed = []; r.added = [];
      for (let n = 0; n < 2 && S.bag.length > 5; n++) {
        const m = ML.pick(S, S.bag);
        S.bag.splice(S.bag.indexOf(m), 1); r.removed.push(m.type);
      }
      for (let n = 0; n < 3; n++) {
        const m = { uid: S.nextUid++, type: ML.pick(S, ML.SPECIAL_MINES) };
        S.bag.push(m); r.added.push(m.type);
      }
    } else if (id === 'danger') {
      S.fuses = Math.max(1, S.fuses - 1); S.money += 20;
    }
    return r;
  }

  // ---- booster packs: the cards are dealt when you open the pack, from the pack's own seed
  function rollPack(S, o, k) {
    const st = { rng: ML.hashSeed(`${S.seed}:${S.ante}:${S.blind}:pack${k}:${o.id}`) };
    const n = ML.packSize(o).show, out = [];
    const draw = (entries) => {
      const left = entries.slice();
      while (out.length < n && left.length) {
        const id = ML.weighted(st, left);
        out.push(id); left.splice(left.findIndex(e => e[0] === id), 1);
      }
      return out;
    };
    if (o.id === 'mine') return draw(ML.SPECIAL_MINES.map(id => [id, 1]));
    if (o.id === 'tool' || o.id === 'survey') return draw(ML.goodWeights(o.id));
    if (o.id === 'dynamite') return draw(Object.keys(ML.CHARGES).filter(id => E.chargeOk(S, id)).map(id => [id, ML.CHARGES[id].w]));
    const own = new Set(S.jokers.map(j => j.id).concat(S.shop.jokers.filter(x => !x.type && !x.sold).map(x => x.id)));
    while (out.length < n) {
      const free = ML.JOKER_IDS.filter(id => !own.has(id) && !out.includes(id));
      if (!free.length) break;
      const rar = ML.weighted(st, [[1, ML.RARITY[1].w], [2, ML.RARITY[2].w], [3, ML.RARITY[3].w]]);
      const pool = free.filter(id => ML.JOKERS[id].rarity === rar);
      out.push(ML.pick(st, pool.length ? pool : free));
    }
    return out;
  }
  // Why card i of an open pack can't be taken right now (null if it can).
  E.pickIssue = function (S, o, i) {
    if (!o || !o.choices || !Number.isInteger(i) || i < 0 || i >= o.choices.length) return 'choice';
    if ((o.taken || []).includes(i)) return 'taken';
    const slots = fillsSlot('pack', o);
    if (slotsFull(S, slots)) return slots;
    if (o.id === 'dynamite' && !E.chargeOk(S, o.choices[i])) return 'charge';
    return null;
  };
  E.picksLeft = (o) => !o || o.sold ? 0 : ML.packSize(o).pick - (o.taken || []).length;
  // Opening a pack charges for it straight away; the player then has to take their pick.
  E.openPack = function (S, k) {
    const why = E.shopIssue(S, 'pack', k);
    if (why) return { ok: false, why };
    const o = S.shop.packs[k];
    if (!o.choices) o.choices = rollPack(S, o, k);
    o.taken = o.taken || [];
    S.money -= o.cost; o.opened = true;
    return { ok: true, id: o.id };
  };
  E.pickPack = function (S, k, choice) {
    const o = S.phase === 'shop' && S.shop && offer(S.shop, 'pack', k);
    if (!o || !o.opened || o.sold) return { ok: false, why: 'gone' };
    const why = E.pickIssue(S, o, choice);
    if (why) return { ok: false, why };
    const id = o.choices[choice], res = { ok: true, id: o.id, pick: id, choice };
    if (o.id === 'mine') {
      const m = { uid: S.nextUid++, type: id };
      S.bag.push(m); res.uid = m.uid;
    } else if (o.id === 'tool') {
      const t = { uid: S.nextUid++, id };
      S.tools.push(t); res.uid = t.uid;
      if (o.survey != null) { S.levels[o.survey]++; res.n = o.survey; res.level = S.levels[o.survey]; } // packs saved before Survey Packs
    } else if (o.id === 'survey') {
      const G = ML.GOODS[id];
      S.levels[G.n]++; res.n = G.n; res.level = S.levels[G.n];
    } else if (o.id === 'joker') {
      res.uid = hire(S, id).uid;
    } else {
      Object.assign(res, applyCharge(S, id));
    }
    o.taken = (o.taken || []).concat(choice); o.pick = id;
    // Done once every pick is made, or when nothing left in the pack can be taken.
    if (E.picksLeft(o) <= 0 || o.choices.every((_, i) => E.pickIssue(S, o, i))) o.sold = true;
    res.done = !!o.sold; res.left = E.picksLeft(o);
    return res;
  };
  // Packs can still be bought in one call (the sim and tests use this); a bad pick costs nothing.
  E.buy = function (S, kind, k, choice) {
    const why = E.shopIssue(S, kind, k);
    if (why && why !== 'opened') return { ok: false, why };
    const o = offer(S.shop, kind, k);
    if (kind === 'pack') {
      if (!o.opened) {
        const peek = { id: o.id, size: o.size, choices: o.choices || rollPack(S, o, k), taken: [] };
        if (E.pickIssue(S, peek, choice)) return { ok: false, why: 'choice' };
        E.openPack(S, k);
      }
      return E.pickPack(S, k, choice);
    }
    if (why) return { ok: false, why };
    const res = { ok: true, id: o.id };
    if (kind === 'voucher') {
      if (o.id === 'overtime') S.overtime = true;
      else if (o.id === 'tuition') { S.levels[1]++; S.levels[2]++; }
      else return { ok: false, why: 'gone' };
    } else if (kind === 'joker' && !o.type) {
      res.uid = hire(S, o.id).uid;
    } else {
      const G = ML.GOODS[o.id];
      res.type = G.kind;
      if (G.kind === 'tool') {
        const t = { uid: S.nextUid++, id: o.id };
        S.tools.push(t); res.uid = t.uid;
      } else if (G.kind === 'fuse') {
        S.fuses++;
      } else if (G.kind === 'mine') {
        if (G.add) {
          res.added = [];
          for (let n = 0; n < G.add; n++) { const m = { uid: S.nextUid++, type: 'plain' }; S.bag.push(m); res.added.push(m.uid); }
        } else {
          const plains = S.bag.filter(m => m.type === 'plain');
          const m = ML.pick(S, plains);
          if (G.remove) {
            S.bag = S.bag.filter(x => x !== m); res.removed = m.uid;
          } else { m.type = G.to; res.changed = m.uid; }
        }
      } else if (G.kind === 'survey') {
        S.levels[G.n]++; res.n = G.n; res.level = S.levels[G.n];
      }
    }
    S.money -= o.cost; o.sold = true;
    return res;
  };
  E.sellValue = (j) => Math.max(1, Math.floor((j.cost || ML.JOKERS[j.id].cost) / 2));
  E.sell = function (S, uid) {
    const k = S.jokers.findIndex(j => j.uid === uid);
    if (k < 0) return 0;
    const v = E.sellValue(S.jokers[k]);
    S.jokers.splice(k, 1); S.money += v;
    return v;
  };
  function moveSlot(items, uid, dir) {
    const k = items.findIndex(j => j.uid === uid), t = k + dir;
    if (k < 0 || t < 0 || t >= items.length || (dir !== 1 && dir !== -1)) return false;
    const a = items[k]; items[k] = items[t]; items[t] = a;
    return true;
  }
  E.moveJoker = (S, uid, dir) => moveSlot(S.jokers, uid, dir);
  E.moveTool = (S, uid, dir) => moveSlot(S.tools, uid, dir);
  E.dropTool = function (S, k) { if (!S.tools[k]) return false; S.tools.splice(k, 1); return true; };
  E.sellTool = function (S, uid) {
    if (S.phase !== 'shop' || !E.dropTool(S, S.tools.findIndex(t => t.uid === uid))) return 0;
    S.money++;
    return 1;
  };

  E.nextField = function (S) {
    if (S.phase !== 'shop' || E.pendingPack(S) >= 0) return false;
    S.blind = (S.blind + 1) % 3;
    if (S.blind === 0) S.ante++;
    S.shop = null;
    E.startField(S);
    return true;
  };
  E.keepGoing = function (S) { S.endless = true; };

  E.bagCounts = function (S) {
    const c = {}; for (const t of ML.MINE_ORDER) c[t] = 0;
    for (const m of S.bag) c[m.type] = (c[m.type] || 0) + 1;
    return c;
  };

  // ---------------------------------------------------------------- test bot (debug hooks and the balance sim)
  // It only flags mines it has proven, so its flags count as known mines.
  E.view = function (F) {
    return {
      W: F.W, H: F.H, num: F.num, fog: F.fog, total: F.total,
      open: F.st.map(s => s === OPEN ? 1 : 0),
      mine: F.st.map(s => (s === FLAG || s === SURE || s === DUG || s === BLAST) ? 1 : 0),
    };
  };
  E.botAction = function (S) {
    const F = S.field;
    if (S.phase === 'intro') return { a: 'dig', i: ((F.H / 2) | 0) * F.W + ((F.W / 2) | 0) };
    if (S.phase !== 'field') return null;
    const nb = SV.neighbours(F.W, F.H);
    const d = SV.deduce(E.view(F));
    if (d.mines.length) return { a: 'flags', cells: d.mines };
    const spade = S.tools.findIndex(t => t.id === 'spade' || t.id === 'canary'
      || (t.id === 'detector' && F.st.some((s, j) => F.mine[j] && (s === HID || s === FLAG))));
    const locked = E.rules(S).toolsLocked;
    if (spade >= 0 && !locked) return { a: 'tool', k: spade };
    if (!E.safeLeft(F)) return { a: 'detonate' };
    const target = (id) => {
      // the 3x3 with the most hidden, unproven cells
      let best = -1, bi = -1;
      for (let i = 0; i < F.N; i++) {
        let n = 0; for (const j of [i].concat(nb[i])) if (F.st[j] === HID) n++;
        if (n > best) { best = n; bi = i; }
      }
      return bi;
    };
    if (F.digsLeft <= 1 && !locked) {
      const k = S.tools.findIndex(t => t.id === 'dynamite' || t.id === 'sonar');
      if (k >= 0) return { a: 'tool', k, i: target() };
    }
    if (F.digsLeft <= 0) return { a: 'detonate' };
    let best = null;
    for (let i = 0; i < F.N; i++) {
      if (F.st[i] !== OPEN || !F.num[i]) continue;
      const info = E.chordInfo(S, i);
      if (info && info.ok && info.afford) { const v = info.cells.length * 1.6 / info.cost; if (!best || v > best.v) best = { a: 'chord', i, v }; }
    }
    for (const i of d.safe) {
      if (F.st[i] !== HID) continue;
      let u = 0; for (const j of nb[i]) if (F.st[j] === HID) u++;
      const v = 1 + u * 0.3;
      if (!best || v > best.v) best = { a: 'dig', i, v };
    }
    if (best) return best;
    const probe = S.tools.findIndex(t => t.id === 'probe');
    if (probe >= 0 && !locked) {
      for (let i = 0; i < F.N; i++) if (F.st[i] === HID && nb[i].some(j => F.st[j] === OPEN)) return { a: 'tool', k: probe, i };
    }
    return { a: 'detonate' };
  };
  // Apply a bot action straight to the state (no animation). Returns the events.
  E.botApply = function (S, act, now) {
    if (!act) return null;
    if (act.a === 'dig') return E.dig(S, act.i, now);
    if (act.a === 'chord') return E.chord(S, act.i);
    if (act.a === 'flags') { for (const i of act.cells) E.flag(S, i); return []; }
    if (act.a === 'tool') return E.useTool(S, act.k, act.i);
    if (act.a === 'detonate') return E.detonate(S, { now, fast: false });
    return null;
  };
})(window.ML = window.ML || {});
