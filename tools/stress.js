// Invariant checks: node tools/stress.js [runs]
// 1. the solver never proves a wrong cell, 2. fields are guess-free and quick to make,
// 3. random play never breaks the state, 4. saves round-trip exactly.
const fs = require('fs'), path = require('path'), vm = require('vm');
globalThis.window = globalThis;
for (const f of ['util', 'data', 'solver', 'engine']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), { filename: f + '.js' });
}
const ML = globalThis.ML, E = ML.engine, SV = ML.solver, ST = E.ST;
const RUNS = +process.argv[2] || 150;
let fails = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { fails++; if (fails < 25) console.log('FAIL:', msg); } };

for (const map of ML.MAPS) {
  const S = E.newRun({ seed: 'MAP', map: map.id });
  ok(S.map === map.id && S.bag.length === S.field.total, 'map and board size');
  ok(S.bag.filter(m => m.type !== 'plain').length === map.count, 'map special mines');
  E.dig(S, 27, 1);
  ok(S.field.mine.filter(m => m === map.id).length === (map.count || 10), 'map mines placed');
  const old = ML.clone(S);
  delete old.map;
  ok(E.upgradeSave(old).map === 'plain' && JSON.stringify(old.bag) === JSON.stringify(S.bag), 'keep legacy inventory');
}

// ---- 1. solver honesty on random partial views
(function () {
  const st = { rng: 12345 };
  let proven = 0;
  for (let t = 0; t < 400; t++) {
    const W = 6 + ML.randInt(st, 7), H = 6 + ML.randInt(st, 8), N = W * H;
    const M = Math.max(1, Math.floor(N * (0.1 + ML.rand(st) * 0.18)));
    const nb = SV.neighbours(W, H), isMine = new Uint8Array(N);
    const cells = ML.shuffle(st, [...Array(N).keys()]);
    for (let k = 0; k < M; k++) isMine[cells[k]] = 1;
    const num = new Array(N).fill(0);
    for (let i = 0; i < N; i++) if (!isMine[i]) num[i] = nb[i].reduce((a, j) => a + isMine[j], 0);
    const open = new Uint8Array(N), mine = new Uint8Array(N);
    for (let i = 0; i < N; i++) { if (!isMine[i] && ML.rand(st) < 0.45) open[i] = 1; else if (isMine[i] && ML.rand(st) < 0.2) mine[i] = 1; }
    const fog = new Array(N).fill(0);
    for (let i = 0; i < N; i++) if (open[i] && ML.rand(st) < 0.15) fog[i] = 1;
    const d = SV.deduce({ W, H, open, num, fog, mine, total: M });
    for (const i of d.safe) ok(!isMine[i], 'solver called a mine safe');
    for (const i of d.mines) ok(isMine[i], 'solver called a safe cell a mine');
    proven += d.safe.length + d.mines.length;
  }
  console.log('solver: 400 random views, ' + proven + ' cells proven, all checked against the truth');
})();

