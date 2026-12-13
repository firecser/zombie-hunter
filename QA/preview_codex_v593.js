// QA/preview_codex_v593.js — 从源码抽取「图鉴」绘制代码并真实执行，导出绘制指令。
// 用途：商店素材里的「图鉴 20/20」截图（发行 §51 的 P0 之一），必须是跑代码本体，不是另画一版。
// 用法：GAME_SRC=QA/_src_v593.js node QA/preview_codex_v593.js [W] [H] [out.json]
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = process.env.GAME_SRC || 'game copy.js';
const txt = fs.readFileSync(path.join(ROOT, SRC), 'utf8');
const W = Number(process.argv[2] || 375), H = Number(process.argv[3] || 812);
const OUT = process.argv[4] || 'out_codex.json';

function cut(a, b, label) {
    const i = txt.indexOf(a);
    if (i < 0) throw new Error('找不到起点: ' + label);
    const j = txt.indexOf(b, i);
    if (j < 0) throw new Error('找不到终点: ' + label);
    return txt.slice(i, j);
}

// 按大括号配平取函数体（drawCodex 后面紧跟的不是 function，不能用 indexOf('\nfunction ')）
function fnBody(sig) {
    const i = txt.indexOf(sig);
    if (i < 0) throw new Error('找不到函数: ' + sig);
    let d = 0, started = false;
    for (let k = i; k < txt.length; k++) {
        const c = txt[k];
        if (c === '{') { d++; started = true; }
        else if (c === '}') { d--; if (started && d === 0) return txt.slice(i, k + 1); }
    }
    throw new Error('大括号未配平: ' + sig);
}

function block(startPat, label) {
    const i = txt.indexOf(startPat);
    if (i < 0) throw new Error('找不到: ' + label);
    const j = txt.indexOf('\n};', i);
    if (j < 0) throw new Error('找不到结束: ' + label);
    return txt.slice(i, j + 3);
}

// ---- 记录型 ctx（与 preview_menu 同源）----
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
        // v5.9.3 修：clip 必须对图片生效，否则列表滚动后滚出视野的行仍会画到标题区
        let sx, sy, sw, sh, dx, dy, dw, dh;
        if (arguments.length >= 9) { sx = a; sy = b; sw = c; sh = d; dx = e; dy = f; dw = g; dh = h; }
        else { sx = 0; sy = 0; sw = im.width; sh = im.height; dx = a; dy = b; dw = c; dh = d; }
        if (st.clip && dw > 0 && dh > 0) {
            const cl = st.clip;
            const x0 = Math.max(dx, cl.x), x1 = Math.min(dx + dw, cl.x + cl.w);
            const y0 = Math.max(dy, cl.y), y1 = Math.min(dy + dh, cl.y + cl.h);
            if (x1 <= x0 || y1 <= y0) return;
            const kx = sw / dw, ky = sh / dh;
            sx += (x0 - dx) * kx; sw = (x1 - x0) * kx;
            sy += (y0 - dy) * ky; sh = (y1 - y0) * ky;
            dx = x0; dw = x1 - x0; dy = y0; dh = y1 - y0;
        }
        ops.push({ op: 'img', src: im.__src, sx, sy, sw, sh, dx, dy, dw, dh, alpha: st.alpha });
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

// ---- 切图：直接从源码的 UI_SLICES 解析，key → 真实文件（不手抄清单，避免漏项）----
const slicesSrc = block('const UI_SLICES = {', 'UI_SLICES');
const SLICES = new Function(slicesSrc.replace('const UI_SLICES =', 'return'))();
console.log('UI_SLICES 解析:', Object.keys(SLICES).length, '项');
parameters: {
    // no-op，保留结构清晰
}
function pngSize(p) { const b = fs.readFileSync(p); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; }
const uiImgs = {};
let missing = [];
for (const k in SLICES) {
    const p = path.join(ROOT, SLICES[k]);
    if (!fs.existsSync(p)) { missing.push(k); continue; }
    const s = pngSize(p);
    uiImgs[k] = { __ok: true, width: s.w, height: s.h, __src: p };
}
if (missing.length) console.log('缺图:', missing.join(', '));

