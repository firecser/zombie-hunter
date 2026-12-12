// verify_v580.js — v5.8.0 真机第 4 批 U10/U12/U17 修复（承接 verify_v579 全部项）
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
ok(/version: '5\.[5-8]\.[0-9]'/.test(txt), "GAME_INFO.version ∈ 5.5.x–5.8.x");

console.log('== 切图清单（51 项清单引用，废弃静态条 2 张不引用）==');
const UI_FILES = [
    'ui_common_panel_default@v1.png', 'ui_common_panel_popup@v1.png',
    'ui_common_btn_primary_normal@v1.png', 'ui_common_btn_primary_press@v1.png', 'ui_common_btn_primary_disable@v1.png',
    'ui_common_btn_secondary_normal@v1.png', 'ui_common_btn_secondary_press@v1.png', 'ui_common_btn_secondary_disable@v1.png',
    'ui_battle_bar_track@v1.png',
    'ui_battle_bar_ap_normal@v1.png', 'ui_battle_bar_ap_warn@v1.png',
    'ui_battle_bar_guarantee_r@v1.png', 'ui_battle_bar_guarantee_y@v1.png', 'ui_battle_bar_guarantee_g@v1.png',
    'ui_result_money_board@v1.png', 'ui_result_loot_row@v1.png', 'ui_result_loot_row_highlight@v1.png',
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
const slicesSeg = (txt.match(/const UI_SLICES = \{[\s\S]*?\n\};/) || [''])[0];
ok((slicesSeg.match(/images\/ui\//g) || []).length === 51, 'UI_SLICES 清单恰好引用 51 项（废弃静态条不再引用）');
ok((txt.match(/images\/ui\//g) || []).length === 52 && /const MENU_BG_SRC = 'images\/ui\/ui_menu_bg@v2\.png';/.test(txt), '全文 52 处引用 = 51 切图 + 1 可选背景图（独立加载，不算入清单）');
ok(!/ui_battle_bar_ap@v1|ui_battle_bar_guarantee@v1/.test(txt), '废弃静态绿条（首批 ap/guarantee）已从清单移除');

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
ok(/drawSlice9\(lowSteps \? 'bar_ap_warn' : 'bar_ap_normal', barX \+ 4, 128 \+ HUD_DY,/.test(txt), 'U13 行动力双态填充：起点随条移（barX+4），<25% 警示红');
ok(/const gKey = rate <= 0\.33 \? 'bar_guarantee_r' : \(rate <= 0\.66 \? 'bar_guarantee_y' : 'bar_guarantee_g'\);/.test(txt), '保底三档：≤33% 红 / 33–66% 黄 / >66% 绿');
ok(/drawSlice9\('bar_track', barX, 124 \+ HUD_DY, barW, 16, 4, 2, 4, 2\)/.test(txt), 'U13 行动力条：x=barX / 宽=barW（不再满宽），九宫格 4/2/4/2');
ok(/drawSlice9\('bar_track', barX, by, barW, 16, 4, 2, 4, 2\)/.test(txt), 'U13 保底条：与行动力条同 x 同宽（两行对齐）');
ok(/rr\(barX \+ 4, 128 \+ HUD_DY,/.test(txt) && /rr\(barX \+ 4, by \+ 4,/.test(txt), 'U13 填充对齐内容带（批注 4-2）+ fallback 动态色保留');

console.log('== B1 通用件接线（v5.3.0 承接）==');
ok(/const st = b\.disabled \? 'disable' : \(pressedLabel === b\.label \? 'press' : 'normal'\);/.test(txt), '按钮 normal/press/disable 三态');
ok(/drawSlice9\(img, b\.x, b\.y, b\.w, b\.h, 16, 12, 16, 16\)/.test(txt), '按钮九宫格 16/12/16/16');
ok(/drawSlice9\('panel_popup', screenWidth \/ 2 - 190, screenHeight \/ 2 - 200,/.test(txt), '结算底板复用 panel_popup');
ok(/drawSlice9\('money_board', screenWidth \/ 2 - 140, screenHeight \/ 2 \+ 40, 280, 56, 12, 12, 12, 12\)/.test(txt), '金额底板 280×56（v5.8.2 U16：+34→+40，底 +96）');
ok(/drawSlice9\(it\.keep \? 'loot_row_hl' : 'loot_row'/.test(txt), '战利品行两态（保住=绿/被抢=灰）');
ok(/drawSlice9\('panel_popup', screenWidth \/ 2 - 170, screenHeight \/ 2 - 146, 340, 350, 12, 12, 12, 12\)/.test(txt), '补给弹层 panel_popup');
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
ok(/if \(x >= 14 && x <= 102\) \{ scene = 'menu'; return; \}/.test(txt) && /drawButton\(\{ x: 14, y: OP_Y \+ 2, w: 88, h: 44, label: '返回' \}/.test(txt), "v5.8.2 U11：返回改为底部左槽 88×44，绘制/判定同坐标");
ok(/function makeShareCard/.test(txt) && /off\.width = 500; off\.height = 400/.test(txt) && /imageUrl: imageUrl/.test(txt), "BUG-008 离屏5:4分享成就图");
ok(/function guaranteeColor/.test(txt) && /const rc = guaranteeColor\(rate\)/.test(txt), "BUG-009 保底数字与条同档三色");
ok(/function menuSafeRight/.test(txt) && /measureText\(coinText\)\.width \+ 18/.test(txt), "BUG-010 胶囊安全区+钻石动态间距");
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
ok(/version: '5\.[5-8]\.[0-9]'/.test(txt), "版本号 5.7.5→5.7.9（承接 v5.7.5 项放宽）");
ok(/name = '无尽墓地'; cols = 16; rows = 16; mines = Math\.min\(54, 50 \+ \(n - 4\) \* 2\)/.test(txt), "levelCfg 上限 58→54（L317）");
ok(!/Math\.min\(58, 50 \+ \(n - 4\)/.test(txt), "旧上限 58 已移除");
ok(/v5\.7\.5 数值§25\/§26 拍板 A/.test(txt), "改动溯源注释在");
ok(/16×16\/54→114/.test(txt), "预算注释更新 54→114");
console.log('== v5.7.6 新增：P0\' 古墓皮换名 + 20 张切图接入 ==');
ok(/version: '5\.[5-8]\.[0-9]'/.test(txt), "版本号 5.7.6→5.7.9（承接 v5.7.6 项放宽）");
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
ok(/version: '5\.[5-8]\.[0-9]'/.test(txt), '版本号 5.7.7→5.7.9');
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
ok(/if \(isTutorialResult\(\)\) return \[mk\('next', '下一关 · 村口猎场'/.test(txt), '教学关结算只出「下一关」单按钮');
ok(/b\.key === 'next'/.test(txt) && /startLevel\(2\)/.test(txt) && /if \(player\.level < 2\)/.test(txt), 'next→第2关 + 解锁进度兜底');
ok(/if \(isTutorialResult\(\)\) \{ drawTutorialResult\(\); return; \}/.test(txt) && tutSeg.length > 0, 'drawResult 教学关早退 + drawTutorialResult 存在');
ok(!/money_board|drawItemRow|share|double/.test(tutSeg), '教学关简化结算无金额底板/清单/广告/分享');
ok(/LIST_N = 4, ROW_H = 30/.test(resSeg) && /slice\(0, LIST_N\)/.test(resSeg) && /runItems\.length > LIST_N/.test(resSeg), 'v5.8.2 U16：清单 4 行 / 行距 30 / 溢出计数');
ok(/const SEG_W = 88, AUX_W = 260;/.test(resSeg) && /fitText\(fmtMoney\(tot\)/.test(resSeg), '金额三段限宽 88 + fitText（长金额不越界）');
ok(/screenHeight \/ 2 \+ 112, AUX_W, 13/.test(resSeg), 'v5.8.2 U16：newBest +112（板底 +96 与按钮栈 +132 之间）');
ok(/fitText\('用时 '/.test(resSeg) && /fitText\('还差 '/.test(resSeg), '结算顶部用时/还差也走 fitText');
ok(!/制霸新手村的骷髅怪|猎杀骷髅怪 · 夺取装备带出村庄|drawSkull/.test(menuSeg), '主界面已去标题/副标题/骷髅头');
ok(/金币 ' \+ player\.coins/.test(menuSeg) && /钻石 ' \+ player\.gems/.test(menuSeg) && /'幸运\+'/.test(menuSeg), '主界面保留金币/钻石/幸运');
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
ok(/ctx\.fillStyle = '#1a1c2c'; ctx\.fillRect\(0, 0, screenWidth, screenHeight\);\s*if \(!menuBgImg \|\| !menuBgImg\.__ok\) return false;/.test(txt), '纯色兜底先铺底再判就绪（未加载不白屏）');
ok(!/ui_menu_bg[^']*'\s*,\s*'images\/ui/.test(txt) && !/bg[a-z_]*:\s*'images\/ui\/ui_menu_bg/.test(txt), '背景图未混入 UI_SLICES 清单（独立可选加载）');
console.log('== v5.7.9 新增：背景图换 v2（1080×1920，修放大发虚 + 火焰成光源）==');
(function () {
    const p2 = path.join(__dirname, 'images', 'ui', 'ui_menu_bg@v2.png');
    const p1 = path.join(__dirname, 'images', 'ui', 'ui_menu_bg@v1.png');
    if (!fs.existsSync(p2)) { ok(false, '运行时资产 images/ui/ui_menu_bg@v2.png 存在'); return; }
    ok(true, '运行时资产 images/ui/ui_menu_bg@v2.png 存在');
    const st = fs.statSync(p2);
    ok(st.size <= 700 * 1024, 'v2 体积 ≤700KB（实测 ' + (st.size / 1024).toFixed(1) + ' KB）');
    const buf = fs.readFileSync(p2);
    ok(buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'v2 PNG 魔数正确');
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), ct = buf[25];
    ok(w === 1080 && h === 1920, 'v2 尺寸 1080×1920（实测 ' + w + '×' + h + '）');
    ok(ct === 2 || ct === 3, 'v2 无 alpha 通道类型（colorType=' + ct + '，3=P 索引色）');
    ok(buf.indexOf(Buffer.from('tRNS')) === -1, 'v2 无 tRNS 透明块（索引色不透明）');
    ok(fs.existsSync(p1), 'v1 保留未删（回滚 = 改 MENU_BG_SRC 一行）');
    const DELIV2 = 'C:/Users/guoxiaoyu/Documents/new-03/UI/正式UI/slices/ui_menu_bg@v2.png';
    if (fs.existsSync(DELIV2)) {
        const crypto = require('crypto');
        const ha = crypto.createHash('md5').update(fs.readFileSync(p2)).digest('hex');
        const hb = crypto.createHash('md5').update(fs.readFileSync(DELIV2)).digest('hex');
        ok(ha === hb, 'v2 与 UI 交付件逐字节一致（md5 ' + ha.slice(0, 8) + '…）');
    }
})();
console.log('== v5.8.0 新增：U10 顶部安全区 / U12 件数测量 / U17 图鉴未获得 ==');
ok(/function hudTopInset\(\)/.test(txt) && /statusBarHeight/.test(txt) && /getMenuButtonBoundingClientRect\(\)/.test(txt), 'U10 双路取安全区（状态栏高 / 胶囊底）');
ok(/return Math\.min\(top, 96\);/.test(txt), 'U10 上限 96（极端机型不把棋盘挤没）');
ok(/const HUD_TOP = hudTopInset\(\);/.test(txt) && /const HUD_DY = HUD_TOP - 30;/.test(txt), 'U10 HUD_TOP/HUD_DY 只算一次');
ok(/ctx\.fillText\(coinText, 12, 30 \+ HUD_DY\)/.test(txt), 'U10 金币行下移到安全区之下');
ok(/menuSafeRight\(\), 30 \+ HUD_DY\)/.test(txt), 'U10 骷髅怪计数行下移');
ok(/screenWidth \/ 2, 56 \+ HUD_DY\)/.test(txt) && !/fillText\('撤离'/.test(txt), 'U10 关卡名/时间行随安全区下移；v5.8.2 顶部返回·撤离文字已删');
ok(/const topH = 220 \+ HUD_DY, botH = 120;/.test(txt), 'U10 棋盘可用高度随安全区收缩（格子自适应）');
ok(/const bx = 12, by = 220 \+ HUD_DY/.test(txt) && /v5\.8\.0 U10：与 drawGame 同源/.test(txt), 'U10 cellAt 与绘制同源（点击不偏）');
ok(/const OP_Y = screenHeight - 104;/.test(txt) && /y >= OP_Y \+ 2 && y <= OP_Y \+ 46/.test(txt), 'v5.8.2 U11：hudTap 判定移至底部三槽（与绘制同源）');
ok(/const lootText = '战利品 ' \+ fmtMoney\(runValue\);/.test(txt) && /const lootW = ctx\.measureText\(lootText\)\.width;/.test(txt), 'U12 先取字符串、用 17px 字体量宽');
ok(!/ctx\.measureText\('战利品 ' \+ fmtMoney\(runValue\)\)\.width \+ 18/.test(txt), 'U12 旧错测量（12px 下量 17px 文本）已移除');
ok(/if \(seen\) drawItemIcon\(item\.id, 42, y, 11, icol\);/.test(txt) && /ctx\.fillText\('？', 42, y \+ 1\)/.test(txt), 'U17 已获得画真图 / 未获得画问号');
ok(/\(seen \? item\.name : '？？？'\)/.test(txt), 'U17 未获得名显示 ？？？，白价与红价保留');
ok(/\(\?\?\?\)|'？'/.test(txt) && /globalAlpha = 0\.45/.test(txt), 'U17 未获得卡片底压到 45% 与已获得区分');
console.log('== v5.8.1 新增：U13 标签与自己的条同行（文字在左 / 条在右 / 不再满宽）==');
ok(/const labelW = Math\.max\(ctx\.measureText\('撤离保底 100%'\)\.width/.test(txt), 'U13 标签区宽按「最长文案 100%」量（条宽不随数字抖动）');
ok(/const barX = 12 \+ labelW, barW = screenWidth - barX - 12;/.test(txt), 'U13 barX/barW 由标签区宽推出（不再 screenWidth-24）');
ok(/ctx\.fillText\(apLabel, 12, 132 \+ HUD_DY\);/.test(txt) && /ctx\.fillText\(gLabel, 12, 156 \+ HUD_DY\);/.test(txt), 'U13 两个标签都左对齐 x=12，各自与自己的条同行');
ok(/drawSlice9\('bar_track', barX, 124 \+ HUD_DY/.test(txt) && /const by = 148 \+ HUD_DY;/.test(txt), 'U13 两行条 y=124 / 148（行距 24，与文字基线 132 / 156 同心）');
ok(!/screenWidth - 12, 106 \+ HUD_DY/.test(txt), 'U13 右上角不再挂保底百分比（旧跨行指认已移除）');
console.log('== v5.8.2 新增：U11 底部三槽 / U14 教学面板 / U15 主界面 / U16 结算版式 ==');
// U11
ok(/drawButton\(\{ x: 14, y: OP_Y \+ 2, w: 88, h: 44, label: '返回' \}, false\);/.test(txt), 'U11 返回：底部左槽 88×44，secondary 样式');
ok(/drawButton\(\{ x: screenWidth - 102, y: OP_Y \+ 2, w: 88, h: 44, label: '撤离' \}, false\);/.test(txt), 'U11 撤离：底部右槽 88×44，secondary（非实心，防手滑）');
ok(!/fillText\('返回', 12, 84/.test(txt) && !/ctx\.fillText\('撤离', menuSafeRight\(\), 84/.test(txt), 'U11 顶部两处纯文字已删除');
ok(/screenWidth - 102 && x <= screenWidth - 14\) \{ cashOut\(\); return; \}/.test(txt), 'U11 撤离判定与右槽同坐标');
// U14
ok(/screenHeight \/ 2 - 180, 380, panelBottom - \(screenHeight \/ 2 - 180\)/.test(txt), 'U14 教学面板顶 −180（原 −200）');
ok(/h2 \+ 17, 46, true\)\]/.test(txt), 'U14 教学按钮顶 +17（中心 +40、底 +63、距面板底 33）');
ok(/screenHeight \/ 2 - 136, 340, 28, 'bold'/.test(txt) && /screenHeight \/ 2 - 96, 340, 15, ''/.test(txt), 'U14 标题 −136 / 引导 −96');
// U15
ok(/const sy = Math\.max\(300, Math\.min\(372, screenHeight - 300\)\);/.test(txt), 'U15 主界面按钮下移到 372（避开铜牌带 250–360，极小屏退 300）');
// U16
ok(/const TOP = h2 \+ 132, LIMIT = screenHeight - 12;/.test(txt), 'U16 按钮栈起点 +132');
ok(/if \(bottomOf\(out\) > LIMIT\) \{ hh = 42; gap = 10; out = build\(\); \}/.test(txt), 'U16 第2级：压缩 46/12 → 42/10');
ok(/const up = Math\.min\(over, Math\.max\(0, TOP - \(h2 \+ 100\)\)\);/.test(txt), 'U16 第3级：上移上限由金额板底推出（不越过内容区）');
ok(/list\.splice\(si, 1\); out = raise\(build\(\)\);/.test(txt), 'U16 第4级：568 老机型砍「分享」，保留出口与变现位');
ok(/screenHeight \/ 2 \+ 48, AUX_W, 15, ''/.test(txt) && /screenHeight \/ 2 \+ 64, AUX_W, 26, 'bold'/.test(txt) && /screenHeight \/ 2 \+ 82, AUX_W, 12/.test(txt), 'U16 cashout 三行 +48/+64/+82 全在板内（40~96）');
ok(/screenHeight \/ 2 - 122, 340, 14, 'bold'/.test(txt), 'U16 失败提示 −122，不再被首行底板压住');
ok(/const LIST_N = 4, ROW_H = 30;/.test(txt), 'U16 清单 4 行 / 行距 30');
console.log('== 结论 ==');
console.log(`  通过 ${pass} / 失败 ${fail}`);
process.exit(fail ? 1 : 0);
