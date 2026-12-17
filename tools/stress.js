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
  let fields = 0, booms = 0, shops = 0, packs = 0;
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
          if (x < 0.3) E.buy(S, 'joker', ML.randInt(st, 2));
          else if (x < 0.6) E.buy(S, 'good', ML.randInt(st, 3));
          else if (x < 0.75) {
            const p = ML.randInt(st, 2);
            if (E.openPack(S, p).ok) {
              packs++;
              for (let t = 0; t < 60 && E.pendingPack(S) >= 0; t++) E.pickPack(S, p, ML.randInt(st, S.shop.packs[p].choices.length));
              ok(E.pendingPack(S) === -1 && S.shop.packs[p].sold, 'an opened pack never finished');
            }
          }
          else if (x < 0.85) E.reroll(S);
          else if (x < 0.9 && S.jokers.length) E.sell(S, S.jokers[0].uid);
          ok(S.money >= 0, 'money went negative');
          ok(S.jokers.length <= ML.CONST.maxJokers && S.tools.length <= ML.CONST.maxTools, 'slots overfilled');
          ok(S.bag.length >= 5, 'bag too small');
          ok(S.fuses >= 1 && S.fuses <= S.maxFuses, 'shop fuses out of range');
        }
        const copy = JSON.parse(JSON.stringify(S));
        ok(JSON.stringify(E.upgradeSave(copy)) === JSON.stringify(S), 'save round-trip');
        E.nextField(S);
        if (S.ante > 12) break;
      }
    }
  }
  console.log('random play: ' + RUNS + ' runs, ' + fields + ' detonations, ' + booms + ' mines dug up, ' + shops + ' shops, ' + packs + ' packs opened');
})();

// ---- the shop: a fresh row every run, mixed cards, random packs in three sizes
(function () {
  const firstRows = new Set(), types = { joker: 0, tool: 0, survey: 0 }, packs = {}, sizes = {};
  for (let r = 0; r < 300; r++) {
    const S = E.newRun({ seed: 'ROW' + r });
    E.openShop(S);
    const sh = S.shop;
    ok(sh.jokers.length === 2 && new Set(sh.jokers.map(o => o.id)).size === 2, 'row has two different cards');
    firstRows.add(sh.jokers.map(o => o.id).join());
    for (const o of sh.jokers) {
      types[o.type || 'joker']++;
      ok(o.type ? ML.GOODS[o.id].kind === o.type && o.cost === ML.GOODS[o.id].cost : !!ML.JOKERS[o.id] && o.cost === ML.JOKERS[o.id].cost, 'row card ' + o.id);
    }
    ok(sh.packs.length === 2 && sh.packs[0].id === 'joker' && sh.packs[0].size === 'normal', 'first shop has a Crew Pack');
    ok(sh.packs[0].id !== sh.packs[1].id, 'two different packs');
    S.ante = 2 + (r % 6); S.blind = r % 3; S.shop = null; S.phase = 'won';
    E.openShop(S);
    for (const p of S.shop.packs) {
      packs[p.id] = (packs[p.id] || 0) + 1; sizes[p.size] = (sizes[p.size] || 0) + 1;
      ok(p.cost === ML.PACKS[p.id].cost + ML.PACK_SIZES[p.size].extra && !p.choices, 'pack price and sealed cards');
    }
  }
  ok(firstRows.size > 150, 'the first shop row repeats across seeds: ' + firstRows.size);
  ok(types.joker > types.tool * 2.5 && types.tool > 40 && types.survey > 40, 'row mix ' + JSON.stringify(types));
  ok(Object.keys(packs).length === 5 && Object.keys(sizes).length === 3, 'every pack and size turns up');
  ok(sizes.normal > sizes.jumbo && sizes.jumbo > sizes.mega, 'bigger packs are rarer ' + JSON.stringify(sizes));
  console.log('shop: first rows ' + firstRows.size + '/300 different, row ' + JSON.stringify(types) + ', packs ' + JSON.stringify(packs) + ', sizes ' + JSON.stringify(sizes));
})();