// ---- 2. generation speed and guess-free rate across sizes and bag sizes
function S0size(ante, bag, boss) {
  const S = E.newRun({ seed: 'SZ' }); S.ante = ante; S.blind = boss ? 2 : 0;
  const extra = boss === 'deep' || ante === 8 && boss ? Math.round(bag * 0.5) : 0;
  const s = E.fieldSize(S, bag + extra); return s.W + 'x' + s.H;
}
(function () {
  const rows = [];
  for (const ante of [1, 3, 5, 8]) for (const bag of [10, 16, 24, 34]) for (const boss of [null, 'fog', 'deep']) {
    let gf = 0, ms = 0, n = 0, fogged = 0, numbered = 0;
    for (let k = 0; k < 10; k++) {
      const S = E.newRun({ seed: 'GEN' + ante + bag + (boss || '') + k });
      while (S.bag.length < bag) S.bag.push({ uid: S.nextUid++, type: 'plain' });
      S.ante = ante; S.blind = boss ? 2 : 0;
      if (boss) S.bosses[ante - 1] = boss;
      E.startField(S);
      const F = S.field, i = ((F.H / 2) | 0) * F.W + ((F.W / 2) | 0);
      const t0 = process.hrtime.bigint();
      E.dig(S, i, 1);
      ms += Number(process.hrtime.bigint() - t0) / 1e6; n++;
      if (F.guessFree) gf++;
      for (let c = 0; c < F.N; c++) if (!F.mine[c] && F.num[c] > 0) { numbered++; fogged += F.fog[c]; }
      // the numbers must match the mines
      const nb = SV.neighbours(F.W, F.H);
      for (let c = 0; c < F.N; c++) if (!F.mine[c]) ok(F.num[c] === nb[c].filter(j => F.mine[j]).length, 'number mismatch');
      ok(F.mine.filter(Boolean).length === F.total, 'mine count mismatch');
      ok(F.st[i] === ST.OPEN && F.num[i] === 0 || F.total > F.N - 9, 'first dig is not an opening');
    }
    rows.push({ ante, bag, boss: boss || '-', size: S0size(ante, bag, boss), guessFree: gf + '/' + n, avgMs: (ms / n).toFixed(1), fog: boss === 'fog' ? Math.round(100 * fogged / Math.max(1, numbered)) + '%' : '' });
  }
  console.table(rows.filter(r => r.guessFree !== '10/10' || +r.avgMs > 60 || r.fog));
  const slow = rows.reduce((a, r) => Math.max(a, +r.avgMs), 0);
  const total = rows.reduce((a, r) => a + +r.guessFree.split('/')[0], 0), all = rows.length * 10;
  console.log('generation: ' + total + '/' + all + ' guess-free, slowest average ' + slow.toFixed(1) + ' ms');
  ok(total / all > 0.93, 'too many fields need a guess');
})();

// ---- 3 + 4. random play
(function () {
  const valid = new Set(['intro', 'field', 'won', 'over', 'shop', 'victory']);
  let fields = 0, booms = 0, shops = 0;
  for (let r = 0; r < RUNS; r++) {
    const S = E.newRun({ seed: 'RND' + r });
    const st = { rng: 777 + r };
    for (let step = 0; step < 4000; step++) {
      ok(valid.has(S.phase), 'bad phase ' + S.phase);
      if (S.phase === 'over') break;
      const F = S.field;
      if (S.phase === 'intro' || S.phase === 'field') {
        const x = ML.rand(st), i = ML.randInt(st, F.N);
        let ev = null;
        if (S.phase === 'intro' || x < 0.3) ev = E.dig(S, i, 1000 + step);
        else if (x < 0.55) E.flag(S, i);
        else if (x < 0.75) ev = E.chord(S, i);
        else if (x < 0.8 && S.tools.length) ev = E.useTool(S, 0, i);
        else if (x < 0.9) { const a = E.botAction(S); ev = E.botApply(S, a, 2000); }
        else if (F.gen && (F.digsLeft === 0 || x > 0.97)) {
          const pv = E.preview(S);
          ev = E.detonate(S, { now: 5000 });
          if (ev) {
            fields++;
            const fin = ev[ev.length - 1];
            ok(fin.t === 'final' && fin.score === Math.floor(fin.chips * fin.mult + 1e-9), 'score is not chips x mult');
            ok(fin.mult >= 1 && fin.chips >= 0, 'mult or chips out of range');
            ok(pv.chips === ev[0].chips, 'preview chips differ');
          }
        }
        if (ev && ev.some && ev.some(e => e.t === 'boom')) booms++;
        ok(F.digsLeft >= 0 && F.digsLeft <= F.digsMax, 'digs out of range');
        ok(S.fuses >= 0 && S.fuses <= S.maxFuses, 'fuses out of range');
        ok(F.st.every(s => s >= 0 && s <= 7), 'bad cell state');
        if (F.gen) for (let c = 0; c < F.N; c++) if (F.st[c] === ST.OPEN) { ok(!F.mine[c], 'an open cell is a mine'); if (F.mine[c]) break; }
      } else if (S.phase === 'won') {
        if (E.isFinalWin(S)) E.keepGoing(S);
        const before = S.money, c = E.collect(S);
        ok(c && S.money === before + c.total, 'cash-out total');
      } else if (S.phase === 'shop') {
        shops++;
        for (let k = 0; k < 6; k++) {
          const x = ML.rand(st);
          if (x < 0.35) E.buy(S, 'joker', ML.randInt(st, 2));
          else if (x < 0.75) E.buy(S, 'good', ML.randInt(st, 3));
          else if (x < 0.85) E.reroll(S);
          else if (x < 0.9 && S.jokers.length) E.sell(S, S.jokers[0].uid);
          ok(S.money >= 0, 'money went negative');
          ok(S.jokers.length <= ML.CONST.maxJokers && S.tools.length <= ML.CONST.maxTools, 'slots overfilled');
          ok(S.bag.length >= 5, 'bag too small');
        }
        const copy = JSON.parse(JSON.stringify(S));
        ok(JSON.stringify(E.upgradeSave(copy)) === JSON.stringify(S), 'save round-trip');
        E.nextField(S);
        if (S.ante > 12) break;
      }
    }
  }
  console.log('random play: ' + RUNS + ' runs, ' + fields + ' detonations, ' + booms + ' mines dug up, ' + shops + ' shops');
})();

