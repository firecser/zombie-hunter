// QA/preview_menu_v588.js — 从「game copy.js」原样抽取主界面绘制代码并真实执行，导出绘制指令。
// 用途：给 UI 设计师出 D 侧（主界面按钮区）的「跑代码本体」截图 —— 不是另画一版示意图。
// 用法：node QA/preview_menu_v588.js [W] [H] [out.json]
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = process.env.GAME_SRC || 'game copy.js';   // 允许指向临时源码（出商店图用）
const txt = fs.readFileSync(path.join(ROOT, SRC), 'utf8');
const W = Number(process.argv[2] || 375), H = Number(process.argv[3] || 812);
const OUT = process.argv[4] || 'out_menu.json';
const SCENE = process.argv[5] || 'menu';   // menu | setting

function cut(a, b, label) {
    const i = txt.indexOf(a);
    if (i < 0) throw new Error('找不到起点: ' + label);
    const j = txt.indexOf(b, i);
    if (j < 0) throw new Error('找不到终点: ' + label);
    return txt.slice(i, j);
}

// ---- 记录型 ctx（与 preview_result 同源：支持 transform / 路径 / 渐变）----
const ops = [];
let st = { alpha: 1, font: '13px sans-serif', fill: '#000', stroke: '#000', lw: 1, align: 'left', baseline: 'alphabetic', tx: 0, ty: 0, rot: 0, sx: 1, sy: 1 };
const stack = [];
let pathPts = [], lastArc = false, pendingRect = null;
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
    const X = px * st.sx, Y = py * st.sy, c = Math.cos(st.rot), s = Math.sin(st.rot);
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
    rect(x, y, w, h) { pendingRect = { x, y, w, h }; },
    clip() { st.clip = pendingRect; },
    measureText(t) { const m = /(\d+(?:\.\d+)?)px/.exec(st.font); return { width: cjkWidth(String(t), m ? +m[1] : 13) }; },
    fillRect(x, y, w, h) {
        if (st.clip && (y + h < st.clip.y || y > st.clip.y + st.clip.h)) return;
        const p = [xf(x, y), xf(x + w, y), xf(x + w, y + h), xf(x, y + h)];
        if (isGrad(st.fill)) ops.push({ op: 'gradpoly', pts: p, g: st.fill, alpha: st.alpha });
        else ops.push({ op: 'polyfill', pts: p, color: st.fill, alpha: st.alpha });
    },
    createLinearGradient(x0, y0, x1, y1) { const g = { __grad: true, x0, y0, x1, y1, stops: [], addColorStop(p, c) { g.stops.push([p, c]); } }; return g; },
    createRadialGradient(cx, cy, r0, cx2, cy2, r1) { const g = { __grad: true, type: 'radial', cx, cy, r: r1, stops: [], addColorStop(p, c) { g.stops.push([p, c]); } }; return g; },
    fillText(t, x, y) { const p = xf(x, y); if (st.clip && (p[1] < st.clip.y - 12 || p[1] > st.clip.y + st.clip.h + 12)) return; ops.push({ op: 'text', t: String(t), x: p[0], y: p[1], font: st.font, color: st.fill, align: st.align, baseline: st.baseline, alpha: st.alpha }); },
    drawImage(im, a, b, c, d, e, f, g, h) {
        if (arguments.length >= 9) ops.push({ op: 'img', src: im.__src, sx: a, sy: b, sw: c, sh: d, dx: e, dy: f, dw: g, dh: h, alpha: st.alpha });
        else ops.push({ op: 'img', src: im.__src, sx: 0, sy: 0, sw: im.width, sh: im.height, dx: a, dy: b, dw: c, dh: d, alpha: st.alpha });
    },
    beginPath() { pathPts = []; lastArc = false; },
    moveTo(x, y) { pathPts.push(xf(x, y)); },
    lineTo(x, y) { pathPts.push(xf(x, y)); },
    quadraticCurveTo(cx, cy, x, y) {
        const last = pathPts[pathPts.length - 1] || [0, 0];
        for (let i = 1; i <= 6; i++) {
            const t = i / 6, u = 1 - t;
            pathPts.push([u * u * last[0] + 2 * u * t * cx + t * t * x, u * u * last[1] + 2 * u * t * cy + t * t * y]);
        }
    },
    closePath() { },
    arc(cx, cy, r) { const p = xf(cx, cy); ops.push({ op: 'circle', x: p[0], y: p[1], r: r * st.sx, ry: r * st.sy, g: st.fill, alpha: st.alpha }); lastArc = true; },
    fill() { if (lastArc) { lastArc = false; return; } if (isGrad(st.fill)) ops.push({ op: 'gradpoly', pts: pathPts.slice(), g: st.fill, alpha: st.alpha }); else ops.push({ op: 'polyfill', pts: pathPts.slice(), color: st.fill, alpha: st.alpha }); },
    stroke() { for (let i = 1; i < pathPts.length; i++) ops.push({ op: 'line', x1: pathPts[i - 1][0], y1: pathPts[i - 1][1], x2: pathPts[i][0], y2: pathPts[i][1], color: st.stroke, lw: st.lw, alpha: st.alpha }); },
    strokeRect(x, y, w, h) { ops.push({ op: 'rectstroke', x, y, w, h, color: st.stroke, lw: st.lw, alpha: st.alpha }); }
};

