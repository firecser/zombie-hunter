// QA/check_result_geom.js — 结算页几何自检：从导出的绘制指令判「越界 / 重叠 / 出框」。
// 不信任肉眼：把「文字互压」「文字跑出面板」「按钮间距不足」变成可复跑的判定。
// 用法：node QA/check_result_geom.js out_result_lose.json [out_result_evac.json ...]
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let fail = 0;

function cjkWidth(t, size) {
    let w = 0;
    for (const ch of t) {
        if (/[\u2e80-\u9fff\uff00-\uffef]/.test(ch)) w += size;
        else if (ch === ' ') w += size * 0.28;
        else w += size * 0.56;
    }
    return w;
}
function sizeOf(font) { const m = /(\d+(?:\.\d+)?)px/.exec(font); return m ? +m[1] : 13; }

for (const file of process.argv.slice(2)) {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'QA', file), 'utf8'));
    const W = d.W, H = d.H, L = d.layout, ops = d.ops, tag = d.MODE + ' ' + W + 'x' + H;
    const bad = [];

    if (!L) { console.log('✗', tag, '缺少 layout'); fail++; continue; }

    // ① 面板在屏内（上 16 起、下留 32）
    if (L.PY < 16) bad.push(`面板顶 ${L.PY.toFixed(1)} < 16`);
    if (L.PY + L.PH > H - 32 + 0.5) bad.push(`面板底 ${(L.PY + L.PH).toFixed(1)} > ${H - 32}`);
    if (L.PX < 12) bad.push(`面板左 ${L.PX.toFixed(1)} < 12`);

    const padB = L.tut ? 30 : (L.compact ? 12 : 18);   // C 稿底部留白 30，B 是 PADT
    // ② 面板高 = 最后一颗按钮底 + 底部内边距（内容驱动，不多不少）
    if (L.btns.length) {
        const last = L.btns[L.btns.length - 1];
        const cap = last.y + last.h + padB;
        if (Math.abs(cap - (L.PY + L.PH)) > 0.6) bad.push(`面板高与内容不符：cap=${cap.toFixed(1)} PH 底=${(L.PY + L.PH).toFixed(1)}`);
    }

    // ③ 按钮：横向不越面板、纵向间距 ≥ 8、宽度 ≥ 88
    for (let i = 0; i < L.btns.length; i++) {
        const b = L.btns[i];
        if (b.x < L.PX + 8 || b.x + b.w > L.PX + L.PW - 8) bad.push(`按钮 ${b.label} 越面板横界`);
        if (b.w < 88) bad.push(`按钮 ${b.label} 宽 ${b.w} < 88`);
        if (b.h < 44) bad.push(`按钮 ${b.label} 高 ${b.h} < 44`);
        if (i > 0) {
            const gap = b.y - (L.btns[i - 1].y + L.btns[i - 1].h);
            if (gap < 8 - 0.01) bad.push(`按钮间距 ${gap.toFixed(1)} < 8`);
        }
        const bottom = b.y + b.h + padB;
        if (Math.abs(bottom - (L.PY + L.PH)) > 0.6 && i === L.btns.length - 1) bad.push(`末颗按钮底 ${bottom.toFixed(1)} ≠ 面板底`);
    }

    // ④ 文字 bbox：不出面板、互相不压
    const texts = [];
    for (const op of ops) {
        if (op.op !== 'text') continue;
        const s = sizeOf(op.font), w = cjkWidth(op.t, s);
        let x0 = op.x;
        if (op.align === 'center') x0 = op.x - w / 2;
        else if (op.align === 'right') x0 = op.x - w;
        texts.push({ t: op.t, x0, x1: x0 + w, y: op.y, s, size: s });
    }
    const innerL = L.PX + 6, innerR = L.PX + L.PW - 6;
    for (const t of texts) {
        if (L.tut && t.t === '教学完成！') continue;
        if (t.x0 < innerL - 1 || t.x1 > innerR + 1) {
            // 标题/副标题/按钮文字允许贴到内容边，超出面板内沿才算错
            if (t.x0 < L.PX || t.x1 > L.PX + L.PW) bad.push(`文字越面板：${JSON.stringify(t.t)} [${t.x0.toFixed(1)},${t.x1.toFixed(1)}]`);
        }
    }
    for (let i = 0; i < texts.length; i++) {
        for (let j = i + 1; j < texts.length; j++) {
            const a = texts[i], b = texts[j];
            if (Math.abs(a.y - b.y) > Math.max(a.s, b.s) * 0.55) continue;   // 不同行
            const ov = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
            if (ov > 1.5) bad.push(`文字重叠 ${JSON.stringify(a.t)} × ${JSON.stringify(b.t)} 重叠 ${ov.toFixed(1)}px`);
        }
    }

    // ⑤ × 热区在面板内、不与标题带重叠
    if (L.close) {
        const c = L.close;
        if (c.x < L.PX || c.x + c.w > L.PX + L.PW || c.y < L.PY) bad.push('× 热区越面板');
        if (c.w < 44 || c.h < 44) bad.push('× 热区 < 44');
        const titleY = L.titleB;
        if (Math.abs(c.cy - titleY) < 14 && c.cx < L.PX + L.PW - 60) bad.push('× 与标题带相撞');
    }

    // ⑥ 清单行距与行内三段（名称右端 / 原价右端 / 现价右端）不互相压
    if (L.listOn && L.rows > 0) {
        const rowTexts = texts.filter(t => t.y > L.listY - 2 && t.y < L.listY + L.rows * 26 + 24);
        for (let i = 0; i < rowTexts.length; i++) {
            for (let j = i + 1; j < rowTexts.length; j++) {
                const a = rowTexts[i], b = rowTexts[j];
                if (Math.abs(a.y - b.y) > 4) continue;
                const ov = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
                if (ov > 1) bad.push(`清单同行相压 ${JSON.stringify(a.t)} × ${JSON.stringify(b.t)} ${ov.toFixed(1)}px`);
            }
        }
    }

    if (bad.length) {
        console.log('✗', tag);
        bad.slice(0, 12).forEach(m => console.log('    ' + m));
        fail++;
    } else {
        console.log('✓', tag, `面板 ${L.PW}×${L.PH.toFixed(0)} @ (${L.PX.toFixed(1)},${L.PY.toFixed(0)})  行 ${L.rows}/${L.totalItems}  钮 ${L.NBTN}`);
    }
}
console.log(fail === 0 ? '\n几何自检全部通过' : `\n几何自检失败 ${fail} 份`);
process.exit(fail === 0 ? 0 : 1);