// ---- old shops, fixed packs and single-transaction rewards
(function () {
  const S = E.newRun({ seed: 'SHOP' });
  E.openShop(S);
  const sh = S.shop;
  ok(sh.jokers.map(o => o.id).join() === 'bearer,gambler' && sh.goods.length === 3, 'opening stock');
  sh.goods[1].sold = true;
  sh.rerolls = 2;
  const packs = JSON.stringify(sh.packs), rng = S.rng;
  delete sh.packs; delete sh.voucher;
  const old = ML.clone(sh);
  E.ensureShop(S);
  ok(S.rng === rng && Object.keys(old).every(k => JSON.stringify(sh[k]) === JSON.stringify(old[k])), 'old stock changed');
  ok(JSON.stringify(sh.packs) === packs && sh.packs.every(p => new Set(p.choices).size === 3), 'pack choices changed');
  const reject = (...args) => {
    const before = JSON.stringify(S);
    ok(!E.buy(S, ...args).ok && JSON.stringify(S) === before, 'invalid purchase changed state: ' + args);
  };
  S.money = 3;
  reject('pack', 0, 0); reject('voucher', 0);
  ok(!E.reroll(S) && S.money === 3, 'unaffordable reroll');
  S.money = 40;
  reject('pack', 0); reject('pack', 1, 3); reject('unknown', 0);
  ok(E.buy(S, 'voucher', 0).ok && S.money === 30 && E.rules(S).digs === ML.CONST.digs + 1, 'Overtime');
  ok(E.reroll(S) && S.money === 25 && sh.rerolls === 3 && JSON.stringify(sh.packs) === packs, 'pack rerolled');
  reject('voucher', 0);
  const [mine, tool] = sh.packs;
  ok(E.buy(S, 'pack', 0, 2).ok && S.money === 21 && S.bag.at(-1).type === mine.choices[2], 'mine pack');
  reject('pack', 0, 1);
  for (const id of ['probe', 'spade']) S.tools.push({ uid: S.nextUid++, id });
  reject('pack', 1, 0);
  const uid = S.tools[0].uid;
  ok(E.moveTool(S, uid, 1) && S.tools[1].uid === uid && E.sellTool(S, uid) === 1 && !E.sellTool(S, uid), 'tool slots');
  ok(E.buy(S, 'pack', 1, 0).ok && S.money === 17 && S.tools[1].id === tool.choices[0] && S.levels[tool.survey] === 2, 'tool pack');
  const saved = ML.clone(S);
  E.openShop(saved);
  ok(JSON.stringify(saved) === JSON.stringify(S), 'reopening shop changed stock');
  E.nextField(saved);
  ok(saved.field.digsMax === ML.CONST.digs + 1 && E.rules(saved, 'short').digs === ML.CONST.digs - 1, 'bonus digs after resume');
  E.openShop(saved);
  const levels = saved.levels.slice();
  ok(E.buy(saved, 'voucher', 0).ok && [1, 2].every(n => saved.levels[n] === levels[n] + 1), 'Field School');
})();