// ---- 抽取源码段 ----
const quality = cut('const QUALITY = [', '];', 'QUALITY') + '];';
const itemsSeg = cut('const ITEMS = [', '];', 'ITEMS') + '];';
const iconMap = cut('const ICON_BY_ID = {', '};', 'ICON_BY_ID') + '};';
const palSeg = cut('const PAL = {', '// 单条绘制：槽 + 填充', 'PAL');
const clipSeg = cut('function clipToWidth(text, maxW, size, weight) {', '\nfunction ', 'clipToWidth');
const rrSeg = cut('function rr(x, y, w, h, r) {', 'function drawButton(b, primary) {', 'rr');
const btnSeg = cut('function drawButton(b, primary) {', '\nfunction ', 'drawButton');
const d9Seg = cut('function drawSlice9(k, x, y, w, h, ml, mt, mr, mb) {', '// 按钮按压态跟踪', 'drawSlice9');
const iconSeg = cut('function drawItemIcon(id, cx, cy, u, col) {', '\nfunction ', 'drawItemIcon');
const codexSeg = cut('// 图鉴滚动（D §12-1', 'function drawCodex() {', '图鉴滚动头');
const codexFn = fnBody('function drawCodex() {');
const codexBtn = cut('function codexButtons() {', '\nfunction ', 'codexButtons');

const code = `
const ctx = __ctx, uiImgs = __imgs;
const screenWidth = __W, screenHeight = __H;
const player = __player, pressedLabel = null, uiButtons = [];
const HUD_DY = 0;
const fmtMoney = __fmt;
${palSeg}
${clipSeg}
${quality}
${itemsSeg}
${iconMap}
${codexSeg}
${codexFn}
${codexBtn}
${rrSeg}
${btnSeg}
${d9Seg}
${iconSeg}
function drawSlice(k, x, y, w, h) { const im = uiImgs[k]; if (!im || !im.__ok) return false; ctx.drawImage(im, x, y, w, h); return true; }
function fitText(text, x, y, maxWidth, size, weight) {
    let s = size; const w = weight ? weight + ' ' : '';
    ctx.font = w + s + 'px sans-serif';
    while (ctx.measureText(text).width > maxWidth && s > 10) { s -= 1; ctx.font = w + s + 'px sans-serif'; }
    ctx.fillText(String(text), x, y, maxWidth);
}
const menuSafeRight = () => screenWidth - 14;
codexScroll = __scroll;   // 0 = 顶部；9999 = 由 drawCodex 内部 clamp 到底部
drawCodex();
`;
const names = ['__ctx', '__imgs', '__W', '__H', '__player', '__fmt', '__scroll'];
const codexAll = {};
const ITEMS = new Function(itemsSeg + '; return ITEMS;')();
for (const it of ITEMS) codexAll[it.id] = 1;    // 商店图要「全解锁 20/20」

const vals = [ctx, uiImgs, W, H,
    { coins: 1234567, gems: 128, dropBuff: 10, codex: codexAll },
    (v) => {
        const n = Math.round(Number(v) || 0);
        if (Math.abs(n) >= 100000000) return '¥' + (n / 100000000).toFixed(2) + '亿';
        if (Math.abs(n) >= 10000) return '¥' + (n / 10000).toFixed(2) + '万';
        return '¥' + n;
    }, Number(process.env.SCROLL_BOTTOM ? 9999 : 0)];
new Function(...names, code)(...vals);

fs.writeFileSync(path.join(ROOT, 'QA', OUT), JSON.stringify({ W, H, ops }, null, 0), 'utf8');
console.log('codex W=' + W, 'H=' + H, 'ops=' + ops.length, 'ITEMS=' + ITEMS.length);
