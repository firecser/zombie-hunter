# -*- coding: utf-8 -*-
"""把 verify_v585.js 从 v584 升级：换图、版本号、md5 改 manifest 基线、追加 v5.8.5 断言。
用 index 定位而非长串匹配，避免转义/编码坑。"""
p = 'verify_v585.js'
s = open(p, encoding='utf-8').read()

# 1) 文件头注释
s = s.replace('verify_v584.js', 'verify_v585.js', 1)

# 2) track@v2 -> v3（三处，全是 ASCII）
s = s.replace("ui_battle_bar_track@v2.png", "ui_battle_bar_track@v3.png")
s = s.replace("'六张条全部指向 @v2 槽 / @v3 填充", "'六张条全部指向 @v3 槽 / @v3 填充")

# 3) 版本断言
s = s.replace("ok(/version: '5\\.8\\.4'/.test(txt), 'GAME_INFO.version = 5.8.4');",
              "ok(/version: '5\\.8\\.5'/.test(txt), 'GAME_INFO.version = 5.8.5');")

# 4) md5 块：从 `const crypto = require('crypto');` 所在 IIFE 起，到其后的 `})();` 止
start_marker = "    const crypto = require('crypto');"
i = s.index(start_marker)
# 回退到该 IIFE 开头
head = s.rindex('(function () {', 0, i)
tail = s.index('})();', i) + len('})();')
new_block = """(function () {
    // v5.8.5：基线从「设计师目录的当前字节」改成「我入库时刻的字节（QA/slice_manifest.json）」。
    // 理由：她原地重导出会改写同名文件（本轮 ui_btn_outline@v1 1693→1692，20px 差 ≤3），
    // 拿她的目录当基线 = 让她的编辑动作决定我上线版本的完整性，方向错了。
    const crypto = require('crypto');
    const man = JSON.parse(fs.readFileSync(path.join(__dirname, 'QA/slice_manifest.json'), 'utf8'));
    let bad = 0, n = 0, drift = [];
    for (const f in man.files) {
        const a = path.join(__dirname, 'images/ui', f);
        if (!fs.existsSync(a)) { console.log('    本地缺失:', f); bad++; continue; }
        const ha = crypto.createHash('md5').update(fs.readFileSync(a)).digest('hex');
        n++; if (ha !== man.files[f]) { console.log('    本地资产被改动:', f); bad++; }
        const b = path.join(DELIV, f);
        if (fs.existsSync(b)) {
            const hb = crypto.createHash('md5').update(fs.readFileSync(b)).digest('hex');
            if (hb !== man.files[f]) drift.push(f);
        }
    }
    ok(bad === 0, '上线资产与基线清单逐字节一致（已核 ' + n + ' 张，基线 = 入库时刻字节）');
    if (drift.length) console.log('    [!] 交付目录已原地改稿（需 bump @vN 才可入库）: ' + drift.join(', '));
})();"""
s = s[:head] + new_block + s[tail:]

extra = r"""console.log('== v5.8.5 新增：设计师 39 三条裁定落码 ==');
ok(/ui_battle_bar_track@v3\.png/.test(txt), '条槽换 @v3（v2 暗底 1.02:1 不可见，v3 下缘受光 3.48:1）');
ok(/function mixHex\(a, b, t\)/.test(txt) && /function valueColor\(rate\) \{ return mixHex\(guaranteeColor\(rate\), PAL\.paper, 0\.55\); \}/.test(txt),
   '数值色 = mix(档位色, 宣纸, 55%)，单点函数（条仍用原档位色，数字用提亮档）');
(function () {
    // 复算三档提亮色对玄黑底的对比度，防"改了 t 却没人发现"
    const badge = { r: '#844337', y: '#957A46', g: '#D8C8A9' };
    const mix = (a, b, t) => {
        const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16), h = (x, sh) => (x >> sh) & 255;
        return [16, 8, 0].map(sh => Math.round(h(na, sh) * (1 - t) + h(nb, sh) * t));
    };
    const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const Lf = rgb => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
    const cr = (a, b) => { const x = Lf(a), y = Lf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const ink = [28, 36, 30], paper = [237, 231, 216], exp = { r: 6.37, y: 7.96, g: 11.37 };
    let bad = 0;
    for (const k in exp) {
        const got = cr(mix(badge[k], paper, 0.55), ink);
        if (Math.abs(got - exp[k]) > 0.2) { console.log('    ' + k + ' 提亮后 ' + got.toFixed(2) + ' != ' + exp[k]); bad++; }
    }
    ok(bad === 0, '三档数值色对玄黑底 6.37 / 7.96 / 11.37，全部过 13px 文字 4.5:1 底线');
})();
ok(/globalAlpha = dim\('洞察'\) \* \(n > 0 \? 1 : 0\.79\)/.test(txt), '洞察底图压到 0.79（描边 3.09:1 >= 非文字组件 3:1；旧 0.45 只有 1.86:1）');
ok(/globalAlpha = dim\('洞察'\) \* \(n > 0 \? 1 : 0\.62\)/.test(txt), '洞察图标/文字单独 0.62（宣纸 5.82:1 / 金 3.66:1），不与底图共用 alpha');
ok((txt.match(/dim\('洞察'\)/g) || []).length === 2, '洞察分两层各存一次 globalAlpha（压暗语义正确，无第三处漏压）');
ok(!/n > 0 \? 1 : 0\.45/.test(txt), '旧的 45% 整颗压彻底清除（不留两套口径）');
ok(!/ctx\.fillStyle = rc;[\s\S]{0,120}?Math\.round\(rate \* 100\)/.test(txt), '保底数值不再直接用条端点色（rc 只留给 fallback 与条）');
"""
marker = "console.log('== 结论 ==');"
i = s.index(marker)
s = s[:i] + extra + s[i:]

open(p, 'w', encoding='utf-8', newline='').write(s)
print('patched OK, lines', s.count('\n') + 1)