// ---- old shops keep their stock, and single-transaction rewards
(function () {
  const S = E.newRun({ seed: 'SHOP' });
  E.openShop(S);
  const sh = S.shop;
  ok(sh.jokers.length === 2 && sh.goods.length === 3, 'opening stock');
  sh.goods[1].sold = true;
  sh.rerolls = 2;
  const packs = JSON.stringify(sh.packs), rng = S.rng;
  delete sh.packs; delete sh.voucher;
  const old = ML.clone(sh);
  E.ensureShop(S);
  ok(S.rng === rng && Object.keys(old).every(k => JSON.stringify(sh[k]) === JSON.stringify(old[k])), 'old stock changed');
  ok(JSON.stringify(sh.packs) === packs, 'packs changed');
  const reject = (...args) => {
    const before = JSON.stringify(S);
    ok(!E.buy(S, ...args).ok && JSON.stringify(S) === before, 'invalid purchase changed state: ' + args);
  };
  S.money = 3;
  reject('pack', 0, 0); reject('voucher', 0);
  ok(!E.reroll(S) && S.money === 3, 'unaffordable reroll');
  S.money = 40;
  reject('pack', 0); reject('pack', 1, 7); reject('unknown', 0);
  ok(E.buy(S, 'voucher', 0).ok && S.money === 30 && E.rules(S).digs === ML.CONST.digs + 1, 'Overtime');
  ok(E.reroll(S) && S.money === 25 && sh.rerolls === 3 && JSON.stringify(sh.packs) === packs, 'packs survive a reroll');
  reject('voucher', 0);
  // A shop saved by the old version: fixed Mine and Tool packs with their cards already dealt.
  sh.packs = [{ id: 'mine', cost: 4, sold: false, choices: ['gold', 'glass', 'twin'] }, { id: 'tool', cost: 5, sold: false, choices: ['probe', 'sonar', 'spade'], survey: 3 }];
  const money = S.money, bag = S.bag.length;
  ok(E.buy(S, 'pack', 0, 2).ok && S.money === money - 4 && S.bag.length === bag + 1 && S.bag.at(-1).type === 'twin', 'legacy mine pack');
  S.tools = [];
  ok(E.buy(S, 'pack', 1, 1).ok && S.tools[0].id === 'sonar' && S.levels[3] === 2, 'legacy tool pack keeps its survey');
  S.tools.push({ uid: S.nextUid++, id: 'probe' });
  const uid = S.tools[0].uid;
  ok(E.moveTool(S, uid, 1) && S.tools[1].uid === uid && E.sellTool(S, uid) === 1 && !E.sellTool(S, uid), 'tool slots');
  const saved = ML.clone(S);
  E.openShop(saved);
  ok(JSON.stringify(saved) === JSON.stringify(S), 'reopening shop changed stock');
  E.nextField(saved);
  ok(saved.field.digsMax === ML.CONST.digs + 1 && E.rules(saved, 'short').digs === ML.CONST.digs - 1, 'bonus digs after resume');
  E.openShop(saved);
  const levels = saved.levels.slice();
  ok(E.buy(saved, 'voucher', 0).ok && [1, 2].every(n => saved.levels[n] === levels[n] + 1), 'Field School');
})();