// ---- 切图 ----
const IMGROOT = path.join(ROOT, 'images', 'ui');
const FILE = {
    btn_p_normal: 'ui_common_btn_primary_normal@v1.png', btn_p_press: 'ui_common_btn_primary_press@v1.png',
    btn_p_disable: 'ui_common_btn_primary_disable@v1.png', btn_s_normal: 'ui_common_btn_secondary_normal@v1.png',
    btn_s_press: 'ui_common_btn_secondary_press@v1.png', btn_s_disable: 'ui_common_btn_secondary_disable@v1.png',
    icon_setting: 'icon_setting@v1.png'
};
function pngSize(p) { const b = fs.readFileSync(p); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; }
const uiImgs = {};
for (const k in FILE) {
    const p = path.join(IMGROOT, FILE[k]);
    if (!fs.existsSync(p)) { console.log('缺图跳过', FILE[k]); continue; }
    const s = pngSize(p);
    uiImgs[k] = { __ok: true, width: s.w, height: s.h, __src: p };
}
const BG = path.join(IMGROOT, 'ui_menu_bg@v2.png');
const menuBgImg = fs.existsSync(BG) ? { __ok: true, width: 1080, height: 1920, __src: BG } : null;

// ---- 抽取源码段 ----
const ladder = cut('const LADDER = [', '];', 'LADDER') + '];';
const quality = cut('const QUALITY = [', '];', 'QUALITY') + '];';
const bgSeg = cut('function drawMenuBg() {', '// 整图拉伸绘制', 'drawMenuBg');
const rrSeg = cut('function rr(x, y, w, h, r) {', 'function drawButton(b, primary) {', 'rr');
const btnSeg = cut('function drawButton(b, primary) {', '\nfunction ', 'drawButton');
const d9Seg = cut('function drawSlice9(k, x, y, w, h, ml, mt, mr, mb) {', '// 按钮按压态跟踪', 'drawSlice9');
const gridSeg = cut('const MENU_M = 14, MENU_G = 8;', 'function menuButtons() {', 'D 栅格');
const menuBtnSeg = cut('function menuButtons() {', '\nfunction ', 'menuButtons');
const settingSeg = cut('const EULA = [', '// 图鉴滚动（D §12-1', '设置页+协议页');
const palSeg = cut('const PAL = {', '// 单条绘制：槽 + 填充', 'PAL');
const clipSeg = cut('function clipToWidth(text, maxW, size, weight) {', '\nfunction ', 'clipToWidth');
const gearSeg = cut('function menuGearRect() {', '\nfunction drawMenu() {', '齿轮');
const drawMenuSeg = cut('function drawMenu() {', '\nfunction ', 'drawMenu');
const levelCfgSeg = cut('function levelCfg(n) {', '\nfunction ', 'levelCfg');

const code = `
const ctx = __ctx, uiImgs = __imgs, menuBgImg = __bg;
const screenWidth = __W, screenHeight = __H;
const player = __player, SHOW_FREE_MODES = false, DIFFICULTY = __diff;
const GAME_INFO = __info;
const pressedLabel = __pl;
const uiButtons = [];
const fmtMoney = __fmt, dayKey = __day;
const HUD_DY = __huddy, SCENE = __scene;
const IS_WX = false, wx = {};
const toastMsg = { text: '' };
${palSeg}
${clipSeg}
${gridSeg}
${settingSeg}
${quality}
${ladder}
${levelCfgSeg}
function drawSlice(k, x, y, w, h) { const im = uiImgs[k]; if (!im || !im.__ok) return false; ctx.drawImage(im, x, y, w, h); return true; }
${rrSeg}
${btnSeg}
${d9Seg}
${bgSeg}
function fitText(text, x, y, maxWidth, size, weight) {
    let s = size; const w = weight ? weight + ' ' : '';
    ctx.font = w + s + 'px sans-serif';
    while (ctx.measureText(text).width > maxWidth && s > 10) { s -= 1; ctx.font = w + s + 'px sans-serif'; }
    ctx.fillText(String(text), x, y, maxWidth);
}
${menuBtnSeg}
${gearSeg}
${drawMenuSeg}
if (SCENE === 'setting') drawSetting(); else if (SCENE === 'eula') drawEula(); else drawMenu();
`;
const names = ['__ctx', '__imgs', '__bg', '__W', '__H', '__player', '__diff', '__info', '__pl', '__fmt', '__day', '__huddy', '__scene'];
const vals = [ctx, uiImgs, menuBgImg, W, H,
    { coins: 1234567, gems: 128, dropBuff: 10, level: 4, dailyLast: '', bestValue: {}, codex: { w1: 3 } },
    [{ name: '轻松', desc: '9×9 · 10 雷' }, { name: '标准', desc: '12×12 · 20 雷' }, { name: '硬核', desc: '16×16 · 54 雷' }],
    { name: '制霸新手村的骷髅怪', version: '5.9.3', developer: '郭晓宇', email: 'firecser@163.com', icp: '' }, null,
    (v) => '¥' + (v >= 10000 ? (v / 10000).toFixed(2) + '万' : String(v)),
    () => '2026-12-13', 0, SCENE];
new Function(...names, code)(...vals);

fs.writeFileSync(path.join(ROOT, 'QA', OUT), JSON.stringify({ W, H, ops }, null, 0), 'utf8');
console.log(SCENE + ' W=' + W, 'H=' + H, 'ops=' + ops.length);
