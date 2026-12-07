// verify_v530.js — v5.3.0 B1 冻结切图接入 + B4 层序/时序确认 校验
// 校验：切图清单 20 项路径与文件、版本号、九宫格/整图绘制、按钮按压态、条内容带对齐、
//       结算面板/金额底板/战利品行两态、徽章底环 q0..q5、错峰 150ms、双层绘制顺序、预载调用。
// 用法：node verify_v530.js ["game copy.js"|"game.js"]
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, process.argv[2] || 'game copy.js');
const txt = fs.readFileSync(SRC, 'utf8');

let pass = 0, fail = 0;
function ok(cond, msg) {
    if (cond) { pass++; console.log('  ✓ ' + msg); }
    else { fail++; console.log('  ✗ ' + msg); }
}

console.log('== 版本 ==');
ok(/version: '5\.3\.0'/.test(txt), "GAME_INFO.version === '5.3.0'");

console.log('== B1 切图清单（20 项）==');
const SLICES = [
    'ui_common_panel_default@v1.png', 'ui_common_panel_popup@v1.png',
    'ui_common_btn_primary_normal@v1.png', 'ui_common_btn_primary_press@v1.png', 'ui_common_btn_primary_disable@v1.png',
    'ui_common_btn_secondary_normal@v1.png', 'ui_common_btn_secondary_press@v1.png', 'ui_common_btn_secondary_disable@v1.png',
    'ui_battle_bar_track@v1.png', 'ui_battle_bar_ap@v1.png', 'ui_battle_bar_guarantee@v1.png',
    'ui_result_money_board@v1.png', 'ui_result_loot_row@v1.png', 'ui_result_loot_row_highlight@v1.png',
    'ui_battle_loot_badge_q0@v1.png', 'ui_battle_loot_badge_q1@v1.png', 'ui_battle_loot_badge_q2@v1.png',
    'ui_battle_loot_badge_q3@v1.png', 'ui_battle_loot_badge_q4@v1.png', 'ui_battle_loot_badge_q5@v1.png'
];
ok(/const UI_SLICES = \{/.test(txt), '存在 UI_SLICES 清单');
ok((txt.match(/images\/ui\/ui_/g) || []).length === 20, '清单恰好引用 20 张 images/ui/ui_*.png');
let missing = 0;
for (const f of SLICES) if (!fs.existsSync(path.join(__dirname, 'images/ui', f))) { console.log('    缺失文件:', f); missing++; }
ok(missing === 0, 'images/ui/ 下 20 张 PNG 全部在工程内');

console.log('== 加载与兜底 ==');
ok(/function createUiImage\(\) \{[\s\S]*?const factory = wx\.createImage; return factory\(\);/.test(txt), '间接 wx.createImage 规避开发者工具静态扫描（legacy 同源模式）');
ok(/function drawSlice9\(/.test(txt) && /function drawSlice\(/.test(txt), 'drawSlice（整图）与 drawSlice9（九宫格）均在');
ok(/im\.__ok/.test(txt), 'onload __ok 标记，未就绪走 fallback');
ok(/loadUiSlices\(\);\s*\/\/ v5\.3\.0/.test(txt), '首次进入预载 loadUiSlices()');

console.log('== 按钮三态 ==');
ok(/const st = b\.disabled \? 'disable' : \(pressedLabel === b\.label \? 'press' : 'normal'\);/.test(txt), 'normal/press/disable 三态选择（disable 优先）');
ok(/uiButtons\.push\(b\);/.test(txt) && /function hitUiButton\(/.test(txt), '按钮每帧登记 + 触摸命中 hitUiButton');
ok(/pressedLabel = hb \? hb\.label : null;/.test(txt), 'WX onTouchStart 记录按压态');
ok(/drawSlice9\(img, b\.x, b\.y, b\.w, b\.h, 16, 12, 16, 16\)/.test(txt), '按钮九宫格 16/12/16/16（参数表）');
ok(/label: '宝箱', disabled: player\.dailyLast === new Date\(\)\.toDateString\(\)/.test(txt), '每日宝箱已领 → disable 态');

console.log('== HUD 双条 ==');
ok(/drawSlice9\('bar_track', 12, 118, screenWidth - 24, 16, 4, 2, 4, 2\)/.test(txt), '行动力条 track 九宫格 4/2/4/2');
ok(/drawSlice9\('bar_track', 12, by, bw, bh, 4, 2, 4, 2\)/.test(txt), '保底条 track 九宫格 4/2/4/2');
ok(/ctx\.fillStyle = sc; rr\(16, 122,/.test(txt), '行动力填充对齐内容带 y=122（track y118+4，批注 14.4-2）');
ok(/ctx\.fillStyle = rc; rr\(16, by \+ 4,/.test(txt), '保底填充对齐内容带 by+4');
ok(/ctx\.fillStyle = sc; rr\(16, 122, Math\.max\(12, \(screenWidth - 32\) \* sp\), 8, 4\)/.test(txt), '行动力填充保留动态色（越少越红）');
ok(/ctx\.fillStyle = rc; rr\(16, by \+ 4, Math\.max\(12, \(bw - 8\) \* rate\), 8, 4\)/.test(txt), '保底填充保留动态色（红→绿）');

console.log('== 结算页 ==');
ok(/drawSlice9\('panel_popup', screenWidth \/ 2 - 190, screenHeight \/ 2 - 200,/.test(txt), '结算底板复用 panel_popup（参数表 4-4）');
ok(/const panelBottom = rb\.length \? rb\[rb\.length - 1\]\.y \+ rb\[rb\.length - 1\]\.h \+ 16/.test(txt), '面板底边随按钮栈动态伸展');
ok(/drawSlice9\('money_board', screenWidth \/ 2 - 140, screenHeight \/ 2 \+ 34, 280, 56, 12, 12, 12, 12\)/.test(txt), '金额底板 280×56 九宫格 12/12/12/12');
ok(/drawSlice9\(it\.keep \? 'loot_row_hl' : 'loot_row'/.test(txt), '战利品行两态：保住=highlight 绿、被抢=常态灰（参数表 6-2）');
ok(/ry \+= 24/.test(txt) && /screenHeight \/ 2 - 92/.test(txt), '行高 24 起始 -92 对齐行底板');

console.log('== 补给面板 / Toast ==');
ok(/drawSlice9\('panel_popup', screenWidth \/ 2 - 170, screenHeight \/ 2 - 120, 340, 290, 12, 12, 12, 12\)/.test(txt), '补给弹层复用 panel_popup');
ok(/drawSlice9\('panel_default', screenWidth \/ 2 - 130, 100, 260, 40, 8, 8, 8, 8\)/.test(txt), 'toast 底板 panel_default 九宫格 8/8/8/8');

console.log('== B4 层序与时序 ==');
ok(/const FX_STAGGER_MS = 150;/.test(txt), 'FX_STAGGER_MS = 150（规格 120–180ms 取中值）');
ok(/const born = now \+ \(type === 'item' \? FX_STAGGER_MS : 0\);/.test(txt), '徽章 born 延后 150ms、骷髅立即');
ok(/until: born \+ dur/.test(txt), '驻留时长从可见起点起算（2200/2600 不变）');
ok(/const passes = opts\.mineOnly \? \['mine'\] : \['item', 'mine'\];/.test(txt), '两遍绘制：先徽章层（L3 下层）后骷髅层（L3 上层）');
ok(/if \(age < 0\) continue;/.test(txt), '错峰期未弹入帧跳过');
ok(/const B = Math\.min\(22, s \* FX_MAX_RATIO\);/.test(txt), '徽章外径 min(22 逻辑, 格子×0.72)——72% 约束优先');
ok(/const bx = x \+ s \/ 2 - 2 - R, by = y \+ s \/ 2 - 2 - R;/.test(txt), '徽章右下角定位（格心 → 右下内缩 2px）');
ok(/drawSlice\('badge_q' \+ f\.q, bx - R, by - R, R \* 2, R \* 2\)/.test(txt), '徽章底环 q0..q5 切图（品质一一对应）');
ok(/drawItemIcon\(f\.id, bx, by, R \* 0\.62/.test(txt), '装备图形叠环内（半尺寸≈环内径）');
ok(/全部 source-over \+ globalAlpha/.test(txt), '混合模式确认：source-over + globalAlpha（注释登记）');

console.log('== 结论 ==');
console.log(`  通过 ${pass} / 失败 ${fail}`);
process.exit(fail ? 1 : 0);
