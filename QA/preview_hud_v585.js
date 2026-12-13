// QA/preview_hud_v584.js — 从「game copy.js」原样抽取 HUD/底栏绘制函数并真实执行，导出 ops JSON 供 PIL 栅格化。
// 目的：不复制版式算式（复制就会漂移），而是跑生产代码本体，再把实际绘制指令转成图片肉眼验收。
// 用法：node QA/preview_hud_v584.js [W] [H]
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'game copy.js');
const txt = fs.readFileSync(SRC, 'utf8');
const W = Number(process.argv[2] || 375), H = Number(process.argv[3] || 812);
const HINT = Number(process.argv[4] === undefined ? 12 : process.argv[4]);   // v5.8.5：0 = 无库存态

function cut(startMark, endMark, label) {
    const i = txt.indexOf(startMark);
    if (i < 0) throw new Error('找不到起点: ' + label);
    const j = txt.indexOf(endMark, i);
    if (j < 0) throw new Error('找不到终点: ' + label);
    return txt.slice(i, j);
}

// ① E1 版式真源
const e1 = cut('const HUD_L = 14;', '// ==================== B1 冻结切图接入', 'E1');
// ② 条绘制 + drawLootHud
const bars = cut('const PAL = {', '// 结算按钮共享布局', 'bars');
// ③ 底部操作条
const opbar = cut('function drawOpBar() {', 'function drawGame() {', 'opbar');
// ④ HUD 顶部两行（直接从 drawGame 里切，保证与线上同一份代码）
const topRows = cut('    // ── HUD 遮罩块', '    // v5.8.2 U11：顶部「返回 / 撤离」', 'topRows');

// ---- 记录型 ctx ----
const ops = [];
let state = { alpha: 1, font: '13px sans-serif', fill: '#000', align: 'left', baseline: 'alphabetic', stroke: '#000', lw: 1 };
const stack = [];
function cjkWidth(t, size) {
    // 近似各平台系统字体：CJK 1.0em / 数字与英文字母 0.56em / 空格 0.28em
    let w = 0;
    for (const ch of t) {
        if (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch)) w += size;
        else if (ch === ' ') w += size * 0.28;
        else w += size * 0.56;
    }
    return w;
}
const ctx = {
    save() { stack.push(Object.assign({}, state)); },
    restore() { if (stack.length) state = stack.pop(); },
    set globalAlpha(v) { state.alpha = v; }, get globalAlpha() { return state.alpha; },
    set font(v) { state.font = v; }, get font() { return state.font; },
    set fillStyle(v) { state.fill = v; }, get fillStyle() { return state.fill; },
    set strokeStyle(v) { state.stroke = v; }, get strokeStyle() { return state.stroke; },
    set lineWidth(v) { state.lw = v; }, get lineWidth() { return state.lw; },
    set textAlign(v) { state.align = v; }, get textAlign() { return state.align; },
    set textBaseline(v) { state.baseline = v; }, get textBaseline() { return state.baseline; },
    measureText(t) { const m = /(\d+(?:\.\d+)?)px/.exec(state.font); return { width: cjkWidth(String(t), m ? +m[1] : 13) }; },
    fillRect(x, y, w, h) { ops.push({ op: 'rect', x, y, w, h, color: state.fill, alpha: state.alpha }); },
    createLinearGradient(x0, y0, x1, y1) {
        const g = { stops: [] };
        g.addColorStop = (p, c) => g.stops.push([p, c]);
        ops.push({ op: 'lg', x0, y0, x1, y1, g });
        return g;
    },
    fillText(t, x, y) { ops.push({ op: 'text', t: String(t), x, y, font: state.font, color: state.fill, align: state.align, baseline: state.baseline, alpha: state.alpha }); },
    drawImage(im, a, b, c, d, e, f, g, h) {
        if (arguments.length >= 9) ops.push({ op: 'img', src: im.__src, sx: a, sy: b, sw: c, sh: d, dx: e, dy: f, dw: g, dh: h, alpha: state.alpha });
        else ops.push({ op: 'img', src: im.__src, sx: 0, sy: 0, sw: im.width, sh: im.height, dx: a, dy: b, dw: c, dh: d, alpha: state.alpha });
    },
    beginPath() { }, moveTo() { }, lineTo() { }, quadraticCurveTo() { }, closePath() { },
    fill() { ops.push({ op: 'pathfill', color: state.fill, alpha: state.alpha }); },
    stroke() { ops.push({ op: 'pathstroke', color: state.stroke, alpha: state.alpha, lw: state.lw }); },
    strokeRect(x, y, w, h) { ops.push({ op: 'rect', x, y, w, h, color: state.stroke, alpha: state.alpha, strokeOnly: true }); },
    arc() { }, setLineDash() { }
};

