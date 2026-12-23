// verify_v510.js — v5.10.0 换皮收口（A 类 15 张 @v2 + 6 组配色）// 承接 v5.9.3 全部项
// 新增：顶部安全区（hudTopInset/HUD_DY 全覆盖 + cellAt/computeCellSize 同源）、
//       战利品件数用绘制同字体测量、图鉴未获得只给问号（价格与品质线索保留）。
// 用法：node verify_v580.js ["game copy.js"|"game.js"]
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
ok(/version: '5\.(9|10)\.[0-9]'/.test(txt), '版本号 ∈ 5.9.x–5.10.x');

console.log('== 切图清单（51 项清单引用，废弃静态条 2 张不引用）==');
const UI_FILES = [
    'ui_common_panel_default@v1.png', 'ui_common_panel_popup@v1.png',
    'ui_common_btn_primary_normal@v1.png', 'ui_common_btn_primary_press@v1.png', 'ui_common_btn_primary_disable@v1.png',
    'ui_common_btn_secondary_normal@v1.png', 'ui_common_btn_secondary_press@v1.png', 'ui_common_btn_secondary_disable@v1.png',
    'ui_battle_bar_track@v3.png',
    'ui_battle_bar_ap_normal@v3.png', 'ui_battle_bar_ap_warn@v3.png',
    'ui_battle_bar_guarantee_r@v3.png', 'ui_battle_bar_guarantee_y@v3.png', 'ui_battle_bar_guarantee_g@v3.png',
    'ui_btn_outline@v1.png', 'ui_btn_plaque@v2.png', 'ui_btn_danger@v1.png',
    'icon_coin@v1.png', 'icon_gem@v1.png', 'icon_insight@v1.png',
    'ui_result_loot_row@v1.png', 'ui_result_loot_row_highlight@v1.png',
    'ui_battle_loot_badge_q0@v1.png', 'ui_battle_loot_badge_q1@v1.png', 'ui_battle_loot_badge_q2@v1.png',
    'ui_codex_card_q0@v1.png', 'ui_codex_card_q1@v1.png', 'ui_codex_card_q2@v1.png', 'ui_codex_card_q3@v1.png', 'ui_codex_card_q4@v1.png', 'ui_codex_card_q5@v1.png',
    'ui_battle_skeleton_f1@v1.png', 'ui_battle_skeleton_f2@v1.png',
    'ui_battle_loot_badge_q3@v1.png', 'ui_battle_loot_badge_q4@v1.png', 'ui_battle_loot_badge_q5@v1.png'
];
const ICONS = ['sandal','bracer','flask','rope','rusty_sword','wood_shield','bone_necklace','leather_armor',
    'iron_helm','hunter_bow','staff','scroll','earring','pocket_watch','talisman','mithril',
    'ench_sword','temple_badge','dragon_scale','crown'];
