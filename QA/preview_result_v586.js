// QA/preview_result_v586.js — 从「game copy.js」原样抽取结算面板绘制代码并真实执行，导出绘制指令。
// 目的：跑生产代码本体（不复制版式算式），把实际绘制指令转成图肉眼验收。
// 用法：node QA/preview_result_v586.js [W] [H] [evac|clear|lose|tut] [out.json]
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = process.env.GAME_SRC || 'game copy.js';   // 允许指向临时源码（出商店图用）
const txt = fs.readFileSync(path.join(ROOT, SRC), 'utf8');
const W = Number(process.argv[2] || 375), H = Number(process.argv[3] || 812);
const MODE = process.argv[4] || 'lose';
const OUT = process.argv[5] || 'out_result_v586.json';

function cut(startMark, endMark, label) {
    const i = txt.indexOf(startMark);
    if (i < 0) throw new Error('找不到起点: ' + label);
    const j = txt.indexOf(endMark, i);
    if (j < 0) throw new Error('找不到终点: ' + label);
    return txt.slice(i, j);
}

// ---- 记录型 ctx：支持 transform（菱形 / 辉光缩放）、路径（rr / 线段）、渐变 ----
const ops = [];
let st = { alpha: 1, font: '13px sans-serif', fill: '#000', stroke: '#000', lw: 1, align: 'left', baseline: 'alphabetic', tx: 0, ty: 0, rot: 0, sx: 1, sy: 1 };
const stack = [];
let pathPts = [], lastArc = false;
function cjkWidth(t, size) {
    let w = 0;
    for (const ch of t) {
        if (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch)) w += size;
        else if (ch === ' ') w += size * 0.28;
        else w += size * 0.56;
    }
    return w;
}
function xf(px, py) {
    const X = px * st.sx, Y = py * st.sy;
    const c = Math.cos(st.rot), s = Math.sin(st.rot);
    return [st.tx + X * c - Y * s, st.ty + X * s + Y * c];
}
function isGrad(v) { return v && typeof v === 'object' && v.__grad; }
const ctx = {
    save() { stack.push(Object.assign({}, st)); },
    restore() { if (stack.length) st = stack.pop(); },
    translate(x, y) { st.tx += x; st.ty += y; },
    rotate(r) { st.rot += r; },
    scale(x, y) { st.sx *= x; st.sy *= (y === undefined ? x : y); },
    set globalAlpha(v) { st.alpha = v; }, get globalAlpha() { return st.alpha; },
    set font(v) { st.font = v; }, get font() { return st.font; },
    set fillStyle(v) { st.fill = v; }, get fillStyle() { return st.fill; },
    set strokeStyle(v) { st.stroke = v; }, get strokeStyle() { return st.stroke; },
    set lineWidth(v) { st.lw = v; }, get lineWidth() { return st.lw; },
    set lineCap(v) { }, set lineJoin(v) { }, setLineDash() { },
    set textAlign(v) { st.align = v; }, get textAlign() { return st.align; },
    set textBaseline(v) { st.baseline = v; }, get textBaseline() { return st.baseline; },
    measureText(t) { const m = /(\d+(?:\.\d+)?)px/.exec(st.font); return { width: cjkWidth(String(t), m ? +m[1] : 13) }; },
    fillRect(x, y, w, h) {
        const p = [xf(x, y), xf(x + w, y), xf(x + w, y + h), xf(x, y + h)];
        if (isGrad(st.fill)) ops.push({ op: 'gradpoly', pts: p, g: st.fill, alpha: st.alpha, fill: st.fill });
        else ops.push({ op: 'polyfill', pts: p, color: st.fill, alpha: st.alpha });
    },
    createLinearGradient(x0, y0, x1, y1) {
        const g = { __grad: true, type: 'linear', x0, y0, x1, y1, stops: [], addColorStop(p, c) { g.stops.push([p, c]); } };
        return g;
    },
    createRadialGradient(cx, cy, r0, cx2, cy2, r1) {
        const g = { __grad: true, type: 'radial', cx, cy, r: r1, stops: [], addColorStop(p, c) { g.stops.push([p, c]); } };
        return g;
    },
    fillText(t, x, y) { const p = xf(x, y); ops.push({ op: 'text', t: String(t), x: p[0], y: p[1], font: st.font, color: st.fill, align: st.align, baseline: st.baseline, alpha: st.alpha, rot: st.rot }); },
    drawImage(im, a, b, c, d, e, f, g, h) {
        if (arguments.length >= 9) ops.push({ op: 'img', src: im.__src, sx: a, sy: b, sw: c, sh: d, dx: e, dy: f, dw: g, dh: h, alpha: st.alpha });
        else ops.push({ op: 'img', src: im.__src, sx: 0, sy: 0, sw: im.width, sh: im.height, dx: a, dy: b, dw: c, dh: d, alpha: st.alpha });
    },
    beginPath() { pathPts = []; lastArc = false; },
    moveTo(x, y) { pathPts.push(xf(x, y)); },
    lineTo(x, y) { pathPts.push(xf(x, y)); },
    quadraticCurveTo(cx, cy, x, y) {
        // 细分成 6 段，避免圆角变成斜角
        const last = pathPts[pathPts.length - 1] || [0, 0];
        for (let i = 1; i <= 6; i++) {
            const t = i / 6, u = 1 - t;
            const px = u * u * last[0] + 2 * u * t * cx + t * t * x;
            const py = u * u * last[1] + 2 * u * t * cy + t * t * y;
            pathPts.push([px, py]);
        }
    },
    closePath() { },
    arc(cx, cy, r) { const p = xf(cx, cy); ops.push({ op: 'circle', x: p[0], y: p[1], r: r * st.sx, ry: r * st.sy, g: st.fill, alpha: st.alpha }); lastArc = true; },
    fill() { if (lastArc) { lastArc = false; return; } if (isGrad(st.fill)) ops.push({ op: 'gradpoly', pts: pathPts.slice(), g: st.fill, alpha: st.alpha, fill: st.fill }); else ops.push({ op: 'polyfill', pts: pathPts.slice(), color: st.fill, alpha: st.alpha }); },
    stroke() {
        if (pathPts.length >= 2) {
            for (let i = 1; i < pathPts.length; i++) {
                ops.push({ op: 'line', x1: pathPts[i - 1][0], y1: pathPts[i - 1][1], x2: pathPts[i][0], y2: pathPts[i][1], color: st.stroke, lw: st.lw, alpha: st.alpha });
            }
        }
    },
    strokeRect(x, y, w, h) { ops.push({ op: 'rectstroke', x, y, w, h, color: st.stroke, lw: st.lw, alpha: st.alpha }); }
};