// ---- packs are paid for on opening and lock the shop until every pick is made
function shopWith(seed, packs, setup) {
  const S = E.newRun({ seed });
  E.openShop(S);
  S.shop.packs = packs.map(([id, size]) => ({ id, size, cost: E.packCost(id, size), sold: false }));
  if (setup) setup(S);
  return S;
}
(function () {
  const S = shopWith('PACKS', [['mine', 'normal'], ['tool', 'normal']]);
  const sh = S.shop, [mine] = sh.packs;
  S.money = 3;
  ok(!E.openPack(S, 0).ok && S.money === 3 && !mine.opened && !mine.choices, 'unaffordable pack opened');
  S.money = 30;
  ok(!E.pickPack(S, 0, 0).ok && S.money === 30, 'picked from an unopened pack');
  ok(E.openPack(S, 0).ok && S.money === 30 - mine.cost && mine.opened && !mine.sold && mine.choices.length === 3 && new Set(mine.choices).size === 3, 'pack opening charges and deals 3');
  const paid = S.money, bag = S.bag.length;
  ok(E.pendingPack(S) === 0 && !E.openPack(S, 0).ok && !E.openPack(S, 1).ok && S.money === paid, 'pack opened twice');
  ok(E.shopIssue(S, 'joker', 0) === 'pending' && !E.buy(S, 'joker', 0).ok && !E.buy(S, 'voucher', 0).ok, 'shop open during a pack');
  ok(!E.reroll(S) && !E.nextField(S) && S.phase === 'shop' && S.money === paid, 'left a pack without picking');
  const copy = E.upgradeSave(JSON.parse(JSON.stringify(S)));
  ok(E.pendingPack(copy) === 0 && copy.money === paid && JSON.stringify(copy.shop.packs) === JSON.stringify(sh.packs), 'pending pack lost on reload');
  ok(!E.pickPack(S, 0, 3).ok && !E.pickPack(S, 0).ok && S.bag.length === bag, 'bad pick accepted');
  const r = E.pickPack(S, 0, 1);
  ok(r.ok && r.done && r.pick === mine.choices[1] && S.bag.at(-1).type === mine.choices[1] && S.money === paid && mine.sold, 'pick awarded');
  ok(E.pendingPack(S) === -1 && !E.pickPack(S, 0, 2).ok && S.bag.length === bag + 1, 'picked twice');
  for (const id of ['probe', 'spade']) S.tools.push({ uid: S.nextUid++, id });
  ok(E.shopIssue(S, 'pack', 1) === 'tools' && !E.openPack(S, 1).ok, 'tool pack opened with full slots');
  S.tools.pop();
  ok(E.openPack(S, 1).ok && E.buy(S, 'pack', 1, 2).ok && S.tools.at(-1).id === sh.packs[1].choices[2], 'buy picks an opened pack');
  ok(E.reroll(S) && E.nextField(S), 'shop unlocked after the pick');
})();

// ---- every pack type and size deals the right cards
(function () {
  for (const id of Object.keys(ML.PACKS)) for (const size of Object.keys(ML.PACK_SIZES)) {
    const S = shopWith('KIND' + id + size, [[id, size], ['mine', 'normal']], S => { S.money = 50; });
    S.jokers = [{ uid: S.nextUid++, id: 'sapper', cost: 5, data: {} }];
    const o = S.shop.packs[0], Z = ML.PACK_SIZES[size];
    ok(E.openPack(S, 0).ok && S.money === 50 - o.cost, `open ${size} ${id}`);
    ok(o.choices.length === Z.show && new Set(o.choices).size === Z.show, `${size} ${id} shows ${Z.show}: ${o.choices}`);
    const valid = id === 'mine' ? ML.SPECIAL_MINES : id === 'joker' ? ML.JOKER_IDS.filter(j => j !== 'sapper') : id === 'dynamite' ? Object.keys(ML.CHARGES)
      : ML.goodWeights(id).map(([g]) => g);
    ok(o.choices.every(c => valid.includes(c)), `${id} cards belong in the pack`);
    let picks = 0;
    for (let i = 0; i < o.choices.length && !o.sold; i++) {
      const res = E.pickPack(S, 0, i);
      if (res.ok) picks++;
      ok(!E.pickPack(S, 0, i).ok, 'took the same card twice');
    }
    ok(o.sold && picks === Z.pick && o.taken.length === Z.pick, `${size} ${id} takes ${Z.pick}`);
    ok(S.jokers.length <= ML.CONST.maxJokers && S.tools.length <= ML.CONST.maxTools && S.fuses >= 1, 'slots and fuses stay in range');
  }
  // A Mega Crew Pack with one free slot closes after the first pick.
  const S = shopWith('MEGAFULL', [['joker', 'mega'], ['mine', 'normal']], S => { S.money = 50; });
  for (const id of ['chain', 'sapper', 'shovel', 'purse']) S.jokers.push({ uid: S.nextUid++, id, cost: 5, data: {} });
  ok(E.openPack(S, 0).ok && E.pickPack(S, 0, 0).done && S.shop.packs[0].sold && S.jokers.length === 5 && E.pendingPack(S) === -1, 'mega crew pack closes when crew is full');
  ok(E.shopIssue(S, 'pack', 0) === 'gone', 'closed pack is gone');
  const T = shopWith('MEGATOOL', [['tool', 'mega'], ['mine', 'normal']], S => { S.money = 50; S.tools.push({ uid: S.nextUid++, id: 'probe' }); });
  ok(E.openPack(T, 0).ok && E.pickPack(T, 0, 3).done && T.tools.length === 2, 'mega tool pack closes when tools are full');
})();