// ---- 桩 ----
const IMGROOT = path.join(ROOT, 'images', 'ui');
const FILE = {
    bar_track: 'ui_battle_bar_track@v2.png', bar_ap_normal: 'ui_battle_bar_ap_normal@v3.png',
    bar_ap_warn: 'ui_battle_bar_ap_warn@v3.png', bar_guarantee_r: 'ui_battle_bar_guarantee_r@v3.png',
    bar_guarantee_y: 'ui_battle_bar_guarantee_y@v3.png', bar_guarantee_g: 'ui_battle_bar_guarantee_g@v3.png',
    btn_outline: 'ui_btn_outline@v1.png', btn_plaque: 'ui_btn_plaque@v2.png', btn_danger: 'ui_btn_danger@v1.png',
    icon_coin: 'icon_coin@v1.png', icon_gem: 'icon_gem@v1.png', icon_insight: 'icon_insight@v1.png',
    btn_p_normal: 'ui_common_btn_primary_normal@v1.png', btn_s_normal: 'ui_common_btn_secondary_normal@v1.png'
};
function pngSize(p) { const b = fs.readFileSync(p); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; }
const uiImgs = {};
for (const k in FILE) {
    const p = path.join(IMGROOT, FILE[k]);
    if (!fs.existsSync(p)) throw new Error('切图缺失: ' + p);
    const s = pngSize(p);
    uiImgs[k] = { __ok: true, width: s.w, height: s.h, __src: p };
}
const D = { name: '无尽墓地', rows: 16, cols: 16, cell: 21 };
const sandbox = {
    ctx, uiImgs, HUD_DY: 0, screenWidth: W, screenHeight: H,
    player: { coins: 12345678, gems: 128, items: { hint: HINT }, dropBuff: 10 },
    runValue: 12345600, runItems: new Array(54), stepsLeft: 114, stepsTotal: 114,
    curMode: 'level', curLevel: 4, foundCount: 54, totalSkulls: 54, pressedLabel: null,
    uiButtons: [], HUD_TOP: 30, BOTTOM_SAFE: 34, OPBAR_H: 72,
    fmtMoney: (v) => '¥' + (v >= 10000 ? (v / 10000).toFixed(2) + '万' : v),
    keepRateNow: () => 0.62,
    elapsedNow: () => 114,
    menuSafeRight: () => W - 14,
    drawSlice: (k, x, y, w, h) => { const im = uiImgs[k]; if (!im || !im.__ok) return false; ctx.drawImage(im, x, y, w, h); return true; },
    drawSlice9: null, rr: (x, y, w, h, r) => { },
    alpha: null, PAL: null, guaranteeColor: null, drawProgressBar: null, drawLootHud: null,
    barLayout: null, opBarLayout: null, boardTop: null, boardLeft: null, drawOpBar: null,
    ctxAlias: ctx
};
// drawSlice9 从源文件原样抽取（E3 容错也要一起验）
const d9 = cut('function drawSlice9(k, x, y, w, h, ml, mt, mr, mb) {', '// 按钮按压态跟踪', 'drawSlice9');
const code = [
    'const ctx = __ctx, uiImgs = __imgs, HUD_DY = __huddy, screenWidth = __W, screenHeight = __H;',
    'const player = __player, runValue = __rv, runItems = __ri, stepsLeft = __sl, stepsTotal = __st;',
    'const curMode = __cm, curLevel = __cl, foundCount = __fc, totalSkulls = __ts;',
    'let pressedLabel = __pl; const uiButtons = __ub;',
    'const fmtMoney = __fmt, keepRateNow = __keep, elapsedNow = __el, menuSafeRight = __safe;',
    'const HUD_ROWS_ = null;',
    'function drawSlice(k, x, y, w, h) { const im = uiImgs[k]; if (!im || !im.__ok) return false; ctx.drawImage(im, x, y, w, h); return true; }',
    'function rr(x, y, w, h, r) { }',
    d9,
    e1,
    bars,
    opbar,
    'function __top() {\n const d = __D;\n' + topRows + '\n}',
    'module.exports = { drawLootHud, drawOpBar, __top, barLayout, opBarLayout, boardTop };'
].join('\n');
const mod = { exports: {} };
const fn = new Function('__ctx', '__imgs', '__huddy', '__W', '__H', '__player', '__rv', '__ri', '__sl', '__st',
    '__cm', '__cl', '__fc', '__ts', '__pl', '__ub', '__fmt', '__keep', '__el', '__safe', '__D', 'module', 'console', code);
fn(ctx, uiImgs, 0, W, H, sandbox.player, sandbox.runValue, sandbox.runItems, sandbox.stepsLeft, sandbox.stepsTotal,
    sandbox.curMode, sandbox.curLevel, sandbox.foundCount, sandbox.totalSkulls, null, sandbox.uiButtons,
    sandbox.fmtMoney, sandbox.keepRateNow, sandbox.elapsedNow, sandbox.menuSafeRight, D, mod, console);
const M = mod.exports;

M.__top();
M.drawLootHud(D);
M.drawOpBar();

const out = { W, H, ops };
const dst = path.join(__dirname, 'out_hud_v585.json');
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.writeFileSync(dst, JSON.stringify(out));
console.log('ops:', ops.length, '→', dst);
// 版式自检（不依赖图片，纯几何）
const L4 = M.barLayout(102), L5 = M.barLayout(132), L = M.opBarLayout();
console.log('barLayout(102):', JSON.stringify(L4));
console.log('barLayout(132):', JSON.stringify(L5));
console.log('opBar:', JSON.stringify(L));
console.log('boardTop:', M.boardTop());