// ---- 切图桩 ----
const IMGROOT = path.join(ROOT, 'images', 'ui');
const FILE = {
    panel_card: 'ui_panel_card@v1.png', seal_teach: 'ui_seal_teach@v1.png', seal_fail: 'ui_seal_fail@v1.png',
    btn_plaque: 'ui_btn_plaque@v2.png', btn_outline: 'ui_btn_outline@v1.png', icon_share: 'icon_share@v1.png'
};
function pngSize(p) { const b = fs.readFileSync(p); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; }
const uiImgs = {};
for (const k in FILE) {
    const p = path.join(IMGROOT, FILE[k]);
    if (!fs.existsSync(p)) throw new Error('切图缺失: ' + p);
    const s = pngSize(p);
    uiImgs[k] = { __ok: true, width: s.w, height: s.h, __src: p };
}
const BG = path.join(IMGROOT, 'ui_menu_bg@v2.png');
const menuBgImg = fs.existsSync(BG) ? { __ok: true, width: 1080, height: 1920, __src: BG } : null;

// ---- 场景桩 ----
const KEEP_ALL = (MODE === 'clear' || MODE === 'evac');
const RUN_ITEMS = [
    { name: '镇墓兽冠', q: 5, value: 15000000, keep: KEEP_ALL || true },
    { name: '青铜灯台', q: 1, value: 480000, keep: KEEP_ALL || true },
    { name: '碎玉护符', q: 0, value: 20000, keep: KEEP_ALL ? true : false },
    { name: '玄铁指环', q: 5, value: 3600000, keep: KEEP_ALL ? true : false },
    { name: '残破甲片', q: 2, value: 120000, keep: KEEP_ALL ? true : false }
];
function outcomeStub() {
    if (MODE === 'evac') return { cashout: true, total: 11000000, kept: 11000000, lost: 0, rate: 1, bonus: 0, fee: 1200000, chest: '', newBest: false };
    if (MODE === 'clear') return { cashout: false, total: 18500000, kept: 0, lost: 0, rate: 1, bonus: 6000000, fee: 0, chest: '宝箱：洞察符 ×1', newBest: true };
    if (MODE === 'lose0') return { cashout: false, total: 0, kept: 0, lost: 6800000, rate: 0.12, bonus: 0, fee: 0, chest: '', newBest: false };
    return { cashout: false, total: 0, kept: 1200000, lost: 5600000, rate: 0.62, bonus: 0, fee: 0, chest: '', newBest: true };
}
const sandbox = {
    ctx, uiImgs, menuBgImg, HUD_DY: 0, screenWidth: W, screenHeight: H,
    player: { coins: 12345678, gems: 128, shareCount: 1, level: MODE === 'clear' ? 5 : 4, maxLevel: 6 },   // clear 模拟 endGame 已 ++
    runValue: 15620000, runItems: RUN_ITEMS,
    outcome: outcomeStub(),
    gameOverWin: MODE === 'evac' || MODE === 'clear',
    _unused: 0,
    curMode: MODE === 'tut' ? 'level' : 'level',
    curLevel: MODE === 'tut' ? 1 : 4,
    foundCount: MODE === 'clear' ? 54 : 42, totalSkulls: 54,
    elapsed: 88, pressedLabel: null, doubleGoldUsed: false,
    QUALITY: [
        { name: '普通', color: '#cfd8dc', mult: 1 }, { name: '优良', color: '#81c784', mult: 3 }, { name: '稀有', color: '#4fc3f7', mult: 10 },
        { name: '史诗', color: '#c58af9', mult: 30 }, { name: '传说', color: '#ffa726', mult: 100 }, { name: '绝世', color: '#ff5252', mult: 300 }
    ],
    fmtMoney: (v) => '¥' + (v >= 10000 ? (v / 10000).toFixed(2) + '万' : String(v)),
    levelCfg: (n) => ({ name: n === 2 ? '村口猎场' : '村后墓地' }),
    CD: () => ({ name: '村后墓地', key: 'lv4' }),
    drawMenuBg: null, drawCellFx: () => { }, drawSlice: null, drawSlice9: null,
    rr: null, alpha: null, PAL: null, valueColor: null, guaranteeColor: null, mixHex: null,
    drawResult: null, resultLayout: null, drawResultSeal: null, drawResultButton: null, drawResultClose: null,
    isTutorialResult: null, resultMode: null, resultButtonDefs: null, resultNextLevel: null,
    resultMoneyLine: null, clipToWidth: null
};