// ---- Dynamite Pack charges
(function () {
  const run = (id, setup) => {
    const S = E.newRun({ seed: 'CHARGE' + id });
    E.openShop(S); S.money = 30;
    if (setup) setup(S);
    S.shop.packs = [{ id: 'dynamite', size: 'normal', cost: 6, sold: false, choices: [id], taken: [] }];
    const before = ML.clone(S);
    const issue = E.shopIssue(S, 'pack', 0), ok2 = !issue && E.openPack(S, 0).ok;
    return { S, before, res: ok2 ? E.pickPack(S, 0, 0) : { ok: false, why: issue } };
  };
  let t = run('grand');
  ok(t.res.ok && t.S.levels.every((v, n) => v === t.before.levels[n] + 1), 'Grand Survey');
  t = run('foolsgold', S => { S.bag[0].type = 'glass'; });
  ok(t.res.ok && t.S.money === 0 && t.S.bag.filter(m => m.type === 'gold').length === 9 && t.S.bag[0].type === 'glass', "Fool's Gold");
  t = run('foolsgold', S => { S.bag.forEach(m => { m.type = 'steel'; }); });
  ok(!t.res.ok && t.res.why === 'charge' && JSON.stringify(t.S.bag) === JSON.stringify(t.before.bag), "Fool's Gold needs a plain mine");
  t = run('ticket');
  ok(t.res.ok && t.S.jokers.length === 1 && ML.JOKERS[t.S.jokers[0].id].rarity === 3 && t.S.fuses === 2, 'Golden Ticket');
  t = run('ticket', S => { S.fuses = 1; });
  ok(!t.res.ok && t.S.fuses === 1 && t.S.jokers.length === 0, 'Golden Ticket needs a spare fuse');
  t = run('copycat', S => { for (const id of ['chain', 'tally', 'nitro']) S.jokers.push({ uid: S.nextUid++, id, cost: 5, data: ML.clone(ML.JOKERS[id].data || {}) }); });
  ok(t.res.ok && t.S.jokers.length === 2 && t.S.jokers[0].id === t.S.jokers[1].id && t.S.jokers[0].uid !== t.S.jokers[1].uid && t.res.fired.length === 2, 'Copycat');
  t = run('copycat');
  ok(!t.res.ok, 'Copycat needs crew');
  t = run('cavein');
  ok(t.res.ok && t.S.bag.length === t.before.bag.length + 1 && t.res.added.every(m => ML.SPECIAL_MINES.includes(m)) && t.res.removed.length === 2, 'Cave-in');
  t = run('danger');
  ok(t.res.ok && t.S.fuses === 2 && t.S.money === t.before.money - 6 + 20, 'Danger Pay');
  t = run('danger', S => { S.fuses = 1; });
  ok(!t.res.ok && t.S.fuses === 1, 'Danger Pay needs a spare fuse');
  // A pack only deals charges that work for you right now.
  const S = shopWith('DEALT', [['dynamite', 'jumbo'], ['mine', 'normal']], S => { S.money = 50; S.fuses = 1; S.bag.forEach(m => { m.type = 'steel'; }); });
  ok(E.openPack(S, 0).ok && S.shop.packs[0].choices.every(c => ['grand', 'cavein'].includes(c)), 'charges are dealt only when they work');
})();

// ---- the new tools
(function () {
  const S = E.newRun({ seed: 'TOOLS' });
  S.tools = [{ uid: S.nextUid++, id: 'detector' }, { uid: S.nextUid++, id: 'canary' }];
  ok(E.useTool(S, 0).err === 'first' && S.tools.length === 2, 'detector waits for the first dig');
  const F = S.field;
  E.dig(S, ((F.H / 2) | 0) * F.W + ((F.W / 2) | 0), 1);
  const ev = E.useTool(S, 0);
  ok(ev && ev[0].id === 'detector' && ev[0].sure.length === 2 && ev[0].sure.every(i => F.mine[i] && F.st[i] === ST.SURE) && S.tools.length === 1, 'detector flags 2 mines');
  ok(E.useTool(S, 0)[0].id === 'canary' && F.canary === 1 && S.tools.length === 0, 'canary is ready');
  const i = F.st.findIndex((s, j) => s === ST.HID && F.mine[j]);
  const fuses = S.fuses, boom = E.dig(S, i, 2).find(e => e.t === 'boom');
  ok(boom && !boom.fuse && boom.saved === 'canary' && S.fuses === fuses && F.canary === 0, 'canary saves a fuse once');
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
