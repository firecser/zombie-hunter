// QA/check_wrap_v592.js —— 中文折行禁则自检（制作人侧，不复用设计师的 check_eula.js）
//
// 背景：v5.9.1 的 wrapLines 是逐字断行 + 禁则并入一次，遇到连排禁则「）。」会漏，
//       375 上第四节必然出现行首「。」（§49.1）。改了字簇法后，本脚本守着三条性质。
//
// 为什么不用真实字宽：本机没有 node-canvas。所以用「合成度量」跑三种字体假设，
// 只要结构正确，断点落哪儿都不该违规 —— 这比拿一种字体测一次更强。
//
// 用法：node QA/check_wrap_v592.js

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'game copy.js');
const src = fs.readFileSync(SRC, 'utf8');

const fnSrc = (src.match(/function wrapLines\(text, maxW, size\) \{[\s\S]*?\n\}/) || [''])[0];
if (!fnSrc) { console.log('✗ 源码里找不到 wrapLines'); process.exit(1); }

const eulaSeg = (src.match(/const EULA = \[[\s\S]*?\n\];/) || [''])[0];
if (!eulaSeg) { console.log('✗ 源码里找不到 EULA'); process.exit(1); }
const EULA = new Function(eulaSeg + '; return EULA;')();

const NO_HEAD = '，。、；：？！）〕〉》」』】%,.;:?!)';
const NO_TAIL = '（〔〈《「『【(';

// 三种字体假设：等宽 / 中英混排（英文半宽）/ 厂商 ROM（整体宽 7.7%）
const METRICS = {
    uniform: (ch) => 13,
    mixed: (ch) => (/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch) ? 13 : 6.5),
    romWide: (ch) => (/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch) ? 14 : 7)
};

const WIDTHS = [320, 360, 375, 390, 414, 428, 460];
const COLS = (w) => w - 56;          // 正文列宽 = W − 56（与 drawEula 一致）

function makeFn(measure) {
    const ctx = { font: '', measureText: (t) => ({ width: [...String(t)].reduce((a, c) => a + measure(c), 0) }) };
    return new Function('ctx', fnSrc + '; return wrapLines;')(ctx);
}

let fail = 0, totalLines = 0, cases = 0;
const detail = [];

for (const mk of Object.keys(METRICS)) {
    const f = makeFn(METRICS[mk]);
    for (const W of WIDTHS) {
        const maxW = COLS(W);
        let head = 0, tail = 0, over = 0, blank = 0, lines = 0;
        const samples = [];
        for (const seg of EULA) {
            if (seg.h) continue;
            const ls = f(seg.b, maxW, 13);
            lines += ls.length;
            for (const l of ls) {
                if (!l) { blank++; continue; }
                if (NO_HEAD.includes(l[0])) { head++; if (samples.length < 2) samples.push('行首「' + l.slice(0, 10) + '…」'); }
                if (NO_TAIL.includes(l[l.length - 1])) { tail++; if (samples.length < 2) samples.push('行尾「…' + l.slice(-10) + '」'); }
                const w = [...l].reduce((a, c) => a + METRICS[mk](c), 0);
                if (w > maxW + 0.01) { over++; if (samples.length < 2) samples.push('超宽 ' + (w - maxW).toFixed(1) + 'px'); }
            }
        }
        totalLines += lines; cases++;
        if (head || tail || over || blank) {
            fail++;
            detail.push(`  ✗ ${mk}/${W}  行首${head} 行尾${tail} 超宽${over} 空行${blank}  ${samples.join(' ')}`);
        }
    }
}

console.log(`wrapLines 禁则自检：${Object.keys(METRICS).length} 种度量 × ${WIDTHS.length} 档屏宽 × EULA 全文 = ${totalLines} 行`);
console.log(fail ? detail.join('\n') : '  ✓ 全部通过（行首标点 0 / 行尾开括号 0 / 单行超宽 0 / 空行 0）');

// 反向验证：把旧的逐字实现拿来跑，必须能复现 375 的漏 —— 否则这说明「测不出来」，不是「已修好」
const OLD = `function wrapLines(text, maxW, size) {
    ctx.font = size + 'px sans-serif';
    const NO_HEAD = '${NO_HEAD}';
    const out = []; let cur = '';
    for (const ch of String(text)) {
        if (ctx.measureText(cur + ch).width > maxW && cur) {
            if (NO_HEAD.includes(ch)) { out.push(cur + ch); cur = ''; continue; }
            out.push(cur); cur = ch;
        } else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
}`;
let reproduced = 0;
for (const mk of Object.keys(METRICS)) {
    const ctx = { font: '', measureText: (t) => ({ width: [...String(t)].reduce((a, c) => a + METRICS[mk](c), 0) }) };
    const f = new Function('ctx', OLD + '; return wrapLines;')(ctx);
    for (const W of WIDTHS) {
        for (const seg of EULA) {
            if (seg.h) continue;
            if (f(seg.b, COLS(W), 13).some(l => l && NO_HEAD.includes(l[0]))) reproduced++;
        }
    }
}
console.log(reproduced
    ? `  ✓ 反向验证：同一套度量下旧实现复现 ${reproduced} 处行首标点（说明本自检有判别力，不是假绿）`
    : '  ✗ 反向验证失败：旧实现也全过 → 本自检测不出问题，不能作为证据');

if (fail || !reproduced) process.exit(1);