// ---- 从源码切出依赖块 ----
const palBlock = cut('const PAL = {', '// 单条绘制：槽 + 填充', 'PAL+alpha');
const resultBlock = cut('// ==================== 结算面板（B 侧', 'let shareBusy = false;', '结算块');
const rrBlock = cut('function rr(x, y, w, h, r) {', 'function drawButton(b, primary) {', 'rr');
const d9Block = cut('function drawSlice9(k, x, y, w, h, ml, mt, mr, mb) {', '// 按钮按压态跟踪', 'drawSlice9');
const bgBlock = cut('function drawMenuBg() {', '// 整图拉伸绘制', 'drawMenuBg');

const code = `
const ctx = __ctx, uiImgs = __imgs, menuBgImg = __bg, HUD_DY = __huddy;
const screenWidth = __W, screenHeight = __H;
const player = __player, runValue = __rv, runItems = __ri;
let outcome = __outcome, gameOverWin = __gow, curMode = __cm, curLevel = __cl;
const foundCount = __fc, totalSkulls = __ts, elapsed = __el;
let pressedLabel = __pl;
const doubleGoldUsed = __dg, QUALITY = __q;
const fmtMoney = __fmt, levelCfg = __lvl, CD = __cd;
function drawCellFx() { }   // 踩雷特效：与版式无关，预览不画
function drawSlice(k, x, y, w, h) { const im = uiImgs[k]; if (!im || !im.__ok) return false; ctx.drawImage(im, x, y, w, h); return true; }
${rrBlock}
${d9Block}
${bgBlock}
${palBlock}
${resultBlock}
drawResult();
__out(isTutorialResult() ? tutorialLayout() : resultLayout());
`;
const names = ['__ctx', '__out', '__imgs', '__bg', '__huddy', '__W', '__H', '__player', '__rv', '__ri', '__outcome', '__gow',
    '__cm', '__cl', '__fc', '__ts', '__el', '__pl', '__dg', '__q', '__fmt', '__lvl', '__cd'];
const vals = [ctx, (L) => { layout = L; }, uiImgs, menuBgImg, sandbox.HUD_DY, W, H, sandbox.player, sandbox.runValue, sandbox.runItems,
    sandbox.outcome, sandbox.gameOverWin, sandbox.curMode, sandbox.curLevel, sandbox.foundCount, sandbox.totalSkulls,
    sandbox.elapsed, null, false, sandbox.QUALITY, sandbox.fmtMoney, sandbox.levelCfg, sandbox.CD];
let layout = null;
const fn = new Function(...names, code);
fn(...vals);

fs.writeFileSync(path.join(ROOT, 'QA', OUT), JSON.stringify({ W, H, MODE, layout, ops }, null, 0), 'utf8');
console.log(MODE, 'W=' + W, 'H=' + H, 'ops=' + ops.length);