// ---- packs are paid for on opening and lock the shop until a card is taken
(function () {
  const S = E.newRun({ seed: 'PACKS' });
  E.openShop(S);
  const sh = S.shop, [mine, tool] = sh.packs;
  S.money = 3;
  ok(!E.openPack(S, 0).ok && S.money === 3 && !mine.opened, 'unaffordable pack opened');
  S.money = 30;
  ok(!E.pickPack(S, 0, 0).ok && S.money === 30, 'picked from an unopened pack');
  ok(E.openPack(S, 0).ok && S.money === 30 - mine.cost && mine.opened && !mine.sold, 'pack opening charges');
  const paid = S.money, bag = S.bag.length;
  ok(E.pendingPack(S) === 0 && !E.openPack(S, 0).ok && !E.openPack(S, 1).ok && S.money === paid, 'pack opened twice');
  ok(E.shopIssue(S, 'joker', 0) === 'pending' && !E.buy(S, 'joker', 0).ok && !E.buy(S, 'voucher', 0).ok, 'shop open during a pack');
  ok(!E.reroll(S) && !E.nextField(S) && S.phase === 'shop' && S.money === paid, 'left a pack without picking');
  const copy = E.upgradeSave(JSON.parse(JSON.stringify(S)));
  ok(E.pendingPack(copy) === 0 && copy.money === paid, 'pending pack lost on reload');
  ok(!E.pickPack(S, 0, 3).ok && !E.pickPack(S, 0).ok && S.bag.length === bag, 'bad pick accepted');
  const r = E.pickPack(S, 0, 1);
  ok(r.ok && r.pick === mine.choices[1] && S.bag.at(-1).type === mine.choices[1] && S.money === paid && mine.sold, 'pick awarded');
  ok(E.pendingPack(S) === -1 && !E.pickPack(S, 0, 2).ok && S.bag.length === bag + 1, 'picked twice');
  for (const id of ['probe', 'spade']) S.tools.push({ uid: S.nextUid++, id });
  ok(E.shopIssue(S, 'pack', 1) === 'tools' && !E.openPack(S, 1).ok, 'tool pack opened with full slots');
  S.tools.pop();
  const level = S.levels[tool.survey];
  ok(E.openPack(S, 1).ok && E.buy(S, 'pack', 1, 2).ok && S.tools.at(-1).id === tool.choices[2] && S.levels[tool.survey] === level + 1, 'buy picks an opened pack');
  ok(E.reroll(S) && E.nextField(S), 'shop unlocked after the pick');
})();

// ---- determinism: same seed and same moves give the same run
(function () {
  const play = (seed) => {
    const S = E.newRun({ seed });
    for (let k = 0; k < 400 && S.phase !== 'over'; k++) {
      if (S.phase === 'won') { E.collect(S); continue; }
      if (S.phase === 'shop') { E.buy(S, 'good', 0); E.nextField(S); continue; }
      E.botApply(S, E.botAction(S), 1);
    }
    return JSON.stringify(S);
  };
  ok(play('SAME') === play('SAME'), 'same seed gave different runs');
})();

console.log((fails ? fails + ' FAILED of ' : 'all ') + checks + ' checks' + (fails ? '' : ' passed'));
process.exit(fails ? 1 : 0);
