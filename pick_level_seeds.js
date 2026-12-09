/**
 * pick_level_seeds.js — 固定盘选种（第2关 9×9·10）
 * 目标：solver（推理玩家）从中心首击可在预算 10 内通关；random（乱点）消耗 >10，形成“差一点”。
 * 复刻 game copy.js v5.6.2 的 placeMines（mulberry32 + 3×3 首击保护 + weakSolvable 500 次重试）。
 * 运行：node pick_level_seeds.js
 */
'use strict';

function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const R = 9, C = 9, M = 10;
function nbrs(r, c, f) {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < R && cc >= 0 && cc < C) f(rr, cc);
    }
}
function build(seed, safeR, safeC) {
    const rnd = mulberry32(seed);
    const mine = new Uint8Array(R * C), adj = new Uint8Array(R * C);
    let placed = 0, guard = 0;
    while (placed < M && guard++ < 100000) {
        const r = (rnd() * R) | 0, c = (rnd() * C) | 0;
        if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
        const i = r * C + c;
        if (mine[i]) continue;
        mine[i] = 1; placed++;
    }
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        if (mine[r * C + c]) continue;
        let a = 0; nbrs(r, c, (rr, cc) => { if (mine[rr * C + cc]) a++; });
        adj[r * C + c] = a;
    }
    return { mine, adj };
}
function weakSolvable(bd, sr, sc) {
    const op = new Uint8Array(R * C), fl = new Uint8Array(R * C);
    op[sr * C + sc] = 1;
    let chg = true, steps = 0;
    while (chg) {
        chg = false;
        if (++steps > 800) break;
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
            const i = r * C + c;
            if (!op[i]) continue;
            const un = []; let fc = 0;
            nbrs(r, c, (rr, cc) => {
                const ii = rr * C + cc;
                if (fl[ii]) fc++; else if (!op[ii]) un.push(ii);
            });
            if (bd.adj[i] === fc && un.length) { for (const ii of un) { op[ii] = 1; chg = true; } }
            else if (bd.adj[i] - fc === un.length && un.length) { for (const ii of un) { fl[ii] = 1; chg = true; } }
        }
    }
    let st = 0, so = 0;
    for (let i = 0; i < R * C; i++) if (!bd.mine[i]) { st++; if (op[i]) so++; }
    return so === st;
}
function gen(seed) {
    const sr = 4, sc = 4;
    const bd = build(seed, sr, sc);
    return weakSolvable(bd, sr, sc) ? bd : null;
}
function play(bd, policy, rnd) {
    const open = new Uint8Array(R * C), killed = new Uint8Array(R * C);
    let steps = 0, minesLeft = M;
    function flood(sr, sc) {
        const st = [sr * C + sc];
        while (st.length) {
            const i = st.pop();
            if (open[i] || bd.mine[i]) continue;
            open[i] = 1;
            if (bd.adj[i] === 0) {
                const r = (i / C) | 0, c = i % C;
                nbrs(r, c, (rr, cc) => {
                    const ii = rr * C + cc;
                    if (!open[ii] && !bd.mine[ii]) st.push(ii);
                });
            }
        }
    }
    function click(i) {
        const r = (i / C) | 0, c = i % C;
        if (bd.mine[i]) { open[i] = 1; killed[i] = 1; minesLeft--; return; }
        steps++; flood(r, c);
    }
    click(4 * C + 4);
    let guard = 0;
    while (minesLeft > 0 && guard++ < 2000) {
        const cand = [];
        for (let i = 0; i < R * C; i++) {
            if (open[i] && !(bd.mine[i] && !killed[i])) continue;
            if (bd.mine[i] && killed[i]) continue;
            cand.push(i);
        }
        if (!cand.length) break;
        if (policy === 'random') { click(cand[(rnd() * cand.length) | 0]); continue; }
        // solver
        let acted = false;
        for (let pass = 0; pass < 30 && !acted; pass++) {
            const safe = [], known = [];
            for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
                const i = r * C + c;
                if (!open[i] || bd.mine[i]) continue;
                const un = []; let m = 0;
                nbrs(r, c, (rr, cc) => {
                    const ii = rr * C + cc;
                    if (killed[ii]) m++; else if (!open[ii]) un.push(ii);
                });
                if (!un.length) continue;
                const rem = bd.adj[i] - m;
                if (rem === 0) for (const ii of un) safe.push(ii);
                else if (rem === un.length) for (const ii of un) known.push(ii);
            }
            if (known.length) { const s = new Set(); for (const ii of known) if (!killed[ii] && !s.has(ii)) { s.add(ii); click(ii); acted = true; } }
            if (acted) break;
            if (safe.length) {
                const s = new Set(); let pool = [], best = 99;
                for (const ii of safe) {
                    if (open[ii] || s.has(ii)) continue;
                    s.add(ii);
                    if (bd.adj[ii] < best) { best = bd.adj[ii]; pool = [ii]; }
                    else if (bd.adj[ii] === best) pool.push(ii);
                }
                if (pool.length) { click(pool[0]); acted = true; }
            }
        }
        if (acted) continue;
        // min risk guess
        let best = 2, pool = [];
        for (const i of cand) {
            let risk = 0, info = false;
            const r = (i / C) | 0, c = i % C;
            nbrs(r, c, (rr, cc) => {
                const ii = rr * C + cc;
                if (!open[ii] || bd.mine[ii]) return;
                const un = []; let m = 0;
                nbrs(rr, cc, (a, b) => {
                    const jj = a * C + b;
                    if (killed[jj]) m++; else if (!open[jj]) un.push(jj);
                });
                if (un.length) { info = true; risk = Math.max(risk, (bd.adj[ii] - m) / un.length); }
            });
            if (!info) risk = minesLeft / Math.max(1, cand.length);
            if (risk < best - 1e-9) { best = risk; pool = [i]; }
            else if (Math.abs(risk - best) <= 1e-9) pool.push(i);
        }
        if (!pool.length) break;
        click(pool[0]);
    }
    return { steps, win: minesLeft === 0 };
}

const out = [];
for (let seed = 1; seed <= 4000; seed++) {
    const bd = gen(seed);
    if (!bd) continue;
    const s = play(bd, 'solver', mulberry32(seed ^ 0x9e3779b9));
    if (!s.win) continue;
    const rnd = mulberry32(seed ^ 0x85ebca6b);
    let rw = 0, rt = 0;
    for (let k = 0; k < 200; k++) { const r = play(bd, 'random', rnd); if (r.win) rw++; rt += r.steps; }
    out.push({ seed, solver: s.steps, randomAvg: (rt / 200), randomWin: rw / 200 });
}
const pick = out.filter(x => x.solver >= 9 && x.solver <= 10 && x.randomAvg >= 14)
    .sort((a, b) => (b.randomAvg - a.randomAvg) || (a.randomWin - b.randomWin) || (a.solver - b.solver))
    .slice(0, 60);
console.log('候选（solver 9-11 步，按 random 均值降序）:');
for (const p of pick) console.log(JSON.stringify(p));
console.log('总可用种子:', out.length, '/ 4000');