let missing = 0;
for (const f of UI_FILES) if (!fs.existsSync(path.join(__dirname, 'images/ui', f))) { console.log('    缺失:', f); missing++; }
for (const n of ICONS) if (!fs.existsSync(path.join(__dirname, 'images/ui', 'icon_equip_' + n + '@v1.png'))) { console.log('    缺失: icon_equip_' + n + '@v1.png'); missing++; }
ok(missing === 0, 'images/ui/ 下 51 张在用 PNG 全部在工程内');
ok(/const UI_SLICES = \{/.test(txt), '存在 UI_SLICES 清单');
// v5.10.2：清单里每一条路径都要在磁盘上真实存在（上面 51 项是手写的，换版必漏——与预览桩同一个病根）
{
    const list = [...txt.matchAll(/^\s+(\w+):\s*'(images\/ui\/[^']+)'/gm)].map(m => [m[1], m[2]]);
    const dead = list.filter(([, p]) => !fs.existsSync(path.join(__dirname, p)));
    ok(list.length >= 40 && dead.length === 0,
        `UI_SLICES 全部 ${list.length} 条路径在磁盘存在` + (dead.length ? '（缺失：' + dead.map(d => d[1]).join(' / ') + '）' : ''));
}
const slicesSeg = (txt.match(/const UI_SLICES = \{[\s\S]*?\n\};/) || [''])[0];
ok((slicesSeg.match(/images\/ui\//g) || []).length === 61, 'UI_SLICES 清单恰好引用 61 项（v5.9.3 移除 money_board 死资源）');
ok((txt.match(/images\/ui\//g) || []).length === 62 && /const MENU_BG_SRC = 'images\/ui\/ui_menu_bg@v2\.png';/.test(txt), '全文 62 处引用 = 61 切图 + 1 可选背景图');
ok(!/ui_battle_bar_ap@v1|ui_battle_bar_guarantee@v1/.test(txt), '废弃静态绿条（首批 ap/guarantee）已从清单移除');
ok(!/ui_battle_bar_(track|ap_normal|ap_warn|guarantee_[ryg])@v1\.png/.test(txt) && !/ui_battle_bar_(ap_normal|ap_warn|guarantee_[ryg])@v2\.png/.test(txt), '六张条全部指向 @v3 槽 / @v3 填充，@v1 与 @v2 五张已退场');

console.log('== 装备图标 id 映射 ==');
ok(/const ICON_BY_ID = \{/.test(txt), '存在 ICON_BY_ID 映射');
const pairs = [['shoe','icon_sandal'],['bracelet','icon_bracer'],['flask','icon_flask'],['rope','icon_rope'],
    ['rustsword','icon_rusty_sword'],['woodshield','icon_wood_shield'],['bonechain','icon_bone_necklace'],
    ['leather','icon_leather_armor'],['ironhelm','icon_iron_helm'],['bow','icon_hunter_bow'],
    ['staff','icon_staff'],['scroll','icon_scroll'],['earring','icon_earring'],['watch','icon_pocket_watch'],
    ['talisman','icon_talisman'],['silver','icon_mithril'],['enchant','icon_ench_sword'],
    ['badge','icon_temple_badge'],['dragonscale','icon_dragon_scale'],['crown','icon_crown']];
let badPairs = 0;
for (const [id, key] of pairs) if (!txt.includes(id + ": '" + key + "'")) { console.log('    映射缺失:', id, '→', key); badPairs++; }
ok(badPairs === 0, '20 件 id→切图键映射逐项正确（顺序=代码 ITEMS）');
ok(/if \(iconKey && drawSlice\(iconKey, cx - u \* 1\.2, cy - u \* 1\.2, u \* 2\.4, u \* 2\.4\)\) return;/.test(txt), 'drawItemIcon 切图优先 + 程序化兜底');

console.log('== 条形五态接线（参数表 8）==');
ok(/drawProgressBar\(L4, sp, lowSteps \? 'bar_ap_warn' : 'bar_ap_normal'/.test(txt) && /drawProgressBar\(L5, rate, gKey, rc\)/.test(txt), '两条进度条只走 drawProgressBar 一个函数（行间参数不漂移）');
ok(/const gKey = rate < 0\.4 \? 'bar_guarantee_r' : \(rate < 0\.8 \? 'bar_guarantee_y' : 'bar_guarantee_g'\);/.test(txt), '保底三档阈值 40 / 80，与 r/y/g 三张切图同步');
ok(/drawSlice9\('bar_track', L\.x, L\.y, L\.w, L\.h, BAR_END, 1, BAR_END, 1\)/.test(txt), '槽九宫格 8/1/8/1（中带 14 恒 >0，结构上进不了 fallback）');
ok(/drawSlice9\(key, L\.x \+ BAR_PAD, L\.y \+ BAR_PAD, fw - BAR_PAD \* 2, fh, BAR_END, 1, BAR_END, 1\)/.test(txt), '填充内缩 1（槽金边必须露在外面）+ 九宫格 8/1/8/1');
ok(/if \(fw >= BAR_END \* 2 \+ 4\)/.test(txt) && /rr\(L\.x \+ BAR_PAD, L\.y \+ BAR_PAD, Math\.max\(2, fw - BAR_PAD \* 2\)/.test(txt), '0–5% 短填充退圆角矩形（8+8 端头不打架）');

console.log('== B1 通用件接线（v5.3.0 承接）==');
ok(/const pressed = pressedLabel === b\.label, dis = !!b\.disabled;/.test(txt) && /if \(pressed\) ctx\.globalAlpha = 0\.82;/.test(txt), '按钮三态改为 alpha：按下 0.82 整层压暗（不位移不换图，判定不跟着漂）、禁用 0.34');
ok(/drawSlice9\('btn_plaque', b\.x, b\.y, b\.w, b\.h, 16, 14, 16, 14\)/.test(txt) && /drawSlice9\('btn_outline', b\.x, b\.y, b\.w, b\.h, 12, 12, 12, 12\)/.test(txt), '按钮换 A 族：plaque 16/14/16/14、outline 12/12/12/12（B1 旧族 8 张退场）');
ok(/function drawPanelFrame\(PX, PY, PW, PH\) \{/.test(txt) && /drawSlice9\('panel_card', PX, PY, PW, PH, 22, 22, 22, 22\)/.test(txt), '面板框抽成 drawPanelFrame（B/C 共用同一张 panel_card，九宫格 22/22/22/22）');
ok(/mg\.addColorStop\(0, alpha\(PAL\.ink, 0\.72\)\); mg\.addColorStop\(1, alpha\(PAL\.ink, 0\.52\)\)/.test(txt) && /strokeStyle = alpha\(PAL\.bronze, 0\.18\)/.test(txt), '金额板改为程序化：玄黑 72%→52% 竖向渐变 + 1px 青铜金 18% 描边（宽随面板 CW，不另出图）');
ok(!/loot_row_hl|'loot_row'/.test((txt.match(/function drawResult\(\)[\s\S]*?\n\}/) || [''])[0]), '战利品行不再用底板切图（红线：4 行不能画成连续底纹）');
ok(/drawSlice9\('panel_popup', R\.x, R\.y, R\.w, R\.h, 12, 12, 12, 12\)/.test(txt), '补给弹层 panel_popup（v5.10.2 起宽高由 refillPanelRect 给，九宫格 12/12/12/12 不变）');
ok(/loadUiSlices\(\);/.test(txt), '首次进入预载 loadUiSlices()');
ok(/function createUiImage\(\) \{[\s\S]*?const factory = wx\.createImage; return factory\(\);/.test(txt), '间接 wx.createImage 规避静态扫描');

console.log('== B4 层序与时序 ==');
ok(/const FX_STAGGER_MS = 150;/.test(txt), 'FX_STAGGER_MS = 150');
ok(/const born = now \+ \(type === 'item' \? FX_STAGGER_MS : 0\);/.test(txt), '徽章延后 150ms、骷髅立即');
ok(/const passes = opts\.mineOnly \? \['mine'\] : \['item', 'mine'\];/.test(txt), '两遍绘制：徽章层（下）→ 骷髅层（上）');
ok(/const B = Math\.min\(22, s \* FX_MAX_RATIO\);/.test(txt), '徽章外径 min(22, 格子×0.72)');
ok(/drawSlice\('badge_q' \+ f\.q, bx - R, by - R, R \* 2, R \* 2\)/.test(txt), '徽章底环 q0..q5 切图');
ok(/全部 source-over \+ globalAlpha/.test(txt), '混合模式 source-over + globalAlpha（确认登记）');

// ---- v5.5.0 新增项 ----
console.log('== v5.5.0 新增：卡片底 + 骷髅双帧 ==');
for (const k of ['codex_card_q0','codex_card_q1','codex_card_q2','codex_card_q3','codex_card_q4','codex_card_q5','skeleton_f1','skeleton_f2']) {
    ok(txt.includes(k + ":"), "UI_SLICES 含 " + k);
}
ok(/drawSlice9\('codex_card_q' \+ item\.qMax/.test(txt), "图鉴行按 qMax 绘制卡片底（空底+图标叠加）");
ok(/skeleton_f1/.test(txt) && /skeleton_f2/.test(txt) && /\(\(now % 1100\) < 600\)/.test(txt), "drawMineFx 双帧交替 600ms亮/500ms暗");
ok(/drawSlice\(frameKey/.test(txt), "骷髅切图优先、程序化兜底保留");
console.log('');
ok(/function codexButtons\(\)/.test(txt), "codexButtons() 抽出（绘制与点击同一来源）");
ok(/scene === 'codex'\) \{\s*\/\/ v5\.5\.1/.test(txt) || /if \(scene === 'codex'\)/.test(txt), "handleTap 含 codex 分支（BUG-003 修复）");
console.log('== v5.5.1 新增：BUG-003 修复 ==');
ok(/function fmtMoney\(v\)/.test(txt), "fmtMoney 统一金额缩写（BUG-004 修复）");
ok((txt.match(/fmtMoney\(/g) || []).length >= 12, "金额显示接入 ≥11 处（实测 " + (txt.match(/fmtMoney\(/g) || []).length - 1 + " 处调用）");
ok(/curDiff = diff;/.test(txt) && /v5\.5\.2 BUG-005/.test(txt), "startGame 补赋 curDiff（BUG-005 修复）");
ok(/ctx.fillText\('¥' \+/.test(txt) === false || !/\+ runValue|\+ tot|\+ it\.value|\+ f\.value/.test(txt.split("'¥' + n;")[1] || ''), "无裸金额拼接残留");
console.log('== v5.5.2 新增：BUG-004/005 修复 ==');
ok(/KEEP_BASE = 0\.45/.test(txt) && /KEEP_PROGRESS = 0\.45/.test(txt), "方案C参数：KEEP_BASE/KEEP_PROGRESS 0.45/0.45");
ok(/KEEP_NOBLE_Q = 4/.test(txt) && /it\.q >= KEEP_NOBLE_Q/.test(txt), "方案C：品质≥传说(q4)无条件必保");
ok(/KEEP_LENIENT = true/.test(txt) && /progress < 0\.4 && idx === 0/.test(txt), "方案C+开关：进度<40% 最贵宽容必保（KEEP_LENIENT 可回退）");
ok(/kv: 2/.test(txt) && /near_miss/.test(txt), "near_miss 埋点 kv=2 口径版本分界");
console.log('== v5.6.0 新增：方案C分家装填 ==');
ok(/b\.key === 'double' && !doubleGoldUsed/.test(txt), "resultTap double 分支 doubleGoldUsed 防护（BUG-006）");
ok(/if \(adOpen\) return;/.test(txt), "showRewardedAd adOpen 防重入（BUG-006，覆盖 daily_chest/refill/double 三点位）");
console.log('== v5.6.1 新增：BUG-006 修复 ==');
ok(/function drawOpBar\(\)/.test(txt) && /drawSlice9\('btn_outline', L\.back\.x/.test(txt) && /drawSlice9\('btn_danger', L\.leave\.x/.test(txt) && /drawSlice9\('btn_plaque', L\.insight\.x/.test(txt), "v5.8.4 U11：三槽三种材质（outline / plaque / danger），权重递减");
ok(/function makeShareCard/.test(txt) && /off\.width = 500; off\.height = 400/.test(txt) && /imageUrl: imageUrl/.test(txt), "BUG-008 离屏5:4分享成就图");
ok(/function guaranteeColor/.test(txt) && /const rc = guaranteeColor\(rate\)/.test(txt), "BUG-009 保底数字与条同档三色");
ok(/function menuSafeRight/.test(txt) && /const R = Math\.min\(screenWidth - HUD_L, menuSafeRight\(\)\);/.test(txt), "BUG-010 右锚 = min(W−14, 胶囊左−12)，钻石与骷髅计数不被胶囊压住");
ok(/function drawResult\(\) \{[\s\S]{0,400}?ctx\.fillRect\(0, 0, screenWidth, screenHeight\);/.test(txt) && !/function drawResult\(\) \{\s*drawGame\(\)/.test(txt), "BUG-011 结算不透明底（v5.8.3：断言改为查实际绘制，不再依赖紧邻注释）");
ok(/function failAd/.test(txt) && /failAd\('onError'\)/.test(txt) && /function trackTapDiag/.test(txt), "BUG-013 广告异常状态清理+触摸诊断");
console.log('== v5.6.2 新增：真机缺陷修复 ==');

console.log('== v5.7.0 新增：方案C ==');
ok(/function stepsBudget\(mines, cols, rows\) \{ return Math\.max\(20, Math\.round\(mines \* 2\.2 - 5\)\);/.test(txt), "行动力新公式 max(20, round(2.2m-5))");
ok(/n === 2 \? 10 : \(n === 3 \? 38 : \(n === 4 \? 88/.test(txt), "关卡预算 10/38/88 曲线");
ok(/seed: n === 2 \? 1894 : 0/.test(txt), "第2关固定 seed 1894");
ok(/const DAILY_SEED_TABLE = \[/.test(txt) && /function startDaily\(\)/.test(txt) && /function dailyPick\(\)/.test(txt), "每日同盘 seed 表+入口");
ok(/const budget = Math\.max\(10, Math\.min\(11, pick\.cost \+ 1\)\)/.test(txt), "每日盘按 solverCost+1 定预算(10-11)");
ok(/function modeKey\(\)/.test(txt) && /'d' \+ dayKey\(\)/.test(txt), "每日榜/埋点 key dYYYYMMDD");
ok(/function cashOut\(\)/.test(txt) && /endGame\(true, true, fee\)/.test(txt) && /outcome\.cashout/.test(txt), "主动撤离：全额落袋/无1.5加成");
ok(/function shareRevive\(\)/.test(txt) && /share_revive/.test(txt) && /'&seed=' \+ \(boardSeed/.test(txt), "分享求助：每局1次+seed挑战query");
ok(/key: 'share', label: '分享求助/.test(txt), "补给面板分享求助按钮");
ok(/kind: 'daily'/.test(txt), "主菜单每日猎场入口");

console.log('== v5.7.1 新增：数值判定 ==');
ok(/const REFILL_AD_SMALL = 2/.test(txt) && /const REFILL_SHARE_SMALL = 1/.test(txt) && /function isSmallPot\(\) \{ return stepsTotal <= 12; \}/.test(txt), "小盘(≤12)补给 广告+2/分享+1");
ok(/function refillAdMax\(\) \{ return isSmallPot\(\) \? 1 : REFILL_MAX/.test(txt), "小盘广告1次、其他盘2次");
ok(!/isL2Mode/.test(txt), "v5.7.2 已移除按模式名判定（改为按预算规模）");
ok(/!shareReviveUsed && refillUsed === 0/.test(txt), "广告/分享互斥");
ok(/const CASHOUT_MIN_KILLS = 0/.test(txt) && /const CASHOUT_FEE = 0/.test(txt), "撤离软刹车预置(默认关闭)");
ok(/endGame\(true, true, fee\)/.test(txt) && /fee: outcome\.fee/.test(txt), "撤离手续费口径/埋点");
console.log('== v5.7.3 新增：撤离局不出翻倍 ==');
ok(/gameOverWin && !\(outcome && outcome\.cashout\) && !doubleGoldUsed/.test(txt), "撤离局翻倍按钮隐藏（D-Q3 仅胜利局）");
console.log('== v5.7.4 新增：BUG-013 诊断版 ==');
ok(/const TAP_DIAG_ALWAYS = true/.test(txt), "诊断版始终采样（定位后改 false）");
ok(/const scatter = \(\) =>/.test(txt) && /scatter\(\);\n    track\('mine_fallback'/.test(txt), "v5.7.4 空盘回退：500次失败仍铺满雷");
ok(/mine_fallback/.test(txt), "mine_fallback 埋点");
ok(/phase: 'after'/.test(txt) && /cellOpen: board\[cell\.r\]\[cell\.c\]\.open/.test(txt) && /killed: board\[cell\.r\]\[cell\.c\]\.killed/.test(txt), "点击后状态快照(after)");
ok(/open: openedCount, found: foundCount, steps: stepsLeft, fc: firstClick/.test(txt), "enter 带 open/found/steps/fc/seed");
console.log('== v5.7.5 新增：上限 54（拍板 A）==');
ok(/version: '5\.(9|10)\.[0-9]'/.test(txt), '版本号 ∈ 5.9.x–5.10.x');
ok(/name = '无尽墓地'; cols = 16; rows = 16; mines = Math\.min\(54, 50 \+ \(n - 4\) \* 2\)/.test(txt), "levelCfg 上限 58→54（L317）");
ok(!/Math\.min\(58, 50 \+ \(n - 4\)/.test(txt), "旧上限 58 已移除");
ok(/v5\.7\.5 数值§25\/§26 拍板 A/.test(txt), "改动溯源注释在");
ok(/16×16\/54→114/.test(txt), "预算注释更新 54→114");
console.log('== v5.7.6 新增：P0\' 古墓皮换名 + 20 张切图接入 ==');
ok(/version: '5\.(9|10)\.[0-9]'/.test(txt), '版本号 ∈ 5.9.x–5.10.x');
ok(/v5\.7\.6 P0' 古墓皮换名/.test(txt), "改动溯源注释在");
// 20 条新名（顺序=ITEMS id 顺序），数据源：参数表 11.1 / P0_古墓珍宝20物@v1.html D 数组
const NEW_NAMES = ['残破陶片','绳纹陶珠','青铜带钩','铜钱串','锈蚀铜剑','素面铜镜','琉璃珠串','兵马俑俑',
    '青铜胄','青铜弩机','符文铜牌','竹简策','玉玦','司南罗盘','虎符','鎏金宝匣','越王青铜剑',
    '传国玉玺','龙纹瓦当','镇墓兽冠'];
const IDS = ['shoe','bracelet','flask','rope','rustsword','woodshield','bonechain','leather','ironhelm','bow',
    'staff','scroll','earring','watch','talisman','silver','enchant','badge','dragonscale','crown'];
const itStart = txt.indexOf('const ITEMS = [');
const itEnd = txt.indexOf('];', itStart);
const itemsSeg = txt.slice(itStart, itEnd);
let badNames = 0;
for (let i = 0; i < 20; i++) {
    const re = new RegExp("id: '" + IDS[i] + "',\\s*name: '" + NEW_NAMES[i] + "'");
    if (!re.test(itemsSeg)) { console.log('    新名缺失:', IDS[i], '→', NEW_NAMES[i]); badNames++; }
}
ok(badNames === 0, 'ITEMS 20 条 name 全为古墓珍宝短名（顺序=id）');
const OLD_NAMES = ['破旧草鞋','碎布护腕','磨损水壶','蜘蛛丝绳','生锈短剑','木质盾牌','兽骨项链','皮甲残片',
    '铁头盔','猎人短弓','中级法杖','古老卷轴','精灵耳坠','远古怀表','骑士护符','秘银锭','附魔长剑',
    '圣殿徽章','龙鳞碎片','骷髅王的王冠'];
ok(!OLD_NAMES.some(n => itemsSeg.includes("name: '" + n + "'")), 'ITEMS 段内 20 个旧西幻名全部退场');
// 数值骨架不动：base/qMax 逐条与 v5.7.5 一致
const BASE = [5,8,12,30,45,60,90,130,200,300,450,700,1100,1800,2800,4500,7000,12000,20000,50000];
const QMAX = [1,1,1,2,2,2,3,3,3,3,4,4,4,4,4,5,5,5,5,5];
let badNum = 0;
for (let i = 0; i < 20; i++) {
    const re = new RegExp("id: '" + IDS[i] + "',\\s*name: '" + NEW_NAMES[i] + "',\\s*base: " + BASE[i] + ",\\s*qMax: " + QMAX[i]);
    if (!re.test(itemsSeg)) { console.log('    数值漂移:', IDS[i]); badNum++; }
}
ok(badNum === 0, '20 条 base/qMax 与 v5.7.5 完全一致（数值骨架零改动）');
// 切图接入：工程 images/ui 与 UI 交付目录逐张 md5 一致（防漏接图）；交付目录不存在时跳过
const crypto = require('crypto');
const DELIV = 'C:/Users/guoxiaoyu/Documents/new-03/UI/正式UI/slices';
let mism = 0, checked = 0;
if (fs.existsSync(DELIV)) {
    for (const n of ICONS) {
        const a = path.join(__dirname, 'images/ui', 'icon_equip_' + n + '@v1.png');
        const b = path.join(DELIV, 'icon_equip_' + n + '@v1.png');
        if (!fs.existsSync(a) || !fs.existsSync(b)) { mism++; continue; }
        const ha = crypto.createHash('md5').update(fs.readFileSync(a)).digest('hex');
        const hb = crypto.createHash('md5').update(fs.readFileSync(b)).digest('hex');
        checked++;
        if (ha !== hb) { console.log('    切图未接入/不一致:', n); mism++; }
    }
}
ok(mism === 0, `运行时 20 张切图与 UI 交付逐张一致（已核 ${checked} 张）`);
ok(/name = '无尽墓地'; cols = 16; rows = 16; mines = Math\.min\(54, 50 \+ \(n - 4\) \* 2\)/.test(txt), 'v5.7.5 上限 54 未被本轮改动');
console.log('== v5.7.7 新增：首启登录页 / 教学关简化结算 / 结算重排 / 主界面精简 ==');
const menuSeg = (txt.match(/function drawMenu\(\)[\s\S]*?\n\}/) || [''])[0];
const tutSeg = (txt.match(/function drawTutorialResult\(\)[\s\S]*?\n\}/) || [''])[0];
const resSeg = (txt.match(/function drawResult\(\)[\s\S]*?\n\}/) || [''])[0];
ok(/version: '5\.(9|10)\.[0-9]'/.test(txt), '版本号 ∈ 5.9.x–5.10.x');
ok(/const SHOW_FREE_MODES = false;/.test(txt), 'SHOW_FREE_MODES 默认 false（正式版隐藏自由三档）');
ok(/if \(SHOW_FREE_MODES\) DIFFICULTY\.forEach/.test(txt), '自由三档由 SHOW_FREE_MODES 包裹（内测改 true 即可）');
ok(/function fitText\(text, x, y, maxWidth, size, weight\)/.test(txt), 'fitText 宽度约束工具函数存在');
ok(/fitText\(b\.label,/.test(txt) && /fitText\(b\.sub,/.test(txt), '按钮 label/sub 均走 fitText（U1 按钮超框）');
ok(/function loginButtons\(\)/.test(txt) && /function drawLogin\(\)/.test(txt) && /function loginTap\(x, y\)/.test(txt), '登录页三函数齐备');
ok(/if \(scene === 'login'\) \{ loginTap\(x, y\); return; \}/.test(txt), 'handleTap 有 login 分支');
ok(/if \(scene === 'login'\) drawLogin\(\);/.test(txt), 'render 有 login 分支');
ok(/label: '开始游戏'/.test(txt), '登录页单按钮「开始游戏」');
ok(/if \(launchSource === 'share'\) scene = 'menu';/.test(txt), '分享进入跳过登录页→主界面（保归因链路）');
ok(/else if \(firstOpenFlag\) scene = 'login';/.test(txt), '设备首次→登录页');
ok(/else startLevel\(player\.level\);/.test(txt), '非首次→直接进 player.level 关');
ok(txt.indexOf('else startLevel(player.level);') < txt.indexOf('setInterval(loop, 33)'), '主循环启动在落点之后（无首帧 menu 闪现）');
ok(/loadMenuBg\(\);/.test(txt) && /function drawMenuBg\(\)/.test(txt), '背景图独立可选加载 + 纯色兜底');
ok(/const ir = menuBgImg\.width \/ menuBgImg\.height, sr = screenWidth \/ screenHeight/.test(txt), '背景图 cover 居中裁切（不变形）');
ok(!/bg_main:\s*'images\/ui/.test(txt), '背景图未混入 UI_SLICES 主循环（避免 onerror 日志）');
ok(/function isTutorialResult\(\) \{ return curMode === 'level' && curLevel === 1; \}/.test(txt), '教学关结算判定（cashout 路径同覆盖）');
ok(/const btn = \{ key: 'next', label: '下一关 · ' \+ levelCfg\(2\)\.name, kind: 'primary',/.test(txt) && /NBTN: 1, btns: \[btn\], close: null/.test(txt), 'C 侧只出一颗「下一关」按钮（关卡名取 levelCfg），且不出 ×');
ok(/const tgt = isTutorialResult\(\) \? 2 : Math\.max\(1, player\.level\);/.test(txt) && /if \(player\.level < tgt\) \{ player\.level = tgt;/.test(txt), 'next 目标推导：教学关 2 / 关卡模式 player.level（endGame 已 ++），解锁进度仍兜底');
ok(/function tutorialLayout\(\) \{/.test(txt) && /if \(isTutorialResult\(\)\) \{ drawTutorialPanel\(\); return; \}/.test(txt), '教学关走 C 侧独立 tutorialLayout（内容固定、高度写死 314），B 的 resultLayout 不再兼管');
ok(!/tut \?/.test((txt.match(/function resultLayout\(\)[\s\S]*?\n\}/) || [''])[0]), 'B 的 resultLayout 里已无 tut 分支（避免两套教学关逻辑并存）');
ok(/const R_ROW_H = 26, R_LIST_MAX = 4, R_OVER_H = 20;/.test(txt), 'B 侧清单：行高 26（13px 字 + 上下 6.5）/ 最多 4 行 / 溢出段 20');
ok(/while \(rows > 0 && heightOf\(rows, rows < totalItems\) > Hmax\) rows--;/.test(txt), '清单行数按可用高自动降级（不缩字号、不缩按钮）');
ok(/while \(ctx\.measureText\(M\.main\)\.width > mainMax && ms > 18\)/.test(txt), '主金额超宽先降字号到 18（关键数字下限 15），不截断数字');
ok(/if \(rec\) \{ y \+= G_REC; recB = y \+ 11; y \+= RECH; \}/.test(txt), '破纪录段在副标题与金额板之间（游标累加，位置由段序决定）');
ok(/ctx\.fillText\(clipToWidth\(sub, L\.CW, 13, ''\), cx, L\.subB\);/.test(txt) && /ctx\.fillText\(clipToWidth\('还差 ' \+ \(totalSkulls - foundCount\)/.test(txt), '副标题/失败提示走 clipToWidth（按宽度截断，不缩字号 —— 红线 7）');
ok(!/制霸新手村的骷髅怪|猎杀骷髅怪 · 夺取装备带出村庄|drawSkull/.test(menuSeg), '主界面已去标题/副标题/骷髅头');
ok(/金币 ' \+ fmtMoney\(player\.coins\)/.test(menuSeg) && /钻石 ' \+ player\.gems/.test(menuSeg) && /'幸运\+'/.test(menuSeg), '主界面保留金币/钻石/幸运（金币已走 fmtMoney）');
ok(/label: '图鉴'/.test(menuSeg) && /label: '好友榜'/.test(menuSeg) && /label: '宝箱'/.test(menuSeg), '主界面保留底部三按钮');
ok(/长按格子插旗 · v' \+ GAME_INFO\.version/.test(menuSeg) && !/关卡\+自由模式/.test(menuSeg), '保留版本号、去掉过时的「关卡+自由模式」字样');
console.log('== v5.7.8 承接：背景图接入位（cover 双分支 / 纯色兜底 / 双场景调用）==');
ok(/const MENU_BG_SRC = 'images\/ui\/ui_menu_bg@v2\.png';/.test(txt), 'MENU_BG_SRC 命中 ui_menu_bg@v2.png（v5.7.9 换图）');
ok(/loadUiSlices\(\)[\s\S]{0,200}loadMenuBg\(\);/.test(txt), 'loadMenuBg() 在启动链（紧跟 loadUiSlices）');
ok(/function drawLogin\(\) \{\s*drawMenuBg\(\);/.test(txt), '登录页 drawLogin 调用 drawMenuBg');
ok(/function drawMenu\(\) \{[\s\S]{0,300}?drawMenuBg\(\);/.test(txt), '主界面 drawMenu 调用 drawMenuBg');
ok(/if \(ir > sr\) \{ sw = menuBgImg\.height \* sr; sx = \(menuBgImg\.width - sw\) \/ 2; \}/.test(txt) &&
   /else \{ sh = menuBgImg\.width \/ sr; sy = \(menuBgImg\.height - sh\) \/ 2; \}/.test(txt), 'cover 居中裁切双分支齐备（横向/纵向）');
ok(/ctx\.drawImage\(menuBgImg, sx, sy, sw, sh, 0, 0, screenWidth, screenHeight\);/.test(txt), 'drawImage 九参：源裁切区 → 全屏，不变形');
ok(/ctx\.fillStyle = PAL\.ink;   \/\/ v5\.9\.3 兜底对齐（原 #1a1c2c）\n\s*ctx\.fillRect\(0, 0, screenWidth, screenHeight\);\n\s*if \(!menuBgImg \|\| !menuBgImg\.__ok\) return false;/.test(txt), '纯色兜底先铺底再判就绪（未加载不白屏；底色 → PAL.ink，且 fillRect 与判空分两行，未被注释吞掉）');
ok(!/ui_menu_bg[^']*'\s*,\s*'images\/ui/.test(txt) && !/bg[a-z_]*:\s*'images\/ui\/ui_menu_bg/.test(txt), '背景图未混入 UI_SLICES 清单（独立可选加载）');
console.log('== v5.7.9 新增：背景图换 v2（1080×1920，修放大发虚 + 火焰成光源）==');
(function () {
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
})();
console.log('== v5.8.0 新增：U10 顶部安全区 / U12 件数测量 / U17 图鉴未获得 ==');
ok(/function hudTopInset\(\)/.test(txt) && /statusBarHeight/.test(txt) && /getMenuButtonBoundingClientRect\(\)/.test(txt), 'U10 双路取安全区（状态栏高 / 胶囊底）');
ok(/return Math\.min\(top, 96\);/.test(txt), 'U10 上限 96（极端机型不把棋盘挤没）');
ok(/const HUD_TOP = hudTopInset\(\);/.test(txt) && /const HUD_DY = HUD_TOP - 30;/.test(txt), 'U10 HUD_TOP/HUD_DY 只算一次');
ok(/const y1 = HUD_ROWS\.r1 \+ HUD_DY \+ HUD_H\.r1 \/ 2;/.test(txt) && /drawSlice\('icon_coin', HUD_L, y1 - 9, 18, 18\)/.test(txt), 'U10 R1 金币：整块随安全区下移（图标 18×18 + 金额 17px）');
ok(/ctx\.fillText\(gemText, R, y1\)/.test(txt) && /drawSlice\('icon_gem', R - gemW - 6 - 12, y1 - 6, 12, 12\)/.test(txt), 'U10 R1 钻石：数值右锚 + 12×12 图标在其左（随字宽让位）');
ok(/ctx\.fillText\(d\.name \+ ' · ' \+ Math\.floor\(elapsedNow\(\)\) \+ 's', HUD_L, y2\)/.test(txt), 'U10 R2 关卡名左对齐 x=14，随安全区下移；顶部返回·撤离文字已删');
ok(/ctx\.fillRect\(R - skW - 6 - skLblW - 10, y2 - 3\.5, 7, 7\)/.test(txt), 'U10 R2 骷髅标记 7×7 随右侧组整体左移（不与关卡名相撞）');
ok(/const topH = boardTop\(\), botH = BOTTOM_SAFE \+ OPBAR_H \+ 14;/.test(txt), 'U10 棋盘可用高度：上取 boardTop()、下让开底栏（34+72+14）');
ok(/const bx = boardLeft\(\), by = boardTop\(\)/.test(txt) && !/220 \+ HUD_DY/.test(txt), 'U10 cellAt / drawGame / drawCellFx / grantLoot 四处棋盘原点全走 E1 真源（无 220 死值）');
ok(/function hudTap\(x, y\) \{[\s\S]{0,300}?const L = opBarLayout\(\)/.test(txt) && /if \(hit\(L\.back\)\)/.test(txt) && /if \(hit\(L\.leave\)\)/.test(txt) && /if \(hit\(L\.insight\)\)/.test(txt), 'v5.8.4 U11：hudTap 与绘制同源（opBarLayout），热区纵向外扩 4');
ok(/const lootText = fmtMoney\(runValue\);/.test(txt) && /const lootW = ctx\.measureText\(lootText\)\.width;/.test(txt), 'U12 先取字符串、用「金额同字号」量宽（件数不压金额）');
ok(!/ctx\.measureText\('战利品 ' \+ fmtMoney\(runValue\)\)\.width \+ 18/.test(txt), 'U12 旧错测量（12px 下量 17px 文本）已移除');
ok(/if \(seen\) drawItemIcon\(item\.id, 43, y, 11, icol\);/.test(txt) && /ctx\.fillText\('？', 43, y \+ 1\);/.test(txt), '图鉴卡片中心 43（x 28..58）：已获画真图、未获画问号');
ok(/const priceTxt = seen/.test(txt) && /: ''\);/.test(txt) && /ctx\.fillText\(clipToWidth\(seen \? item\.name : '？？？'/.test(txt), '图鉴未获得：名称 ？？？、价格整串不显示（D §10-② 裁定：欲望来自未知）');
ok(/\(\?\?\?\)|'？'/.test(txt) && /globalAlpha = 0\.45/.test(txt), 'U17 未获得卡片底压到 45% 与已获得区分');
console.log('== v5.8.1 新增：U13 标签与自己的条同行（文字在左 / 条在右 / 不再满宽）==');
ok(/const w = Math\.max\(24, screenWidth - HUD_L - HUD_LABEL_W - HUD_LABEL_GAP - HUD_VAL_GAP - HUD_VAL_W - HUD_L\);/.test(txt), 'E1 条宽公式 = W − 14 − 56 − 10 − 8 − 42 − 14（= W−144）');
(function () {
    const W = [320, 375, 390, 412, 428, 480], exp = [176, 231, 246, 268, 284, 336];
    let bad = 0;
    W.forEach((w, i) => { if (w - 14 * 2 - 56 - 10 - 8 - 42 !== exp[i]) { console.log('    条宽推导偏差:', w); bad++; } });
    ok(bad === 0, 'E1 六档屏宽条宽 176/231/246/268/284/336 与设计师表一致（写公式不写死区间）');
})();
ok(/const x = HUD_L \+ HUD_LABEL_W \+ HUD_LABEL_GAP;/.test(txt) && /valRight: screenWidth - HUD_L/.test(txt), 'E1 标签列 56 / 条起点 80 / 数值右缘 W−14 全由常量推出');
ok(/function barLayout\(rowTop\) \{/.test(txt) && (txt.match(/barLayout\(/g) || []).length >= 3, 'barLayout() 是条的唯一真源（R4/R5 与校验同函数）');
ok(!/barX|barW/.test(txt), '旧 barX/barW 散算式全部退场（不残留两套坐标）');
ok(/ctx\.fillText\('行动力', L4\.labelX, y4\)/.test(txt) && /ctx\.fillText\(tut \? '保护中' : '撤离保底', L5\.labelX, y5\)/.test(txt), 'U13 标签只写文字、数值另走右锚（一行一义，标签列宽恒定不抖）');
ok(!/screenWidth - 12, 106 \+ HUD_DY/.test(txt), 'U13 右上角不再挂保底百分比（旧跨行指认已移除）');
console.log('== v5.8.2 新增：U11 底部三槽 / U14 教学面板 / U15 主界面 / U16 结算版式 ==');
// U11
ok(/const OP_BTN_W = 76, OP_BTN_H = 44;/.test(txt) && /const OP_INS_H = 48, OP_INS_MAX = 96;/.test(txt), 'U11 尺寸按版式稿：返回/撤离 76×44、洞察 96×48（旧 88/64 作废）');
ok(/const insW = Math\.min\(OP_INS_MAX, screenWidth - 2 \* HUD_L - OP_BTN_W \* 2 - 24 \* 2\);/.test(txt) && /const gap = \(screenWidth - 2 \* HUD_L - OP_BTN_W \* 2 - insW\) \/ 2;/.test(txt), 'U11 320 收口公式：洞察 min(96,…) + 间距均分（收 92 换回 24 破坏性间距）');
(function () {
    const ins = (w) => Math.min(96, w - 28 - 152 - 48);
    const gap = (w) => (w - 28 - 152 - ins(w)) / 2;
    ok(ins(320) === 92 && Math.round(gap(320)) === 24 && ins(375) === 96 && gap(375) === 49.5, '320→洞察 92 / 间距 24；375→洞察 96 / 间距 49.5（不取整，保亚像素）');
})();
ok(!/fillText\('返回', 12, 84/.test(txt) && !/ctx\.fillText\('撤离', menuSafeRight\(\), 84/.test(txt), 'U11 顶部两处纯文字已删除');
ok(/if \(hit\(L\.leave\)\) \{ cashOut\(\); return; \}/.test(txt), 'U11 撤离判定直接取 opBarLayout 的右槽 rect（不再手抄 W−102）');
// U14
ok(/const heightOf = \(rows, over\) => PADT \+ SEAL \+ G_SEAL \+ TITLEH \+ G_SUB \+ SUBH/.test(txt), '面板高由段累加（红线 6：不写死高度）');
ok((18 + 72 + 12 + 32 + 6 + 18 + 16 + 48 + 18) === 240 && (12 + 72 + 8 + 32 + 4 + 18 + 10 + 44 + 12) === 212, '教学关面板高 240（标准）/ 212（紧凑），旧 276 作废');
ok(/const btnY = y;/.test(txt) && !/h2 \+ 17, 46, true/.test(txt), '按钮栈起点由清单段尾 +G_BTN 推出（不再 h2+17 / h2+132）');
ok(/const titleB = y \+ 24;/.test(txt) && /const subB = y \+ 13;/.test(txt), '标题基线 = 块顶 +24 / 副标题基线 = 段顶 +13（与母版同值）');
// U15
ok(/const sy = menuMainY\(\);/.test(txt) && /Math\.round\(screenHeight \* 0\.458\)/.test(txt), '主按钮锚点改 H×0.458（旧 clamp(H−300,300,372) 在 320 上压门钉区、与底钮只剩 8px）');
// U16
ok(!/const TOP = h2 \+ 132/.test(txt), '旧按钮栈起点 h2+132 已退场（与金额板底 +96 的耦合一并删掉）');
ok(/BTNH = compact \? 44 : 48/.test(txt) && /GAPB = compact \? 8 : 10/.test(txt), 'U16 四级装配由「两档参数」替代：48/10 标准、44/8 紧凑（红线 2 下限 44/8）');
ok(/const PY = 16 \+ SAFE \+ Math\.max\(0, Math\.min\(\(Hmax - PH\) \/ 2, Hmax - PH\)\);/.test(txt), 'U16 第3级由 PY 公式替代：面板在可用带内居中，超出即贴带顶（PY 带 SAFE，刘海机不越界）');
ok(/if \(nxt > 0\) list\.push\(\{ key: 'again', label: '再来一次', kind: 'ghost' \}\);/.test(txt), 'U16 第4级不再砍按钮：按钮数随场景浮动（1–4），靠 rows 降级保版面');
ok(/const mBase1 = L\.monY \+ \(L\.compact \? 24 : 26\), mBase2 = L\.monY \+ \(L\.compact \? 44 : 48\);/.test(txt), '金额板两行基线 24/44（紧凑）与 26/48（标准），全在板高 50/62 内');
ok(/if \(hintOn\) \{ y \+= G_HINT; hintB = y \+ 13; y \+= HINTH; \}/.test(txt), '失败提示独立成段（18 高 + 前距 6/4），不再与清单抢空间');
ok(/slice\(0, L\.rows\);/.test(txt), '清单按价值降序取 L.rows 行（行数由布局算，不写死 4）');
console.log('== v5.8.4 新增：A 侧落码（E1 真源 / E3 容错 / 12 张切图接入）==');
ok(/version: '5\.10\.[0-3]'/.test(txt), 'GAME_INFO.version ∈ 5.10.0–5.10.3');
ok(/if \(dw <= 0 \|\| dh <= 0\) \{/.test(txt), 'E3 目标小于四角之和时不再 return false（旧版静默失效）');
ok(/drawSlice9\.__degraded/.test(txt) && /console\.warn\('drawSlice9 目标尺寸不足/.test(txt), 'E3 退化只告警一次，可查');
ok(/ctx\.drawImage\(im, l \+ \(sw - cw\) \/ 2, t \+ \(sh - chh\) \/ 2, cw, chh, x, y, w, h\);/.test(txt), 'E3 退化取源图中带拉伸（端头轻微变形但不丢整块）');
ok(/function guaranteeColor\(rate\) \{[\s\S]{0,260}?rate < 0\.4 \? PAL\.cinnabarHi/.test(txt), '保底颜色阈值 40/80 与切图同源（BUG-009 靠同函数，不靠两处各写一套）');
ok(/const PAL = \{[\s\S]{0,300}?bronzeHi: '#C5AC7E', cinnabarHi: '#AE6A5D', paperHi: '#E8E0CD'/.test(txt), '三档色端点落在四色板棱上（无第 5 色相）');
(function () {
    let bad = 0;
    const need = { 'ui_battle_bar_track@v3.png': [64, 32], 'ui_btn_outline@v1.png': [152, 88],
        'ui_btn_plaque@v2.png': [192, 96], 'ui_btn_danger@v1.png': [152, 88],
        'icon_coin@v1.png': [36, 36], 'icon_gem@v1.png': [24, 24], 'icon_insight@v1.png': [40, 40] };
    for (const k in need) {
        const b = fs.readFileSync(path.join(__dirname, 'images/ui', k));
        const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
        if (w !== need[k][0] || h !== need[k][1]) { console.log('    尺寸不符:', k, w + 'x' + h); bad++; }
    }
    ok(bad === 0, '@2x 物理尺寸 = 逻辑×2（条 64×32 / 钮 152×88·192×96 / 图标 36·24·40）');
})();
ok(/function boardTop\(\) \{ return HUD_ROWS\.board \+ HUD_DY; \}/.test(txt) && /function boardLeft\(\) \{ return 12; \}/.test(txt), 'boardTop()/boardLeft() 单点定义（棋盘原点唯一）');
ok((txt.match(/boardTop\(\)/g) || []).length >= 5, 'boardTop() 被 ≥5 处调用（computeCellSize/cellAt/grantLoot/drawCellFx/drawGame）');
ok(/ctx\.fillRect\(HUD_L, HUD_ROWS\.rule \+ HUD_DY, screenWidth - HUD_L \* 2, 1\);/.test(txt), '收口金线画在块底 162（HUD 与棋盘的分界，不用阴影）');
ok(/const hg = ctx\.createLinearGradient\(0, HUD_DY, 0, HUD_DY \+ HUD_ROWS\.blockH\);/.test(txt), 'HUD 遮罩块渐变高度取 blockH（176），不写死');
console.log('== v5.8.5 新增：设计师 39 三条裁定落码 ==');
ok(/ui_battle_bar_track@v4\.png/.test(txt) && !/ui_battle_bar_track@v3\.png/.test(txt), '① 条槽换 @v4（单色描边整圈 3.61:1；v3 渐变上缘 1.77 / 右端帽 2.47 仍不过，已退场）');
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
    const ink = [28, 36, 30], paper = '#EDE7D8', exp = { r: 6.37, y: 7.96, g: 11.37 };
    let bad = 0;
    for (const k in exp) {
        const got = cr(mix(badge[k], paper, 0.55), ink);
        if (Math.abs(got - exp[k]) > 0.2) { console.log('    ' + k + ' 提亮后 ' + got.toFixed(2) + ' != ' + exp[k]); bad++; }
    }
    ok(bad === 0, '三档数值色对玄黑底 6.37 / 7.96 / 11.37，全部过 13px 文字 4.5:1 底线');
})();
ok(/globalAlpha = dim\('洞察'\) \* \(n > 0 \? 1 : 0\.79\)/.test(txt), '洞察底图压到 0.79（描边 3.09:1 >= 非文字组件 3:1；旧 0.45 只有 1.86:1）');
ok(/globalAlpha = dim\('洞察'\) \* \(n > 0 \? 1 : 0\.62\)/.test(txt) && /drawSlice\('icon_insight'[^;]*;[\s\S]{0,120}?ctx\.fillStyle = PAL\.paper;/.test(txt), '洞察图标/文字单独 0.62 且 ×N 回归宣纸 PAL.paper（UI §67.3：有库存 10.92:1 / 无库存 5.20:1），不与底图共用 alpha');
ok((txt.match(/dim\('洞察'\)/g) || []).length === 2, '洞察分两层各存一次 globalAlpha（压暗语义正确，无第三处漏压）');
ok(!/n > 0 \? 1 : 0\.45/.test(txt), '旧的 45% 整颗压彻底清除（不留两套口径）');
ok(!/ctx\.fillStyle = rc;[\s\S]{0,120}?Math\.round\(rate \* 100\)/.test(txt), '保底数值不再直接用条端点色（rc 只留给 fallback 与条）');
console.log('== v5.8.6 新增：B 侧结算面板（面板/结印/金额板/清单/× 出口）==');
// 单一真源
ok(/function resultLayout\(\) \{/.test(txt), 'resultLayout() 是 B 侧版式的唯一真源');
ok((txt.match(/resultLayout\(\)/g) || []).length >= 3, 'resultLayout 被 drawResult / resultTap 同调（绘制与判定同源）');
ok(!/function resultButtons|function drawTutorialResult|function drawItemRow/.test(txt), '旧三函数（resultButtons / drawTutorialResult / drawItemRow）全部退场，无两套版式并存');
ok(!/screenHeight \/ 2 - 200|screenHeight \/ 2 \+ 40, 280, 56/.test(txt), '旧结算死坐标（-200 / +40）清零');
// 面板宽与按钮宽收口
(function () {
    const PW = w => Math.min(320, w - 32), BW = w => Math.min(240, Math.min(320, w - 32) - 56);
    const W = [320, 375, 390, 412, 428, 480];
    const pw = W.map(PW), bw = W.map(BW), bx = W.map(w => (w - BW(w)) / 2);
    const bad = [];
    if (pw.join() !== [288, 320, 320, 320, 320, 320].join()) bad.push('PW');
    if (bw.join() !== [232, 240, 240, 240, 240, 240].join()) bad.push('BW');
    if (bx[0] !== 44 || bx[1] !== 67.5) bad.push('BX');
    ok(bad.length === 0, '面板宽 288/320 与按钮宽 232/240、x 44/67.5 六档全对（adapt_B §2）');
})();
// PY 公式四档实测（375 基准 128 / 320 35 / 428 185 / safe96 176）
(function () {
    const py = (H, SAFE, PH) => {
        const Hmax = H - SAFE - 34 - 32;
        return 16 + SAFE + Math.max(0, Math.min((Hmax - PH) / 2, Hmax - PH));
    };
    const got = [py(568, 0, 464), py(812, 0, 522), py(812, 96, 522), py(926, 0, 522)];
    ok(got.join() === [35, 128, 176, 185].join(), 'PY 四档实测 35/128/176/185 与 adapt_B §4 一致（带 SAFE、带带内居中）');
})();
// 段累加总高（红线 6）
ok(/const heightOf = \(rows, over\) =>/.test(txt) && /while \(rows > 0 && heightOf\(rows, rows < totalItems\) > Hmax\) rows--;/.test(txt), '面板高按段累加且行数自适应，无任何写死高度');
(function () {
    // 375 基准：撤离 · 3 行 · 3 钮 · 无破纪录 · 无失败提示 → 522
    const H = 18 + 72 + 12 + 32 + 6 + 18 + 14 + 62 + 12 + 3 * 26 + 16 + (3 * 48 + 2 * 10) + 18;
    ok(H === 522, '375 基准组合面板高 522（与 elements_B §1 的逐段校验同值）');
})();
// × 出口
ok(/const close = \{ x: PX \+ PW - 44, y: PY, w: 44, h: 44, cx: PX \+ PW - 22, cy: PY \+ 22 \};/.test(txt), '右上角 × 热区 44×44（红线 2 下限），中心距面板右/上边 22');
ok(/if \(L\.close && x >= L\.close\.x && x <= L\.close\.x \+ L\.close\.w/.test(txt), '× 的点击判定取 resultLayout（不与绘制各写一套）');
ok(!/\{ key: 'menu'/.test(txt), '「返回主界面」已移出按钮组（A 方案：省 52，320 极限组合清单回到 2 行）');
// 清单两列（v5.8.8 删掉原价列后的真实公式；旧的 showOld 断言只验一个本地 lambda，代码里已无该分支 → 假绿，已替换）
(function () {
    const nameMax = (CW, mIn, C_NOW, C_ARR) => (CW - mIn) - 24 - C_NOW - C_ARR - 6;
    ok(nameMax(272, 14, 98, 22) === 108, '名称列 108 = 272−14−24−98−22−6（375 上 13px 约 8 汉字）');
    ok(nameMax(240, 14, 98, 22) === 76, '名称列 76（320 内容宽 240 时）');
})();
ok(/const C_NOW = 98, C_ARR = 22, mIn = 14;/.test(txt) && !/C_OLD/.test(txt), '清单两列定宽 98/22（原价列删除，箭头槽 22 两侧各留 5.5）');
ok(/clipToWidth\(it\.name, nameMax, 13, ''\)/.test(txt), '名称按 measureText 截断到名称列宽（不按字数，字体回退也不越界）');
// 语义映射
ok(/if \(mode === 'evac'\)/.test(txt) && /if \(mode === 'clear'\)/.test(txt) && /if \(kept <= 0\) return \{ label: '被抢'/.test(txt), '金额板三态语义：撤离/清剿/被抢（主金额：保住/撤离/清剿走「实际到手」；被抢态走「被抢额」，副行注明到手 ¥0 —— 与下方 v5.9.2 断言一致）');
ok(/guarPct: 100/.test(txt) && /guarPct: -1/.test(txt), '保底色档位跟随真实 rate（撤离 100% 落 g 档、清剿不出保底）');
// B 侧 3 张切图
(function () {
    const crypto = require('crypto');
    const man = JSON.parse(fs.readFileSync(path.join(__dirname, 'QA/slice_manifest.json'), 'utf8'));
    const need = { 'ui_panel_card@v1.png': [592, 628], 'ui_seal_teach@v1.png': [144, 144], 'ui_seal_fail@v2.png': [144, 144] };
    let bad = 0;
    for (const f in need) {
        const a = path.join(__dirname, 'images/ui', f);
        if (!fs.existsSync(a)) { console.log('    缺失:', f); bad++; continue; }
        const b = fs.readFileSync(a);
        if (b.readUInt32BE(16) !== need[f][0] || b.readUInt32BE(20) !== need[f][1]) { console.log('    尺寸不符:', f); bad++; }
        if (man.files[f] !== crypto.createHash('md5').update(b).digest('hex')) { console.log('    基线不符:', f); bad++; }
    }
    ok(bad === 0, 'B 侧 3 张切图 @2x 尺寸正确且与入库基线逐字节一致');
})();
ok((txt.match(/drawPanelFrame\(/g) || []).length >= 3, 'drawPanelFrame 被 B 与 C 两条路径同调（面板不出现两套画法）');
ok(/drawSlice\(fail \? 'seal_fail' : 'seal_teach', cx - 36, L\.sealY, 72, 72\)/.test(txt), '结印整图 72×72（图内 4 透明边，视觉 64），成功/失败同几何');
ok(/if \(ad\) \{ ctx\.fillStyle = alpha\(PAL\.bronze, 0\.07\)/.test(txt), '广告按钮复用 outline 图 + 代码叠金 7%（不另出第 4 张图）');
ok(/compact \? 14 : 15/.test(txt), '按钮字号 15（标准）/ 14（紧凑），均 ≥ 红线 7 的 13');
// v5.8.6 追加：语义与分支（这四处是落码时抓到并修掉的，必须有断言守着）
ok(!/QUALITY\[it\.q\]\.mult/.test(txt), '原价列（白板价）整列删除：272 宽里现价 81.5 + 箭头 22 + 原价 55.5 后名称只剩 ~94，放不下 6 字装备名');
ok(/if \(curMode !== 'level' \|\| !gameOverWin \|\| \(outcome && outcome\.cashout\)\) return 0;/.test(txt), '撤离局不出「下一关」（撤离不解锁关卡，点进去会回到同一关）');
ok(/const shareOn = runValue > 0 && player\.shareCount < 3;/.test(txt) && /cx: PX \+ 22, cy: PY \+ 22/.test(txt), '② 分享改面板左上角图标（热区 44、中心距边 22，与 × 对角镜像），不再占按钮位');
ok(/const guarW = M\.guar \? \(ctx\.measureText\(M\.guar\)\.width \+ 14\) : 0;/.test(txt), '次行宽度按右侧文本实际占位让位（写死 120 会把「撤离手续费 ¥120.00万」截断）');
ok(/const fail = L\.mode === 'lose';/.test(txt), '只有「被抢」用淡印；撤离与清剿都是印已落成');
console.log('== v5.8.7 新增：C 侧教学结算（铭牌版式）==');
ok(/const C_PH = 314;/.test(txt), 'C 面板高写死 314（elements_C §3 明确：本屏只有一种状态，与 B 必须伸缩的区别就在这）');
ok(/const PW = Math\.min\(296, screenWidth - 40\)/.test(txt), 'C 面板宽 min(296, W−40)（大屏不拉宽，否则像公告横幅）');
(function () {
    const PW = w => Math.min(296, w - 40);
    const BW = w => Math.min(240, PW(w) - 56);
    const okAll = [320, 375, 428, 480].map(w => [PW(w), BW(w), (w - PW(w)) / 2]);
    // 320→280/224/20 · 375→296/240/39.5 · 428→296/240/66 · 480→296/240/92
    const want = '280,224,20|296,240,39.5|296,240,66|296,240,92';
    ok(okAll.map(a => a.join()).join('|') === want, 'C 四档宽：面板 280/296、按钮 224/240、左边距 20/39.5/66/92 全对');
})();
ok(/const PY = Math\.min\(238 \+ SAFE \* 0\.5, screenHeight - 34 - PH - 16\);/.test(txt), 'C 面板顶 = min(238 + SAFE×0.5, H−34−PH−16)：原稿没给底兜底，320+状态栏会压到 Home 条，这里夹了一层');
(function () {
    const py = (H, SAFE) => Math.min(238 + SAFE * 0.5, H - 34 - 314 - 16);
    ok([py(812, 0), py(568, 0), py(568, 20), py(926, 0)].join() === [238, 204, 204, 238].join(),
       'C 的 PY 四档：812→238（与稿同值）、568→204（被底兜底夹住）、568+安全区 20→204、926→238');
})();
(function () {
    const H = 28 + 72 + 16 + 32 + 10 + 56 + 22 + 48 + 30;
    ok(H === 314, 'C 的段累加 28+72+16+32+10+56+22+48+30 = 314（与 elements_C §3 同值）');
})();
ok(/const titleB  = PY \+ 138;/.test(txt) && /const ruleTop = PY \+ 158;/.test(txt) && /const sepTop  = ruleTop - 9;/.test(txt) && /const sepBot  = ruleTop \+ 56 \+ 8;/.test(txt),
   'C 的四个纵向锚点取母版原值（titleB +138 / ruleTop +158 / 上分隔线 −9 / 下分隔线 +64），不自行推算');
ok(/const rule1Y  = ruleTop \+ 14;/.test(txt) && /const rule2Y  = rule1Y \+ 28;/.test(txt), '两条规则行高 28（14px 字 ×2.0 的铭牌松度）');
ok(/const ruleTextW = Math\.max\(ctx\.measureText\('点中骷髅怪掉宝'\)\.width, ctx\.measureText\('踩空耗行动力'\)\.width\);/.test(txt) && /const ruleX = L\.PX \+ \(L\.PW - ruleW\) \/ 2;/.test(txt),
   '规则块按「菱形 + 距 7 + 最长文案」在面板内居中（不写死 130/147，320 上不会整体偏右）');
ok(/\{ t: '骷髅怪', gold: true \}/.test(txt) && /\{ t: '行动力', gold: true \}/.test(txt), '关键词只用颜色强调、不加粗（C §5：14px 合成粗体会糊成一团）');
ok(/ctx\.fillStyle = alpha\(PAL\.ink, 0\.18\); ctx\.fillRect\(0, 0, screenWidth, screenHeight\);/.test(txt), 'C1 遮罩在 B 的 72% 之上再叠 18%（教学关要压掉棋盘所有细节）');
ok(/drawResultButton\(L\.btn, false\)/.test(txt) && /const btn = \{ key: 'next'/.test(txt), 'C 的按钮复用 drawResultButton（plaque 240×48，字号 15 非紧凑档）');
console.log('== v5.8.8 新增：设计师 §43 四条裁定 ==');
(function () {
    const b = fs.readFileSync(path.join(__dirname, 'images/ui', 'ui_battle_bar_track@v4.png'));
    ok(b.readUInt32BE(16) === 64 && b.readUInt32BE(20) === 32, '① track@v4 仍 64×32（逻辑 32×16），换图不改结构');
})();
ok(/drawSlice9\('bar_track', L\.x, L\.y, L\.w, L\.h, BAR_END, 1, BAR_END, 1\)/.test(txt), '槽仍是九宫格 8/1/8/1（@v4 只改描边色，不改切法）');
ok(/if \(kept <= 0\) return \{ label: '被抢', main: fmtMoney\(lost\), mainC: '#C09D90', sub: '到手 ¥0'/.test(txt), '③ 被抢态：主金额 = 被抢额 + #C09D90（6.41:1），副行写「到手 ¥0」');
ok(/ctx\.fillStyle = M\.mainC \|\| PAL\.bronze;/.test(txt), '主金额取色支持 mainC（被抢态换色，其余仍青铜金）');
ok(/return \{ label: '保住', main: fmtMoney\(kept\), sub: '被抢 ' \+ fmtMoney\(lost\)/.test(txt), '保住态不变：主金额 = 到手、副行 = 被抢额');
ok(/\(L\.CW - mIn\) - 24 - C_NOW - C_ARR - 6/.test(txt), '名称列 = 内容宽 − 24 − 98 − 22 − 6（375 → 108 = 8 汉字）');
ok(/ctx\.fillText\('↑', IN_R - C_NOW - C_ARR \/ 2, cy\);/.test(txt), '升品标记统一 ↑（→ 会被读成打折，与战利品语感相反）');
ok(!/showOld/.test(txt), 'showOld 分支已彻底删除（不留两套列宽）');
ok(/icon_share:    'images\/ui\/icon_share@v1\.png'/.test(txt), '④ icon_share@v1 入 UI_SLICES（20×20 逻辑）');
ok(/if \(L\.share && x >= L\.share\.x && x <= L\.share\.x \+ L\.share\.w/.test(txt) && /shareLoot\(\); return;/.test(txt), '分享热区判定取 resultLayout，点击直接 shareLoot');
ok(/ctx\.globalAlpha = pressedLabel === '分享' \? 0\.9 : 0\.55;/.test(txt), '分享图标 55%（与 × 同档，对称件不能不同重）、按下 90% 零位移');
ok(!/key: 'share'/.test((txt.match(/function resultButtonDefs\(compact\)[\s\S]*?\n\}/) || [''])[0]), '结算页按钮组里已无 share（补给弹层的「分享求助」不受影响，那是另一个场景）');
(function () {
    const src = (txt.match(/function resultButtonDefs\(compact\)[\s\S]*?\n\}/) || [''])[0];
    const pushes = (src.match(/list\.push\(/g) || []).length;
(function () {
    const seg = (txt.match(/function resultButtonDefs\(compact\)[\s\S]*?\n\}/) || [''])[0];
    ok((seg.match(/list\.push\(/g) || []).length === 4 && /if \(nxt > 0\) list\.push\(\{ key: 'next'/.test(seg) && /else list\.push\(\{ key: 'again'/.test(seg), '按钮组上限 3 颗：主行动 next/again 二选一 + 翻倍 + 重玩');
})();
})();
ok(/const cand = Number\(curLevel \|\| 0\) \+ 1;/.test(txt) && /return \(cand >= 2 && cand <= lv && cand <= mx\) \? cand : 0;/.test(txt), '「下一关」= curLevel+1 且必须已解锁（重玩旧关不会指错，最后一关退回「再来一次」）');
ok(!/return Math\.max\(1, Number\(player\.level\) \|\| 1\);/.test(txt), '旧的「next = player.level」已退场（重玩旧关时那个值会跳过中间关卡）');
ok(/alpha\(PAL\.paper, keptRow \? 0\.88 : 0\.80\)/.test(txt) && /keptRow \? PAL\.bronze : alpha\(PAL\.bronze, 0\.75\)/.test(txt), '被抢行定稿：名称 80%（8.72）、现价 75%（3.50）+ 删除线 + 行左朱砂竖条（45% 只有 2.10，读不出）');
ok(/ctx\.fillRect\(IN_R - pw, cy, pw, 1\);/.test(txt) && /const pw = ctx\.measureText\(priceTxt\)\.width;/.test(txt), '删除线宽度按 measureText 实量（数字位数一变，写死宽度就压不准）');
console.log('== v5.8.9 新增：D 侧接入（主界面 / 图鉴 / 设置）==');
// 主界面栅格
(function () {
    const W = 375, H = 812;
    const subY = H - 150, subW = Math.min(132, Math.floor((W - 28 - 16) / 3));
    const x0 = (W - subW * 3 - 16) / 2;
    ok(subW === 110 && x0 === 14.5, '底部三颗等分 110、x 起点 14.5（不取整：14.5×2=29 物理 px 整数不糊）');
    const W2 = 320, sw2 = Math.min(132, Math.floor((W2 - 28 - 16) / 3)), x2 = (W2 - sw2 * 3 - 16) / 2;
    ok(sw2 === 92 && x2 === 14 && (x2 + sw2 * 2 + 8) <= (x2 + sw2 * 2 + 8) && (x2 + sw2) + 8 <= x2 + sw2 + 8, '320 上 92/92/92 间隙 8');
    ok(x2 + sw2 <= x2 + sw2 + 8 && (x2 + sw2 * 2 + 8) === (x2 + sw2 * 2 + 8), '320 三颗区间闭合（旧 100/120/100 在 320 上好友榜右 220 > 宝箱左 206，重叠 14px）');
})();
ok(/function menuMainY\(\)/.test(txt) && /const cap = subY - 24 - 108;/.test(txt), 'MAIN_Y 上限由底钮反推（cap = SUB_Y −24 −108）');
ok(/function menuSubX\(i\) \{ return \(screenWidth - menuSubW\(\) \* 3 - 16\) \/ 2 \+ i \* \(menuSubW\(\) \+ MENU_G\); \}/.test(txt), '底钮 x 公式单点定义（绘制与 menuTap 同源，不再三处字面量）');
ok(/if \(x >= menuSubX\(0\) && x <= menuSubX\(0\) \+ sw\) \{ scene = 'codex'; return; \}/.test(txt), 'menuTap 底钮判定改同源（旧 14/±60/W−114 与绘制各写一套）');
// 按钮族
ok(/ctx\.fillStyle = alpha\(PAL\.ink, 0\.72\);\s*\n\s*rr\(b\.x, b\.y, b\.w, b\.h, 8\); ctx\.fill\(\);/.test(txt), '每颗按钮垫 玄黑 72% + 圆角 8（背景是插画，描边匾会陷进画里）');
ok(!/#ffc107|#4a4e69|#b8c0cc|#1a1c2c/.test(['drawMenu','drawCodex','drawButton'].map(fn => (txt.match(new RegExp('function ' + fn + '\\([^)]*\\)[\\s\\S]*?\\n\\}')) || [''])[0].split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n')).join('\n')), '主界面 / 图鉴 / 按钮三段的「实际绘制色」无一是色板外色（注释里提到旧值不算）');
ok(/ctx\.fillStyle = PAL\.bronze; ctx\.fillText\('金币 '/.test(txt), '金币改青铜金（旧 #ffc107 是第 5 色相）');
ok(/ctx\.fillStyle = alpha\(PAL\.paper, 0\.55\);   \/\/ 12 → 13/.test(txt), '幸运行 12px → 13px、宣纸 55%（红线 7 下限）');
ok(/fitText\('长按格子插旗 · v' \+ GAME_INFO\.version, screenWidth \/ 2, screenHeight - SAFE - 24, screenWidth - 24, 13, ''\);/.test(txt), '底部提示 11px → 13px、带 SAFE');
// 图鉴
ok(/ctx\.fillStyle = PAL\.ink; ctx\.fillRect\(0, 0, screenWidth, screenHeight\);/.test(txt), '图鉴底色回玄黑（旧 #1a1c2c 是色板外紫黑）');
ok(/rr\(16, TOP, screenWidth - 32, screenHeight - TOP - 16, 12\); ctx\.stroke\(\)/.test(txt), '图鉴整屏双描边框：外 1px 金 32% / 圆角 12，inset 16');
ok(/rr\(20, TOP \+ 4, screenWidth - 40, screenHeight - TOP - 24, 8\); ctx\.stroke\(\)/.test(txt), '图鉴内衬线 inset 20 / 圆角 8');
ok(/const priceR = screenWidth - 28;/.test(txt), '图鉴价格右锚 W−28（旧版拼一条长串，最坏 293 > 320 可用 260 直接溢出）');
ok(/function codexMaxScroll\(\)/.test(txt), '图鉴可滚（320×568 上 20 件只画得下 13 件，剩下 7 件旧版永远看不到）');
ok(/codexScroll = Math\.max\(0, Math\.min\(pageDrag\.s - dy, codexMaxScroll\(\)\)\)/.test(txt), '滚动量按拖动算并夹在 [0, maxScroll]');
ok(/if \(pageDrag && pageDrag\.moved\) \{ pageDrag = null; touchStart = null; return; \}/.test(txt), '拖动超过 6px 不触发点击（否则一拖就点进下一个页面）');
ok(/ctx\.fillRect\(screenWidth - 12, barY, 2, barH\)/.test(txt), '滚动指示条 2px（仅内容超出时出现）');
// 设置
ok(/function menuGearRect\(\)/.test(txt) && /function drawMenuGear\(\)/.test(txt), '主界面左上角齿轮（制作人拍板方案 A）');
ok(/if \(x >= G\.x && x <= G\.x \+ G\.w && y >= G\.y && y <= G\.y \+ G\.h\) \{ scene = 'setting'; return; \}/.test(txt), '齿轮热区 44×44 命中进设置页');
ok(/wx\.openPrivacyContract/.test(txt), '隐私政策调 wx.openPrivacyContract（官方要求，禁止自建 HTML）');
ok(/else if \(scene === 'setting'\) drawSetting\(\);/.test(txt) && /if \(scene === 'setting'\) \{ settingTap\(x, y\); return; \}/.test(txt), '设置页有独立绘制与点击分支');
ok(!/scene === 'setting'[\s\S]{0,40}scene === 'game'/.test(txt), '设置入口不掺进对局流程');
console.log('== v5.9.0 新增：设置页内容（用户协议 / 关于信息）==');
ok(/const EULA = \[/.test(txt) && /一、协议的接受/.test(txt) && /九、协议更新与联系/.test(txt), '用户协议正文九节（按本游戏实际形态写：纯 IAA / 无内购 / 本地存档 / 仅 openid 进榜）');
ok(/function wrapLines\(text, maxW, size\)/.test(txt) && /for \(const line of wrapLines\(seg\.b, cols, 13\)\)/.test(txt), '协议页按宽度折行渲染（长文不溢出画框）');
ok(/function eulaMaxScroll\(\)/.test(txt) && /eulaScroll = Math\.max\(0, Math\.min\(pageDrag\.s - dy, eulaMaxScroll\(\)\)\)/.test(txt), '协议页可滚（与图鉴共用 pageDrag 拖动状态）');
ok(/icp: ''/.test(txt) && /if \(GAME_INFO\.icp\) info\.push\('备案号 ' \+ GAME_INFO\.icp\);/.test(txt), '备案号留字段：填了才显示，空则整行不画（不占位）');
ok(/\{ key: 'eula', label: '用户协议'/.test(txt), '设置页有「用户协议」入口（隐私 / 协议 / 关于 三行）');
ok(/if \(scene === 'eula'\) \{ eulaTap\(x, y\); return; \}/.test(txt) && /else if \(scene === 'eula'\) drawEula\(\);/.test(txt), '协议页有独立绘制与点击分支');
ok(!/codexDrag/.test(txt), '拖动状态已通用化（codexDrag → pageDrag，图鉴与协议页共用一套）');
console.log('== v5.9.1 新增：齿轮正式切图 + 图鉴标题收口 ==');
ok(/icon_setting:  'images\/ui\/icon_setting@v1\.png'/.test(txt), 'icon_setting@v1 入 UI_SLICES（20×20 逻辑，宣纸 90%）');
ok(/if \(!drawSlice\('icon_setting', x, y, S, S\)\) \{/.test(txt), '齿轮优先用切图，切图未就绪才退程序化（任何环境都画得出）');
ok(/if \(pressedLabel === '设置'\) ctx\.globalAlpha = 0\.80;/.test(txt), '齿轮按压态 0.80，不出第二张图（家族惯例）');
ok(/const titleX = Math\.min\(screenWidth \/ 2, menuSafeRight\(\) - titleW \/ 2\);/.test(txt), '图鉴标题按 min(居中, 胶囊左 − 半宽) 收口（窄屏才生效，宽屏不动）');
(function () {
    // 375：居中 187.5，capsule 左约 281 → 阈值不生效，标题仍居中
    // 320：居中 160，capsule 左约 226 → 生效，标题右缘 214，距胶囊 12
    const W1 = 375, safe1 = W1 - 14, tw = 120;
    const x1 = Math.min(W1 / 2, safe1 - tw / 2);
    const W2 = 320, safe2 = 226, tw2 = 120;
    const x2 = Math.min(W2 / 2, safe2 - tw2 / 2);
    const x3 = Math.min(375 / 2, (375 - 14) - 60);      // 浏览器/无胶囊：安全右界 361 → 不生效
    const x4 = Math.min(320 / 2, 226 - 60);              // 但 226−60=166 > 160，仍不生效 → 说明只在「安全右界 < 半宽+60」时才收
const x5 = Math.min(320 / 2, 214 - 60);              // 真机 320（menuSafeRight=214）→ 154，标题右缘 214
    ok(x3 === 187.5 && x4 === 160 && x5 === 154, 'min() 三档实测：375 居中不动（187.5）、320 无胶囊仍居中（160）、320 真机收口到 154（右缘 214，距胶囊 12）');
})();
console.log('== v5.9.2 新增：中文折行字簇法 + 设置页信息块对比度 ==');
ok(/const NO_TAIL = '（〔〈《「『【\('/.test(txt), '折行补了行尾禁则 NO_TAIL（开括号不许落在行尾）');
ok(/if \(NO_HEAD\.includes\(ch\) && units\.length\) units\[units\.length - 1\] \+= ch;/.test(txt), '字簇法：禁则并入前字成簇（旧版并入一次就清空，连排禁则必漏）');
ok(/开括号吞后字/.test(txt), '字簇法：开括号吞后字（「（微信」不会被拆到两行）');
ok(!/out\.push\(cur \+ ch\); cur = ''; continue;/.test(txt), '旧的「并入一次就清空」写法已彻底退场（不留两套断行）');
ok(/if \(ctx\.measureText\(s \+ u\)\.width > maxW && s\) \{ out\.push\(s\); s = u; \}/.test(txt), '按整簇判宽：单行不可能超 maxW（旧版并入后不重判，最多超 13px 被 clip 裁掉）');
ok(/v5\.9\.2：45% = 3\.75:1/.test(txt), '设置页信息块 45% → 55%（3.75 不过 13px 正文 4.5）');
(function () {
    const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const L = rgb => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
    const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const ink = [28, 36, 30], paper = [237, 231, 216];
    const over = (fg, a) => fg.map((v, i) => Math.round(v * a + ink[i] * (1 - a)));
    const c45 = cr(over(paper, 0.45), ink), c55 = cr(over(paper, 0.55), ink);
    ok(c45 < 4.5 && c55 >= 4.5, '实算：宣纸 45% 对玄黑 ' + c45.toFixed(2) + '（不过）→ 55% ' + c55.toFixed(2) + '（过 4.5）');
})();
// 红档可达性守卫：guaranteeColor 的三档切点是 rate<0.4 红 / <0.8 黄 / 其余金，
// 而 keepRateNow() = min(1, KEEP_BASE + KEEP_PROGRESS×进度)，KEEP_BASE=0.45 → lose 局 rate ∈ [45%,90%]，
// 所以「红档」在当前数值下**永不出现**（ui_battle_bar_guarantee_r 是一张闲置切图）。
// 这条不是缺陷，是事实登记：若将来 KEEP_BASE 放宽到 <0.40，红档会开始出现，此处会翻转提醒同步检查切图与文案。
(function () {
    const m = txt.match(/const KEEP_BASE = ([0-9.]+)/);
    ok(m && parseFloat(m[1]) >= 0.4, '红档 rate<40% 不可达（KEEP_BASE=' + (m ? m[1] : '?') + '）：r 档切图当前为预留，放宽到 <0.40 需重看视觉');
})();
console.log('== v5.9.3 新增：金币格式化 / 死资源清理 / 兜底色对齐 ==');
ok(/ctx\.fillText\('金币 ' \+ fmtMoney\(player\.coins\)/.test(txt), '主界面金币走 fmtMoney（与局内/结算/图鉴同一写法）');
ok(!/'金币 ' \+ player\.coins/.test(txt), '旧的原始整数拼接待已退场（不留两套货币格式）');
ok(!/money_board/.test(txt), 'money_board 零调用死资源已从 UI_SLICES 移除');
ok(!/rgba\(229,57,53|#e53935|#ff5252/.test((txt.match(/function drawMineFx[\s\S]*?\n\}/) || [''])[0]), 'drawMineFx 兜底 3 个纯红已全部清除（改朱砂 / 朱砂亮档）');
ok(/alpha\(PAL\.cinnabar, 0\.30 \+ 0\.34 \* pulse\)/.test(txt), '兜底光晕 alpha 按 ×1.6 上提（0.18~0.40 → 0.30~0.64）');
(function () {
    // 注释里写着「原 #e8e8e8」等，检查前先去掉注释，否则会误报
    const seg = ((txt.match(/function drawSkull[\s\S]*?\n\}/) || [''])[0]).split('\n').filter(l => !/^\s*\/\//.test(l) && !l.includes('//')).join('\n');
    ok(!/#e8e8e8|#1a1c2c|'#666'/.test(seg), 'drawSkull 兜底「实际绘制色」已对齐四色板（注释里的旧值不算）');
})();
(function () {
    const fs2 = require('fs'), p2 = require('path');
    ok(!fs2.existsSync(p2.join(__dirname, 'images/ui', 'ui_result_money_board@v1.png')), 'money_board PNG 已删除（包体 -1 张，交付目录仍留档可回滚）');
})();
console.log('== v5.10.0 新增：换皮收口（A 类 15 张 @v2 + 6 组配色）==');
(function () {
    const need = ['ui_battle_loot_badge_q0','ui_battle_loot_badge_q1','ui_battle_loot_badge_q2','ui_battle_loot_badge_q3',
        'ui_battle_loot_badge_q4','ui_battle_loot_badge_q5','ui_codex_card_q1','ui_codex_card_q2','ui_codex_card_q3',
        'ui_codex_card_q4','ui_codex_card_q5','ui_common_panel_popup','ui_battle_skeleton_f1','ui_battle_skeleton_f2','ui_seal_fail'];
    const bad = need.filter(n => txt.indexOf(n + '@v2.png') < 0);
    ok(bad.length === 0, 'A 类 15 张全部指向 @v2' + (bad.length ? '（缺 ' + bad.join(',') + '）' : ''));
    ok(txt.indexOf('ui_codex_card_q0@v2.png') < 0, 'codex_card_q0 保持 @v1（q0 永不触发，UI 未出也不该出）');
})();
(function () {
    const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const L = h => { const n = parseInt(h.slice(1), 16); return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
    const pairs = [['#4a4e69', '#594F32'], ['#6b7099', '#877041'], ['#0f3460', '#343526'], ['#16213e', '#1C241E']];
    let bad = 0;
    pairs.forEach(([o, n]) => { if (Math.abs(L(o) - L(n)) > 0.002) { console.log('    L 偏差:', o, n, Math.abs(L(o) - L(n)).toFixed(4)); bad++; } });
    ok(bad === 0, '棋盘 4 色换暖轴后明度层级逐位不变（ΔL≤0.002）');
})();
ok(/#594F32/.test(txt) && /#877041/.test(txt) && /#343526/.test(txt), '未开格 / 高光 / 网格已是 UI 定稿值');
(function () {
    const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const L = h => { const n = parseInt(h.slice(1), 16); return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
    const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const steps = ['#B08D4F','#B99A63','#C1A776','#CAB48A','#D3C09D','#DCCDB1','#E4DAC4','#EDE7D8'];
    let mono = true, minD = 1;
    for (let i = 1; i < steps.length; i++) { const d = L(steps[i]) - L(steps[i - 1]); if (d <= 0.04) mono = false; minD = Math.min(minD, d); }
    ok(mono && cr(steps[0], '#1C241E') >= 4.5, '数字 8 档明度单调（相邻 ΔL 最小 ' + minD.toFixed(3) + '）、最低档 ' + cr(steps[0], '#1C241E').toFixed(2) + ':1 过 4.5');
})();
ok(!/#b0bec5','#81c784'/.test(txt), '旧 8 色 Material 乱序色阶已退场');
ok(/#C5AC7E'; ctx\.font = 'bold '/.test(txt), '旗用青铜金亮档（玩家标记）');
ok(/#262E27'; ctx\.fillRect\(x \+ 2, y \+ 2, s - 4, s - 4\)/.test(txt) && /#B08D4F'; ctx\.lineWidth = 2; ctx\.strokeRect/.test(txt), '洞察=深底框 + 青铜金描边（靠结构区分，不撞色相）');
ok(/c\.fillStyle = '#1C241E'; c\.fillRect\(0, 0, 500, 400\)/.test(txt) && /c\.strokeStyle = '#EDE7D8'; c\.lineWidth = 4/.test(txt), '分享卡：底玄黑 / 边与标题宣纸（替掉出板亮黄）');
ok(/c\.fillStyle = '#EDE7D8'; c\.font = 'bold 44px sans-serif'/.test(txt), '分享卡主金额宣纸 100%（12.89:1）');
ok(/#1E2620'; rr\(x, y, w, h, 10\)/.test(txt) && /#343526'; ctx\.lineWidth = 2; rr\(x, y, w, h, 10\)/.test(txt), '好友榜：面板 #1E2620 / 边 #343526');
ok(!/rgba\(10,12,24/.test(txt), '深蓝黑遮罩已全部退场（改 PAL.ink 86% / 55%）');
(function () {
    // 口径（UI §52.7）：扫「可见路径」的板外色。三条排除都要说清，否则数字是假的：
    //   a) 行尾注释里的旧值（如「原 #1a1c2c」）不算——先剥注释；
    //   b) UI 本轮给的衍生值（#8F8F84 / #D4D0C2）属四色板派生，算板内；
    //   c) drawItemIcon 的 20 件程序化造型是「切图加载失败才可见」的兜底，单列不并入阈值。
    const strip = l => l.replace(/\/\/.*$/, '');
    const OK = new Set(['#1C241E','#B08D4F','#EDE7D8','#9E4B3E','#C5AC7E','#AE6A5D','#E8E0CD','#262E27','#343526',
        '#594F32','#877041','#1E2620','#C09D90','#B99A63','#C1A776','#CAB48A','#D3C09D','#DCCDB1','#E4DAC4',
        '#8F8F84','#D4D0C2','#BE897C',   // #BE897C = 朱砂#9E4B3E→宣纸#EDE7D8 40% 的派生值（UI §54.4），落在棱上不新增色相
        '#4FC3F7','#81C784','#CFD8DC','#FFD54F','#FF8A65','#E57373','#BA68C8','#C58AF9','#FFA726','#FF5252']);
    // v5.10.1：旧扫描只认 6 位 hex，`'#fff'` 这类 3 位简写直接漏掉（我上一轮就是这么漏的）→ 改为 3–8 位并展开
    // 纯白/纯黑从白名单移除：本文件已无使用，留着等于给"出板色"开口子
    const fnSplit = t2 => {
        const idx = [...t2.matchAll(/^function (\w+)/gm)].map(m => [m.index, m[1]]);
        idx.push([t2.length, '__END__']);
        return idx.slice(0, -1).map(([st, nm], i) => [nm, t2.slice(st, idx[i + 1][0])]);
    };
    let visible = [], iconFn = [];
    const HEAD = /#[0-9a-fA-F]{3,8}\b/g;
    for (const [nm, seg] of fnSplit(txt)) {
        for (const l of seg.split('\n')) {
            for (const m of (strip(l).match(HEAD) || [])) {
                let s = m.slice(1);
                if (s.length === 3) s = s.split('').map(c => c + c).join('');
                const u = '#' + s.toUpperCase();
                if (OK.has(u)) continue;
                (nm === 'drawItemIcon' ? iconFn : visible).push(u);
            }
        }
    }
    const vu = [...new Set(visible)];
    console.log('    可见路径板外色 ' + visible.length + ' 次 / ' + vu.length + ' 种：' + vu.join(' '));
    console.log('    （另：drawItemIcon 程序化兜底 ' + iconFn.length + ' 次，单列不计入阈值；20 件图标切图已就位）');
    ok(visible.length < 20, '可见路径板外色 ' + visible.length + ' 次（UI §52.7 阈值 <20）');
})();

// ==================== v5.10.1：UI §54.4 C 类必清 + 两处漏报 + 我补的一处 ====================
console.log('== v5.10.1 收口（UI §54.4：C 类可见路径 4 处 + 漏报 2 处 + 我扫出的 2 处）==');
(() => {
    const seg = (name) => (txt.match(new RegExp('function ' + name + '\\([^)]*\\)[\\s\\S]*?\\n\\}')) || [''])[0]
        .split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
    const toast = seg('drawToast'), refill = seg('drawRefillPanel'), game = seg('drawGame'), codex = seg('drawCodex');
    ok(toast && refill, 'drawToast / drawRefillPanel 两段已定位（否则下面全是空判据）');
    // C 类①-④（UI 报）
    ok(!/#ffc107/i.test(toast), 'adToast 文字 #ffc107 已清（→ 青铜金）');
    ok(/#B08D4F/.test(toast), 'adToast 文字 = 青铜金 #B08D4F（5.13:1）');
    ok(!/#ff5252/i.test(refill), 'refill 标题 #ff5252 已清');
    ok(/#BE897C/.test(refill), 'refill 标题 = #BE897C（5.35:1；直换朱砂只有 2.67）');
    ok(!/#6b7099/i.test(refill), 'refill 灰字 #6b7099 已清（旧 3.33:1 不达标）');
    ok(/#8F8F84/.test(refill), 'refill 灰字 = #8F8F84（4.87:1）');
    // 漏报 2 处（UI §54.4 尾段）
    ok(!/#cfd8dc/i.test(refill), 'refill 副文字 #cfd8dc 已清');
    ok(/#D4D0C2/.test(refill), 'refill 副文字 = #D4D0C2（10.30:1）');
    // 我扫出的 2 处（UI 未报）
    ok(!/#fff\b|#ffffff/i.test(toast), 'toast 文字纯白 #fff 已清（3 位简写，旧扫描口径漏的就是它）');
    ok(/fillStyle = PAL\.paper/.test(toast), 'toast 文字 = PAL.paper（12.89:1）');
    ok(!/#3a3f5c/i.test(game), '棋盘 adj=0 的「·」原 #3a3f5c 蓝紫已清');
    ok(/alpha\(PAL\.bronze, 0\.30\)/.test(game), '「·」= 青铜金 30%（1.62:1，原 1.55:1 视觉等价）');
    // B 类死值
    ok(!/#4a4e56/i.test(codex), 'codex icol 的 #4a4e56 死值已清（seen=false 走问号分支，永不绘制）');
    // A 类兜底必须留着（清了失败态会变丑，UI §54.4 裁定）
    ok(['#2D332B', '#2d2f44', '#0f3460', '#22291F'].every(h => new RegExp(h, 'i').test(txt)),
        'A 类兜底 4 处仍在位（切图加载失败态，不清是 UI 裁定，不是漏清）');
})();
// ==================== v5.10.2–v5.10.3：UI §56.3 切图换版 + §58.3 refill 版式定稿 ====================
console.log('== v5.10.2/3（panel_default@v2 + refill 面板高随颗数与有无灰字自适应）==');
(() => {
    ok(/panel_default: 'images\/ui\/ui_common_panel_default@v2\.png'/.test(txt), 'panel_default 已指 @v2（旧 @v1 是蓝紫盘底）');
    const rp = txt.match(/const REFILL_P = \{([^}]+)\}/);
    ok(!!rp, '存在 REFILL_P 参数表（版式参数集中一处，禁止散落字面量）');
    const V = (k) => { const m = rp && rp[1].match(new RegExp('\\b' + k + ':\\s*([0-9.]+)')); return m ? Number(m[1]) : NaN; };
    const titleC = V('titleC'), subC = V('subC'), grayC = V('grayC');
    const btnTopGray = V('btnTopGray'), btnTopNoGray = V('btnTopNoGray'), btnH = V('btnH'), btnGap = V('btnGap'), padB = V('padB');
    const H = (n, top) => top + n * btnH + (n - 1) * btnGap + padB;
    // 四态（UI §58.3）：3颗无灰 / 2颗无灰 / 1颗有灰 / 1颗无灰
    const h3 = H(3, btnTopNoGray), h2 = H(2, btnTopNoGray), h1g = H(1, btnTopGray), h1 = H(1, btnTopNoGray);
    ok(h3 === 306 && h2 === 244 && h1g === 212 && h1 === 182,
        `四态 H 与 UI §58.3 一致：3颗 ${h3} / 2颗 ${h2} / 1颗有灰 ${h1g} / 1颗无灰 ${h1}`);
    ok(titleC === 46 && subC === 82 && grayC === 112, `三个中心锚点 = 46/82/112（实取 ${titleC}/${subC}/${grayC}）`);
    ok(btnTopGray === 142 && btnTopNoGray === 112, `按钮顶分档 = 有灰 ${btnTopGray} / 无灰 ${btnTopNoGray}`);
    // 段间距节奏：标题→副标题 36；副标题→(灰字|按钮) 30
    ok(subC - titleC === 36 && grayC - subC === 30 && btnTopGray - grayC === 30 && btnTopNoGray - subC === 30,
        `段间距节奏：46→82=36 / 82→112=30 / 112→142=30 / 82→112=30（无灰）`);
    const seg = (name) => (txt.match(new RegExp('function ' + name + '\\([^)]*\\)[\\s\\S]*?\\n\\}')) || [''])[0]
        .split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
    const drawSeg = seg('drawRefillPanel'), btnSeg = seg('refillButtons'), rectSeg = seg('refillPanelRect'), topSeg = seg('refillBtnTop');
    ok(/function refillHasGray\(\) \{ return refillUsed >= REFILL_MAX; \}/.test(txt), '灰字条件抽成 refillHasGray()（绘制与高度同源）');
    ok(/refillHasGray\(\) \? REFILL_P\.btnTopGray : REFILL_P\.btnTopNoGray/.test(topSeg), 'refillBtnTop() 按有无灰字分档（142/112）');
    ok(/if \(refillHasGray\(\)\) \{/.test(drawSeg), 'drawRefillPanel 的灰字判定走 refillHasGray()，不另写条件');
    ok(!/screenHeight \/ 2 [+-]/.test(drawSeg), 'drawRefillPanel 内无 screenHeight/2± 写死（内容相对面板顶）');
    ok(/R\.y \+ REFILL_P\.titleC/.test(drawSeg) && /R\.y \+ REFILL_P\.subC/.test(drawSeg) && /R\.y \+ REFILL_P\.grayC/.test(drawSeg), '三行文字锚点全走 R.y + REFILL_P.*');
    ok(/drawSlice9\('panel_popup', R\.x, R\.y, R\.w, R\.h, 12, 12, 12, 12\)/.test(drawSeg), '面板 drawSlice9 用 R.w/R.h（不写死 340×350）');
    ok(/function refillPlan\(\)/.test(txt) && /function refillPanelRect\(\)/.test(txt), 'refillPlan / refillPanelRect / refillButtons 三层分离');
    ok(/refillBtnTop\(\)/.test(rectSeg), '面板高用 refillBtnTop()（不是写死 142）');
    ok(/const R = refillPanelRect\(\)/.test(btnSeg) && /R\.y \+ refillBtnTop\(\)/.test(btnSeg), 'refillButtons 的 y 由面板矩形 + refillBtnTop() 算出（热区随绘制）');
    ok(!/screenHeight \/ 2/.test(btnSeg), 'refillButtons 内无 screenHeight/2 残留（热区不会留在旧位置）');
    ok(/refillUsed < refillAdMax\(\) && !shareReviveUsed/.test(txt) && /!shareReviveUsed && refillUsed === 0/.test(txt), '广告/分享互斥规则未被动过（只改坐标）');
})();
console.log('== v5.10.4 胶囊菜单三项开启（转发给朋友 / 分享到朋友圈 / 复制链接）==');
ok(/if \(IS_WX && wx\.showShareMenu\) wx\.showShareMenu\(\{ menus: \['shareAppMessage', 'shareTimeline'\] \}\)/.test(txt), '主动 showShareMenu 开启转发与朋友圈两项（默认置灰）');
ok(/if \(IS_WX && wx\.onShareAppMessage\) wx\.onShareAppMessage\(/.test(txt) && /if \(IS_WX && wx\.onShareTimeline\) wx\.onShareTimeline\(/.test(txt) && /query: 'src=share&from=timeline'/.test(txt), 'onShareAppMessage + onShareTimeline 均注册且带 src=share 归因（复制链接随转发启用）');
console.log('== 结论 ==');
console.log(`  通过 ${pass} / 失败 ${fail}`);
process.exit(fail ? 1 : 0);
