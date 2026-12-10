/**
 * verify_v570_seeds.js — v5.7.0 固定盘/每日池复核（数值专家，2026-12-10）
 * 复刻 pick_level_seeds.js 的 mulberry32 布雷与 weakSolvable 判定，校验三件事：
 *   1) 首击位置是否影响固定盘（游戏端 placeMines 用玩家首击格，脚本用盘心）
 *   2) 每日池固定预算 10 与按盘定预算（solver+1）的通过率差异
 *   3) 第2关 seed 1894 的补给阶梯（+1~+6 步对通过率的跳变）
 * 运行：node verify_v570_seeds.js
 */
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
function play(bd, policy, rnd, budget, skill) {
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
        if (steps >= (budget || Infinity)) return { steps, win: false };
        const useSolver = policy === 'solver' ? true : (policy === 'mixed' ? (rnd() < skill) : false);
        if (!useSolver) { click(cand[(rnd() * cand.length) | 0]); continue; }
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


console.log('=== 1) 首击位置对 seed 1894 的影响（3×3 保护区随首击移动）===');
const base = build(1894, 4, 4);
for (const [sr, sc] of [[4,4],[0,0],[2,2],[8,8]]) {
    const bd = build(1894, sr, sc);
    const ok = weakSolvable(bd, sr, sc);
    let diff = 0;
    for (let i = 0; i < 81; i++) if (base.mine[i] !== bd.mine[i]) diff++;
    console.log('首击(' + sr + ',' + sc + ') 可解=' + ok + ' solver=' + (ok ? play(bd, 'solver', mulberry32(1)).steps + ' 步' : '—（游戏端会进 attempt2）') + ' 雷位差异=' + diff + '/10');
}

const POOL = [1894,366,2341,3763,3720,681,951,2673,3648,94,2687,2614,1761,3102,166,358,3575,2270,1411,533,632,2495,2271,3928,3852,3073,141,2541,1332,1448];
function passRate(seed, budget, skill, N) {
    const bd = gen(seed); if (!bd) return null;
    const rnd = mulberry32(seed ^ 0xabcdef01);
    let p = 0; for (let k = 0; k < N; k++) if (play(bd, 'mixed', rnd, budget, skill).win) p++;
    return p / N * 100;
}
console.log('\n=== 2) 每日池 30 盘：固定预算 10 vs 预算=solver+1（推理率 70%）===');
console.log('seed\tsolver\t预算10通过%\t预算solver+1通过%');
let bad = 0, inBand = 0;
for (const sd of POOL) {
    const bd = gen(sd); if (!bd) continue;
    const sc = play(bd, 'solver', mulberry32(1)).steps;
    const p10 = passRate(sd, 10, 0.7, 600), pN = passRate(sd, sc + 1, 0.7, 600);
    if (p10 < 15) bad++;
    if (pN >= 20 && pN <= 45) inBand++;
    console.log(sd + '\t' + sc + '\t' + p10.toFixed(0) + '\t' + pN.toFixed(0));
}
console.log('预算10下通过率<15%的盘: ' + bad + '/30；按 solver+1 后落在 20-45% 的盘: ' + inBand + '/30');

console.log('\n=== 3) 第2关 seed 1894 补给阶梯（首通预算 10）===');
const b2 = gen(1894);
console.log('补给\t可用步数\t推理率50%\t推理率70%');
for (const add of [0,1,2,3,4,6]) {
    const budget = 10 + add;
    const f = (skill) => { const rnd = mulberry32(777); let p = 0; for (let k = 0; k < 3000; k++) if (play(b2, 'mixed', rnd, budget, skill).win) p++; return (p / 3000 * 100).toFixed(0) + '%'; };
    console.log('+' + add + '\t' + budget + '\t' + f(0.5) + '\t' + f(0.7));
}
