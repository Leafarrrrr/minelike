/* Minelike - minesweeper logic solver. Makes guess-free fields and drives the test bot. No DOM.
   deduce(view) returns the hidden cells that are certainly safe or certainly mines, using:
   1. single-number rules, 2. one number's cells inside another's, 3. a full search of the border
   (split into independent groups) combined with the total mine count. */
(function (ML) {
  'use strict';
  const NB = {};
  function neighbours(W, H) {
    const key = W + ',' + H;
    if (NB[key]) return NB[key];
    const N = W * H, out = new Array(N);
    for (let i = 0; i < N; i++) {
      const r = (i / W) | 0, c = i % W, l = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < H && cc >= 0 && cc < W) l.push(rr * W + cc);
      }
      out[i] = l;
    }
    return (NB[key] = out);
  }

  const CAP = 30000; // search steps per border group before giving up on it

  // view: { W, H, open[], num[], fog[] | null, mine[] (known mines), total }
  function deduce(v) {
    const N = v.W * v.H, nb = neighbours(v.W, v.H);
    const st = new Int8Array(N); // 0 unknown, 1 safe (open or proven), 2 mine (known or proven)
    for (let i = 0; i < N; i++) st[i] = v.open[i] ? 1 : v.mine[i] ? 2 : 0;
    const safeOut = [], mineOut = [];
    const mark = (i, s) => { if (st[i] !== 0) return false; st[i] = s; (s === 1 ? safeOut : mineOut).push(i); return true; };

    let cons, cellCons;
    function build() {
      cons = []; cellCons = new Array(N);
      for (let i = 0; i < N; i++) {
        if (!v.open[i] || (v.fog && v.fog[i])) continue;
        let r = v.num[i]; const cells = [];
        for (const j of nb[i]) { if (st[j] === 2) r--; else if (st[j] === 0) cells.push(j); }
        if (!cells.length || r < 0 || r > cells.length) continue; // nothing left, or the view is inconsistent
        const k = cons.length;
        cons.push({ cells, r });
        for (const j of cells) (cellCons[j] || (cellCons[j] = [])).push(k);
      }
    }
    function simple() {
      let any = false;
      for (const c of cons) {
        if (c.r === 0) { for (const j of c.cells) any = mark(j, 1) || any; }
        else if (c.r === c.cells.length) { for (const j of c.cells) any = mark(j, 2) || any; }
      }
      if (any) return true;
      // subset rule
      const inA = new Uint8Array(N);
      for (let a = 0; a < cons.length; a++) {
        const A = cons[a];
        for (const j of A.cells) inA[j] = 1;
        const seen = new Set();
        for (const j of A.cells) {
          for (const b of cellCons[j]) {
            if (b === a || seen.has(b)) continue; seen.add(b);
            const B = cons[b];
            if (B.cells.length <= A.cells.length) continue;
            let sub = 0; for (const x of B.cells) if (inA[x]) sub++;
            if (sub !== A.cells.length) continue;
            const diff = B.cells.filter(x => !inA[x]), rd = B.r - A.r;
            if (rd === 0) for (const x of diff) any = mark(x, 1) || any;
            else if (rd === diff.length) for (const x of diff) any = mark(x, 2) || any;
          }
        }
        for (const j of A.cells) inA[j] = 0;
        if (any) return true;
      }
      return false;
    }
    function search() {
      // border cells grouped by shared numbers
      const parent = cons.map((_, k) => k);
      const find = (x) => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
      for (let i = 0; i < N; i++) {
        const l = cellCons[i]; if (!l || st[i] !== 0) continue;
        for (let k = 1; k < l.length; k++) { const a = find(l[0]), b = find(l[k]); if (a !== b) parent[a] = b; }
      }
      const groups = new Map();
      for (let k = 0; k < cons.length; k++) { const g = find(k); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k); }
      let known = 0, unknown = 0;
      for (let i = 0; i < N; i++) { if (st[i] === 2) known++; else if (st[i] === 0) unknown++; }
      const R = v.total - known;
      if (R < 0) return false;
      const comps = [];
      let border = 0;
      for (const ks of groups.values()) {
        // order the cells so neighbouring numbers close early (better pruning)
        const order = [], seenC = new Set(), seenK = new Set(), q = [ks[0]];
        seenK.add(ks[0]);
        while (q.length) {
          const k = q.shift();
          for (const c of cons[k].cells) {
            if (seenC.has(c)) continue; seenC.add(c); order.push(c);
            for (const k2 of cellCons[c]) if (!seenK.has(k2)) { seenK.add(k2); q.push(k2); }
          }
        }
        border += order.length;
        comps.push(enumerate(order, ks));
      }
      const interior = unknown - border;
      // which mine counts each group can have, given the others and the cells nobody touches
      const possible = comps.map(c => {
        const ks = [];
        if (c.aborted) for (let k = 0; k <= c.V; k++) ks.push(k);
        else for (let k = 0; k <= c.V; k++) if (c.count[k] > 0) ks.push(k);
        return ks;
      });
      const sumsOf = (skip) => {
        let s = new Uint8Array(R + 1); s[0] = 1;
        possible.forEach((ks, ci) => {
          if (ci === skip) return;
          const t = new Uint8Array(R + 1);
          for (let a = 0; a <= R; a++) if (s[a]) for (const k of ks) if (a + k <= R) t[a + k] = 1;
          s = t;
        });
        return s;
      };
      let any = false;
      comps.forEach((c, ci) => {
        if (c.aborted) return;
        const others = sumsOf(ci);
        const feas = possible[ci].filter(k => { for (let s = 0; s <= R; s++) if (others[s]) { const rest = R - k - s; if (rest >= 0 && rest <= interior) return true; } return false; });
        if (!feas.length) return;
        for (let q = 0; q < c.V; q++) {
          let canMine = false, canSafe = false;
          for (const k of feas) { const m = c.mc[k] ? c.mc[k][q] : 0; if (m > 0) canMine = true; if (m < c.count[k]) canSafe = true; }
          if (!canMine) any = mark(c.vars[q], 1) || any;
          else if (!canSafe) any = mark(c.vars[q], 2) || any;
        }
      });
      if (interior > 0 && !comps.some(c => c.aborted)) {
        const all = sumsOf(-1);
        let lo = Infinity, hi = -Infinity;
        for (let s = 0; s <= R; s++) if (all[s]) { const rest = R - s; if (rest >= 0 && rest <= interior) { lo = Math.min(lo, rest); hi = Math.max(hi, rest); } }
        if (hi === 0 || lo === interior) {
          for (let i = 0; i < N; i++) if (st[i] === 0 && !cellCons[i]) any = mark(i, hi === 0 ? 1 : 2) || any;
        }
      }
      return any;
    }
    function enumerate(vars, ks) {
      const V = vars.length, idx = new Map();
      vars.forEach((c, k) => idx.set(c, k));
      const cs = ks.map(k => ({ vs: cons[k].cells.map(c => idx.get(c)), r: cons[k].r }));
      const varCons = vars.map(() => []);
      cs.forEach((c, ci) => c.vs.forEach(x => varCons[x].push(ci)));
      const sum = new Int32Array(cs.length), unk = Int32Array.from(cs.map(c => c.vs.length));
      const val = new Int8Array(V), count = new Float64Array(V + 1), mc = [];
      let steps = 0, aborted = false, mines = 0;
      (function rec(x) {
        if (++steps > CAP) { aborted = true; return; }
        if (x === V) {
          count[mines]++;
          const arr = mc[mines] || (mc[mines] = new Float64Array(V));
          for (let q = 0; q < V; q++) if (val[q]) arr[q]++;
          return;
        }
        for (let b = 0; b <= 1; b++) {
          let ok = true;
          for (const ci of varCons[x]) { const s = sum[ci] + b, u = unk[ci] - 1, r = cs[ci].r; if (s > r || s + u < r) { ok = false; break; } }
          if (!ok) continue;
          for (const ci of varCons[x]) { sum[ci] += b; unk[ci]--; }
          val[x] = b; mines += b;
          rec(x + 1);
          mines -= b; val[x] = 0;
          for (const ci of varCons[x]) { sum[ci] -= b; unk[ci]++; }
          if (aborted) return;
        }
      })(0);
      return { vars, V, count, mc, aborted };
    }

    for (let guard = 0; guard < 400; guard++) {
      build();
      if (!cons.length) {
        // no numbers touch any hidden cell: only the total can help
        let known = 0, unknown = 0;
        for (let i = 0; i < N; i++) { if (st[i] === 2) known++; else if (st[i] === 0) unknown++; }
        const R = v.total - known;
        if (unknown && (R === 0 || R === unknown)) { for (let i = 0; i < N; i++) if (st[i] === 0) mark(i, R === 0 ? 1 : 2); continue; }
        break;
      }
      if (simple()) continue;
      if (search()) continue;
      break;
    }
    return { safe: safeOut, mines: mineOut };
  }

  // Open a cell, flooding through blanks. Returns the cells opened in order (breadth first).
  function flood(W, H, num, isMine, open, start, blocked) {
    const nb = neighbours(W, H), out = [];
    if (open[start] || isMine[start]) return out;
    const q = [start]; open[start] = 1;
    while (q.length) {
      const i = q.shift(); out.push(i);
      if (num[i] !== 0) continue;
      for (const j of nb[i]) if (!open[j] && !isMine[j] && !(blocked && blocked[j])) { open[j] = 1; q.push(j); }
    }
    return out;
  }

  // Can this field be solved from `first` by logic alone? Returns { solved, opened }.
  function solvable(W, H, isMine, num, fog, first, total) {
    const N = W * H, open = new Uint8Array(N), mine = new Uint8Array(N);
    flood(W, H, num, isMine, open, first);
    const safeTotal = N - total;
    for (let it = 0; it < 500; it++) {
      let opened = 0; for (let i = 0; i < N; i++) opened += open[i];
      if (opened >= safeTotal) return { solved: true, opened };
      const d = deduce({ W, H, open, num, fog, mine, total });
      if (!d.safe.length && !d.mines.length) return { solved: false, opened };
      for (const i of d.mines) mine[i] = 1;
      for (const i of d.safe) if (!open[i]) {
        if (isMine[i]) return { solved: false, opened: -1 }; // can't happen with a correct solver
        flood(W, H, num, isMine, open, i);
      }
    }
    return { solved: false, opened: 0 };
  }

  ML.solver = { neighbours, deduce, flood, solvable };
})(window.ML = window.ML || {});
