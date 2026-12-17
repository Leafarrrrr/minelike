// Headless balance sim: node tools/sim.js [runs] [-v]
// Loads the same engine the browser uses. The bot plays every field with the solver and shops greedily.
const fs = require('fs'), path = require('path'), vm = require('vm');
globalThis.window = globalThis;
for (const f of ['util', 'data', 'solver', 'engine']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), { filename: f + '.js' });
}
const ML = globalThis.ML, E = ML.engine, C = ML.CONST;
const RUNS = +process.argv[2] || 200, VERBOSE = process.argv.includes('-v');
const NOSHOP = process.argv.includes('--noshop');

const JOKER_PREF = ['chain', 'sapper', 'shovel', 'squad', 'nitro', 'daredevil', 'collector', 'bearer', 'highroller', 'tally', 'lastgasp',
  'cartographer', 'echo', 'blank', 'prospector', 'steady', 'hoarder', 'corner', 'ones', 'twos', 'gambler', 'insurance', 'glassblower', 'purse', 'minimalist', 'speed'];
const GOOD_PREF = ['fuse', 'glaze', 'split', 'extra', 'gild', 'survey0', 'spade', 'dynamite', 'canary', 'survey1', 'survey2', 'charm', 'detector', 'sonar', 'survey3', 'temper', 'probe', 'survey4', 'survey5', 'survey6'];

function shop(S) {
  if (NOSHOP) return;
  for (let pass = 0; pass < 3; pass++) {
    const offers = [];
    S.shop.jokers.forEach((o, k) => { if (!o.sold) offers.push({ kind: 'joker', k, rank: o.type ? GOOD_PREF.indexOf(o.id) : JOKER_PREF.indexOf(o.id) - 4, cost: o.cost, id: o.id }); });
    S.shop.goods.forEach((o, k) => { if (!o.sold) offers.push({ kind: 'good', k, rank: GOOD_PREF.indexOf(o.id), cost: o.cost, id: o.id }); });
    offers.sort((a, b) => a.rank - b.rank);
    let bought = false;
    for (const o of offers) {
      if (o.id === 'fuse' && S.fuses >= S.maxFuses) continue;
      if (o.id === 'extra' && S.bag.length >= 30) continue;
      if (S.money >= o.cost && E.buy(S, o.kind, o.k).ok) { bought = true; break; }
    }
    if (!bought) break;
  }
}

function playRun(seed) {
  const S = E.newRun({ seed });
  const log = [];
  let t = 1000;
  for (let step = 0; step < 20000; step++) {
    if (S.phase === 'over') break;
    if (S.phase === 'won') {
      const r = S.result;
      log.push({ ante: S.ante, blind: S.blind, ratio: r.score / r.target, mines: S.bag.length });
      if (E.isFinalWin(S)) { S.won = true; break; }
      E.collect(S); shop(S); E.nextField(S);
      continue;
    }
    t += 500;
    E.botApply(S, E.botAction(S), t);
  }
  if (S.phase === 'over' && S.result && S.result.lost === 'score') log.push({ ante: S.ante, blind: S.blind, ratio: S.result.score / S.result.target, lost: true });
  return { S, log };
}

const res = [];
const t0 = Date.now();
for (let r = 0; r < RUNS; r++) res.push(playRun('SIM' + r));
const wins = res.filter(x => x.S.won).length;
const reach = {};
for (const x of res) { const k = x.S.won ? 'won' : 'ante ' + x.S.ante + ' ' + ML.BLINDS[x.S.blind].id + (x.S.result && x.S.result.lost === 'fuses' ? ' (fuses)' : ''); reach[k] = (reach[k] || 0) + 1; }
console.log(`${RUNS} runs in ${((Date.now() - t0) / 1000).toFixed(1)} s. Wins: ${wins} (${(100 * wins / RUNS).toFixed(0)}%)`);
const byAnte = {};
for (const x of res) for (const l of x.log) { const k = l.ante + '-' + ML.BLINDS[l.blind].id; (byAnte[k] = byAnte[k] || []).push(l.ratio); }
const rows = Object.keys(byAnte).sort((a, b) => parseInt(a) - parseInt(b) || ['small', 'big', 'boss'].indexOf(a.split('-')[1]) - ['small', 'big', 'boss'].indexOf(b.split('-')[1])).map(k => {
  const v = byAnte[k].sort((a, b) => a - b), q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  return { field: k, played: v.length, cleared: v.filter(x => x >= 1).length, p10: q(0.1).toFixed(2), median: q(0.5).toFixed(2), p90: q(0.9).toFixed(2) };
});
console.table(rows);
console.log('Where runs ended:', Object.entries(reach).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ': ' + n).join(' | '));
if (VERBOSE) for (const x of res.slice(0, 5)) console.log(x.S.seed, x.S.jokers.map(j => j.id).join(','), 'bag', x.S.bag.length, JSON.stringify(E.bagCounts(x.S)), 'levels', x.S.levels.join(''));
