// 制霸新手村的骷髅怪 - 反扫雷掉宝版 v5.2.1
// v5.2.1：补齐分享归因埋点 share_entry(src/lv/first_open)，保留 share_open 不断裂；first_open 由首次打开标记判定
//   仅埋点字段补齐，核心玩法(棋盘/行动力/掉宝经济/结算保底/洞察符)零改动
// v5.2.0：发行拍板落地——分享归因(src=share)、新档首杀保底橙色品质(代码档位名"传说"q4，红色"绝世"q5不保底)、分关卡好友榜
//   分享进入可识别来源并上报；榜单按 CD().key 分组，避免高关卡玩家垄断；不做全服榜(需后端，与低预算冲突)
//   流量主资格已达成，ROI/收入目标不设硬门槛；已备案暂不改名
// v5.1.0：技能精简——底部只保留洞察符(持续标记一只骷髅直到击杀，不插旗不锁死)，删除透视镜/探测器/补力卡
//   理由：行动力充裕使"省步/补步"技能失效；全场现形架空no-guess推理；其余技能无增量信息
// v5.0.0：核心玩法反转——雷=骷髅怪(携带装备)，点中骷髅怪=击杀必掉装备；踩空=显示周围骷髅数+耗1行动力
//   行动步数制：预算=round(骷髅数×3.2+格数×0.1)，来源：弱solver完美玩家模拟(p95×1.10陡坡紧预算,3000局/档校准)
//   实测完美玩家完成一局点击数：教学~5/初级24/中级67/高级148，p95为8/33/83/173——"连续踩空扣命"已被证伪废弃
//   no-guess棋盘：随机布雷+弱solver验证纯逻辑可解，重试上限500(16×16平均3.85ms,最坏236次重试)
//   广告点位重映射：行动力补给(+40%预算,限2次,自愿)/结算带出翻倍/每日宝箱；不看广告也能完整带出
// v4.2.x：搜打撤掉宝(20物品×6品质/分家结算/单局最佳)、物品专属造型、格子形象层自适应
// 主题融合：名字保留「制霸新手村的骷髅怪」，玩法为猎杀骷髅怪+夺取装备带出
// 基于 原生 Canvas 2D，双端适配（微信 wx.* / 浏览器预览）
// IAA：复用已上线广告位与稳定广告模块（看门狗/单例onClose/埋点），storage key 全部换新前缀

// ==================== 环境适配 ====================
const IS_WX = (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function');
const canvas = IS_WX ? wx.createCanvas() : document.createElement('canvas');
const ctx = canvas.getContext('2d');
let screenWidth = canvas.width;
let screenHeight = canvas.height;
if (!IS_WX) {
    canvas.style.display = 'block';
    canvas.style.margin = '0 auto';
    document.body && document.body.appendChild(canvas);
}

function resizeCanvas() {
    if (IS_WX) return;
    const maxW = 480, maxH = 820;
    let w = Math.min(window.innerWidth, maxW);
    let h = Math.min(window.innerHeight, maxH);
    screenWidth = canvas.width = Math.round(w);
    screenHeight = canvas.height = Math.round(h);
}
resizeCanvas();
if (!IS_WX && typeof window !== 'undefined') window.addEventListener('resize', resizeCanvas);

// ==================== v5.8.0 U10：顶部安全区（刘海/状态栏/胶囊不得压住第一行读数）====================
// 依据：QA §44.1 U10 —— 全文件无 statusBarHeight/safeArea 读取，顶部 y=30/56/84/106 全为固定值，
// 真机（黑鲨5pro 2400×1080，状态栏+胶囊高约 88px）把「金币/钻石/骷髅怪」整行遮住，玩家算不清还能撑几步。
// 取「状态栏高 + 12」与「胶囊底 + 8」的较大值；浏览器/取不到时回落到旧基线 30（HUD_DY=0，行为不变）。
// 上限 96：极端机型（折叠屏/异形屏）也不允许把棋盘挤没。
function hudTopInset() {
    let top = 30;
    if (IS_WX) {
        try {
            const wi = (wx.getWindowInfo ? wx.getWindowInfo() : (wx.getSystemInfoSync ? wx.getSystemInfoSync() : null));
            const sb = (wi && wi.statusBarHeight) || 0;
            if (sb > 0) top = Math.max(top, sb + 12);
        } catch (e) { }
        try {
            const r = wx.getMenuButtonBoundingClientRect();
            if (r && r.bottom > 0) top = Math.max(top, r.bottom + 8);
        } catch (e) { }
    }
    return Math.min(top, 96);
}
const HUD_TOP = hudTopInset();
const HUD_DY = HUD_TOP - 30;   // 相对旧基线 30 的下移量；浏览器下为 0

// ==================== v5.8.4 E1：版式单一真源（UI 定稿 layout_A@v2 / elements_A@v2）====================
// 依据：UI 文档 §36.7 + `UI/正式UI/layout/A_v1/elements_A@v2.md`（375×812 基准，坐标相对屏幕左上）。
// 规矩：凡「条 / 标签列 / 数值列 / 棋盘原点 / 底部三槽」的位置与尺寸只允许从这里取值，
// 绘制与点击判定必须调同一函数 —— 上一轮出现过的「绘制改了、cellAt 没改」就是靠这条堵住的。
// 所有值由设计师给定，工程侧只做机型推导，不自行调版式（红线：布局归 UI）。
const HUD_L = 14;              // 左右安全边距（红线 9：12–20，取 14）
const HUD_LABEL_W = 56;        // 标签列宽（4 字 ×13px = 52，系统字体跨平台最宽 +4%）
const HUD_LABEL_GAP = 10;      // 标签 → 条
const HUD_VAL_W = 42;          // 数值列宽（`100%` / `114` / `999` 最宽 ≈38，固定才能让条右端不抖）
const HUD_VAL_GAP = 8;         // 条 → 数值
const BAR_H = 16;              // 条高（@2x 下 32 物理像素 1:1，端头半径 8 落整数）
const BAR_PAD = 1;             // 填充相对槽的内缩（elements_A@v2 A16/A20「内缩 1」；不内缩会把槽的 1px 金边整条盖掉）
const BAR_END = 8;             // 填充九宫格端头（= 条高/2）
const HUD_ROWS = { r1: 8, r2: 44, r3: 72, r4: 102, r5: 132, rule: 162, blockH: 176, board: 172 };
const HUD_H = { r1: 32, r2: 24, r3: 26, r4: 26, r5: 26 };
const BOTTOM_SAFE = 34;        // 底部安全区（红线 2，Home 条）
const OPBAR_H = 72;            // 底栏高（44 + 上下 14）
const OP_BTN_W = 76, OP_BTN_H = 44;   // 返回 / 撤离
const OP_INS_H = 48, OP_INS_MAX = 96; // 洞察（主行动，尺寸差 = 权重差）
// 条布局：y 为行顶，条在行内垂直居中
function barLayout(rowTop) {
    const x = HUD_L + HUD_LABEL_W + HUD_LABEL_GAP;
    const w = Math.max(24, screenWidth - HUD_L - HUD_LABEL_W - HUD_LABEL_GAP - HUD_VAL_GAP - HUD_VAL_W - HUD_L);
    return { x: x, w: w, y: rowTop + (HUD_H.r4 - BAR_H) / 2, h: BAR_H, labelX: HUD_L, labelW: HUD_LABEL_W, valRight: screenWidth - HUD_L };
}
// 棋盘原点：HUD 块底 164 + 8 间隙（块内相对位置固定，整块随安全区下移）
function boardTop() { return HUD_ROWS.board + HUD_DY; }
function boardLeft() { return 12; }
// 底部操作条三槽：绘制与点击同一来源（320 屏洞察收 92 换回 24 的破坏性间距）
function opBarLayout() {
    const top = screenHeight - BOTTOM_SAFE - OPBAR_H;
    const insW = Math.min(OP_INS_MAX, screenWidth - 2 * HUD_L - OP_BTN_W * 2 - 24 * 2);
    const gap = (screenWidth - 2 * HUD_L - OP_BTN_W * 2 - insW) / 2;
    return {
        top: top,
        back:    { x: HUD_L, y: top + (OPBAR_H - OP_BTN_H) / 2, w: OP_BTN_W, h: OP_BTN_H },
        insight: { x: HUD_L + OP_BTN_W + gap, y: top + (OPBAR_H - OP_INS_H) / 2, w: insW, h: OP_INS_H },
        leave:   { x: screenWidth - HUD_L - OP_BTN_W, y: top + (OPBAR_H - OP_BTN_H) / 2, w: OP_BTN_W, h: OP_BTN_H }
    };
}

// ==================== B1 冻结切图接入（v5.3.0 · 20 项全部冻结，规格见 UI/正式UI/slices/B1切图参数表_v1.md）====================
// 切图均为透明底 @2x，逻辑坐标 = PNG 坐标 ÷ 2；未加载完成时一律走原程序化绘制兜底（fallback），任何环境可跑。
const UI_SLICES = {
    panel_default: 'images/ui/ui_common_panel_default@v2.png',        // 96×96 逻辑，九宫格 8/8/8/8（v5.10.2 换暖族，旧 @v1 蓝紫）
    panel_popup:   'images/ui/ui_common_panel_popup@v2.png',          // 128×128 逻辑，九宫格 12/12/12/12
    btn_p_normal:  'images/ui/ui_common_btn_primary_normal@v1.png',   // 112×64 逻辑，九宫格 16/12/16/16
    btn_p_press:   'images/ui/ui_common_btn_primary_press@v1.png',
    btn_p_disable: 'images/ui/ui_common_btn_primary_disable@v1.png',
    btn_s_normal:  'images/ui/ui_common_btn_secondary_normal@v1.png', // 112×56 逻辑，九宫格 16/12/16/16
    btn_s_press:   'images/ui/ui_common_btn_secondary_press@v1.png',
    btn_s_disable: 'images/ui/ui_common_btn_secondary_disable@v1.png',
    // v5.8.4 A 侧换图（UI §37 / slices_A@v2）：满出血 16 高 + 九宫格 8/1/8/1。
    // @v2 那 5 张是「8 高色带居中放在 16 高盒里」（实测不透明行仅 8–23 行），按 16 画只会得到 8 高细条，故整批换版。
    bar_track:     'images/ui/ui_battle_bar_track@v4.png',            // 32×16 逻辑，九宫格 8/1/8/1（v5.8.8：v3 渐变上缘 1.77 / 右端帽 2.47 仍不过，v4 单色整圈 3.61:1）
    bar_ap_normal: 'images/ui/ui_battle_bar_ap_normal@v3.png',        // 行动力填充·青铜金档（sp≥25%）
    bar_ap_warn:   'images/ui/ui_battle_bar_ap_warn@v3.png',          // 行动力填充·朱砂档（sp<25%）
    bar_guarantee_r: 'images/ui/ui_battle_bar_guarantee_r@v3.png',    // 保底填充·朱砂档（rate<40%）
    bar_guarantee_y: 'images/ui/ui_battle_bar_guarantee_y@v3.png',    // 保底填充·青铜金档（40%≤rate<80%）
    bar_guarantee_g: 'images/ui/ui_battle_bar_guarantee_g@v3.png',    // 保底填充·宣纸金档（rate≥80%，键名沿用 g）
    // v5.8.4 A 侧新增：底部三槽（76×44 / 96×48 / 76×44）+ 3 枚 HUD 图标（slices_A@v2 S7–S12）
    btn_outline:   'images/ui/ui_btn_outline@v1.png',                 // 76×44 逻辑，九宫格 12/12/12/12（返回）
    btn_plaque:    'images/ui/ui_btn_plaque@v2.png',                  // 96×48 逻辑，九宫格 16/14/16/14（洞察，权重最高）
    btn_danger:    'images/ui/ui_btn_danger@v1.png',                  // 76×44 逻辑，九宫格 12/12/12/12（撤离，朱砂描边无填充）
    icon_coin:     'images/ui/icon_coin@v1.png',                      // 18×18 逻辑，整图
    icon_gem:      'images/ui/icon_gem@v1.png',                       // 12×12 逻辑，整图
    icon_insight:  'images/ui/icon_insight@v1.png',                   // 20×20 逻辑，整图
    icon_share:    'images/ui/icon_share@v1.png',                     // 20×20 逻辑，整图（结算页左上角，与右上角 × 对称）
    icon_setting:  'images/ui/icon_setting@v1.png',                   // 20×20 逻辑，整图（主界面左上角齿轮，宣纸 90%）
    // v5.8.6 B 侧（结算面板）：面板 296×314 九宫格 22/22/22/22，396 拉到 316–630 不变形；
    // 结印 72×72 整图（图内四周 4 透明边，视觉 64），成功/失败两张同几何
    panel_card:    'images/ui/ui_panel_card@v1.png',                  // 296×314 逻辑，九宫格 22/22/22/22
    seal_teach:    'images/ui/ui_seal_teach@v1.png',                  // 72×72 逻辑，整图（成功态朱砂实印）
    seal_fail:     'images/ui/ui_seal_fail@v2.png',                   // 72×72 逻辑，整图（失败态淡印：印淡了但纹还在）
    loot_row:      'images/ui/ui_result_loot_row@v1.png',             // 384×48 逻辑，九宫格 4/4/4/4
    loot_row_hl:   'images/ui/ui_result_loot_row_highlight@v1.png',
    badge_q0:      'images/ui/ui_battle_loot_badge_q0@v2.png',        // 22×22 逻辑，整图使用
    badge_q1:      'images/ui/ui_battle_loot_badge_q1@v2.png',
    badge_q2:      'images/ui/ui_battle_loot_badge_q2@v2.png',
    badge_q3:      'images/ui/ui_battle_loot_badge_q3@v2.png',
    badge_q4:      'images/ui/ui_battle_loot_badge_q4@v2.png',
    badge_q5:      'images/ui/ui_battle_loot_badge_q5@v2.png',
    // B3 正式稿第一批（v5.4.0）：20 件装备图标 128×128 @2x（64 逻辑画布），材质上色、品质中立（品质由徽章环/飘字承载）
    icon_sandal:      'images/ui/icon_equip_sandal@v1.png',
    icon_bracer:      'images/ui/icon_equip_bracer@v1.png',
    icon_flask:       'images/ui/icon_equip_flask@v1.png',
    icon_rope:        'images/ui/icon_equip_rope@v1.png',
    icon_rusty_sword: 'images/ui/icon_equip_rusty_sword@v1.png',
    icon_wood_shield: 'images/ui/icon_equip_wood_shield@v1.png',
    icon_bone_necklace: 'images/ui/icon_equip_bone_necklace@v1.png',
    icon_leather_armor: 'images/ui/icon_equip_leather_armor@v1.png',
    icon_iron_helm:   'images/ui/icon_equip_iron_helm@v1.png',
    icon_hunter_bow:  'images/ui/icon_equip_hunter_bow@v1.png',
    icon_staff:       'images/ui/icon_equip_staff@v1.png',
    icon_scroll:      'images/ui/icon_equip_scroll@v1.png',
    icon_earring:     'images/ui/icon_equip_earring@v1.png',
    icon_pocket_watch: 'images/ui/icon_equip_pocket_watch@v1.png',
    icon_talisman:    'images/ui/icon_equip_talisman@v1.png',
    icon_mithril:     'images/ui/icon_equip_mithril@v1.png',
    icon_ench_sword:  'images/ui/icon_equip_ench_sword@v1.png',
    icon_temple_badge: 'images/ui/icon_equip_temple_badge@v1.png',
    icon_dragon_scale: 'images/ui/icon_equip_dragon_scale@v1.png',
    icon_crown:       'images/ui/icon_equip_crown@v1.png',
    // B3 第二批（v5.5.0）：图鉴卡片底（空底，装备图形由 ICON_BY_ID 叠加；六色独立资源不运行时染色）
    codex_card_q0: 'images/ui/ui_codex_card_q0@v1.png',              // 64×64 逻辑，九宫格 8/8/8/8
    codex_card_q1: 'images/ui/ui_codex_card_q1@v2.png',
    codex_card_q2: 'images/ui/ui_codex_card_q2@v2.png',
    codex_card_q3: 'images/ui/ui_codex_card_q3@v2.png',
    codex_card_q4: 'images/ui/ui_codex_card_q4@v2.png',
    codex_card_q5: 'images/ui/ui_codex_card_q5@v2.png',
    // B4（v5.5.0）：骷髅击杀形象双帧（红光晕预烘焙，程序只做亮/暗交替；合规红线：卡通微萌非写实）
    skeleton_f1:   'images/ui/ui_battle_skeleton_f1@v2.png',         // 脉冲峰帧（亮）
    skeleton_f2:   'images/ui/ui_battle_skeleton_f2@v2.png'          // 脉冲谷帧（暗）
};
// 装备 id → 切图键映射（与代码 ITEMS id 一一对应，勿调换）
const ICON_BY_ID = {
    shoe: 'icon_sandal', bracelet: 'icon_bracer', flask: 'icon_flask', rope: 'icon_rope',
    rustsword: 'icon_rusty_sword', woodshield: 'icon_wood_shield', bonechain: 'icon_bone_necklace',
    leather: 'icon_leather_armor', ironhelm: 'icon_iron_helm', bow: 'icon_hunter_bow',
    staff: 'icon_staff', scroll: 'icon_scroll', earring: 'icon_earring', watch: 'icon_pocket_watch',
    talisman: 'icon_talisman', silver: 'icon_mithril', enchant: 'icon_ench_sword',
    badge: 'icon_temple_badge', dragonscale: 'icon_dragon_scale', crown: 'icon_crown'
};
const uiImgs = {};
function createUiImage() {
    // 微信开发者工具「预编译」会静态扫描 wx.createImage().src 直接赋值，变量路径会误报 ENOENT——用间接调用规避（与 legacy createGameImage 同源）
    if (IS_WX) { const factory = wx.createImage; return factory(); }
    return new Image();
}
function loadUiSlices() {
    for (const k in UI_SLICES) {
        const im = createUiImage();
        im.onload = () => { im.__ok = true; };
        im.onerror = () => { console.log('UI切图加载失败:', k); };
        im.src = UI_SLICES[k];
        uiImgs[k] = im;
    }
}
// v5.7.7 制作人拍板（发行简报 §32.4）：自由三档仅内部测试出现，正式版隐藏。内测改 true 即可，不改其它代码。
const SHOW_FREE_MODES = false;
// v5.7.7 主界面/登录页共用背景图（UI 出图中，见 UI 文档开画指令）；独立可选加载，未交付时走程序化纯色兜底，不进 loadUiSlices 主循环以免刷 onerror 日志。
// v5.7.9 换 v2（1080×1920，修放大发虚 + 火焰成光源，UI 文档 §26 / 简报 §36）：回滚只需把本行改回 @v1，其余零改动。
const MENU_BG_SRC = 'images/ui/ui_menu_bg@v2.png';
let menuBgImg = null;
function loadMenuBg() {
    const im = createUiImage();
    im.onload = () => { im.__ok = true; };
    im.onerror = () => { menuBgImg = null; };
    im.src = MENU_BG_SRC;
    menuBgImg = im;
}
// cover 居中裁切绘制（保持宽高比不变形）；返回 false = 未就绪，调用方保留纯色底
function drawMenuBg() {
    ctx.fillStyle = PAL.ink;   // v5.9.3 兜底对齐（原 #1a1c2c）
    ctx.fillRect(0, 0, screenWidth, screenHeight);
    if (!menuBgImg || !menuBgImg.__ok) return false;
    const ir = menuBgImg.width / menuBgImg.height, sr = screenWidth / screenHeight;
    let sx = 0, sy = 0, sw = menuBgImg.width, sh = menuBgImg.height;
    if (ir > sr) { sw = menuBgImg.height * sr; sx = (menuBgImg.width - sw) / 2; }
    else { sh = menuBgImg.width / sr; sy = (menuBgImg.height - sh) / 2; }
    ctx.drawImage(menuBgImg, sx, sy, sw, sh, 0, 0, screenWidth, screenHeight);
    return true;
}
// 整图拉伸绘制（徽章等无九宫格资源）。返回 false = 切图未就绪，调用方走 fallback
function drawSlice(k, x, y, w, h) {
    const im = uiImgs[k];
    if (!im || !im.__ok) return false;
    ctx.drawImage(im, x, y, w, h);
    return true;
}
// 九宫格拉伸绘制：边距传逻辑值（内部 ×2 映射到 PNG），四角不变形
function drawSlice9(k, x, y, w, h, ml, mt, mr, mb) {
    const im = uiImgs[k];
    if (!im || !im.__ok) return false;
    const W = im.width, H = im.height;
    const l = ml * 2, t = mt * 2, r = mr * 2, b = mb * 2;
    const sw = W - l - r, sh = H - t - b;
    if (sw <= 0 || sh <= 0) { ctx.drawImage(im, x, y, w, h); return true; }   // 源图自身不够切：整图拉伸，不静默丢图
    const dw = w - ml - mr, dh = h - mt - mb;
    if (dw <= 0 || dh <= 0) {
        // v5.8.4 E3：目标比「四角之和」还小 —— 旧版此处 return false，调用方一律降级到程序化绘制，
        // 真机表现为「同一张条换个机型突然变塑料」，且没有任何日志可查（静默失效）。
        // 现在改为：取源图中带（不含四角）等比拉伸填满目标，端头会轻微变形但不丢整块；只告警一次。
        const cw = Math.max(1, Math.min(sw, w * 2)), chh = Math.max(1, Math.min(sh, h * 2));
        ctx.drawImage(im, l + (sw - cw) / 2, t + (sh - chh) / 2, cw, chh, x, y, w, h);
        if (!drawSlice9.__degraded) {
            drawSlice9.__degraded = 1;
            console.warn('drawSlice9 目标尺寸不足，已退化为中带拉伸:', k, w, h, ml, mt, mr, mb);
        }
        return true;
    }
    const sx = [0, l, l + sw, W], sy = [0, t, t + sh, H];
    const dx = [x, x + ml, x + ml + dw, x + w], dy = [y, y + mt, y + mt + dh, y + h];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const cw = sx[i + 1] - sx[i], ch = sy[j + 1] - sy[j];
        if (cw <= 0 || ch <= 0) continue;
        ctx.drawImage(im, sx[i], sy[j], cw, ch, dx[i], dy[j], dx[i + 1] - dx[i], dy[j + 1] - dy[j]);
    }
    return true;
}
// 按钮按压态跟踪：每帧 render 登记，触摸开始命中即记录，抬起清除（与点击判定同一坐标源）
let uiButtons = [];
let pressedLabel = null;
function hitUiButton(x, y) {
    for (let i = uiButtons.length - 1; i >= 0; i--) {
        const b = uiButtons[i];
        if (b.disabled) continue;
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
}

// ==================== 游戏信息 ====================
const GAME_INFO = {
    name: '制霸新手村的骷髅怪',
    version: '5.10.3',    developer: '郭晓宇',
    email: 'firecser@163.com',
    icp: '',                     // 备案号（如「粤ICP备2024000000号-1A」）。留空则设置页不显示该行——不画空占位
    description: '猎杀新手村的骷髅怪，夺取装备带出村庄，追求单局带出价值更高。'
};

const SK = 'minesweeperLoot_v4_'; // 全新 storage key 前缀，不读旧档

// ==================== 安全存储 ====================
function safeGet(key, def) {
    try {
        const v = IS_WX ? wx.getStorageSync(SK + key) : window.localStorage.getItem(SK + key);
        if (v === '' || v === null || v === undefined) return def;
        return typeof v === 'string' ? JSON.parse(v) : v;
    } catch (e) { return def; }
}
function safeSet(key, val) {
    try {
        const s = JSON.stringify(val);
        if (IS_WX) wx.setStorageSync(SK + key, s);
        else window.localStorage.setItem(SK + key, s);
    } catch (e) {}
}

// ==================== 数值配置 ====================
// 行动力预算公式：max(20, round(骷髅数×2.2 − 5))——数值§10 A，耗尽率8-15%，下限20保证广告可救回
// 校准：9×9/10→17→下限20、12×12/24→48、16×16/50→105、16×16/54→114（上限54，v5.7.5；旧58→123仅作公式校准点）；教学关固定14不耗力
function stepsBudget(mines, cols, rows) { return Math.max(20, Math.round(mines * 2.2 - 5)); }   // v5.7.0 方案C/数值§10 A：耗尽率 8-15%，20 为广告可救回下限

const DIFFICULTY = [
    { key: 'easy',   name: '村口空地', cols: 9,  rows: 9,  mines: 10, cell: 0,  desc: '9×9 · 10只骷髅' },
    { key: 'mid',    name: '村中广场', cols: 12, rows: 12, mines: 24, cell: 0,  desc: '12×12 · 24只骷髅' },
    { key: 'hard',   name: '村后墓地', cols: 16, rows: 16, mines: 50, cell: 0,  desc: '16×16 · 50只骷髅' }
];
DIFFICULTY.forEach(d => { d.steps = stepsBudget(d.mines, d.cols, d.rows); });

// ==================== 掉宝带出系统（经济层，v4.2.0 资产复用）===================
const KEEP_BASE = 0.45;       // v5.6.0 失败保底保留率（数值专家方案C：30%→45%）
const KEEP_PROGRESS = 0.45;   // v5.6.0 失败保留率随击杀进度追加（最高+45%）
const KEEP_NOBLE_Q = 4;       // v5.6.0 方案C：品质≥传说(q4)无条件必保（近失钩子落在玩家在乎的中坚件上）
const KEEP_LENIENT = true;    // v5.6.0 方案C+ 开关：击杀进度<40% 时最贵一件仍必保（新手宽容回退；留存数据亮红灯改 false 即回退，勿删逻辑）
const WIN_BONUS = 1.5;        // 通关带出加成
// 金额缩写（v5.5.2 BUG-004 修复，规格统一规则）：≥1万 → ¥X.XX万，≥1亿 → ¥X.XX亿，1 万以下整数直显
function fmtMoney(v) {
    const n = Math.round(Number(v) || 0);
    if (Math.abs(n) >= 100000000) return '¥' + (n / 100000000).toFixed(2) + '亿';
    if (Math.abs(n) >= 10000) return '¥' + (n / 10000).toFixed(2) + '万';
    return '¥' + n;
}
// v5.7.7 结算/按钮文字宽度约束（§32 方案 A）：先按字号逐级收缩逼近 maxWidth，再用 fillText 的 maxWidth 兜底，杜绝超框/互叠。
function fitText(text, x, y, maxWidth, size, weight) {
    let s = size;
    const w = weight ? weight + ' ' : '';
    ctx.font = w + s + 'px sans-serif';
    while (ctx.measureText(text).width > maxWidth && s > 10) {
        s -= 1;
        ctx.font = w + s + 'px sans-serif';
    }
    ctx.fillText(String(text), x, y, maxWidth);
}
// 行动力补给（广告点位，自愿）：补 40% 预算，每局限 2 次；不看广告也能结算带出
const REFILL_RATE = 0.40;
const REFILL_MAX = 2;
const REFILL_AD_SMALL = 2;    // v5.7.2 数值专家§17：小盘(预算≤12)广告 +2；+40%=+4 会把39%抬到95%
const REFILL_SHARE_SMALL = 1; // 小盘(预算≤12)分享求助 +1
const CASHOUT_MIN_KILLS = 0;  // 撤离软刹车预置：默认关闭，超限时改 3 即生效
const CASHOUT_FEE = 0;        // 撤离手续费预置：默认 0，超限时改 0.05 即生效
function isSmallPot() { return stepsTotal <= 12; }   // 第2关10/每日10-11；自由≥20、第3关38+不触发
function refillAdGain() { return isSmallPot() ? REFILL_AD_SMALL : Math.max(1, Math.round(stepsTotal * REFILL_RATE)); }
function refillShareGain() { return isSmallPot() ? REFILL_SHARE_SMALL : Math.max(6, Math.round(stepsTotal * REFILL_RATE)); }
function refillAdMax() { return isSmallPot() ? 1 : REFILL_MAX; }

// 六品质（参考三角洲价格体系：品质间价值差异巨大）
const QUALITY = [
    { name: '普通', color: '#cfd8dc', mult: 1,   weight: 55  },
    { name: '优良', color: '#81c784', mult: 3,   weight: 24  },
    { name: '稀有', color: '#4fc3f7', mult: 10,  weight: 12  },
    { name: '史诗', color: '#c58af9', mult: 30,  weight: 5   },
    { name: '传说', color: '#ffa726', mult: 100, weight: 2.7 },
    { name: '绝世', color: '#ff5252', mult: 300, weight: 0.4 }
];

// 20 种物品：baseValue=白品质价，qMax=可掉到的最高品质档
// v5.7.6 P0' 古墓皮换名：仅 name 改为古墓出土珍宝（数据源＝UI/正式UI/slices/B1切图参数表_v1.md 第 11.1 节 / P0_古墓珍宝20物@v1.html D 数组）；id/base/qMax/品质档/切图键名一件未改
const ITEMS = [
    { id: 'shoe',    name: '残破陶片',   base: 5,     qMax: 1 },
    { id: 'bracelet',name: '绳纹陶珠',   base: 8,     qMax: 1 },
    { id: 'flask',   name: '青铜带钩',   base: 12,    qMax: 1 },
    { id: 'rope',    name: '铜钱串',     base: 30,    qMax: 2 },
    { id: 'rustsword',name: '锈蚀铜剑',  base: 45,    qMax: 2 },
    { id: 'woodshield',name: '素面铜镜', base: 60,    qMax: 2 },
    { id: 'bonechain',name: '琉璃珠串',  base: 90,    qMax: 3 },
    { id: 'leather', name: '兵马俑俑',   base: 130,   qMax: 3 },
    { id: 'ironhelm',name: '青铜胄',     base: 200,   qMax: 3 },
    { id: 'bow',     name: '青铜弩机',   base: 300,   qMax: 3 },
    { id: 'staff',   name: '符文铜牌',   base: 450,   qMax: 4 },
    { id: 'scroll',  name: '竹简策',     base: 700,   qMax: 4 },
    { id: 'earring', name: '玉玦',       base: 1100,  qMax: 4 },
    { id: 'watch',   name: '司南罗盘',   base: 1800,  qMax: 4 },
    { id: 'talisman',name: '虎符',       base: 2800,  qMax: 4 },
    { id: 'silver',  name: '鎏金宝匣',   base: 4500,  qMax: 5 },
    { id: 'enchant', name: '越王青铜剑', base: 7000,  qMax: 5 },
    { id: 'badge',   name: '传国玉玺',   base: 12000, qMax: 5 },
    { id: 'dragonscale',name: '龙纹瓦当',base: 20000, qMax: 5 },
    { id: 'crown',   name: '镇墓兽冠',   base: 50000, qMax: 5 }
];
const TOTAL_Q_WEIGHT = QUALITY.reduce((s, q) => s + q.weight, 0);

// 通关宝箱道具池（道具不再从格子掉落，改由通关奖励发放；保险针随反转玩法淘汰）
const REWARD_ITEMS = ['hint'];

// ==================== 固定盘 / 每日同盘（v5.7.0 方案C）====================
// 选盘依据：数值/pick_level_seeds.js（solver 9-10 步、random 均值≥14），seed 1894 为第2关固定盘
function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
}
// 数值专家 §14.2 最终 30 seed（solverCost 9-11，推理70%通过 28-37%）；budget=clamp(cost+1,10,11)
const DAILY_SEED_TABLE = [
    { seed: 2014, cost: 11 }, { seed: 1177, cost: 11 }, { seed: 75, cost: 11 }, { seed: 3165, cost: 11 }, { seed: 3040, cost: 11 },
    { seed: 951, cost: 10 }, { seed: 3648, cost: 10 }, { seed: 2778, cost: 11 }, { seed: 3626, cost: 11 }, { seed: 3546, cost: 11 },
    { seed: 1468, cost: 9 }, { seed: 992, cost: 11 }, { seed: 1239, cost: 11 }, { seed: 1513, cost: 11 }, { seed: 166, cost: 9 },
    { seed: 1411, cost: 9 }, { seed: 207, cost: 11 }, { seed: 2086, cost: 11 }, { seed: 1337, cost: 11 }, { seed: 1332, cost: 9 },
    { seed: 3424, cost: 11 }, { seed: 2203, cost: 11 }, { seed: 594, cost: 11 }, { seed: 3765, cost: 10 }, { seed: 2843, cost: 10 },
    { seed: 246, cost: 9 }, { seed: 1328, cost: 11 }, { seed: 2715, cost: 10 }, { seed: 424, cost: 11 }, { seed: 3562, cost: 9 }
];
const DAILY_CFG = { name: '每日猎场', cols: 9, rows: 9, mines: 10, steps: 10 };
let boardSeed = 0;          // 0 = 随机盘；非0 = 固定盘（每日/第2关）
function dayKey() {
    const d = new Date();
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
}
function dailyPick() {
    const k = dayKey();
    const idx = Math.abs(hashSeed('daily-' + k)) % DAILY_SEED_TABLE.length;
    return DAILY_SEED_TABLE[idx];
}
function modeKey() {
    if (curMode === 'daily') return 'd' + dayKey();
    return curMode === 'level' ? 'l' + curLevel : curDiff;
}
function modeLabel() {
    if (curMode === 'daily') return '每日猎场';
    return curMode === 'level' ? ('第' + curLevel + '关') : '自由模式';
}

// ==================== 关卡模式（教学必过 + 阶梯，行动力预算随骷髅数放大）====================
const LADDER = [
    null,                                                        // 占位 index0
    { name: '新手教学', cols: 5,  rows: 5,  mines: 3  },         // 第1关：教学，踩空不耗行动力，必过
    { name: '村口猎场', cols: 9,  rows: 9,  mines: 10 },         // 第2关：solver实测 p95=33 步
    { name: '村中广场', cols: 12, rows: 12, mines: 24 },         // 第3关：p95=83 步
    { name: '村后墓地', cols: 16, rows: 16, mines: 50 }          // 第4关：p95=173 步，陡坡
];
function levelCfg(n) {
    let name, cols, rows, mines;
    if (n <= LADDER.length - 1) { const L = LADDER[n]; name = L.name; cols = L.cols; rows = L.rows; mines = L.mines; }
    // v5.7.5 数值§25/§26 拍板 A：上限 58→54。58 雷 fallback 62.5%（no-guess 守不住），54 雷 fallback 4.2%、首次盲猜 20→31 步；骷髅 -4、预算 114。54 雷恒定，后续难度用非雷数杠杆推进。
    else { name = '无尽墓地'; cols = 16; rows = 16; mines = Math.min(54, 50 + (n - 4) * 2); }
    const steps = (n === 1) ? 14 : (n === 2 ? 10 : (n === 3 ? 38 : (n === 4 ? 88 : stepsBudget(mines, cols, rows))));
    const desc = n === 1 ? cols + '×' + rows + ' · ' + mines + '只骷髅 · 踩空不耗力'
                         : cols + '×' + rows + ' · ' + mines + '只骷髅 · 行动力' + steps;
    return { key: 'l' + n, name, cols, rows, mines, steps, desc, seed: n === 2 ? 1894 : 0 };   // 第2关固定盘（选盘脚本 pick_level_seeds.js）
}

// ==================== 音效（Web Audio 合成，浏览器/微信通用）====================
const AudioFX = {
    ctx: null,
    init() {
        if (this.ctx) return;
        try {
            const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
            if (AC) this.ctx = new AC();
        } catch (e) { this.ctx = null; }
    },
    beep(freq, dur, type, vol) {
        this.init();
        if (!this.ctx) return;
        try {
            const o = this.ctx.createOscillator(), g = this.ctx.createGain();
            o.type = type || 'square'; o.frequency.value = freq;
            g.gain.setValueAtTime(vol || 0.05, this.ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + (dur || 0.08));
            o.connect(g); g.connect(this.ctx.destination);
            o.start(); o.stop(this.ctx.currentTime + (dur || 0.08));
        } catch (e) {}
    },
    dig() { this.beep(320, 0.05, 'square', 0.03); },
    boom() { this.beep(110, 0.35, 'sawtooth', 0.12); },
    loot(r) { this.beep(500 + r * 180, 0.12, 'triangle', 0.08); },
    win() { this.beep(660, 0.18, 'triangle', 0.09); setTimeout(() => this.beep(880, 0.25, 'triangle', 0.09), 140); }
};

// ==================== 玩家数据 ====================
function freshPlayer() {
    return {
        coins: 0, gems: 0, dropBuff: 0,      // dropBuff: 永久掉率加成（百分点，上限10）；coins=累计带出评分
        items: { hint: 0 },
        skins: { default: true, snow: false, star: false },
        activeSkin: 'default',
        codex: {},                            // 图鉴：物品种类 id -> 收集数量
        best: { easy: 0, mid: 0, hard: 0 },   // 各难度最佳用时（秒）
        bestValue: {},                        // 各关卡/难度单局最佳带出价值
        dailyLast: 0,
        level: 1,                             // 关卡模式：当前进行到的关卡（解锁进度）
        maxLevel: 1,                          // 历史最高到达关卡
        shareDate: '', shareCount: 0,         // 每日分享奖励次数（限3）
        firstLootDone: false                  // v5.2.0 新档首次击杀保底橙色品质（q4），仅一次
    };
}
let player = safeGet('player', null) || freshPlayer();
if (!player.level) player.level = 1;          // v4.0.0 老档迁移
if (!player.maxLevel) player.maxLevel = 1;
if (!player.bestValue) player.bestValue = {}; // v4.1.0 老档迁移
player.items.insure = undefined; delete player.items.insure;      // v5.0.0 保险针随玩法反转淘汰
player.items.hintfrag = undefined; delete player.items.hintfrag;   // v4.0 旧道具清理
player.items.insfrag = undefined; delete player.items.insfrag;
// v5.1.0 技能精简：只保留洞察符，清理透视镜/探测器/补力卡老档
delete player.items.xray; delete player.items.sweeper; delete player.items.doublecard;
// v5.2.0 老档迁移：已见过装备的档不再享受首杀保底，避免老玩家回头领一次高价值掉落
if (typeof player.firstLootDone !== 'boolean') player.firstLootDone = Object.keys(player.codex || {}).length > 0;
function savePlayer() { safeSet('player', player); }

// ==================== 状态机 ====================
let scene = 'menu'; // menu / login / game / result / codex / rank  （v5.7.7 新增 login：仅设备首次显示）
let rankLevelKey = 'l1';  // v5.2.0 好友榜当前分组（CD().key，如 l1/l2/easy）
let odContext = null;     // 开放数据域上下文（仅微信）
let board = [];     // 二维数组 { mine, open, flag, adj, count }
let curDiff = 0;
let LVL = null;             // 关卡模式当前配置；null = 自由难度模式
let curLevel = 1;           // 关卡模式：本局关卡号
let curMode = 'level';      // 'level' | 'free'
function CD() { return LVL || DIFFICULTY[curDiff]; }   // 当前局配置统一入口
let gameStartAt = 0, elapsed = 0;
let openedCount = 0, totalSafe = 0;
let foundCount = 0;         // 已击杀骷髅怪数
let totalSkulls = 0;        // 本局骷髅怪总数
let stepsLeft = 0;          // 剩余行动力（踩空耗1步，教学关不耗）
let stepsTotal = 0;         // 本局行动力预算
let refillUsed = 0;         // 行动力补给次数（广告，限 REFILL_MAX）
let refillPending = false;  // 行动力耗尽：弹出补给/结算面板
let shareReviveUsed = false; // v5.7.0 分享求助：每局一次
let cashOutUsed = false;     // v5.7.0 主动撤离：每局一次
let hintMarks = [];         // v5.1.0 洞察符：被持续标记的骷髅坐标 [{r,c},...]，击杀或局末清除
let flagsPlaced = 0;
let gameOverWin = false;
let doubleGoldUsed = false;
let lootPopups = [];   // 掉宝飘字动画
let cellFx = [];       // 格子临时形象层 [{r,c,type:'mine'|'item',q,value,name,born,until}]
const FX_MINE_MS = 2600, FX_ITEM_MS = 2200;  // 雷/物品形象驻留时长（毫秒）
// 形象层自适应：所有临时形象的最大外径 = 格子边长 × FX_MAX_RATIO，保证任何难度下都不溢出格子
// 0.72 留 14% 边距/侧；弹入峰值 scale=1.1 时仍在格内
const FX_MAX_RATIO = 0.72;
let runItems = [];     // 本局战利品 [{id,name,q,value,keep}]（keep=失败结算时是否保住）
let runValue = 0;      // 本局战利品总价值
let toastMsg = null;
let firstClick = true;
let hoverCell = null;

// ==================== IAA 广告模块（原文复用，已验证稳定）====================
const AD_UNIT_ID = 'adunit-d8eb7685a648ebc1';
// 广告场景分析（微信官方 step1/step2；step3 传参关闭，功能优先。发行简报 §82.7.1 唯一权威口径）
const AD_BRANCH = {
    refill:      'BCBgAAoXHx5d00p_2JkR__',
    daily_chest: 'BCBgAAoXHx5d00p_2JkR_w',
    double_gold: 'BCBgAAoXHx5d00p_2JkR_x'
};
const USE_SCENE_SHOW_ARGS = false;   // 部分基础库传参后实测播完不发奖/拉不起广告，保持 ad.show() 无参
let dailyChestExposedDay = '';       // 每日宝箱曝光去重：同一天仅上报一次
const AD_WATCHDOG_MS = 90000;
let rewardedAd = null;
let adOpen = false, adStartAt = 0, adCtx = null, lastAdEndAt = 0;
let adToast = null;

function track(event, params) {
    try {
        const rec = { event, params: params || {}, t: Date.now() };
        const arr = safeGet('track', []);
        arr.push(rec); while (arr.length > 60) arr.shift();
        safeSet('track', arr);
        if (IS_WX && wx.reportAnalytics) wx.reportAnalytics(event, params || {});
    } catch (e) {}
}
function reportBranch(slot, dim) { track('branch_' + slot, { dim }); }

// v5.10.4 广告场景分析官方链路：与自定义分析 reportBranch 并行，互不替代
function sceneBranchDim() {
    const n = Number(curDiff) + 1;
    return (Number.isInteger(n) && n >= 1 && n <= 100) ? String(n) : '1';
}
function reportSceneBranch(slot, eventType) {
    try {
        const branchId = AD_BRANCH[slot];
        if (!branchId || !IS_WX || !wx.reportUserBehaviorBranchAnalytics) return;
        wx.reportUserBehaviorBranchAnalytics({ branchId, branchDim: sceneBranchDim(), eventType });
    } catch (e) {}
}

// v5.2.0 分享归因：从 wx 启动/前台参数读取 src=share，区分自然量与分享来源
let launchQuery = {};
let shareOpenTracked = false;
// v5.2.1 首次打开标记：设备首次打开本游戏=1，否则=0（供 share_entry 归因"分享带来的新增"，不采集任何个人信息）
let firstOpenFlag = safeGet('opened_once', false) ? 0 : 1;
if (firstOpenFlag) safeSet('opened_once', true);
try { if (IS_WX && wx.getLaunchOptionsSync) launchQuery = wx.getLaunchOptionsSync().query || {}; } catch (e) {}
let launchSource = launchQuery.src === 'share' ? 'share' : 'natural';
if (launchSource === 'share') shareOpenTracked = true;
function noteShareOpen(q, phase) {
    if (!q || q.src !== 'share' || shareOpenTracked) return;
    shareOpenTracked = true;
    launchSource = 'share';
    track('share_open', { phase, lv: q.lv || '', v: Number(q.v) || 0 });
    track('share_entry', { src: 'share', lv: q.lv || '', first_open: firstOpenFlag }); // v5.2.1 发行方口径：来源/关卡/是否首次打开
}
try { if (IS_WX && wx.onShow) wx.onShow(res => noteShareOpen(res && res.query, 'show')); } catch (e) {}
// 胶囊「...」菜单三项（转发给朋友 / 分享到朋友圈 / 复制链接）默认置灰：
// 主动调 showShareMenu 开启分享菜单；复制链接无独立开关，随转发启用（官方社区口径）
try {
    if (IS_WX && wx.showShareMenu) wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
} catch (e) {}
try {
    if (IS_WX && wx.onShareAppMessage) wx.onShareAppMessage(() => ({
        title: '来新手村猎杀骷髅怪，比比谁带出的战利品更值钱',
        query: 'src=share&from=menu'
    }));
} catch (e) {}
try {
    if (IS_WX && wx.onShareTimeline) wx.onShareTimeline(() => ({
        title: '来新手村猎杀骷髅怪，比比谁带出的战利品更值钱',
        query: 'src=share&from=timeline'
    }));
} catch (e) {}

function showAdToast(text) { adToast = { text, until: Date.now() + 1800 }; }

function ensureRewardedAd() {
    if (rewardedAd) return rewardedAd;
    if (!IS_WX || !wx.createRewardedVideoAd) return null;
    try {
        rewardedAd = wx.createRewardedVideoAd({ adUnitId: AD_UNIT_ID });
        rewardedAd.onError((err) => {
            console.error('激励视频广告加载/播放错误', err);
            failAd('onError');   // v5.6.2 BUG-013：统一清 adCtx/adOpen/adStartAt，避免异常后状态残留
        });
        rewardedAd.onClose((res) => finishAd(res));
    } catch (e) { rewardedAd = null; }
    return rewardedAd;
}

function resumeAfterAd() {
    adOpen = false;
    lastAdEndAt = Date.now();
    adStartAt = 0;
}
function failAd(reason) {
    const c = adCtx; adCtx = null;
    if (c) track('ad_result', { slot: c.slot, ok: 0, ms: Date.now() - adStartAt, reason: reason || 'fail' });
    showAdToast('广告加载失败，请重试');
    resumeAfterAd();
}
function finishAd(res) {
    const c = adCtx; adCtx = null;
    if (!c) { resumeAfterAd(); return; }
    const ok = (res === undefined || res === null || res.isEnded !== false) ? 1 : 0;
    track('ad_result', { slot: c.slot, ok, ms: Date.now() - adStartAt });
    if (ok) { try { if (c.onReward) c.onReward(); } catch (e) { console.error('ad reward error', e); } }
    else showAdToast('需要看完广告才能领取');
    resumeAfterAd();
}
function checkAdWatchdog() {
    if (!adOpen || adStartAt <= 0) return false;
    const ms = Date.now() - adStartAt;
    if (ms <= AD_WATCHDOG_MS) return false;
    const slot = (adCtx && adCtx.slot) || 'unknown';
    console.warn('[ad-watchdog] 强制恢复 slot=' + slot + ' ms=' + ms);
    track('ad_result', { slot, ok: 0, ms });
    adCtx = null; failAd('watchdog');
    return true;
}
function showRewardedAd(onReward, slot) {
    if (adOpen) return;   // v5.6.1 BUG-006 防重入：广告拉起期间忽略新激励请求（真机异步窗口连点防双发/防顶掉）
    // 浏览器预览：无广告，直接模拟"看完"（并给明显提示）
    if (!IS_WX || !wx.createRewardedVideoAd) {
        showAdToast('[预览] 模拟看完广告');
        if (onReward) onReward();
        return;
    }
    const ad = ensureRewardedAd();
    adOpen = true; adStartAt = Date.now();
    adCtx = { slot: slot || 'unknown', onReward };
    reportBranch(slot || 'unknown', curDiff + 1);
    reportSceneBranch(slot, 2);   // step2：点进 showRewardedAd 时上报，与自定义分析并行
    track('ad_show', { slot: slot || 'unknown', diff: curDiff });
    if (ad && ad.show) {
        ad.show().catch(() => {
            if (ad.load) ad.load().then(() => ad.show().catch(() => finishAd({ isEnded: false }))).catch(() => finishAd({ isEnded: false }));
            else finishAd({ isEnded: false });
        });
    } else finishAd({ isEnded: false });
}

// ==================== 棋盘逻辑（反扫雷：骷髅怪=目标，no-guess 生成）====================
function buildBoard(d) {
    const grid = [];
    for (let r = 0; r < d.rows; r++) {
        const row = [];
        for (let c = 0; c < d.cols; c++) row.push({ mine: false, open: false, flag: false, killed: false, adj: 0 });
        grid.push(row);
    }
    return grid;
}
function forEachNeighbor(r, c, fn) {
    const d = CD();
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < d.rows && cc >= 0 && cc < d.cols) fn(rr, cc);
    }
}
function computeAdj() {
    const d = CD();
    for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) {
        if (board[r][c].mine) continue;
        let n = 0;
        forEachNeighbor(r, c, (rr, cc) => { if (board[rr][cc].mine) n++; });
        board[r][c].adj = n;
    }
}
// 弱 solver 验证：基础规则（空泛+满员判雷+计数终局）能否纯逻辑解出全部安全格。
// 通过 = 每局失败只能是玩家推理失误，不是 50/50 必猜（第一性原理：近失可控）
function weakSolvable(safeR, safeC) {
    const d = CD();
    const R = d.rows, C = d.cols;
    const op = Array.from({ length: R }, () => Array(C).fill(false));
    const fl = Array.from({ length: R }, () => Array(C).fill(false));
    const nb = (r, c, f) => {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const rr = r + dr, cc = c + dc;
            if (rr >= 0 && rr < R && cc >= 0 && cc < C) f(rr, cc);
        }
    };
    op[safeR][safeC] = true;
    let chg = true, steps = 0;
    while (chg) {
        chg = false;
        if (++steps > 800) break;
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
            if (!op[r][c]) continue;
            let un = [], fc = 0;
            nb(r, c, (a, b) => { if (fl[a][b]) fc++; else if (!op[a][b]) un.push([a, b]); });
            if (board[r][c].adj === fc && un.length) { for (const [a, b] of un) { op[a][b] = true; chg = true; } }
            else if (board[r][c].adj - fc === un.length && un.length) { for (const [a, b] of un) { fl[a][b] = true; chg = true; } }
        }
    }
    let st = 0, so = 0;
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (!board[r][c].mine) { st++; if (op[r][c]) so++; }
    return so === st;
}
// no-guess 布雷：随机布雷（首击 3×3 保护）→ 弱 solver 验证 → 不通过重试（上限500，超限接受当前棋盘）
// 性能实测：16×16/50 平均重试 44 次、单局 3.85ms，微信端开局无压力
function placeMines(safeR, safeC) {
    const d = CD();
    const rnd = boardSeed ? mulberry32(boardSeed) : Math.random;   // v5.7.0：固定盘用种子 RNG，随机盘保持 Math.random
    const scatter = () => {
        let placed = 0, guard = 0;
        while (placed < d.mines && guard++ < 100000) {
            const r = (rnd() * d.rows) | 0, c = (rnd() * d.cols) | 0;
            if (board[r][c].mine) continue;
            if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue; // 首击保护：3×3 无骷髅
            board[r][c].mine = true; placed++;
        }
        computeAdj();
    };
    for (let attempt = 0; attempt < 500; attempt++) {
        scatter();
        if (weakSolvable(safeR, safeC)) return;
        for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) { board[r][c].mine = false; board[r][c].adj = 0; }
    }
    // v5.7.4 BUG-013：500 次弱可解全失败时，接受最后一块“需猜”的棋盘，绝不留下空盘
    // （旧逻辑循环结束后棋盘被重置为空，首击 flood 会翻开整盘且无骷髅，真机表现为“点一下全开变空白”）
    scatter();
    track('mine_fallback', { diff: modeKey(), mines: d.mines });
}
function computeCellSize() {
    const d = CD();
    const topH = boardTop(), botH = BOTTOM_SAFE + OPBAR_H + 14;   // v5.8.4：棋盘上边界取 E1 真源，下边界避开底栏 + 14 呼吸
    const availW = screenWidth - 24, availH = screenHeight - topH - botH;
    const size = Math.floor(Math.min(availW / d.cols, availH / d.rows));
    d.cell = size;
}
function startGame(diff) {      // 自由模式入口
    curMode = 'free'; LVL = null;
    curDiff = diff;             // v5.5.2 BUG-005 修复：此前漏赋 curDiff，CD() 恒回 easy，中/困难棋盘渲染与判定全部按简单档走
    startCore(DIFFICULTY[diff]);
}
function startLevel(n) {        // 关卡模式入口
    curMode = 'level'; curLevel = n;
    LVL = levelCfg(n);
    startCore(LVL);
}
function startDaily() {         // v5.7.0 每日同盘：全服同一 seed，9×9·10，预算10
    curMode = 'daily'; curLevel = 0; curDiff = 0;
    const k = dayKey();
    const pick = dailyPick();
    const budget = Math.max(10, Math.min(11, pick.cost + 1));   // 数值专家 §14.2：按盘定预算，避免固定10的3%-72%跨度
    LVL = Object.assign({}, DAILY_CFG, { key: 'd' + k, seed: pick.seed, steps: budget, desc: '9×9 · 10只骷髅 · 行动力' + budget + ' · 今日同一盘' });
    startCore(LVL);
}
function startCore(d) {
    scene = 'game';
    board = buildBoard(d);
    boardSeed = Number(d.seed) || 0;
    firstClick = true; openedCount = 0; flagsPlaced = 0;
    if (boardSeed) {   // 固定盘：开局按中心安全格布雷，所有人同一张盘（点中骷髅=收益，不影响公平）
        placeMines((d.rows / 2) | 0, (d.cols / 2) | 0);
        firstClick = false;
    }
    foundCount = 0; totalSkulls = d.mines;
    stepsTotal = d.steps || stepsBudget(d.mines, d.cols, d.rows);
    stepsLeft = stepsTotal; refillUsed = 0; refillPending = false; hintMarks = [];
    shareReviveUsed = false; cashOutUsed = false;
    gameOverWin = false; doubleGoldUsed = false;
    lootPopups = []; cellFx = []; toastMsg = null;
    runItems = []; runValue = 0;
    gameStartAt = Date.now();
    totalSafe = d.cols * d.rows - d.mines;
    computeCellSize();
}
function openCell(r, c) {
    if (scene !== 'game' || gameOverWin || refillPending) {
        trackTapDiag({ phase: 'open_block', reason: scene !== 'game' ? 'scene' : (gameOverWin ? 'win' : 'refill') });
        return;
    }
    const cell = board[r][c];
    if (cell.open || cell.flag) return;
    if (firstClick) { placeMines(r, c); firstClick = false; }
    if (cell.mine) { killSkull(r, c); return; }   // 点中骷髅怪=击杀带出装备（不耗行动力）
    // 踩空（安全格）：显示周围骷髅数，耗 1 行动力（教学关免耗）
    const tut = (curMode === 'level' && curLevel === 1);
    if (!tut && stepsLeft > 0) stepsLeft--;
    floodOpen(r, c);
    AudioFX.dig();
    if (stepsLeft <= 0 && foundCount < totalSkulls && !tut) {
        refillPending = true;   // 行动力耗尽：弹出补给/结算面板（自愿看广告，或结算带出）
        reportSceneBranch('refill', 1);   // step1：行动力耗尽补给面板弹出
        track('steps_out', { diff: modeKey(), found: foundCount, run: runValue });
    }
}
function floodOpen(r, c) {
    const stack = [[r, c]];
    while (stack.length) {
        const [rr, cc] = stack.pop();
        const cell = board[rr][cc];
        if (cell.open || cell.flag || cell.mine) continue;
        cell.open = true; openedCount++;
        if (cell.adj === 0) forEachNeighbor(rr, cc, (nr, nc) => { if (!board[nr][nc].open && !board[nr][nc].mine) stack.push([nr, nc]); });
    }
}
// 击杀骷髅怪：必掉装备（品质+浮动锁定），驻留击杀形象+战利品徽章+飘字
function killSkull(r, c) {
    const cell = board[r][c];
    cell.open = true; cell.killed = true; foundCount++;
    if (hintMarks.length) hintMarks = hintMarks.filter(m => !(m.r === r && m.c === c)); // v5.1.0 击杀后清除该格洞察标记
    pushCellFx('mine', r, c);                 // 击杀反馈：骷髅+红脉冲（v4.2.1 资产复用）
    rollLoot(r, c);                           // 必掉装备（抽品质/物品/价值浮动）
    AudioFX.loot(3);
    if (foundCount >= totalSkulls) endGame(true);
}
function toggleFlag(r, c) {
    if (scene !== 'game' || gameOverWin) return;
    const cell = board[r][c];
    if (cell.open) return;
    cell.flag = !cell.flag;
    flagsPlaced += cell.flag ? 1 : -1;
    AudioFX.beep(cell.flag ? 440 : 300, 0.05, 'square', 0.03);
}
let outcome = null; // 结算页可视化数据
function keepRateNow() {
    return Math.min(1, KEEP_BASE + KEEP_PROGRESS * (foundCount / Math.max(1, totalSkulls)));
}
// 行动力耗尽面板：补给（广告，自愿）或结算带出
// v5.10.2 版式（UI §56.4 / §58.3 定稿「面板高随按钮数自适应」）：参数归 UI（具名间距），坐标实现归工程。
// 改动只许动 REFILL_P 这几个数，禁止在 drawRefillPanel / refillButtons 里另写坐标字面量。
// v5.10.3 版式（UI §58.3 定稿）：锚点全按「文字中心」定义，第一按钮顶按有无灰字分档。
const REFILL_P = { w: 340, titleC: 46, subC: 82, grayC: 112, btnTopGray: 142, btnTopNoGray: 112, btnW: 220, btnH: 50, btnGap: 12, padB: 20 };
// 灰字（今日补给已用完）只在广告次数用尽时出；它决定第一按钮顶是 142（有）还是 112（无）——单一真源
function refillHasGray() { return refillUsed >= REFILL_MAX; }
function refillBtnTop() { return refillHasGray() ? REFILL_P.btnTopGray : REFILL_P.btnTopNoGray; }
// 只决定「有几颗、什么字」，不碰坐标——坐标要等面板高算完（面板高又取决于颗数，先有鸡还是先有蛋）
function refillPlan() {
    const btns = [];
    // 数值专家 §14.3 判定 B：广告/分享互斥，各 1 次（第2关广告+2/分享+1；其他盘广告40%/分享max(6,40%)）
    if (refillUsed < refillAdMax() && !shareReviveUsed) btns.push({ key: 'refill', label: '看广告 · 行动力+' + refillAdGain(), primary: true });
    if (!shareReviveUsed && refillUsed === 0) btns.push({ key: 'share', label: '分享求助 · 行动力+' + refillShareGain() });
    btns.push({ key: 'settle', label: '结算带出' });
    return btns;
}
// H_panel = btnTop + n×btnH + (n−1)×btnGap + padB → 四态 306/244/212/182（UI §58.3）
function refillPanelRect() {
    const n = refillPlan().length;
    const h = refillBtnTop() + n * REFILL_P.btnH + (n - 1) * REFILL_P.btnGap + REFILL_P.padB;
    return { x: screenWidth / 2 - REFILL_P.w / 2, y: screenHeight / 2 - h / 2, w: REFILL_P.w, h: h };
}
// 绘制与点击判定同调这一个函数（E1 单一真源：面板顶动，热区跟着动）
function refillButtons() {
    const R = refillPanelRect();
    return refillPlan().map((b, i) => Object.assign(b, {
        x: screenWidth / 2 - REFILL_P.btnW / 2, w: REFILL_P.btnW, h: REFILL_P.btnH,
        y: R.y + refillBtnTop() + i * (REFILL_P.btnH + REFILL_P.btnGap)
    }));
}
function endGame(win, cashout, fee) {
    scene = 'result'; gameOverWin = win || !!cashout;
    elapsed = Math.floor((Date.now() - gameStartAt) / 1000);
    outcome = { kept: 0, lost: 0, rate: 1, bonus: 0, total: 0, chest: '', newBest: false, cashout: !!cashout, fee: fee || 0 };
    const bk = CD().key;
    if (cashout) {
        // v5.7.0 主动撤离：战利品 100% 落袋，无 ×1.5 通关加成；不解锁关卡、不发宝箱
        AudioFX.win();
        const net = Math.max(0, runValue - (fee || 0));
        outcome.total = net;
        outcome.kept = net;
        outcome.rate = 1;
        player.coins += net;
    } else if (win) {
        AudioFX.win();
        // 通关带出：总价 ×1.5
        outcome.total = Math.round(runValue * WIN_BONUS);
        outcome.bonus = outcome.total - runValue;
        player.coins += outcome.total;
        // 通关宝箱：1件随机道具 + 30% 概率钻石
        const rw = REWARD_ITEMS[(Math.random() * REWARD_ITEMS.length) | 0];
        player.items[rw] = (player.items[rw] || 0) + 1;
        outcome.chest = '宝箱：' + ITEM_NAME[rw] + ' ×1' + (Math.random() < 0.3 ? ' + 钻石×20' : '');
        if (outcome.chest.includes('钻石')) player.gems += 20;
        if (bk === 'easy' || bk === 'mid' || bk === 'hard') {
            if (!player.best[bk] || elapsed < player.best[bk]) player.best[bk] = elapsed;
        }
        // 关卡模式通关：解锁下一关
        if (curMode === 'level' && curLevel === player.level && player.level < 999) {
            player.level++;
            if (player.level > player.maxLevel) player.maxLevel = player.level;
        }
    } else {
        AudioFX.boom();
        // v5.6.0 失败带出（数值专家方案C）：保底45% + 开格进度×45%；品质≥传说必保；
        // C+ 宽容回退：进度<40% 时最贵一件仍必保（KEEP_LENIENT 开关）
        const rate = (curMode === 'level' && curLevel === 1) ? 1 : keepRateNow();
        outcome.rate = rate;
        const progress = foundCount / Math.max(1, totalSkulls);
        const sorted = runItems.slice().sort((a, b) => b.value - a.value);
        let budget = runValue * rate, kept = 0;
        sorted.forEach((it, idx) => {
            const noble = it.q >= KEEP_NOBLE_Q;
            const lenient = KEEP_LENIENT && progress < 0.4 && idx === 0;
            if (noble || lenient || budget >= it.value) { budget -= it.value; kept += it.value; }
            else it.keep = false;
        });
        for (const it of runItems) { if (!it.keep) outcome.lost += it.value; }
        outcome.kept = kept;
        player.coins += Math.round(kept);
    }
    // 单局最佳（按关卡/难度 key）
    const finalVal = (win || cashout) ? outcome.total : Math.round(outcome.kept);
    if (runValue > 0 && (!player.bestValue[bk] || finalVal > player.bestValue[bk])) {
        player.bestValue[bk] = finalVal; outcome.newBest = true;
    }
    savePlayer();
    // v5.2.0 好友榜：按关卡/难度 key 上报单局最佳带出价值，供开放数据域分榜读取
    try {
        if (IS_WX && wx.setUserCloudStorage && finalVal > 0) {
            wx.setUserCloudStorage({ kvList: [{ key: 'bestValue_' + bk, value: String(finalVal) }] });
        }
    } catch (e) {}
    track('game_end', { diff: modeKey(), win: win ? 1 : 0, cashout: cashout ? 1 : 0, fee: outcome.fee || 0, sec: elapsed, run: runValue, got: finalVal, steps: stepsTotal - stepsLeft, found: foundCount });
    // step1：结算页「战利品翻倍」按钮出现（条件与 resultButtonDefs 一致，每局只报一次）
    if (gameOverWin && !(outcome && outcome.cashout) && !doubleGoldUsed) reportSceneBranch('double_gold', 1);
    if (!win && !cashout) track('near_miss', { kv: 2, diff: modeKey(), remain: totalSkulls - foundCount, rate: Math.round(outcome.rate * 100) }); // kv=2: v5.6.0 方案C口径（此前 kv 缺省=1：最贵必保口径），跨版本对比须分桶
}
function cashOut() {
    if (scene !== 'game' || gameOverWin || refillPending || cashOutUsed) return;
    if (runValue <= 0) { toastMsg = { text: '还没有战利品，先猎杀一只骷髅怪', until: Date.now() + 1600 }; return; }
    if (CASHOUT_MIN_KILLS > 0 && foundCount < CASHOUT_MIN_KILLS) { toastMsg = { text: '击杀 ' + CASHOUT_MIN_KILLS + ' 只后才能撤离', until: Date.now() + 1700 }; return; }
    cashOutUsed = true;
    const fee = CASHOUT_FEE > 0 ? Math.round(runValue * CASHOUT_FEE) : 0;
    track('cashout', { diff: modeKey(), run: runValue, found: foundCount, steps: stepsLeft, fee, min_kills: CASHOUT_MIN_KILLS });
    endGame(true, true, fee);
}
const ITEM_NAME = { hint: '洞察符' };

// ==================== 掉宝逻辑（击杀骷髅怪必掉装备）====================
function rollLoot(r, c) {
    // 抽品质（白绿蓝紫橙红）；幸运值(dropBuff)使抽取向高品质偏移（每点偏移0.5档权重）
    // v5.2.0 新档首次击杀保底橙色档（代码品质名"传说"q4，红色"绝世"q5不保底），只触发一次
    let q = 0;
    if (!player.firstLootDone) {
        q = 4;
        player.firstLootDone = true;
        savePlayer();
        track('first_loot_guarantee', { q, diff: modeKey() });
    } else {
        let roll = Math.random() * TOTAL_Q_WEIGHT - player.dropBuff * 0.5;
        if (roll < 0) roll = 0;
        let acc = 0;
        for (let i = 0; i < QUALITY.length; i++) { acc += QUALITY[i].weight; if (roll < acc) { q = i; break; } }
    }
    // 从可掉该品质的物品中抽
    const pool = ITEMS.filter(x => x.qMax >= q);
    const item = pool[(Math.random() * pool.length) | 0];
    // 价值 = 基础价 × 品质乘数 × ±20% 浮动（掉落时锁定，所见即所得）
    const value = Math.max(1, Math.round(item.base * QUALITY[q].mult * (0.8 + Math.random() * 0.4)));
    grantLoot(item, q, value, r, c);
}
function grantLoot(item, q, value, r, c) {
    const d = CD();
    const ox = 12 + c * d.cell + d.cell / 2;
    const oy = boardTop() + r * d.cell + d.cell / 2;   // v5.8.4：与绘制同源（E1 boardTop），否则飘字与徽章错位
    runItems.push({ id: item.id, name: item.name, q, value, keep: true });
    runValue += value;
    pushCellFx('item', r, c, { id: item.id, name: item.name, q, value });   // 格子上驻留"该物品专属造型"几秒
    lootPopups.push({ x: ox, y: oy, text: item.name + ' ' + fmtMoney(value), color: QUALITY[q].color, until: Date.now() + 1400 });
    AudioFX.loot(Math.min(q, 3));
    player.codex[item.id] = (player.codex[item.id] || 0) + 1;
    savePlayer();
}

// ==================== 输入 ====================
const TAP_DIAG_ALWAYS = true;   // v5.7.4 BUG-013 诊断版：始终采样（真机复现后读 track 环）；定位后改回 false
function trackTapDiag(payload, force) {
    const recent = lastAdEndAt && (Date.now() - lastAdEndAt < 15000);
    if ((scene === 'game' || force) && (TAP_DIAG_ALWAYS || adOpen || recent)) track('tap_diag', payload);
}
function cellAt(x, y) {
    const d = CD();
    const bx = boardLeft(), by = boardTop();   // v5.8.4 E1：与 drawGame 同一函数取原点（点击不偏）
    if (x < bx || y < by) return null;
    const c = Math.floor((x - bx) / d.cell), r = Math.floor((y - by) / d.cell);
    if (r < 0 || r >= d.rows || c < 0 || c >= d.cols) return null;
    return { r, c };
}
function handleTap(x, y, longPress) {
    if (scene === 'login') { loginTap(x, y); return; }   // v5.7.7
    if (scene === 'menu') { menuTap(x, y); return; }
    if (scene === 'result') { resultTap(x, y); return; }
    if (scene === 'rank') { rankTap(x, y); return; }
    if (scene === 'setting') { settingTap(x, y); return; }
    if (scene === 'eula') { eulaTap(x, y); return; }
    if (scene === 'codex') {   // v5.5.1 BUG-003：图鉴返回路由（此前缺失，真机困在图鉴页）
        for (const b of codexButtons()) {
            if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { scene = 'menu'; return; }
        }
        return;
    }
    if (scene === 'game') {
        trackTapDiag({ phase: 'enter', x: Math.round(x), y: Math.round(y), rp: refillPending ? 1 : 0, gw: gameOverWin ? 1 : 0, ao: adOpen ? 1 : 0, open: openedCount, found: foundCount, steps: stepsLeft, fc: firstClick ? 1 : 0, seed: boardSeed });
        // 行动力耗尽面板：只响应面板按钮
        if (refillPending) {
            for (const b of refillButtons()) {
                if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
                    if (b.key === 'refill') {
                        showRewardedAd(() => {
                            refillUsed++;
                            const gain = refillAdGain();
                            stepsLeft += gain;
                            refillPending = false;
                            toastMsg = { text: '行动力 +' + gain + '，继续猎杀！', until: Date.now() + 1800 };
                            track('refill', { diff: modeKey(), n: refillUsed });
                            savePlayer();
                        }, 'refill');
                    } else if (b.key === 'share') { shareRevive(); }
                    else if (b.key === 'settle') { refillPending = false; endGame(false); }
                    return;
                }
            }
            return;
        }
        const cell = cellAt(x, y);
        trackTapDiag({ phase: 'cell', hit: cell ? 1 : 0, r: cell ? cell.r : -1, c: cell ? cell.c : -1 });
        if (!cell) { hudTap(x, y); return; }
        if (longPress) toggleFlag(cell.r, cell.c);
        else {
            openCell(cell.r, cell.c);
            // v5.7.4 BUG-013 诊断：记录点击后的棋盘状态（区分“点不动”与“翻开空白”）
            trackTapDiag({ phase: 'after', r: cell.r, c: cell.c, open: openedCount, found: foundCount, steps: stepsLeft, cellOpen: board[cell.r][cell.c].open ? 1 : 0, killed: board[cell.r][cell.c].killed ? 1 : 0 }, true);
        }
    }
}
function hudTap(x, y) {
    // v5.8.4 E1：三槽判定与绘制同源（opBarLayout），热区纵向各外扩 4（底线 44 已达标，外扩只是补偿拇指落点）
    const L = opBarLayout();
    const hit = (b) => x >= b.x && x <= b.x + b.w && y >= b.y - 4 && y <= b.y + b.h + 4;
    if (hit(L.back)) { scene = 'menu'; return; }
    if (hit(L.leave)) { cashOut(); return; }
    if (hit(L.insight)) { useItem(0); return; }
}
// v5.1.0 洞察符：持续标记一只未击杀骷髅，直到被击杀或本局结束；不插旗、不锁死、可直接点杀
function useItem(idx) {
    if (idx !== 0) return;  // 底部仅洞察符一个技能位
    if (!player.items.hint) { toastMsg = { text: '没有洞察符', until: Date.now() + 1200 }; return; }
    if (firstClick) { toastMsg = { text: '先翻开一格，再使用洞察符', until: Date.now() + 1600 }; return; } // 首击前未布雷，标记无意义
    const d = CD();
    for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) {
        const cell = board[r][c];
        if (!cell.open && cell.mine && !cell.killed) {
            if (hintMarks.some(m => m.r === r && m.c === c)) continue;  // 已标记的不重复选
            hintMarks.push({ r, c });
            player.items.hint--;
            toastMsg = { text: '洞察符：骷髅怪已标记！', until: Date.now() + 1400 };
            savePlayer();
            return;
        }
    }
    toastMsg = { text: '没有可标记的骷髅怪', until: Date.now() + 1400 };
}

// ==================== v5.2.0 分关卡好友榜 ====================
function rankKeys() {
    const max = Math.max(1, Number(player.maxLevel) || 1, curMode === 'level' ? Number(curLevel) || 1 : 1);
    const arr = ['d' + dayKey()];   // v5.7.0 每日同盘榜置顶
    for (let i = 1; i <= max; i++) arr.push('l' + i);
    arr.push('easy', 'mid', 'hard');
    return arr.filter((k, i) => arr.indexOf(k) === i);
}
function openRank(key) {
    let k = key || CD().key;
    if (rankKeys().indexOf(k) < 0) k = 'l1';
    rankLevelKey = k;
    scene = 'rank';
    track('rank_open', { key: rankLevelKey });
    try {
        if (IS_WX && wx.getOpenDataContext) {
            odContext = wx.getOpenDataContext();
            odContext.postMessage({ type: 'showRank', levelKey: rankLevelKey,
                width: Math.max(200, screenWidth - 60), height: Math.max(220, screenHeight - 300) });
        }
    } catch (e) {}
}
// 图鉴页按钮（v5.5.1 BUG-003 修复：绘制与点击判定同一来源，此前 handleTap 无 codex 分支导致真机困在图鉴页）
function codexButtons() {
    return [{ key: 'back', label: '返回', x: screenWidth / 2 - 90, y: screenHeight - Math.max(0, HUD_DY) - 72, w: 180, h: 44 }];
}
function rankButtons() {
    const bw = 110, bh = 46, gap = 10;
    const sx = (screenWidth - (bw * 3 + gap * 2)) / 2, y = screenHeight - 72;
    return [
        { key: 'prev', label: '上一组', x: sx, y, w: bw, h: bh },
        { key: 'back', label: '返回村庄', x: sx + bw + gap, y, w: bw, h: bh },
        { key: 'next', label: '下一组', x: sx + (bw + gap) * 2, y, w: bw, h: bh }
    ];
}
function rankTap(x, y) {
    for (const b of rankButtons()) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
            if (b.key === 'back') { scene = 'menu'; return; }
            const keys = rankKeys();
            let i = keys.indexOf(rankLevelKey); if (i < 0) i = 0;
            openRank(keys[(i + (b.key === 'next' ? 1 : keys.length - 1)) % keys.length]);
            return;
        }
    }
}
function drawRank() {
    ctx.fillStyle = PAL.ink;   // v5.9.3 兜底对齐（原 #1a1c2c）
    ctx.fillRect(0, 0, screenWidth, screenHeight);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#EDE7D8'; ctx.font = 'bold 24px sans-serif';   // v5.10.0 标题宣纸
    ctx.fillText('好友榜 · 单局最佳带出', screenWidth / 2, 52);
    ctx.fillStyle = '#8F8F84'; ctx.font = '13px sans-serif';
    ctx.fillText('分组：' + (rankLevelKey.charAt(0) === 'd' ? '每日同盘 ' + rankLevelKey.slice(1) : rankLevelKey) + '（同关同难度才可比）', screenWidth / 2, 86);
    const x = 30, y = 116, w = screenWidth - 60, h = screenHeight - 300;
    ctx.fillStyle = '#1E2620'; rr(x, y, w, h, 10); ctx.fill();   // v5.10.0 面板同族 panel_card
    ctx.strokeStyle = '#343526'; ctx.lineWidth = 2; rr(x, y, w, h, 10); ctx.stroke();
    if (odContext && odContext.canvas) {
        try { ctx.drawImage(odContext.canvas, x + 2, y + 2, w - 4, h - 4); }
        catch (e) { ctx.fillStyle = '#8F8F84'; ctx.font = '13px sans-serif'; ctx.fillText('好友榜加载中…', screenWidth / 2, y + h / 2); }
    } else {
        ctx.fillStyle = '#8F8F84'; ctx.font = '13px sans-serif';
        ctx.fillText('浏览器预览：好友榜仅在微信小游戏内显示', screenWidth / 2, y + h / 2);
    }
    rankButtons().forEach(b => drawButton(b, b.key === 'back'));
}

// ==================== 菜单/结算按钮布局 ====================
// v5.7.7 登录页（§32.4 拍板）：单按钮「开始游戏」，与主界面复用同一张背景图；仅设备首次显示。
function loginButtons() {
    const bw = 220, bh = 56;
    return [{ key: 'start', label: '开始游戏', x: screenWidth / 2 - bw / 2, y: screenHeight - 220, w: bw, h: bh }];
}
function drawLogin() {
    drawMenuBg();
    loginButtons().forEach(b => drawButton(b, true));
}
function loginTap(x, y) {
    for (const b of loginButtons()) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { startLevel(1); return; }  // 首次 → 教学关
    }
}
// 主界面栅格（D 侧单一真源）：M=14 边距、G=8 底钮间隙、U=4 间距单位
const MENU_M = 14, MENU_G = 8;
function menuMainY() {
    const SAFE = Math.max(0, HUD_DY);
    const subY = menuSubY();
    const cap = subY - 24 - 108;                  // 中部块 = 48 + 12 + 48
    return Math.max(16 + SAFE, Math.min(Math.round(screenHeight * 0.458), cap));
}
function menuSubY() { return screenHeight - Math.max(0, HUD_DY) - 150; }
function menuSubW() { return Math.min(132, Math.floor((screenWidth - MENU_M * 2 - 16) / 3)); }
function menuSubX(i) { return (screenWidth - menuSubW() * 3 - 16) / 2 + i * (menuSubW() + MENU_G); }   // 不取整：14.5×2=29 物理 px 整数不糊
function menuButtons() {
    // v5.8.9 D 侧定稿（elements_D@v1 §1/§3）：主钮 220×48、间距 12、
    // 锚点 = min(round(H×0.458), 底部行顶 −24 −108)。旧 clamp(H−300,300,372) 在 320 上给 300，
    // 与底部行只剩 8px，且比画面对齐值低 40px、压住门钉区。
    const bw = Math.min(220, screenWidth - 56), bh = 48, cx = screenWidth / 2, gapM = 12;
    const sy = menuMainY();
    const btns = [];
    // 关卡主按钮（第1关教学 → 第2关陡坡 → 阶梯）
    const lv = levelCfg(player.level);
    btns.push({
        x: cx - bw / 2, y: sy, w: bw, h: bh, kind: 'level',
        label: '第 ' + player.level + ' 关 · ' + lv.name, sub: lv.desc
    });
    // v5.7.0 每日同盘（全服同一 seed，每天换盘）
    const dk = 'd' + dayKey();
    const dbest = (player.bestValue && player.bestValue[dk]) || 0;
    btns.push({
        x: cx - bw / 2, y: sy + (bh + gapM), w: bw, h: bh, kind: 'daily',
        label: '每日猎场 · 今日同盘', sub: '9×9 · 行动力10 · 今日最佳 ' + fmtMoney(dbest)
    });
    // 自由挑战三档（v4.0.0 经典模式保留）· v5.7.7：仅内部测试出现，正式版隐藏（§32.4 拍板 5）
    if (SHOW_FREE_MODES) DIFFICULTY.forEach((d, i) => btns.push({
        x: cx - bw / 2, y: sy + (bh + gapM) * (i + 2), w: bw, h: bh, kind: 'free', diff: i,
        label: '自由 · ' + d.name, sub: d.desc
    }));
    return btns;
}
function menuTap(x, y) {
    for (const b of menuButtons()) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
            if (b.kind === 'level') startLevel(player.level);
            else if (b.kind === 'daily') startDaily();
            else startGame(b.diff);
            return;
        }
    }
    // 底部三颗：判定与绘制同源（menuSubX / menuSubW）——旧版三处字面量 14/±60/W−114 与绘制各写一套
    const by = menuSubY(), sw = menuSubW();
    if (y >= by && y <= by + 44) {
        if (x >= menuSubX(0) && x <= menuSubX(0) + sw) { scene = 'codex'; return; }
        if (x >= menuSubX(1) && x <= menuSubX(1) + sw) { openRank(rankLevelKey); return; }
        if (x >= menuSubX(2) && x <= menuSubX(2) + sw) { dailyChest(); return; }
        return;   // 落在间隙不命中，避免误触
    }
    // 设置（只在主界面有这个入口）
    const G = menuGearRect();
    if (x >= G.x && x <= G.x + G.w && y >= G.y && y <= G.y + G.h) { scene = 'setting'; return; }
}
function dailyChest() {
    const today = new Date().toDateString();
    if (player.dailyLast === today) { toastMsg = { text: '今日宝箱已领', until: Date.now() + 1400 }; return; }
    showRewardedAd(() => {
        const rw1 = REWARD_ITEMS[(Math.random() * REWARD_ITEMS.length) | 0];
        const rw2 = REWARD_ITEMS[(Math.random() * REWARD_ITEMS.length) | 0];
        player.items[rw1] = (player.items[rw1] || 0) + 1;
        player.items[rw2] = (player.items[rw2] || 0) + 1;
        player.gems += 50; player.dailyLast = today; savePlayer();
        toastMsg = { text: '宝箱：' + ITEM_NAME[rw1] + ' + ' + ITEM_NAME[rw2] + ' + 钻石50', until: Date.now() + 2600 };
    }, 'daily_chest');
}
function resultTap(x, y) {
    const L = isTutorialResult() ? tutorialLayout() : resultLayout();
    // 右上角 ×（v5.8.6 A 方案：返回主界面移出按钮组，热区 44×44 在面板右上）
    if (L.close && x >= L.close.x && x <= L.close.x + L.close.w && y >= L.close.y && y <= L.close.y + L.close.h) {
        scene = 'menu'; return;
    }
    if (L.share && x >= L.share.x && x <= L.share.x + L.share.w && y >= L.share.y && y <= L.share.y + L.share.h) {
        shareLoot(); return;
    }
    for (const b of L.btns) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
            if (b.key === 'next') {   // v5.8.6：教学关 → 第 2 关（兜底解锁）；关卡通关 → player.level（endGame 已 ++）
                const tgt = isTutorialResult() ? 2 : Math.max(1, player.level);
                if (player.level < tgt) { player.level = tgt; player.maxLevel = Math.max(player.maxLevel, tgt); savePlayer(); }
                startLevel(tgt);
            }
            else if (b.key === 'again') { if (curMode === 'level') startLevel(curLevel); else if (curMode === 'daily') startDaily(); else startGame(curDiff); }
            else if (b.key === 'double' && !doubleGoldUsed) {   // v5.6.1 BUG-006：点击判定校验已翻倍，防同帧连点双发
                showRewardedAd(() => {
                    const base = gameOverWin ? outcome.total : Math.round(outcome.kept);
                    const bonus = Math.max(100, base);
                    player.coins += bonus; doubleGoldUsed = true; savePlayer();
                    if (outcome) outcome.total += gameOverWin ? bonus : 0;
                    toastMsg = { text: '战利品翻倍 +' + bonus, until: Date.now() + 2000 };
                }, 'double_gold');
            }
            return;
        }
    }
}

// ==================== 渲染 ====================
function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
// v5.8.9 D 侧：按钮换 A 族（plaque / outline）。B1 旧族的亮黄 #ffc107 与紫灰 #4a4e69 都不在四色板里
// （红线 8），且 §32.6 定过「A 是地基，D 的按钮语言必须跟 A 统一」。
// 按下 = 整层 alpha 0.82，不位移不换图（A 已定：位移会让点击判定跟着漂）。
function drawButton(b, primary) {
    uiButtons.push(b);
    const pressed = pressedLabel === b.label, dis = !!b.disabled;
    ctx.save();
    if (pressed) ctx.globalAlpha = 0.82;
    if (dis) ctx.globalAlpha = 0.34;
    // 衬底：背景是插画，描边匾直接放上去会「陷进画里」（A 用整条遮罩解决同一问题，这里按颗给）
    if (b.backdrop !== false) {
        ctx.fillStyle = alpha(PAL.ink, 0.72);
        rr(b.x, b.y, b.w, b.h, 8); ctx.fill();
    }
    const okImg = primary
        ? drawSlice9('btn_plaque', b.x, b.y, b.w, b.h, 16, 14, 16, 14)
        : drawSlice9('btn_outline', b.x, b.y, b.w, b.h, 12, 12, 12, 12);
    if (!okImg) {
        ctx.fillStyle = primary ? alpha(PAL.bronze, 0.20) : alpha('#2D332B', 0.92);
        rr(b.x, b.y, b.w, b.h, 6); ctx.fill();
        ctx.strokeStyle = alpha(PAL.bronze, primary ? 0.85 : 0.35); ctx.lineWidth = 1.5;
        rr(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5, 6); ctx.stroke();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // 深底匾上黑字读不出 → 一律宣纸；宝箱用青铜金给收益入口多一档权重（D §4 D06c）
    ctx.fillStyle = dis ? alpha(PAL.paper, 0.45) : alpha(b.bronzeText ? PAL.bronze : PAL.paper, 1);
    ctx.font = 'bold 18px sans-serif';
    fitText(b.label, b.x + b.w / 2, b.y + (b.sub ? b.h / 2 - 9 : b.h / 2), b.w - 16, 18, 'bold');
    if (b.sub) {
        ctx.fillStyle = dis ? alpha(PAL.paper, 0.35) : alpha(PAL.paper, 0.62);
        ctx.font = '13px sans-serif';   // 12 → 13：回到红线 7 正文下限
        fitText(b.sub, b.x + b.w / 2, b.y + b.h / 2 + 11, b.w - 16, 13, '');
    }
    ctx.restore();
}
function drawSkull(x, y, size) {
    ctx.save();
    ctx.fillStyle = PAL.paper;   // v5.9.3 兜底对齐四色板（原 #e8e8e8）
    ctx.beginPath(); ctx.arc(x, y - size * 0.08, size * 0.42, Math.PI, 0); ctx.lineTo(x + size * 0.32, y + size * 0.18); ctx.lineTo(x - size * 0.32, y + size * 0.18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PAL.paper; rr(x - size * 0.3, y + size * 0.12, size * 0.6, size * 0.26, 4); ctx.fill();
    ctx.fillStyle = PAL.ink;   // v5.9.3 兜底对齐（原 #1a1c2c）
    ctx.beginPath(); ctx.arc(x - size * 0.16, y, size * 0.1, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x + size * 0.16, y, size * 0.1, 0, 7); ctx.fill();
    ctx.fillRect(x - size * 0.04, y + size * 0.13, size * 0.08, size * 0.1);
    ctx.fillStyle = alpha(PAL.paper, 0.55);   // v5.9.3 兜底对齐（原 #666）
    for (let i = -2; i <= 2; i++) ctx.fillRect(x + i * size * 0.11 - 1, y + size * 0.2, 2, size * 0.16);
    ctx.restore();
}
// 推入格子临时形象（雷/物品），在格子位置驻留数秒后自动消失
// B4 时序（开发侧确认 2026-12-07，规格区间 120–180ms 取中值）：徽章层延后 FX_STAGGER_MS 弹入，骷髅层立即
const FX_STAGGER_MS = 150;
function pushCellFx(type, r, c, extra) {
    const now = Date.now();
    const dur = type === 'mine' ? FX_MINE_MS : FX_ITEM_MS;
    const born = now + (type === 'item' ? FX_STAGGER_MS : 0);   // 徽章错峰：骷髅先弹入，徽章 150ms 后跟进
    cellFx.push(Object.assign({ type, r, c, born: born, until: born + dur }, extra || {}));
    if (cellFx.length > 40) cellFx.shift();
}
// 绘制格子临时形象（弹出+淡出动画）；opts.mineOnly 用于结算遮罩上单独重绘雷
// B4 层序（开发侧确认 2026-12-07）：L3 下层=装备徽章 → L3 上层=骷髅形象；两遍绘制保证同格同帧不互相覆盖。
// 混合模式：全部 source-over + globalAlpha，不使用 globalCompositeOperation（微信 canvas 2d 兼容/性能考虑）；
// 发光/阴影等效果全部预烘焙在切图内。B4 骷髅切图到位后仅需替换 drawMineFx 内部实现，层序与时序代码不动。
function drawCellFx(now, opts) {
    opts = opts || {};
    const d = CD();
    cellFx = cellFx.filter(f => f.until > now);
    const passes = opts.mineOnly ? ['mine'] : ['item', 'mine'];   // 先徽章（下层）后骷髅（上层）
    for (const pass of passes) {
        for (const f of cellFx) {
            if (f.type !== pass) continue;
            if (opts.mineOnly && f.type !== 'mine') continue;
            const age = now - f.born, dur = f.until - f.born;
            if (age < 0) continue;                                 // 错峰期：尚未弹入
            let scale = 1, alpha = 1;
            if (age < 220) scale = 0.55 + 0.55 * Math.sin((age / 220) * Math.PI * 0.5); // 弹入
            if (dur - age < 350) alpha = Math.max(0, (dur - age) / 350);                  // 淡出
            alpha *= (opts.alpha || 1);
            const x = 12 + f.c * d.cell + d.cell / 2;
            const y = boardTop() + f.r * d.cell + d.cell / 2;
            ctx.save(); ctx.globalAlpha = alpha;
            if (f.type === 'mine') drawMineFx(x, y, d.cell, scale, now);
            else drawItemFx(x, y, d.cell, scale, f);
            ctx.restore();
        }
    }
}
function drawMineFx(x, y, s, scale, now) {
    // 自适应基准：外径（含光晕/骷髅/叉号）恒 ≤ s × FX_MAX_RATIO，任何难度都不溢出格子
    const R = s * FX_MAX_RATIO / 2;   // 最大半径
    // B4 骷髅双帧切图优先（v5.5.0）：红光晕已预烘焙，程序只做亮/暗交替（600ms 亮 → 500ms 暗循环）
    const frameKey = ((now % 1100) < 600) ? 'skeleton_f1' : 'skeleton_f2';
    if (drawSlice(frameKey, x - s * FX_MAX_RATIO / 2 * scale, y - s * FX_MAX_RATIO / 2 * scale, s * FX_MAX_RATIO * scale, s * FX_MAX_RATIO * scale)) return;
    // —— 程序化兜底（切图未就绪时）——
    // 红色呼吸光晕：让"踩雷"位置一眼可见
    const pulse = 0.5 + 0.5 * Math.sin(now / 110);
    ctx.fillStyle = alpha(PAL.cinnabar, 0.30 + 0.34 * pulse);   // v5.9.3：纯红→朱砂（四色板），alpha 按 §56.3 的 ×1.6 上提
    ctx.beginPath(); ctx.arc(x, y, R * (0.82 + 0.18 * pulse), 0, 7); ctx.fill();
    ctx.strokeStyle = PAL.cinnabar; ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath(); ctx.arc(x, y, R * 0.8, 0, 7); ctx.stroke();
    // 骷髅：drawSkull 的 size≈直径，控制在 R*1.45（弹入峰值也留在格内）
    drawSkull(x, y, R * 1.45 * scale);
    // 叉号强调（危险信号）
    const k = R * 0.52;
    ctx.strokeStyle = PAL.cinnabarHi; ctx.lineWidth = Math.max(1.5, s * 0.045);   // 叉号用朱砂亮档，保住"危险"可辨度
    ctx.beginPath(); ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k);
    ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k); ctx.stroke();
}
// 20 种物品专属造型：程序化 Canvas 绘制，形状与物品名一一对应（零图片资产）
// 参数：cx,cy=图标中心, u=半尺寸, col=品质色(用于描边/高光)。所有造型共用一套 helper。
function drawItemIcon(id, cx, cy, u, col) {
    // B3 正式切图优先（材质上色、品质中立；切图 64×64 逻辑、主体占 72%）：绘制边长 2.4u，主体≈1.73u 与程序化造型尺寸衔接
    const iconKey = ICON_BY_ID[id];
    if (iconKey && drawSlice(iconKey, cx - u * 1.2, cy - u * 1.2, u * 2.4, u * 2.4)) return;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const lw = Math.max(1, u * 0.11);
    const L = (x1, y1, x2, y2, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w || lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
    const C = (x, y, r, fill, stroke, w) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w || lw; ctx.stroke(); } };
    const R = (x, y, w, h, fill, stroke) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h); } };
    const P = (pts, fill, stroke) => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    // 深色圆底：小尺寸下也让造型从棋盘里浮出来
    C(cx, cy, u * 1.12, 'rgba(28,36,30,0.55)');   // v5.10.0 图标圆底兜底 = PAL.ink 55%
    switch (id) {
        case 'shoe': // 破旧草鞋：草编鞋底 + 交叉草绳 + 破口
            ctx.beginPath(); ctx.moveTo(cx-u*0.75,cy+u*0.18); ctx.quadraticCurveTo(cx,cy-u*0.45,cx+u*0.78,cy+u*0.12);
            ctx.quadraticCurveTo(cx+u*0.45,cy+u*0.52,cx-u*0.75,cy+u*0.18); ctx.fillStyle='#c9a961'; ctx.fill(); ctx.strokeStyle=col; ctx.lineWidth=lw*0.7; ctx.stroke();
            L(cx-u*0.42,cy-u*0.02,cx+u*0.32,cy+u*0.3,'#7a6334',lw*0.8); L(cx+u*0.12,cy-u*0.22,cx-u*0.3,cy+u*0.24,'#7a6334',lw*0.8);
            P([cx-u*0.6,cy+u*0.12,cx-u*0.36,cy+u*0.04,cx-u*0.44,cy+u*0.32],'#1a1c2c'); break;
        case 'bracelet': // 碎布护腕：缠绕布带 + 裂口
            ctx.strokeStyle='#8d6e63'; ctx.lineWidth=u*0.36; ctx.beginPath(); ctx.arc(cx,cy,u*0.56,0.35,Math.PI*1.85); ctx.stroke();
            L(cx-u*0.52,cy+u*0.18,cx-u*0.16,cy+u*0.42,col,lw); L(cx+u*0.18,cy-u*0.5,cx+u*0.42,cy-u*0.22,'#a1887f',lw*0.7); break;
        case 'flask': // 磨损水壶：壶身 + 壶嘴 + 壶盖 + 缺口
            R(cx-u*0.42,cy-u*0.12,u*0.78,u*0.72,'#78909c',col); R(cx+u*0.34,cy-u*0.02,u*0.3,u*0.16,'#78909c',col);
            R(cx-u*0.16,cy-u*0.38,u*0.3,u*0.26,'#546e7a',col); L(cx-u*0.28,cy+u*0.1,cx+u*0.16,cy+u*0.1,'#cfd8dc',lw*0.7);
            P([cx-u*0.42,cy+u*0.34,cx-u*0.2,cy+u*0.34,cx-u*0.3,cy+u*0.6],'#1a1c2c'); break;
        case 'rope': // 蜘蛛丝绳：盘绕绳圈 + 散出的绳头
            for(let k=0;k<3;k++){ ctx.strokeStyle='#e0e0e0'; ctx.lineWidth=u*0.15; ctx.beginPath(); ctx.arc(cx,cy,u*(0.3+k*0.2),0.2,Math.PI*1.82); ctx.stroke(); }
            L(cx+u*0.32,cy-u*0.5,cx+u*0.72,cy-u*0.78,'#e0e0e0',u*0.13); break;
        case 'rustsword': // 生锈短剑：短剑身 + 锈斑 + 护手 + 柄
            P([cx-u*0.11,cy-u*0.6,cx+u*0.11,cy-u*0.6,cx+u*0.14,cy+u*0.16,cx,cy+u*0.32,cx-u*0.14,cy+u*0.16],'#a1887f',col);
            L(cx-u*0.36,cy+u*0.18,cx+u*0.36,cy+u*0.18,'#6d4c41',u*0.15); L(cx,cy+u*0.32,cx,cy+u*0.7,'#5d4037',u*0.13);
            C(cx+u*0.04,cy-u*0.26,u*0.09,'#8d4b2b'); C(cx-u*0.03,cy,u*0.06,'#8d4b2b'); break;
        case 'woodshield': // 木质盾牌：盾形 + 木纹 + 铆钉
            P([cx-u*0.58,cy-u*0.55,cx+u*0.58,cy-u*0.55,cx+u*0.48,cy+u*0.22,cx,cy+u*0.72,cx-u*0.48,cy+u*0.22],'#8d6e63',col);
            L(cx,cy-u*0.48,cx,cy+u*0.58,'#5d4037',lw*0.8); L(cx-u*0.32,cy-u*0.08,cx+u*0.32,cy-u*0.08,'#5d4037',lw*0.7);
            C(cx-u*0.4,cy-u*0.4,u*0.07,'#d7ccc8'); C(cx+u*0.4,cy-u*0.4,u*0.07,'#d7ccc8'); break;
        case 'bonechain': // 兽骨项链：链弧 + 骨头坠
            ctx.strokeStyle='#b0bec5'; ctx.lineWidth=lw*0.9; ctx.beginPath(); ctx.moveTo(cx-u*0.72,cy-u*0.42); ctx.quadraticCurveTo(cx,cy+u*0.5,cx+u*0.72,cy-u*0.42); ctx.stroke();
            R(cx-u*0.09,cy+u*0.12,u*0.18,u*0.36,'#efebe9',col);
            C(cx-u*0.09,cy+u*0.16,u*0.13,'#efebe9'); C(cx+u*0.09,cy+u*0.16,u*0.13,'#efebe9');
            C(cx-u*0.09,cy+u*0.46,u*0.13,'#efebe9'); C(cx+u*0.09,cy+u*0.46,u*0.13,'#efebe9'); break;
        case 'leather': // 皮甲残片：不规则皮块 + 缝合线
            P([cx-u*0.62,cy-u*0.4,cx+u*0.3,cy-u*0.58,cx+u*0.68,cy-u*0.02,cx+u*0.22,cy+u*0.58,cx-u*0.48,cy+u*0.34],'#6d4c41',col);
            ctx.setLineDash([u*0.12,u*0.1]); L(cx-u*0.46,cy+u*0.14,cx+u*0.44,cy+u*0.24,'#d7ccc8',lw*0.7); ctx.setLineDash([]); break;
        case 'ironhelm': // 铁头盔：半球盔 + 护鼻 + 面甲缝 + 双角
            ctx.fillStyle='#90a4ae'; ctx.beginPath(); ctx.arc(cx,cy-u*0.04,u*0.58,Math.PI,0); ctx.fill();
            R(cx-u*0.58,cy-u*0.08,u*1.16,u*0.17,'#607d8b',col);
            P([cx-u*0.42,cy+u*0.06,cx+u*0.42,cy+u*0.06,cx+u*0.28,cy+u*0.54,cx-u*0.28,cy+u*0.54],'#78909c',col);
            L(cx-u*0.2,cy+u*0.24,cx+u*0.2,cy+u*0.24,'#263238',lw);
            L(cx-u*0.52,cy-u*0.24,cx-u*0.8,cy-u*0.58,'#cfd8dc',u*0.11); L(cx+u*0.52,cy-u*0.24,cx+u*0.8,cy-u*0.58,'#cfd8dc',u*0.11); break;
        case 'bow': // 猎人短弓：弓弧 + 弦 + 搭箭
            ctx.strokeStyle='#a1887f'; ctx.lineWidth=u*0.17; ctx.beginPath(); ctx.arc(cx-u*0.14,cy,u*0.62,-Math.PI*0.46,Math.PI*0.46); ctx.stroke();
            L(cx+u*0.42,cy-u*0.6,cx+u*0.42,cy+u*0.6,'#e0e0e0',lw*0.7);
            L(cx-u*0.45,cy,cx+u*0.82,cy,'#8d6e63',u*0.1); P([cx+u*0.82,cy,cx+u*0.58,cy-u*0.17,cx+u*0.58,cy+u*0.17],'#b0bec5',col); break;
        case 'staff': // 中级法杖：长杆 + 顶端发光宝石 + 四向光芒
            L(cx-u*0.1,cy-u*0.56,cx+u*0.2,cy+u*0.72,'#795548',u*0.15);
            C(cx-u*0.13,cy-u*0.66,u*0.25,'#64b5f6',col,lw);
            for(let k=0;k<4;k++){ const a=k*Math.PI/2; L(cx-u*0.13+Math.cos(a)*u*0.32,cy-u*0.66+Math.sin(a)*u*0.32,cx-u*0.13+Math.cos(a)*u*0.48,cy-u*0.66+Math.sin(a)*u*0.48,'#64b5f6',lw*0.6); } break;
        case 'scroll': // 古老卷轴：纸面 + 两端卷轴 + 符文线
            R(cx-u*0.48,cy-u*0.42,u*0.96,u*0.84,'#efebe9',col);
            R(cx-u*0.6,cy-u*0.52,u*0.2,u*1.04,'#8d6e63',col); R(cx+u*0.4,cy-u*0.52,u*0.2,u*1.04,'#8d6e63',col);
            L(cx-u*0.26,cy-u*0.2,cx+u*0.22,cy-u*0.2,'#8d6e63',lw*0.7); L(cx-u*0.26,cy,cx+u*0.14,cy,'#8d6e63',lw*0.7); L(cx-u*0.26,cy+u*0.2,cx+u*0.28,cy+u*0.2,'#8d6e63',lw*0.7); break;
        case 'earring': // 精灵耳坠：耳钩 + 水滴宝石 + 高光
            ctx.strokeStyle='#ffd54f'; ctx.lineWidth=lw; ctx.beginPath(); ctx.arc(cx,cy-u*0.32,u*0.23,Math.PI*0.1,Math.PI*1.12); ctx.stroke();
            P([cx,cy-u*0.08,cx+u*0.3,cy+u*0.34,cx,cy+u*0.66,cx-u*0.3,cy+u*0.34],'#4fc3f7',col);
            C(cx-u*0.09,cy+u*0.24,u*0.09,'rgba(255,255,255,0.6)'); break;
        case 'watch': // 远古怀表：金壳 + 表盘 + 指针 + 表链
            C(cx,cy,u*0.57,'#ffd54f',col,lw); C(cx,cy,u*0.43,'#f5f5f5');
            L(cx,cy,cx+u*0.04,cy-u*0.29,'#263238',lw*0.9); L(cx,cy,cx+u*0.26,cy+u*0.07,'#263238',lw*0.7);
            for(let k=0;k<3;k++) C(cx+u*0.42+k*u*0.14,cy-u*0.6-k*u*0.09,u*0.06,null,'#ffd54f',lw*0.5); break;
        case 'talisman': // 骑士护符：盾形徽记 + 十字
            P([cx,cy-u*0.64,cx+u*0.54,cy-u*0.4,cx+u*0.44,cy+u*0.28,cx,cy+u*0.68,cx-u*0.44,cy+u*0.28,cx-u*0.54,cy-u*0.4],'#c0ca33',col);
            L(cx,cy-u*0.4,cx,cy+u*0.42,'#f5f5f5',u*0.11); L(cx-u*0.28,cy-u*0.04,cx+u*0.28,cy-u*0.04,'#f5f5f5',u*0.11); break;
        case 'silver': // 秘银锭：梯形锭 + 顶面高光
            P([cx-u*0.64,cy+u*0.34,cx-u*0.4,cy-u*0.3,cx+u*0.4,cy-u*0.3,cx+u*0.64,cy+u*0.34],'#cfd8dc',col);
            L(cx-u*0.4,cy-u*0.3,cx+u*0.4,cy-u*0.3,'#eceff1',u*0.1); L(cx-u*0.34,cy+u*0.06,cx+u*0.34,cy+u*0.06,'#90a4ae',lw*0.7); break;
        case 'enchant': // 附魔长剑：长剑 + 紫光符文 + 宝石柄
            P([cx-u*0.12,cy-u*0.72,cx+u*0.12,cy-u*0.72,cx+u*0.16,cy+u*0.18,cx,cy+u*0.38,cx-u*0.16,cy+u*0.18],'#b0bec5',col);
            L(cx-u*0.38,cy+u*0.2,cx+u*0.38,cy+u*0.2,'#7e57c2',u*0.13); L(cx,cy+u*0.38,cx,cy+u*0.74,'#5d4037',u*0.13);
            C(cx,cy+u*0.76,u*0.09,'#ffd54f'); C(cx+u*0.26,cy-u*0.4,u*0.07,'#7e57c2'); C(cx-u*0.24,cy-u*0.14,u*0.05,'#7e57c2'); break;
        case 'badge': // 圣殿徽章：五角星 + 中心圆
            ctx.beginPath();
            for(let k=0;k<10;k++){ const a=-Math.PI/2+k*Math.PI/5, r=k%2?u*0.3:u*0.66; const px=cx+Math.cos(a)*r, py=cy+Math.sin(a)*r; k?ctx.lineTo(px,py):ctx.moveTo(px,py); }
            ctx.closePath(); ctx.fillStyle='#ffca28'; ctx.fill(); ctx.strokeStyle=col; ctx.lineWidth=lw; ctx.stroke(); C(cx,cy,u*0.15,'#fff8e1'); break;
        case 'dragonscale': // 龙鳞碎片：三行叠鳞 + 裂痕
            for(let row=0;row<3;row++) for(let colI=0;colI<3;colI++){
                const px=cx+(colI-1)*u*0.4+(row%2?u*0.2:0), py=cy+(row-1)*u*0.36;
                ctx.beginPath(); ctx.moveTo(px-u*0.23,py-u*0.08); ctx.quadraticCurveTo(px,py+u*0.4,px+u*0.23,py-u*0.08);
                ctx.quadraticCurveTo(px,py-u*0.28,px-u*0.23,py-u*0.08); ctx.fillStyle='#26a69a'; ctx.fill(); ctx.strokeStyle=col; ctx.lineWidth=lw*0.6; ctx.stroke();
            }
            L(cx-u*0.1,cy-u*0.5,cx+u*0.06,cy+u*0.5,'#1a1c2c',lw*0.9); break;
        case 'crown': // 骷髅王的王冠：黄金冠 + 三颗宝石 + 骷髅
            P([cx-u*0.72,cy+u*0.4,cx-u*0.6,cy-u*0.44,cx-u*0.3,cy-u*0.05,cx,cy-u*0.6,cx+u*0.3,cy-u*0.05,cx+u*0.6,cy-u*0.44,cx+u*0.72,cy+u*0.4],'#ffd700',col);
            R(cx-u*0.72,cy+u*0.26,u*1.44,u*0.2,'#f9a825',col);
            C(cx-u*0.38,cy+u*0.18,u*0.09,'#e53935'); C(cx,cy+u*0.18,u*0.09,'#e53935'); C(cx+u*0.38,cy+u*0.18,u*0.09,'#e53935');
            drawSkull(cx,cy-u*0.12,u*0.55); break;
        default: // 未知物品兜底：通用宝石
            C(cx,cy,u*0.32,col);
            P([cx-u*0.28,cy-u*0.1,cx,cy+u*0.32,cx+u*0.28,cy-u*0.1],'rgba(255,255,255,0.25)');
    }
    ctx.restore();
}
function drawItemFx(x, y, s, scale, f) {
    const col = QUALITY[f.q].color;
    // B1 第二批徽章底环（q0..q5 一一对应品质，禁止调换）：整图使用，外径取 min(22 逻辑, 格子×0.72)——72% 约束优先
    const B = Math.min(22, s * FX_MAX_RATIO);
    const R = B / 2 * scale;
    // 右下角定位（规格：徽章固定右下角，不得覆盖骷髅轮廓；格心坐标 → 右下角内缩 2px）
    const bx = x + s / 2 - 2 - R, by = y + s / 2 - 2 - R;
    // 底环：切图优先（环内空底），fallback 程序化圆环
    if (!drawSlice('badge_q' + f.q, bx - R, by - R, R * 2, R * 2)) {
        ctx.fillStyle = 'rgba(28,36,30,0.86)';   // v5.10.0 徽章底环兜底 = PAL.ink 86%
        ctx.beginPath(); ctx.arc(bx, by, R, 0, 7); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, s * 0.03);
        ctx.beginPath(); ctx.arc(bx, by, R, 0, 7); ctx.stroke();
    }
    // 该物品专属造型叠在环内（环内径≈18 逻辑 → 半尺寸 7 左右），形状对应名字
    drawItemIcon(f.id, bx, by, R * 0.62 * scale * (1 + f.q * 0.02), col);
    // 价格（品质色，与飘字呼应）：徽章左上方，不与徽章/骷髅压位
    ctx.fillStyle = col; ctx.font = 'bold ' + Math.max(7, Math.floor(B * 0.26)) + 'px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(fmtMoney(f.value), bx - R - 2, by - R - 2);
}
let menuButtonRect = null;
function menuSafeRight() {
    if (!IS_WX || !wx.getMenuButtonBoundingClientRect) return screenWidth - 12;
    if (!menuButtonRect) { try { menuButtonRect = wx.getMenuButtonBoundingClientRect(); } catch (e) { menuButtonRect = null; } }
    return menuButtonRect ? Math.max(160, menuButtonRect.left - 12) : screenWidth - 12;
}
// 设置入口（左上角齿轮，与右上角胶囊分开）。制作人 16:20 拍板：方案 A，**只在主界面显示**。
// [LAYOUT-PLACEHOLDER] 视觉 18×18 程序化 + 热区 44×44 —— 设计师 D 稿未覆盖此件（我 §45 发问晚于他交付），
// 正式齿轮切图与最终位置请他补；参数集中在这一个函数里，替他一处替换即可。
function menuGearRect() {
    const TOP = 16 + Math.max(0, HUD_DY);
    return { x: MENU_M, y: TOP, w: 44, h: 44, cx: MENU_M + 22, cy: TOP + 22 };
}
// v5.9.1：换设计师正式切图 icon_setting@v1（20×20 / 40×40 @2x，宣纸 90% = 10.68:1，1.5px，8 齿 + 中心孔）。
// 按压态不出新图，整层 alpha 0.80（家族惯例）。切图未就绪时退程序化，同形同色，任何环境画得出。
function drawMenuGear() {
    const G = menuGearRect(), S = 20;
    const x = G.cx - S / 2, y = G.cy - S / 2;
    ctx.save();
    if (pressedLabel === '设置') ctx.globalAlpha = 0.80;
    if (!drawSlice('icon_setting', x, y, S, S)) {
        const r = 9;
        ctx.strokeStyle = alpha(PAL.paper, 0.9); ctx.lineWidth = 1.5; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.arc(G.cx, G.cy, r * 0.62, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            ctx.beginPath();
            ctx.moveTo(G.cx + Math.cos(a) * r * 0.62, G.cy + Math.sin(a) * r * 0.62);
            ctx.lineTo(G.cx + Math.cos(a) * r, G.cy + Math.sin(a) * r);
            ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(G.cx, G.cy, r * 0.22, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
}
function drawMenu() {
    // v5.7.7 主界面精简（§32.4 拍板 5）：去掉标题/副标题/骷髅头，改画共用背景图
    // v5.8.9 D 侧定稿：按钮换 A 族 + 底部三颗等分 + 货币色回四色板 + 设置齿轮
    drawMenuBg();
    // step1：主界面每日宝箱可领时上报曝光，按天去重（每天至多一次）
    const chestDay = new Date().toDateString();
    if (player.dailyLast !== chestDay && dailyChestExposedDay !== chestDay) {
        dailyChestExposedDay = chestDay;
        reportSceneBranch('daily_chest', 1);
    }
    const SAFE = Math.max(0, HUD_DY), TOP = 16 + SAFE;
    // 设置齿轮（先画，避免被按钮衬底覆盖）
    drawMenuGear();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    menuButtons().forEach((b, i) => drawButton(b, i === 0));
    // 货币三行：金币青铜金（5.13:1）/ 钻石保留 #4fc3f7（q2 品质色，在允许集内）/ 幸运宣纸 55%（4.88:1）
    // x 从 20 让到 64，给左上角齿轮腾位
    const cx0 = MENU_M + 50;
    ctx.textAlign = 'left'; ctx.font = 'bold 15px sans-serif';
    // v5.9.3：金币与局内 HUD / 结算 / 图鉴统一走 fmtMoney（此前直接拼原始整数，玩家会读成"另一种货币"）
    ctx.fillStyle = PAL.bronze; ctx.fillText('金币 ' + fmtMoney(player.coins), cx0, TOP + 18);
    ctx.fillStyle = '#4fc3f7'; ctx.fillText('钻石 ' + player.gems, cx0, TOP + 42);
    ctx.font = '13px sans-serif'; ctx.fillStyle = alpha(PAL.paper, 0.55);   // 12 → 13（红线 7）
    ctx.fillText('幸运+' + player.dropBuff + '%', cx0, TOP + 66);
    // 底部三颗：等分（旧 100/120/100 在 320 上好友榜右 220 > 宝箱左 206，重叠 14px —— 真 bug）
    const by = menuSubY(), sw = menuSubW();
    drawButton({ x: menuSubX(0), y: by, w: sw, h: 44, label: '图鉴' }, false);
    drawButton({ x: menuSubX(1), y: by, w: sw, h: 44, label: '好友榜' }, false);
    drawButton({ x: menuSubX(2), y: by, w: sw, h: 44, label: '宝箱', bronzeText: true,
                 disabled: player.dailyLast === new Date().toDateString() }, false);
    ctx.textAlign = 'center'; ctx.fillStyle = alpha(PAL.paper, 0.55); ctx.font = '13px sans-serif';   // 11 → 13
    fitText('长按格子插旗 · v' + GAME_INFO.version, screenWidth / 2, screenHeight - SAFE - 24, screenWidth - 24, 13, '');
}
// v5.8.4 A 侧：底部操作条（返回 / 洞察 / 撤离）。三槽尺寸与间距由 UI 定稿（elements_A@v2 A22–A25 + §2.1）。
// 权重梯度靠「尺寸差 + 材质差」而非颜色：洞察 96×48 实底匾 > 返回/撤离 76×44 描边。
// 撤离是破坏性操作，用朱砂描边「无填充」，不能比主行动更抢眼（防手滑点掉）。
function drawOpBar() {
    const L = opBarLayout(), n = player.items.hint || 0;
    // 底栏遮罩 + 顶部金线（A22：高 72，顶 1px 青铜金 26%）
    ctx.fillStyle = alpha(PAL.ink, 0.92); ctx.fillRect(0, L.top, screenWidth, screenHeight - L.top);
    ctx.fillStyle = alpha(PAL.bronze, 0.26); ctx.fillRect(0, L.top, screenWidth, 1);
    ctx.textBaseline = 'middle';
    const dim = (k) => (pressedLabel === k ? 0.82 : 1);   // 按压反馈：整体压暗（不挪位，避免点击判定跟着漂）

    // 返回（描边钮，最低权重）
    ctx.save(); ctx.globalAlpha = dim('返回');
    if (!drawSlice9('btn_outline', L.back.x, L.back.y, L.back.w, L.back.h, 12, 12, 12, 12)) {
        ctx.strokeStyle = alpha(PAL.bronze, 0.5); ctx.lineWidth = 1;
        rr(L.back.x, L.back.y, L.back.w, L.back.h, 8); ctx.stroke();
    }
    ctx.strokeStyle = alpha(PAL.paper, 0.7); ctx.lineWidth = 1.5;
    const ax = L.back.x + 20, ac = L.back.y + L.back.h / 2;
    ctx.beginPath(); ctx.moveTo(ax + 5, ac - 5); ctx.lineTo(ax, ac); ctx.lineTo(ax + 5, ac + 5); ctx.stroke();
    ctx.fillStyle = alpha(PAL.paper, 0.86); ctx.font = '13px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('返回', ax + 10, ac);
    ctx.restore();

    // 撤离（朱砂描边，无填充）
    ctx.save(); ctx.globalAlpha = dim('撤离');
    if (!drawSlice9('btn_danger', L.leave.x, L.leave.y, L.leave.w, L.leave.h, 12, 12, 12, 12)) {
        ctx.strokeStyle = alpha(PAL.cinnabar, 0.9); ctx.lineWidth = 1;
        rr(L.leave.x, L.leave.y, L.leave.w, L.leave.h, 8); ctx.stroke();
    }
    ctx.fillStyle = alpha(PAL.cinnabar, 0.92); ctx.font = '13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('撤离', L.leave.x + L.leave.w / 2, L.leave.y + L.leave.h / 2);
    ctx.restore();

    // 洞察（主行动：实底匾 + 眼形图标 + ×N）。无库存时压暗但保持可点——点了会明确告知「没有洞察符」
    // v5.8.5：45% 整颗压会把青铜金外描边一起压到 1.86:1（连"这里有个按钮"都读不出），改分层：
    //   底图 0.79 → 描边 3.09:1（≥3:1 非文字组件底线）、填充 15.8%（他要 12%，位图做不到更细）
    //   图标/文字 0.62 → 宣纸：有库存 10.92:1 / 无库存 5.20:1（UI §67.3 实算口径）
    // 若将来要严格 12%，需设计师出 ui_btn_plaque_dim@v1（预压好的位图），代码不再动。
    ctx.save(); ctx.globalAlpha = dim('洞察') * (n > 0 ? 1 : 0.79);
    if (!drawSlice9('btn_plaque', L.insight.x, L.insight.y, L.insight.w, L.insight.h, 16, 14, 16, 14)) {
        ctx.fillStyle = alpha(PAL.bronze, 0.9);
        rr(L.insight.x, L.insight.y, L.insight.w, L.insight.h, 8); ctx.fill();
    }
    ctx.restore();
    ctx.save(); ctx.globalAlpha = dim('洞察') * (n > 0 ? 1 : 0.62);
    ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left';
    const ivTxt = '×' + n, ivW = ctx.measureText(ivTxt).width;
    const grpW = 20 + 6 + ivW, gx = L.insight.x + (L.insight.w - grpW) / 2, gy = L.insight.y + L.insight.h / 2;
    drawSlice('icon_insight', gx, gy - 10, 20, 20);
    ctx.fillStyle = PAL.paper;   // UI §67：深底匾上黑字读不出，数量文字回归宣纸，与图标同源同权重
    ctx.fillText(ivTxt, gx + 26, gy);
    ctx.restore();

    // 按压态登记（hitUiButton 只做视觉，不参与判定；判定仍在 hudTap，两者同 rect）
    uiButtons.push({ key: 'back', label: '返回', x: L.back.x, y: L.back.y, w: L.back.w, h: L.back.h });
    uiButtons.push({ key: 'insight', label: '洞察', x: L.insight.x, y: L.insight.y, w: L.insight.w, h: L.insight.h });
    uiButtons.push({ key: 'leave', label: '撤离', x: L.leave.x, y: L.leave.y, w: L.leave.w, h: L.leave.h });
}
function drawGame() {
    ctx.fillStyle = PAL.ink;   // v5.9.3 兜底对齐（原 #1a1c2c）
    ctx.fillRect(0, 0, screenWidth, screenHeight);
    const d = CD();
    // ── HUD 遮罩块（A1：玄黑 90%→0，高 176）。块内相对位置固定，整块随安全区下移（红线 10）
    const hg = ctx.createLinearGradient(0, HUD_DY, 0, HUD_DY + HUD_ROWS.blockH);
    hg.addColorStop(0, alpha(PAL.ink, 0.92));
    hg.addColorStop(0.7, alpha(PAL.ink, 0.86));
    hg.addColorStop(1, alpha(PAL.ink, 0));
    ctx.fillStyle = hg; ctx.fillRect(0, HUD_DY, screenWidth, HUD_ROWS.blockH);

    // ── R1 金币（图标 18 + 数值 17）／钻石（数值 15 + 图标 12，右锚）
    // 右锚取 min(W−14, 胶囊左−12)：设计稿基准屏无胶囊，真机上右锚必须让位，否则被微信胶囊压住（U10 的根因）
    const R = Math.min(screenWidth - HUD_L, menuSafeRight());
    const y1 = HUD_ROWS.r1 + HUD_DY + HUD_H.r1 / 2;
    ctx.textBaseline = 'middle';
    drawSlice('icon_coin', HUD_L, y1 - 9, 18, 18);
    ctx.textAlign = 'left'; ctx.fillStyle = alpha(PAL.paper, 0.97); ctx.font = 'bold 17px sans-serif';
    ctx.fillText(fmtMoney(player.coins), HUD_L + 24, y1);
    ctx.textAlign = 'right'; ctx.fillStyle = alpha(PAL.paper, 0.95); ctx.font = 'bold 15px sans-serif';
    const gemText = String(player.gems);
    ctx.fillText(gemText, R, y1);
    const gemW = ctx.measureText(gemText).width;
    drawSlice('icon_gem', R - gemW - 6 - 12, y1 - 6, 12, 12);

    // ── R2 关卡名·时长（左）／骷髅标记 7×7 + 标签 + 计数（右锚）
    const y2 = HUD_ROWS.r2 + HUD_DY + HUD_H.r2 / 2;
    ctx.textAlign = 'left'; ctx.fillStyle = alpha(PAL.paper, 0.68); ctx.font = '13px sans-serif';
    ctx.fillText(d.name + ' · ' + Math.floor(elapsedNow()) + 's', HUD_L, y2);
    const skTxt = foundCount + '/' + totalSkulls;
    ctx.textAlign = 'right'; ctx.fillStyle = alpha(PAL.paper, 0.95); ctx.font = 'bold 15px sans-serif';
    ctx.fillText(skTxt, R, y2);
    const skW = ctx.measureText(skTxt).width;
    ctx.fillStyle = alpha(PAL.paper, 0.55); ctx.font = '12px sans-serif';
    ctx.fillText('骷髅怪', R - skW - 6, y2);
    const skLblW = ctx.measureText('骷髅怪').width;
    ctx.fillStyle = alpha(PAL.cinnabar, 0.82);
    ctx.fillRect(R - skW - 6 - skLblW - 10, y2 - 3.5, 7, 7);

    // v5.8.2 U11：顶部「返回 / 撤离」两处纯文字已删（字形大小点击区 + 远离拇指，违反「点得到」）
    drawLootHud(d);
    // 棋盘
    const bx = boardLeft(), by = boardTop();   // v5.8.4 E1
    for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) {
        const cell = board[r][c], x = bx + c * d.cell, y = by + r * d.cell;
        const s = d.cell;
        ctx.save();
        if (cell.open) {
            ctx.fillStyle = '#1C241E'; ctx.fillRect(x + 1, y + 1, s - 2, s - 2);   // v5.10.0 已开格 = 玄黑（UI §52.1）
            if (cell.killed) {   // 已击杀的骷髅怪：灰骷髅（击杀痕迹，一眼看出哪些已收割）
                ctx.globalAlpha = 0.4;
                drawSkull(x + s / 2, y + s / 2, s * 0.7);
                ctx.globalAlpha = 1;
            } else if (cell.adj > 0) {
                // 数字=周围骷髅数：越密集越暖色（冷→暖的色阶即"往数字大的方向找"）
                // v5.10.0 数字 1–8：青铜金→宣纸明度 8 档（UI §52.1②，序数单调、相邻 ΔL≥0.054、最低 5.13:1）
                ctx.fillStyle = ['#B08D4F','#B99A63','#C1A776','#CAB48A','#D3C09D','#DCCDB1','#E4DAC4','#EDE7D8'][cell.adj - 1];
                ctx.font = 'bold ' + Math.floor(s * 0.5) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(String(cell.adj), x + s / 2, y + s / 2);
            } else if (cell.adj === 0) {
                ctx.fillStyle = alpha(PAL.bronze, 0.30); ctx.font = Math.floor(s * 0.3) + 'px sans-serif';
                // v5.10.1 收口（我扫出、UI 未报）：adj=0 的「·」原 #3a3f5c 蓝紫出板
                // 取青铜金 30% ≈ 1.62:1（原 1.55:1，肉眼等价），纯装饰点不承载阅读，视觉权重不变
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText('·', x + s / 2, y + s / 2);
            }
        } else {
            ctx.fillStyle = '#594F32'; ctx.fillRect(x + 1, y + 1, s - 2, s - 2);   // v5.10.0 未开格（可点目标，比已开亮）
            ctx.fillStyle = '#877041'; ctx.fillRect(x + 2, y + 2, s - 4, 3);       // v5.10.0 顶部高光条
            if (cell.flag) { ctx.fillStyle = '#C5AC7E'; ctx.font = 'bold '   /* v5.10.0 旗=玩家标记，青铜金亮档 */ + Math.floor(s * 0.5) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('旗', x + s / 2, y + s / 2); }
            else if (hintMarks.some(m => m.r === r && m.c === c) && cell.mine) {
                // v5.1.0 洞察符标记：金色描边底 + 骷髅持续显形（直到击杀/局末），与临时现形区分
                ctx.fillStyle = '#262E27'; ctx.fillRect(x + 2, y + 2, s - 4, s - 4);   // v5.10.0 洞察=深底框（靠结构区分，不撞色相）
                ctx.strokeStyle = '#B08D4F'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, s - 4, s - 4);
                drawSkull(x + s / 2, y + s / 2, s * 0.7);
            }
        }
        ctx.strokeStyle = '#343526'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);   // v5.10.0 网格
        ctx.restore();
    }
    // 格子临时形象（骷髅/战利品图标）：叠在棋盘之上
    drawCellFx(Date.now());
    // ── 底部操作条：返回 76×44 / 洞察 96×48（主行动）/ 撤离 76×44 —— 三槽全部取 opBarLayout()，
    // 绘制与 hudTap 判定同一来源（v5.8.4 E1；UI 定稿 elements_A@v2 A22–A25 + §2.1 收口公式）
    drawOpBar();
    // 掉宝飘字
    const now = Date.now();
    lootPopups = lootPopups.filter(p => p.until > now);
    for (const p of lootPopups) {
        const life = (p.until - now) / 1400;
        ctx.globalAlpha = Math.min(1, life * 1.6);
        ctx.fillStyle = p.color; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(p.text, p.x, p.y - (1 - life) * 40);
        ctx.globalAlpha = 1;
    }
}
function elapsedNow() { return scene === 'game' ? (Date.now() - gameStartAt) / 1000 : elapsed; }

// 局内战利品 HUD：背包总价 + 行动力条 + 撤离保底条（规则全靠视觉传达：杀得越多→保底越亮；走得越多→行动力越红）
// v5.8.4 A 侧：版式全部按 UI 定稿 elements_A@v2.md 重写（行高 32/24/26/26/26，块高 164，收口金线 162）。
// 本段不再出现任何版式常量 —— 标签列 / 条 / 数值列一律走 E1 的 barLayout()，改版式只改那一处。
const PAL = {
    ink: '#1C241E', bronze: '#B08D4F', paper: '#EDE7D8', cinnabar: '#9E4B3E',
    bronzeHi: '#C5AC7E', cinnabarHi: '#AE6A5D', paperHi: '#E8E0CD'   // 三档明度端点（slices_A@v2 §3，均在四色板棱上）
};
function alpha(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
function guaranteeColor(rate) {
    // v5.8.4：四色板内做明度阶梯（elements_A@v2 §4 已裁决：不加第 5 色相，绿色退场），
    // 阈值同步切图 40% / 80%（BUG-009 的「数字与条同档」靠同源函数保证，不靠两处各写一套）
    return rate < 0.4 ? PAL.cinnabarHi : (rate < 0.8 ? PAL.bronzeHi : PAL.paperHi);
}
// 两色线性混合（sRGB 直接插值，和设计师 §39.2-① 的 mix(档位色, 宣纸, 55%) 同算法）
function mixHex(a, b, t) {
    const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16), h = (x, sh) => (x >> sh) & 255;
    const ch = (sh) => Math.round(h(na, sh) * (1 - t) + h(nb, sh) * t);
    return '#' + [16, 8, 0].map(sh => ch(sh).toString(16).padStart(2, '0')).join('');
}
// 数值（13/15px 文字）用色：条的低端色是给 231×16 的面积看的，13px 文字要另一个亮度档。
// 未提亮时朱砂档对玄黑底只有 2.15:1（13px 文字底线 4.5:1），提亮 55% 后 6.37 / 7.96 / 11.37。
function valueColor(rate) { return mixHex(guaranteeColor(rate), PAL.paper, 0.55); }
// 单条绘制：槽 + 填充（内缩 1）+ 未就绪兜底。三处条只调这一个函数，避免各行参数漂移。
function drawProgressBar(L, pct, key, fallbackColor) {
    const p = Math.max(0, Math.min(1, pct || 0));
    const fw = L.w * p;
    if (!drawSlice9('bar_track', L.x, L.y, L.w, L.h, BAR_END, 1, BAR_END, 1)) {
        // 切图未就绪：与条同高的胶囊兜底，颜色仍随档位（任何环境可跑）
        ctx.fillStyle = '#2d2f44'; rr(L.x, L.y, L.w, L.h, L.h / 2); ctx.fill();
        if (fw > 1) { ctx.fillStyle = fallbackColor; rr(L.x, L.y, fw, L.h, L.h / 2); ctx.fill(); }
        ctx.strokeStyle = '#0f3460'; ctx.lineWidth = 1; rr(L.x, L.y, L.w, L.h, L.h / 2); ctx.stroke();
        return;
    }
    const fh = L.h - BAR_PAD * 2;
    if (fw >= BAR_END * 2 + 4) {
        // 填充内缩 1：槽的 1px 金边必须露在填充之外，「还剩多少」才有参照（不内缩在暗底上槽会整条消失）
        drawSlice9(key, L.x + BAR_PAD, L.y + BAR_PAD, fw - BAR_PAD * 2, fh, BAR_END, 1, BAR_END, 1);
    } else if (fw > 1) {
        // 0–5%：两端 8+8 会打架，退圆角矩形，形状与条一致（只在极低进度出现）
        ctx.fillStyle = fallbackColor;
        rr(L.x + BAR_PAD, L.y + BAR_PAD, Math.max(2, fw - BAR_PAD * 2), fh, fh / 2); ctx.fill();
    }
}
function drawLootHud(d) {
    const tut = (curMode === 'level' && curLevel === 1);
    ctx.textBaseline = 'middle';
    const rate = tut ? 1 : keepRateNow();
    const rc = guaranteeColor(rate);
    const sp = stepsLeft / Math.max(1, stepsTotal);
    const lowSteps = sp < 0.25;
    const apColor = lowSteps ? PAL.cinnabarHi : PAL.bronzeHi;

    // ── R3 战利品：竖标 3×18 + 标签 13px + 金额 15px + 件数 12px（件数右锚 W−14）
    const y3 = HUD_ROWS.r3 + HUD_DY + HUD_H.r3 / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = alpha(PAL.bronze, 0.55); ctx.fillRect(HUD_L, y3 - 9, 3, 18);
    ctx.fillStyle = alpha(PAL.paper, 0.6); ctx.font = '13px sans-serif';
    ctx.fillText('战利品', HUD_L + 10, y3);
    const lblW3 = ctx.measureText('战利品').width;
    ctx.fillStyle = alpha(PAL.bronze, 0.98); ctx.font = 'bold 15px sans-serif';
    const lootText = fmtMoney(runValue);
    ctx.fillText(lootText, HUD_L + 10 + lblW3 + 7, y3);
    // v5.8.0 U12 的教训保留：件数必须先用「金额同字号」量完再切 12px 画，否则件数左移压住金额
    const lootW = ctx.measureText(lootText).width;
    ctx.textAlign = 'right'; ctx.fillStyle = alpha(PAL.paper, 0.55); ctx.font = '12px sans-serif';
    ctx.fillText(runItems.length + ' 件', screenWidth - HUD_L, y3);

    // ── R4 行动力：标签 13px 左 | 条 | 数值 15px 右锚（一行一义，条不满宽）
    const L4 = barLayout(HUD_ROWS.r4 + HUD_DY);
    const y4 = HUD_ROWS.r4 + HUD_DY + HUD_H.r4 / 2;
    ctx.textAlign = 'left'; ctx.fillStyle = alpha(PAL.paper, 0.7); ctx.font = '13px sans-serif';
    ctx.fillText('行动力', L4.labelX, y4);
    ctx.textAlign = 'right'; ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = lowSteps ? PAL.cinnabarHi : alpha(PAL.paper, 0.95);
    ctx.fillText(String(stepsLeft), L4.valRight, y4);
    drawProgressBar(L4, sp, lowSteps ? 'bar_ap_warn' : 'bar_ap_normal', apColor);

    // ── R5 撤离保底：同构；数值与条同档（BUG-009 保留，切图与文字共用 guaranteeColor）
    const L5 = barLayout(HUD_ROWS.r5 + HUD_DY);
    const y5 = HUD_ROWS.r5 + HUD_DY + HUD_H.r5 / 2;
    ctx.textAlign = 'left'; ctx.fillStyle = alpha(PAL.paper, 0.7); ctx.font = '13px sans-serif';
    ctx.fillText(tut ? '保护中' : '撤离保底', L5.labelX, y5);
    ctx.textAlign = 'right'; ctx.font = 'bold 15px sans-serif'; ctx.fillStyle = valueColor(rate);   // v5.8.5：档位色提亮 55%（13px 文字 4.5:1 底线，条仍用原档位色）
    ctx.fillText(Math.round(rate * 100) + '%', L5.valRight, y5);
    const gKey = rate < 0.4 ? 'bar_guarantee_r' : (rate < 0.8 ? 'bar_guarantee_y' : 'bar_guarantee_g');
    drawProgressBar(L5, rate, gKey, rc);

    // ── 收口金线：HUD 块底 162，1px 青铜金 26%（块与棋盘的分界，不用阴影）
    ctx.fillStyle = alpha(PAL.bronze, 0.26);
    ctx.fillRect(HUD_L, HUD_ROWS.rule + HUD_DY, screenWidth - HUD_L * 2, 1);
}
// ==================== 结算面板（B 侧 · UI 定稿 elements_B@v1 / adapt_B@v1）====================
// v5.8.6：整页按 UI 定稿重写。版式唯一真源 = resultLayout()，绘制与 resultTap 同调一次（同 A 侧 E1 做法）。
// 与设计稿来源不同的三处已登记 UI 文档 §41.2：① 金额板语义按游戏真实 outcome 映射（她的样本是示意数字）
// ② 右上角 × 的热区/视觉为占位（定稿缺该件，见 §41.3）③ 分享按钮位置待她补齐第 4 颗后定。
function isTutorialResult() { return curMode === 'level' && curLevel === 1; }
function resultMode() {
    if (outcome && outcome.cashout) return 'evac';
    if (gameOverWin) return 'clear';
    return 'lose';
}
// 主行动：只有「关卡模式 · 真通关（非撤离）」才有下一关（撤离不解锁，player.level 未变）
function resultNextLevel() {
    if (isTutorialResult()) return 2;
    // 撤离不解锁关卡（endGame 只在 win 分支把 player.level++），给「下一关」会让玩家点进同一关
    if (curMode !== 'level' || !gameOverWin || (outcome && outcome.cashout)) return 0;
    // 「下一关」= 当前关 +1，但必须已解锁：
    //   打进度关 → endGame 已把 player.level++，cand = curLevel+1 = player.level ✓
    //   重玩旧关（curLevel < player.level）→ player.level 未变，cand = curLevel+1 ≤ player.level ✓
    //   已到最后一关 → cand > player.level，返回 0，主行动退回「再来一次」
    const lv = Math.max(1, Number(player.level) || 1), mx = Math.max(lv, Number(player.maxLevel) || lv);
    const cand = Number(curLevel || 0) + 1;
    return (cand >= 2 && cand <= lv && cand <= mx) ? cand : 0;
}
function resultButtonDefs(compact) {
    const list = [];
    const nxt = resultNextLevel();
    if (nxt > 0) list.push({ key: 'next', label: '下一关 · ' + levelCfg(nxt).name, kind: 'primary' });
    else list.push({ key: 'again', label: '再来一次', kind: 'primary' });
    // 翻倍：仅胜利局、未用过（v5.7.3 数值§21.1：撤离局不出，防撤离收益 2.0W > 冒险）
    if (gameOverWin && !(outcome && outcome.cashout) && !doubleGoldUsed) list.push({ key: 'double', label: '看广告 · 战利品翻倍', kind: 'ad' });
    // 分享不再占按钮位（v5.8.8 / 设计 §43.4-④）：改面板左上角图标，零高度成本、全机型一致，
    // 320 的极限组合不再因为「窄屏不出分享」而出现设备差异。
    // 主行动已是「下一关」时补一颗重玩；主行动本身就是重玩则不重复
    if (nxt > 0) list.push({ key: 'again', label: '再来一次', kind: 'ghost' });
    return list;
}
const R_ROW_H = 26, R_LIST_MAX = 4, R_OVER_H = 20;
// 面板布局：高度由内容算（红线 6），行数按可用高自动降级（不缩字号、不缩按钮）
function resultLayout() {
    const SAFE = Math.max(0, HUD_DY);
    const compact = (screenHeight - 66) < 600;          // 320×568 / 360×640；375×812 及以上为标准档
    const PW = Math.min(320, screenWidth - 32), PX = (screenWidth - PW) / 2;
    const IN = 24, CW = PW - IN * 2;
    const Hmax = screenHeight - SAFE - 34 - 32;
    const PADT = compact ? 12 : 18, G_SEAL = compact ? 8 : 12, SEAL = 72;
    const G_SUB = compact ? 4 : 6, SUBH = 18, TITLEH = 32;
    const G_REC = compact ? 4 : 6, RECH = compact ? 16 : 18;
    const G_MON = compact ? 10 : 14, MONH = compact ? 50 : 62;
    const G_HINT = compact ? 4 : 6, HINTH = 18;
    const G_LIST = compact ? 10 : 12;
    const G_BTN = compact ? 10 : 16, BTNH = compact ? 44 : 48, GAPB = compact ? 8 : 10;

    const btns = resultButtonDefs(compact), NBTN = btns.length;
    const rec = !!(outcome && outcome.newBest);
    const hintOn = resultMode() === 'lose';
    const totalItems = runItems.length;

    const heightOf = (rows, over) => PADT + SEAL + G_SEAL + TITLEH + G_SUB + SUBH
        + (rec ? G_REC + RECH : 0)
        + G_MON + MONH
        + (hintOn ? G_HINT + HINTH : 0)
        + G_LIST
        + rows * R_ROW_H + (over ? R_OVER_H : 0)
        + G_BTN + NBTN * BTNH + (NBTN - 1) * GAPB + PADT;

    let rows = Math.min(R_LIST_MAX, totalItems);
    while (rows > 0 && heightOf(rows, rows < totalItems) > Hmax) rows--;
    const over = rows < totalItems;
    const PH = heightOf(rows, over);
    // PY 必须带 SAFE：用 (H−PH)/2 会在刘海机上把面板顶推进安全区（adapt_B §7-2）
    const PY = 16 + SAFE + Math.max(0, Math.min((Hmax - PH) / 2, Hmax - PH));

    // 纵向游标：与母版逐段同序（不许在任何一处手抄死坐标）
    let y = PY + PADT;
    const sealY = y;          y += SEAL + G_SEAL;
    const titleB = y + 24;    y += TITLEH + G_SUB;      // 基线 = 块顶 + 24
    const subB = y + 13;      y += SUBH;
    let recB = 0;
    if (rec) { y += G_REC; recB = y + 11; y += RECH; }
    y += G_MON;
    const monY = y;          y += MONH;
    let hintB = 0;
    if (hintOn) { y += G_HINT; hintB = y + 13; y += HINTH; }
    y += G_LIST;
    const listY = y;          y += rows * R_ROW_H + (over ? R_OVER_H : 0);
    y += G_BTN;
    const btnY = y;

    const BW = Math.min(240, PW - 56), BX = (screenWidth - BW) / 2;
    const rects = btns.map((b, i) => ({ key: b.key, label: b.label, kind: b.kind,
        x: BX, y: btnY + i * (BTNH + GAPB), w: BW, h: BTNH }));
    // 右上角 ×：中心距面板右/上边 22（与九宫格 22 边框对齐），热区 44×44（红线 2 下限）
    const close = { x: PX + PW - 44, y: PY, w: 44, h: 44, cx: PX + PW - 22, cy: PY + 22 };
    // 左上角分享：与 × 对角镜像，热区 44、视觉中心距边 22、图标 20×20（三态都出，被抢局反而是强传播点）
    const shareOn = runValue > 0 && player.shareCount < 3;
    const share = shareOn ? { x: PX, y: PY, w: 44, h: 44, cx: PX + 22, cy: PY + 22 } : null;
    return { compact, PW, PX, IN, CW, Hmax, PH, PY, rows, over, totalItems, rec, hintOn,
             sealY, titleB, subB, recB, monY, MONH, hintB, listY, btnY, BTNH, BW, BX, btns: rects,
             close, share, mode: resultMode(), NBTN };
}
// 金额板三态语义：主金额一律「实际到手」，次行放丢失/加成的解释（与设计稿样本数字不同，见 §41.2）
function resultMoneyLine() {
    const mode = resultMode();
    if (mode === 'evac') {
        const net = outcome.total || Math.max(0, runValue - (outcome.fee || 0));
        return { label: '保住', main: fmtMoney(net),
                 sub: outcome.fee > 0 ? ('撤离手续费 ' + fmtMoney(outcome.fee)) : '战利品全额落袋',
                 guar: '全额落袋', guarPct: 100 };
    }
    if (mode === 'clear') {
        return { label: '保住', main: fmtMoney(outcome.total),
                 sub: outcome.chest ? (outcome.chest + ' · 带出 ' + fmtMoney(runValue))
                                    : ('带出 ' + fmtMoney(runValue) + ' ×1.5'),
                 guar: '', guarPct: -1 };
    }
    const kept = Math.round(outcome.kept || 0), lost = Math.round(outcome.lost || 0);
    const guar = '撤离保底 ' + Math.round(outcome.rate * 100) + '%';
    const pct = Math.round(outcome.rate * 100);
    // 设计 §43.4-①：22px 主金额是这块板唯一的重量级元素，放 ¥0 会让整屏变「一片空」；
    // 「被抢了多少」才是驱动复盘的数字。所以 kept=0 时主金额给被抢额、副行把真话（到手 ¥0）写出来。
    if (kept <= 0) return { label: '被抢', main: fmtMoney(lost), mainC: '#C09D90', sub: '到手 ¥0', guar, guarPct: pct };
    return { label: '保住', main: fmtMoney(kept), sub: '被抢 ' + fmtMoney(lost), guar, guarPct: pct };
}
// 按宽度截断（红线 7：不缩字号；设计稿 §7 也要求 measureText 截断而非数字数）
function clipToWidth(text, maxW, size, weight) {
    ctx.font = (weight ? weight + ' ' : '') + size + 'px sans-serif';
    if (ctx.measureText(text).width <= maxW) return text;
    let s = String(text);
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
}
// 面板框（B / C 共用）：九宫格 22/22/22/22。四角铜钉、内衬线、1.5px 金边全在 22 边框内，
// 所以纵向拉伸只让中段渐变变缓，不会把角钉拉成椭圆（slices_C@v2 §3）。
function drawPanelFrame(PX, PY, PW, PH) {
    if (drawSlice9('panel_card', PX, PY, PW, PH, 22, 22, 22, 22)) return;
    ctx.fillStyle = alpha('#22291F', 0.985); rr(PX, PY, PW, PH, 4); ctx.fill();
    ctx.strokeStyle = alpha(PAL.bronze, 0.70); ctx.lineWidth = 1.5;
    rr(PX + 0.75, PY + 0.75, PW - 1.5, PH - 1.5, 4); ctx.stroke();
}
// 标题 + 92 金线 + 朱砂菱形（B / C 同一语言；菱形失败态 50%）
function drawPanelTitle(cx, baseY, text, maxW, diamondAlpha) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 24px sans-serif'; ctx.fillStyle = alpha(PAL.paper, 0.98);
    ctx.fillText(clipToWidth(text, maxW, 24, 'bold'), cx, baseY);
    ctx.fillStyle = alpha(PAL.bronze, 0.42); ctx.fillRect(cx - 46, baseY + 9, 92, 1);
    ctx.save(); ctx.translate(cx, baseY + 9.5); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = alpha(PAL.cinnabar, diamondAlpha); ctx.fillRect(-2, -2, 4, 4); ctx.restore();
}
// ── C 侧：教学关结算（elements_C@v1 / adapt_C@v1）────────────────────────────
// 与 B 的差别只有一条：C 的内容固定（3 个元素），高度写死 314；B 必须伸缩。
// 面板宽 min(296, W−40)、顶部 238 + SAFE×0.5（视觉重心略高于几何中心），大屏不拉宽。
const C_PH = 314;
function tutorialLayout() {
    const SAFE = Math.max(0, HUD_DY);
    const PW = Math.min(296, screenWidth - 40), PX = (screenWidth - PW) / 2;
    const PH = C_PH;
    // C §4 只给了「238 + SAFE×0.5」，没给底兜底。320×568 + 状态栏时 238+10+314=562 会贴到 Home 条，
    // 所以这里夹一层上限：面板底必须 ≤ H−34−16。375 及以上永远取到 238，行为与稿一致。
    const PY = Math.min(238 + SAFE * 0.5, screenHeight - 34 - PH - 16);
    const BW = Math.min(240, PW - 56), BX = (screenWidth - BW) / 2;
    // 纵向累加：28 + 72 + 16 + 32 + 10 + 56 + 22 + 48 + 30 = 314（elements_C §3 同值）
    const sealY   = PY + 28;
    // 以下全部取母版 source/layout_C@v1.html 的原值（不自行推算，否则会和设计稿差 2–9px）
    const titleB  = PY + 138;                    // 标题块顶 354（PY+116）+ 22
    const ruleTop = PY + 158;                    // 规则块顶 396
    const sepTop  = ruleTop - 9;                 // 上分隔线 387：与标题饰线（titleB+9=147）只差 2，视觉上是一条带亮段的线
    const sepBot  = ruleTop + 56 + 8;            // 下分隔线 452+8
    const rule1Y  = ruleTop + 14;                // 行块中心（母版基线 415 − 半行距）
    const rule2Y  = rule1Y + 28;
    const btn = { key: 'next', label: '下一关 · ' + levelCfg(2).name, kind: 'primary',
                  x: BX, y: ruleTop + 56 + 22, w: BW, h: 48 };
    return { tut: true, compact: false, PW, PX, PH, PY, rows: 0, over: false, totalItems: 0, listOn: false,
             moneyOn: false, rec: false, hintOn: false, NBTN: 1, btns: [btn], close: null,
             sealY, titleB, ruleTop, sepTop, sepBot, rule1Y, rule2Y, btn,
             mode: 'tut', BW, BX, btnY: btn.y, BTNH: 48, listY: 0, monY: 0, MONH: 0, recB: 0, hintB: 0, IN: 24, CW: PW - 48 };
}
// 一条规则：行首菱形 9.6 + 14px 文字，关键词青铜金、其余宣纸（C §5：只用颜色强调，不加粗）
function drawRuleRow(y, markX, textX, parts) {
    ctx.save(); ctx.translate(markX, y); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = alpha(PAL.bronze, 0.80); ctx.fillRect(-3.4, -3.4, 6.8, 6.8); ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    let x = textX;
    for (const seg of parts) {
        ctx.font = '14px sans-serif';
        ctx.fillStyle = seg.gold ? alpha(PAL.bronze, 0.99) : alpha(PAL.paper, 0.86);
        ctx.fillText(seg.t, x, y);
        x += ctx.measureText(seg.t).width;
    }
}
function drawTutorialPanel() {
    const L = tutorialLayout(), cx = screenWidth / 2;
    // 规则块：菱形 9.6 + 距 7 + 最长一条文案，整块在面板内居中（C 的 375 坐标 130/147 是它的结果，不是常量）
    ctx.font = '14px sans-serif';
    const ruleTextW = Math.max(ctx.measureText('点中骷髅怪掉宝').width, ctx.measureText('踩空耗行动力').width);
    const ruleW = ruleTextW + 9.6 + 7;
    const ruleX = L.PX + (L.PW - ruleW) / 2;
    // C1：全屏遮罩 玄黑 72% + 二次 18%（比 B 更沉，教学关要压掉棋盘的所有细节）
    ctx.fillStyle = alpha(PAL.ink, 0.18); ctx.fillRect(0, 0, screenWidth, screenHeight);
    drawPanelFrame(L.PX, L.PY, L.PW, L.PH);
    drawResultSeal(L);
    drawPanelTitle(cx, L.titleB, '教学完成！', L.PW - 48, 0.85);
    // 两条分隔线 244×1（青铜金 16%）：上条与标题饰线只差 2px，合成「一条带亮段的线」（母版同值）
    ctx.fillStyle = alpha(PAL.bronze, 0.16);
    ctx.fillRect(L.PX + 26, L.sepTop, L.PW - 52, 1);
    drawRuleRow(L.rule1Y, ruleX + 4.8, ruleX + 16.6, [{ t: '点中' }, { t: '骷髅怪', gold: true }, { t: '掉宝' }]);
    drawRuleRow(L.rule2Y, ruleX + 4.8, ruleX + 16.6, [{ t: '踩空耗' }, { t: '行动力', gold: true }]);
    ctx.fillStyle = alpha(PAL.bronze, 0.16);
    ctx.fillRect(L.PX + 26, L.sepBot, L.PW - 52, 1);
    drawResultButton(L.btn, false);
}
function drawResultSeal(L) {
    const cx = screenWidth / 2, cy = L.sealY + 36;
    const fail = L.mode === 'lose';   // 撤离与清剿都是「印落成了」，只有被抢是淡印
    // 辉光：中心 26% → 55% 处 8% → 边缘 0（失败态整体 35%）
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 86);
    g.addColorStop(0, alpha(PAL.cinnabar, fail ? 0.26 * 0.35 : 0.26));
    g.addColorStop(0.55, alpha(PAL.cinnabar, fail ? 0.08 * 0.35 : 0.08));
    g.addColorStop(1, alpha(PAL.cinnabar, 0));
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.91); ctx.beginPath(); ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.fillStyle = g; ctx.fill(); ctx.restore();
    // 印体：整张 72 画在 sealY（图内四周 4 透明边，视觉 64）
    drawSlice(fail ? 'seal_fail' : 'seal_teach', cx - 36, L.sealY, 72, 72);
}
function drawResultButton(b, compact) {
    const prim = b.kind === 'primary', ad = b.kind === 'ad';
    const pressed = pressedLabel === b.label;
    ctx.save();
    if (pressed) ctx.globalAlpha = 0.86;   // 按压：整体压暗，不挪位（挪位会让点击判定跟着漂）
    if (prim) {
        if (!drawSlice9('btn_plaque', b.x, b.y, b.w, b.h, 16, 14, 16, 14)) {
            ctx.fillStyle = alpha(PAL.bronze, 0.20); rr(b.x, b.y, b.w, b.h, 6); ctx.fill();
            ctx.strokeStyle = alpha(PAL.bronze, 0.85); ctx.lineWidth = 1.5; rr(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5, 6); ctx.stroke();
        }
    } else {
        if (!drawSlice9('btn_outline', b.x, b.y, b.w, b.h, 12, 12, 12, 12)) {
            ctx.strokeStyle = alpha(PAL.bronze, ad ? 0.55 : 0.30); ctx.lineWidth = 1.5;
            rr(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5, 6); ctx.stroke();
        }
        // 广告档：同一张 outline 不加图，靠代码叠金 7% 填充区分（slices_B §1-3）
        if (ad) { ctx.fillStyle = alpha(PAL.bronze, 0.07); rr(b.x + 1, b.y + 1, b.w - 2, b.h - 2, 6); ctx.fill(); }
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = (prim ? 'bold ' : '') + (compact ? 14 : 15) + 'px sans-serif';
    ctx.fillStyle = prim ? alpha(PAL.paper, 0.97) : (ad ? alpha(PAL.bronze, 0.95) : alpha(PAL.paper, 0.82));
    ctx.fillText(clipToWidth(b.label, b.w - 24, compact ? 14 : 15, prim ? 'bold' : ''), b.x + b.w / 2, b.y + b.h / 2);
    ctx.restore();
}
function drawResultClose(C) {
    ctx.save();
    ctx.strokeStyle = alpha(PAL.paper, pressedLabel === '关闭' ? 0.9 : 0.55);
    ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    const r = 7;
    ctx.beginPath();
    ctx.moveTo(C.cx - r, C.cy - r); ctx.lineTo(C.cx + r, C.cy + r);
    ctx.moveTo(C.cx + r, C.cy - r); ctx.lineTo(C.cx - r, C.cy + r);
    ctx.stroke();
    ctx.restore();
}
function drawResult() {
    // v5.6.2 BUG-011：结算页独立不透明底（与主界面同一张背景 + 72% 玄黑压暗），不再透出 game HUD/棋盘
    drawMenuBg();
    ctx.fillStyle = alpha(PAL.ink, 0.72); ctx.fillRect(0, 0, screenWidth, screenHeight);
    // 踩雷的骷髅形象补绘在遮罩之上（失败瞬间的信息不能被吞掉）
    if (!gameOverWin) drawCellFx(Date.now(), { mineOnly: true, alpha: 0.8 });
    // v5.8.7：教学关走 C 侧独立版式（铭牌：徽记+标题+两条规则+一颗按钮），其余走 B 侧
    if (isTutorialResult()) { drawTutorialPanel(); return; }
    const L = resultLayout();
    const cx = screenWidth / 2;

    drawPanelFrame(L.PX, L.PY, L.PW, L.PH);
    drawResultSeal(L);
    drawPanelTitle(cx, L.titleB, L.mode === 'evac' ? '撤离成功' : (L.mode === 'clear' ? '清剿完成' : '被骷髅怪抢了'),
                   L.CW, L.mode === 'lose' ? 0.5 : 0.85);

    // ── 副标题（13px 宣纸 62%）
    const sub = CD().name + ' · ' + elapsed + 's · ' + foundCount + '/' + totalSkulls + ' 只';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '13px sans-serif'; ctx.fillStyle = alpha(PAL.paper, 0.62);
    ctx.fillText(clipToWidth(sub, L.CW, 13, ''), cx, L.subB);

    // ── 破纪录（13px 金 + 两侧 26×1 短线）
    if (L.rec) {
        const rt = '★ 单局最佳纪录！';
        ctx.font = '13px sans-serif'; ctx.fillStyle = alpha(PAL.bronze, 0.98);
        const rw = ctx.measureText(rt).width;
        ctx.fillText(rt, cx, L.recB);
        ctx.fillStyle = alpha(PAL.bronze, 0.45);
        ctx.fillRect(cx - rw / 2 - 34, L.recB - 4, 26, 1);
        ctx.fillRect(cx + rw / 2 + 8, L.recB - 4, 26, 1);
    }

    // ── 金额板（玄黑 72%→52% 竖向渐变 + 1px 青铜金 18% 描边，圆角 4）
    {   // 金额板
        const mx = L.PX + L.IN, mw = L.CW, mIn = 14;
        const mg = ctx.createLinearGradient(0, L.monY, 0, L.monY + L.MONH);
        mg.addColorStop(0, alpha(PAL.ink, 0.72)); mg.addColorStop(1, alpha(PAL.ink, 0.52));
        ctx.fillStyle = mg; rr(mx, L.monY, mw, L.MONH, 4); ctx.fill();
        ctx.strokeStyle = alpha(PAL.bronze, 0.18); ctx.lineWidth = 1;
        rr(mx + 0.5, L.monY + 0.5, mw - 1, L.MONH - 1, 4); ctx.stroke();

        const M = resultMoneyLine();
        const mBase1 = L.monY + (L.compact ? 24 : 26), mBase2 = L.monY + (L.compact ? 44 : 48);
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = '13px sans-serif'; ctx.fillStyle = alpha(PAL.paper, 0.60);
        ctx.fillText(M.label, mx + mIn, mBase1);
        // 主金额 22px：超宽先降到 18（关键数字下限 15），不截断数字
        let ms = 22;
        ctx.font = 'bold ' + ms + 'px sans-serif';
        const mainMax = mw - mIn * 2 - 30;
        while (ctx.measureText(M.main).width > mainMax && ms > 18) { ms -= 1; ctx.font = 'bold ' + ms + 'px sans-serif'; }
        ctx.fillStyle = M.mainC || PAL.bronze;   // 被抢态用 #C09D90（6.41:1），其余青铜金
        ctx.fillText(M.main, mx + mIn + 30, mBase1 + 1);
        // 次行：左次金额 13px 62% / 右保底 13px 档位提亮色
        ctx.font = '13px sans-serif';
        if (M.sub) {
            const guarW = M.guar ? (ctx.measureText(M.guar).width + 14) : 0;   // 右侧文本实际占位，不写死 120
            ctx.textAlign = 'left'; ctx.fillStyle = alpha(PAL.paper, 0.62);
            ctx.fillText(clipToWidth(M.sub, mw - mIn * 2 - guarW, 13, ''), mx + mIn, mBase2);
        }
        if (M.guar) {
            const gc = M.guarPct >= 0 ? valueColor(M.guarPct / 100) : PAL.paperHi;
            ctx.textAlign = 'right'; ctx.fillStyle = gc; ctx.font = 'bold 13px sans-serif';
            ctx.fillText(M.guar, mx + mw - mIn, mBase2);
        }
    }

    // ── 失败提示（仅 lose，独立一行，不与清单抢空间）
    if (L.hintOn) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '13px sans-serif'; ctx.fillStyle = alpha(PAL.cinnabar, 0.92);
        ctx.fillText(clipToWidth('还差 ' + (totalSkulls - foundCount) + ' 只骷髅怪就清剿完成', L.CW, 13, ''), cx, L.hintB);
    }

    // ── 战利品清单（1–4 行，无底纹；三列定宽右锚，箭头有固定槽不随价格漂）
    {   // 战利品清单
        // v5.8.8（slices_B@v1 v2 修订）：原价列删除 —— 内容宽 258 里「现价 81.5 + 箭头 22 + 原价 55.5」
        // 之后名称只剩 ~94（放得下 5 字，但放不下 6 字装备名）；而面板宽被 min(320,W−32) 封顶，
        // 任何机型 CW 都是 272，不是 320 的局部问题。清单的职责是「我捡到了什么」，名称优先。
        const C_NOW = 98, C_ARR = 22, mIn = 14;
        const IN_R = L.PX + L.IN + L.CW - mIn;
        const nameMax = (L.CW - mIn) - 24 - C_NOW - C_ARR - 6;
        const show = runItems.slice().sort((a, b) => b.value - a.value).slice(0, L.rows);
        for (let i = 0; i < show.length; i++) {
            const it = show[i], cy = L.listY + i * R_ROW_H + R_ROW_H / 2;
            // 品质点：6×6 菱形（不画色块，避免读成 checkbox）
            ctx.save(); ctx.translate(L.PX + L.IN + 16, cy); ctx.rotate(Math.PI / 4);
            ctx.fillStyle = alpha(QUALITY[it.q].color, 0.92); ctx.fillRect(-3, -3, 6, 6); ctx.restore();
            // v5.8.8：被抢行降权（设计 §43.6-③）。清单列的是「已经丢了的东西」，
            // 和保住的行走一个样，玩家会读成「这些我都拿到了」。降权用明度 + 删除线，不加新图。
            // 用宣纸 45% 而不是朱砂 45%：朱砂在玄黑底上 45% 只有 2.4:1，连「这行有字」都读不出。
            const keptRow = it.keep !== false;
            // v5.8.9（设计师 §45.1 裁定）：45% 只有 2.10:1，不叫降权叫读不出。定稿 名称 80%（8.72）/ 现价 75%（3.50）。
            // 玄黑底上降权的可视空间只有 1.2 倍明度差，剩下的权重必须靠结构手段（删除线 + 左侧朱砂竖条）。
            // 名称（measureText 截断，不按字数）
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.font = '13px sans-serif'; ctx.fillStyle = alpha(PAL.paper, keptRow ? 0.88 : 0.80);
            ctx.fillText(clipToWidth(it.name, nameMax, 13, ''), L.PX + L.IN + 28, cy);
            // 现价（金 500）右锚内容右边界
            ctx.textAlign = 'right'; ctx.font = 'bold 13px sans-serif';
            ctx.fillStyle = keptRow ? PAL.bronze : alpha(PAL.bronze, 0.75);
            const priceTxt = fmtMoney(it.value);
            ctx.fillText(priceTxt, IN_R, cy);
            if (!keptRow) {
                // 删除线：只压现价文字本身，宽度按 measureText 实量（数字宽度随位数变）
                const pw = ctx.measureText(priceTxt).width;
                ctx.fillStyle = alpha(PAL.paper, 0.80);
                ctx.fillRect(IN_R - pw, cy, pw, 1);
                // 行左 2×16 朱砂竖条：纯装饰（朱砂 100% 只有 2.67，不承载阅读），语义由删除线 + 金额板承载
                ctx.fillStyle = alpha(PAL.cinnabar, 1);
                ctx.fillRect(L.PX + L.IN + 2, cy - 8, 2, 16);
            }
            // 升品标记：统一 ↑（原价 < 现价，→ 会被读成「打折」，与战利品语感相反；一个符号管两档）
            ctx.textAlign = 'center'; ctx.font = '13px sans-serif'; ctx.fillStyle = alpha(PAL.bronze, 0.45);
            ctx.fillText('↑', IN_R - C_NOW - C_ARR / 2, cy);
        }
        if (L.over) {
            ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
            ctx.font = '13px sans-serif'; ctx.fillStyle = alpha(PAL.paper, 0.52);
            ctx.fillText('…还有 ' + (L.totalItems - L.rows) + ' 件', IN_R, L.listY + L.rows * R_ROW_H + 12);
        }
        if (L.totalItems === 0) {
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.font = '13px sans-serif'; ctx.fillStyle = alpha(PAL.paper, 0.52);
            ctx.fillText('空手而归，下局再战', cx, L.listY + 13);
        }
    }

    // ── 按钮组（index0 = 主行动，实底匾；退出类永远最后）
    for (const b of L.btns) drawResultButton(b, L.compact);
    // ── 右上角 ×（返回主界面已移出按钮组：省 52，320 极限组合清单才有行数）
    if (L.close) drawResultClose(L.close);
    // ── 左上角分享（与 × 同一明度档，一对对称件不能不同重）
    if (L.share) {
        ctx.save();
        ctx.globalAlpha = pressedLabel === '分享' ? 0.9 : 0.55;
        if (!drawSlice('icon_share', L.share.cx - 10, L.share.cy - 10, 20, 20)) {
            // 切图未就绪：三节点 + 两连线（与切图同形），保证任何环境都画得出「分享」
            const px = L.share.cx, py = L.share.cy;
            ctx.strokeStyle = alpha(PAL.paper, 0.9); ctx.lineWidth = 1.5; ctx.lineCap = 'butt';
            ctx.beginPath();
            ctx.moveTo(px - 6, py + 1); ctx.lineTo(px + 5, py + 5);
            ctx.moveTo(px - 6, py + 1); ctx.lineTo(px + 5, py - 4);
            ctx.stroke();
            ctx.fillStyle = alpha(PAL.paper, 0.9);
            [[-6, 1], [5, 5], [5, -4]].forEach(p => { ctx.beginPath(); ctx.arc(px + p[0], py + p[1], 2, 0, Math.PI * 2); ctx.fill(); });
        }
        ctx.restore();
    }
}
let shareBusy = false;
// v5.6.2 BUG-008：离屏绘制 5:4 战利品成就图，避免微信默认截到 HUD/Toast
function makeShareCard(val, lv, done, cardTitle) {
    if (!IS_WX || !wx.createCanvas) { done(''); return; }
    try {
        const off = wx.createCanvas();
        off.width = 500; off.height = 400;
        const c = off.getContext('2d');
        c.fillStyle = '#1C241E'; c.fillRect(0, 0, 500, 400);   // v5.10.0 底=玄黑
        c.fillStyle = '#262E27'; c.fillRect(16, 16, 468, 368);   // 内框比底亮一档
        c.strokeStyle = '#EDE7D8'; c.lineWidth = 4; c.strokeRect(16, 16, 468, 368);   // 边框与标题=宣纸（板内最高对比 12.89:1，替掉出板亮黄）
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#EDE7D8'; c.font = 'bold 30px sans-serif';
        c.fillText(cardTitle || (outcome && outcome.cashout ? '成功撤离！' : (gameOverWin ? '骷髅怪已清剿！' : '撤离战利品')), 250, 62);
        c.fillStyle = '#D4D0C2'; c.font = '16px sans-serif';   // 次文字 88%
        c.fillText(curMode === 'daily' ? ('每日猎场 · ' + dayKey()) : (curMode === 'level' ? ('第 ' + curLevel + ' 关 · ' + CD().name) : ('自由模式 · ' + CD().name)), 250, 98);
        c.fillStyle = '#EDE7D8'; c.font = 'bold 44px sans-serif';   // 主金额=宣纸 100%
        c.fillText(fmtMoney(val), 250, 158);
        c.fillStyle = '#D4D0C2'; c.font = '15px sans-serif';
        c.fillText('本次带出战利品', 250, 198);
        const top = runItems.slice().sort((a, b) => b.value - a.value).slice(0, 3);
        let y = 244;
        for (const it of top) {
            c.textAlign = 'left'; c.fillStyle = QUALITY[it.q].color; c.font = 'bold 18px sans-serif';
            c.fillText(it.name, 70, y);
            c.textAlign = 'right'; c.fillStyle = '#D4D0C2'; c.font = '18px sans-serif';
            c.fillText(fmtMoney(it.value), 430, y);
            y += 38;
        }
        c.textAlign = 'center'; c.fillStyle = '#D4D0C2'; c.font = '14px sans-serif';
        c.fillText('来新手村比比谁带得多', 250, 366);
        const exportCard = () => {
            if (off.toTempFilePath) {
                off.toTempFilePath({ x: 0, y: 0, width: 500, height: 400, destWidth: 500, destHeight: 400, fileType: 'png',
                    success: (r) => done(r.tempFilePath || ''), fail: () => done('') });
            } else done('');
        };
        exportCard();
    } catch (e) { done(''); }
}
function shareRevive() {
    if (!refillPending || shareReviveUsed || shareBusy || refillUsed > 0) return;   // §14.3 互斥：本局已看广告则不可分享求助
    shareBusy = true;
    const gain = refillShareGain();
    const doReward = () => {
        shareReviveUsed = true;
        stepsLeft += gain;
        refillPending = false;
        toastMsg = { text: '好友助力 +' + gain + ' 行动力，继续猎杀！', until: Date.now() + 1800 };
        track('share_revive', { diff: modeKey(), gap: totalSkulls - foundCount, run: runValue });
        savePlayer();
        shareBusy = false;
    };
    if (IS_WX && wx.shareAppMessage) {
        const lv = modeKey();
        const gap = totalSkulls - foundCount;
        const query = 'src=share&from=revive&lv=' + lv + '&seed=' + (boardSeed || 0) + '&gap=' + gap + '&m=' + curMode;
        const title = '我差' + gap + '只就清剿，帮我一把！同一盘挑战';
        makeShareCard(runValue, lv, (imageUrl) => {
            try { wx.shareAppMessage({ title, query, imageUrl: imageUrl || undefined }); } catch (e) {}
            doReward();
        }, '求助 · 差 ' + gap + ' 只');
    } else {
        showAdToast('[预览] 模拟分享求助');
        doReward();
    }
}
function shareLoot() {
    if (shareBusy) return;
    shareBusy = true;
    const today = new Date().toDateString();
    if (player.shareDate !== today) { player.shareDate = today; player.shareCount = 0; }
    const rewarded = player.shareCount < 3;
    const onDone = () => {
        if (rewarded) {
            player.shareCount++;
            const rw = REWARD_ITEMS[(Math.random() * REWARD_ITEMS.length) | 0];
            player.items[rw] = (player.items[rw] || 0) + 1;
            savePlayer();
            toastMsg = { text: '分享成功：' + ITEM_NAME[rw] + ' ×1', until: Date.now() + 2200 };
        } else toastMsg = { text: '今日分享奖励已领完', until: Date.now() + 1800 };
    };
    if (IS_WX && wx.shareAppMessage) {
        const val = outcome ? (gameOverWin ? outcome.total : Math.round(outcome.kept)) : runValue;
        const lv = curMode === 'daily' ? ('d' + dayKey()) : (curMode === 'level' ? ('l' + curLevel) : curDiff);
        const gap = totalSkulls - foundCount;
        const query = 'src=share&from=result&lv=' + lv + '&v=' + val + '&seed=' + (boardSeed || 0) + '&gap=' + gap + '&m=' + curMode;
        const challenge = (curMode === 'daily' || (curMode === 'level' && curLevel === 2));
        const title = challenge
            ? (outcome && outcome.cashout
                ? ('同一盘挑战：我撤离带出 ' + fmtMoney(val) + '，你能超过吗？')
                : (gap > 0
                    ? ('同一盘挑战：我差 ' + gap + ' 只，带出 ' + fmtMoney(val) + '，你能过吗？')
                    : ('同一盘挑战：我通关了，带出 ' + fmtMoney(val) + '，你能过吗？')))
            : ('我在' + (curMode === 'level' ? '第' + curLevel + '关' : '新手村') + '带出了 ' + fmtMoney(val) + ' 战利品！来比比谁带得多');
        makeShareCard(val, lv, (imageUrl) => {
            try { wx.shareAppMessage({ title, query, imageUrl: imageUrl || undefined }); } catch (e) {}
            onDone();
            track('share', { slot: 'result', lv, v: val, query, img: imageUrl ? 1 : 0, challenge: challenge ? 1 : 0 });
            shareBusy = false;
        }, challenge ? (gap > 0 ? ('同盘挑战 · 差 ' + gap + ' 只') : '同盘挑战 · 已通关') : '');
    } else { showAdToast('[预览] 模拟分享成功'); onDone(); track('share', { slot: 'result', preview: 1 }); shareBusy = false; }
}
// 用户协议正文。按本游戏的实际形态写（纯 IAA、无内购、无自建服务器、本地存档、仅用 openid 进排行榜），
// 不抄通用模板——模板里动辄写「账号注销」「付费退款」，本项目没有这些，写了反而与实现不一致。
const EULA = [
    { h: '一、协议的接受' },
    { b: '本协议是你与「制霸新手村的骷髅怪」开发者之间关于使用本小游戏的约定。开始游戏即表示你已阅读并同意本协议；如不同意，请停止使用。' },
    { h: '二、服务内容' },
    { b: '本游戏是一款免费休闲小游戏，无需注册账号、无任何内购付费项目。游戏内金币、钻石、装备等均为游戏数据，不具有现金价值，不可交易、不可兑换、不可提现。' },
    { h: '三、登录与信息' },
    { b: '游戏通过微信登录获取你的 openid（以及在授权后获取头像昵称），仅用于保存进度与展示排行榜。我们不会收集你的手机号、位置、通讯录等信息。详细说明见《隐私保护指引》。' },
    { h: '四、数据存储' },
    { b: '游戏进度保存在你的设备本地（微信小游戏的本地存储）。卸载小游戏、清理微信缓存、更换设备或更换微信号，均可能导致进度丢失，且无法恢复。请知悉并自行留意。' },
    { h: '五、广告' },
    { b: '游戏内提供激励视频广告，由第三方广告平台提供，观看完全自愿。不看广告不影响正常游玩与结算，仅无法获得对应的额外奖励。广告内容由广告平台负责。' },
    { h: '六、行为规范' },
    { b: '你不得使用外挂、脚本、模拟器等第三方工具修改游戏数据，不得利用漏洞获取不当利益，不得批量注册或干扰服务。违反者我们可限制其排行榜展示或停止提供服务。' },
    { h: '七、未成年人' },
    { b: '未成年人应在监护人指导下使用本游戏，并合理安排游戏时间。家长如发现孩子有不当消费或过度游玩，可通过下方邮箱联系我们。' },
    { h: '八、服务变更与免责' },
    { b: '我们可能对游戏内容、玩法、数值进行调整，或暂停、终止服务。因设备故障、网络异常、微信平台调整、不可抗力等导致的服务中断或数据丢失，我们在法律允许范围内不承担责任。' },
    { h: '九、协议更新与联系' },
    { b: '本协议可能随功能调整而更新，更新后在本页面展示。如对本协议有疑问，可发送邮件至 ' + 'firecser@163.com' + ' 与我们联系。' }
];
// 按宽度折行（中文按字断，英文/数字按词断），返回行数组
function wrapLines(text, maxW, size) {
    // v5.9.2：逐字断行改成「字簇法」——标点并入前字、开括号吞后字，簇不可拆。
    //
    // 旧实现的漏洞（§49.1，设计师发现）：遇到禁则只并入一次就 cur=''，两个禁则连排（「）。」）
    // 时第二个会重开新行 → 行首出现「。」。375 上第四节 `（微信小游戏的本地存储）。` 必然踩中。
    // 旧实现还有第二个毛病：并入后不重判宽度 → 最多超宽 13px，被 clip 裁掉半个字。
    // 换成字簇后，断点无论落在哪，标点都不可能成为行首，单行宽度也不可能超过 maxW。
    //
    // 自检：QA/check_wrap_v592.js —— 3 种度量（等宽/中英混排/厂商 ROM 更宽）× 7 档宽度 × EULA 全文，
    // 断言「行首标点 0 / 行尾开括号 0 / 超宽 0 / 空行 0」。
    ctx.font = size + 'px sans-serif';
    const NO_HEAD = '，。、；：？！）〕〉》」』】%,.;:?!)';   // 不许出现在行首
    const NO_TAIL = '（〔〈《「『【(';                       // 不许出现在行尾
    const chars = [...String(text)], units = [];
    for (const ch of chars) {
        if (NO_HEAD.includes(ch) && units.length) units[units.length - 1] += ch;       // 标点粘前字
        else if (NO_TAIL.includes(ch)) units.push(ch);                                 // 开括号自成一簇
        else if (units.length && NO_TAIL.includes(units[units.length - 1].slice(-1)))
            units[units.length - 1] += ch;                                             // 开括号吞后字
        else units.push(ch);
    }
    const out = []; let s = '';
    for (const u of units) {
        if (ctx.measureText(s + u).width > maxW && s) { out.push(s); s = u; }
        else s += u;
    }
    if (s) out.push(s);
    return out;
}
// 用户协议页：滚动文本（结构同图鉴，标题 + 可滚正文 + 返回）
let eulaScroll = 0;
function eulaBodyTop() { return 16 + Math.max(0, HUD_DY) + 92; }
function eulaBodyBottom() { return screenHeight - Math.max(0, HUD_DY) - 88; }
function eulaButtons() {
    return [{ key: 'back', label: '返回', x: screenWidth / 2 - 90, y: screenHeight - Math.max(0, HUD_DY) - 72, w: 180, h: 44 }];
}
function eulaMaxScroll() {
    const cols = screenWidth - 56;
    let h = 0;
    for (const seg of EULA) {
        if (seg.h) h += 26 + 8;
        else h += wrapLines(seg.b, cols, 13).length * 20;
    }
    return Math.max(0, h - (eulaBodyBottom() - eulaBodyTop()) + 8);
}

// ==================== 设置页（制作人 16:20 拍板：方案 A，仅在主界面有入口）====================
// 只放真实可用的项：隐私政策调官方接口，关于显示版本。用户协议 / 备案号 / 联系邮箱待制作人给文本与号码再加，
// 不留空占位（点了没反应比没有更糟）。
function settingRows() {
    const SAFE = Math.max(0, HUD_DY), TOP = 16 + SAFE;
    const defs = [
        { key: 'privacy', label: '隐私保护指引', sub: '由微信平台提供，点击查看官方协议' },
        { key: 'eula', label: '用户协议', sub: '游戏服务条款与使用约定' },
        { key: 'about', label: '关于', sub: '版本 · 开发者 · 联系方式' }
    ];
    const h = 56;
    return defs.map((d, i) => ({ key: d.key, label: d.label, sub: d.sub,
        x: 40, y: TOP + 108 + i * (h + 10), w: screenWidth - 80, h }));
}
function settingTap(x, y) {
    for (const b of settingRows()) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
            if (b.key === 'privacy') {
                // 官方口径：隐私政策必须用 wx.openPrivacyContract 打开，不要自建 HTML（与 MP 后台声明不一致会驳回）
                if (IS_WX && wx.openPrivacyContract) {
                    wx.openPrivacyContract({ fail: () => { toastMsg = { text: '暂时打不开，请稍后再试', until: Date.now() + 1600 }; } });
                } else {
                    toastMsg = { text: '隐私政策需在微信内查看', until: Date.now() + 1600 };
                }
            } else if (b.key === 'eula') {
                eulaScroll = 0; scene = 'eula';
            } else if (b.key === 'about') {
                toastMsg = { text: GAME_INFO.name + ' · v' + GAME_INFO.version + ' · ' + GAME_INFO.email, until: Date.now() + 2200 };
            }
            return;
        }
    }
    for (const b of settingBackButtons()) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { scene = 'menu'; return; }
    }
}
function settingBackButtons() {
    return [{ key: 'back', label: '返回', x: screenWidth / 2 - 90, y: screenHeight - Math.max(0, HUD_DY) - 72, w: 180, h: 44 }];
}
function drawSetting() {
    const SAFE = Math.max(0, HUD_DY), TOP = 16 + SAFE;
    ctx.fillStyle = PAL.ink; ctx.fillRect(0, 0, screenWidth, screenHeight);
    ctx.strokeStyle = alpha(PAL.bronze, 0.32); ctx.lineWidth = 1;
    rr(16, TOP, screenWidth - 32, screenHeight - TOP - 16, 12); ctx.stroke();
    ctx.strokeStyle = alpha(PAL.bronze, 0.16);
    rr(20, TOP + 4, screenWidth - 40, screenHeight - TOP - 24, 8); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = alpha(PAL.paper, 0.98); ctx.font = 'bold 24px sans-serif';
    ctx.fillText('设置', screenWidth / 2, TOP + 36);
    ctx.fillStyle = alpha(PAL.bronze, 0.42); ctx.fillRect(screenWidth / 2 - 46, TOP + 92, 92, 1);
    ctx.save(); ctx.translate(screenWidth / 2, TOP + 92.5); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = alpha(PAL.cinnabar, 0.85); ctx.fillRect(-2, -2, 4, 4); ctx.restore();

    for (const b of settingRows()) {
        const pressed = pressedLabel === b.label;
        ctx.save();
        if (pressed) ctx.globalAlpha = 0.82;
        if (!drawSlice9('btn_outline', b.x, b.y, b.w, b.h, 12, 12, 12, 12)) {
            ctx.strokeStyle = alpha(PAL.bronze, 0.35); ctx.lineWidth = 1.5;
            rr(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5, 6); ctx.stroke();
        }
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = alpha(PAL.paper, 1); ctx.font = 'bold 16px sans-serif';
        ctx.fillText(b.label, b.x + 18, b.y + b.h / 2 - 8);
        ctx.fillStyle = alpha(PAL.paper, 0.55); ctx.font = '13px sans-serif';
        ctx.fillText(clipToWidth(b.sub, b.w - 60, 13, ''), b.x + 18, b.y + b.h / 2 + 11);
        // 右侧箭头（可点提示）
        ctx.textAlign = 'right'; ctx.fillStyle = alpha(PAL.bronze, 0.6); ctx.font = '13px sans-serif';
        ctx.fillText('›', b.x + b.w - 16, b.y + b.h / 2);
        ctx.restore();
        uiButtons.push({ key: b.key, label: b.label, x: b.x, y: b.y, w: b.w, h: b.h });
    }
    // 关于信息块（不可点，纯展示）：版本 / 开发者 / 邮箱 / 备案号（备案号为空则整行不画）
    const infoTop = TOP + 108 + 3 * (56 + 10) + 6;
    const info = ['版本 v' + GAME_INFO.version, '开发者 ' + GAME_INFO.developer, '联系邮箱 ' + GAME_INFO.email];
    if (GAME_INFO.icp) info.push('备案号 ' + GAME_INFO.icp);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '13px sans-serif';
    info.forEach((t, i) => {
        // v5.9.2：45% = 3.75:1 不过 13px 正文 4.5 门槛（邮箱/备案号是审核员会逐字看的信息），提到 55% = 4.87
        ctx.fillStyle = alpha(PAL.paper, 0.55);
        ctx.fillText(clipToWidth(t, screenWidth - 80, 13, ''), 44, infoTop + i * 22);
    });
    drawButton(settingBackButtons()[0], false);
}
function eulaTap(x, y) {
    for (const b of eulaButtons()) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { scene = 'setting'; return; }
    }
}
function drawEula() {
    const SAFE = Math.max(0, HUD_DY), TOP = 16 + SAFE;
    ctx.fillStyle = PAL.ink; ctx.fillRect(0, 0, screenWidth, screenHeight);
    ctx.strokeStyle = alpha(PAL.bronze, 0.32); ctx.lineWidth = 1;
    rr(16, TOP, screenWidth - 32, screenHeight - TOP - 16, 12); ctx.stroke();
    ctx.strokeStyle = alpha(PAL.bronze, 0.16);
    rr(20, TOP + 4, screenWidth - 40, screenHeight - TOP - 24, 8); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = alpha(PAL.paper, 0.98); ctx.font = 'bold 24px sans-serif';
    ctx.fillText('用户协议', screenWidth / 2, TOP + 36);
    ctx.fillStyle = alpha(PAL.bronze, 0.42); ctx.fillRect(screenWidth / 2 - 46, TOP + 92, 92, 1);
    ctx.save(); ctx.translate(screenWidth / 2, TOP + 92.5); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = alpha(PAL.cinnabar, 0.85); ctx.fillRect(-2, -2, 4, 4); ctx.restore();

    const cols = screenWidth - 56, top = eulaBodyTop(), bot = eulaBodyBottom();
    const scroll = Math.max(0, Math.min(eulaScroll, eulaMaxScroll()));
    ctx.save();
    ctx.beginPath(); ctx.rect(20, top - 4, screenWidth - 40, bot - top + 8); ctx.clip();
    let y = top - scroll;
    for (const seg of EULA) {
        if (seg.h) {
            y += 8;
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillStyle = alpha(PAL.bronze, 0.95); ctx.font = 'bold 15px sans-serif';
            ctx.fillText(seg.h, 28, y + 13);
            y += 26;
        } else {
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillStyle = alpha(PAL.paper, 0.78); ctx.font = '13px sans-serif';
            for (const line of wrapLines(seg.b, cols, 13)) { ctx.fillText(line, 28, y + 10); y += 20; }
        }
    }
    ctx.restore();
    const maxS = eulaMaxScroll();
    if (maxS > 0) {
        const trackH = bot - top, barH = Math.max(24, trackH * trackH / (trackH + maxS));
        const barY = top + (trackH - barH) * (scroll / maxS);
        ctx.fillStyle = alpha(PAL.bronze, 0.22); ctx.fillRect(screenWidth - 12, top, 2, trackH);
        ctx.fillStyle = alpha(PAL.bronze, 0.55); ctx.fillRect(screenWidth - 12, barY, 2, barH);
    }
    drawButton(eulaButtons()[0], false);
}

// 图鉴滚动（D §12-1：320×568 上 20 件只画得下 13 件，剩下 7 件玩家永远看不到也点不到）
let codexScroll = 0, pageDrag = null;
const CODEX_ROW = 28;
function codexListTop() { return 16 + Math.max(0, HUD_DY) + 92; }
function codexListBottom() { return screenHeight - Math.max(0, HUD_DY) - 88; }
function codexMaxScroll() {
    return Math.max(0, ITEMS.length * CODEX_ROW - (codexListBottom() - codexListTop()));
}
function drawCodex() {
    const SAFE = Math.max(0, HUD_DY), TOP = 16 + SAFE;
    // v5.8.9 D 侧：底色回玄黑（旧 #1a1c2c 是色板外紫黑，违反红线 8）
    ctx.fillStyle = PAL.ink; ctx.fillRect(0, 0, screenWidth, screenHeight);
    // 整屏双描边框（外 1px 金 32% / 内衬 1px 金 16%），inset 16 / 内衬再缩 4 —— 与主界面同一套「铜边框」语言
    ctx.strokeStyle = alpha(PAL.bronze, 0.32); ctx.lineWidth = 1;
    rr(16, TOP, screenWidth - 32, screenHeight - TOP - 16, 12); ctx.stroke();
    ctx.strokeStyle = alpha(PAL.bronze, 0.16);
    rr(20, TOP + 4, screenWidth - 40, screenHeight - TOP - 24, 8); ctx.stroke();
    // 标题：24px 宣纸 98%（旧 #ffc107 是第 5 色相）
    // 标题锚：居中和「胶囊左 − 半宽」取小者。min() 只在胶囊压到居中标题时才生效（窄屏收、宽屏不动）。
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = alpha(PAL.paper, 0.98); ctx.font = 'bold 24px sans-serif';
    const titleW = ctx.measureText('战利品图鉴').width;
    const titleX = Math.min(screenWidth / 2, menuSafeRight() - titleW / 2);
    ctx.fillText('战利品图鉴', titleX, TOP + 36);
    const got = ITEMS.filter(x => player.codex[x.id]).length;
    ctx.fillStyle = alpha(PAL.paper, 0.62); ctx.font = '13px sans-serif';
    fitText('已见过 ' + got + '/' + ITEMS.length + ' 种 · 颜色 = 最高品质价', screenWidth / 2, TOP + 60, screenWidth - 56, 13, '');
    // 金线 92 + 朱砂菱形（与 B/C 同一语言）
    ctx.fillStyle = alpha(PAL.bronze, 0.42); ctx.fillRect(screenWidth / 2 - 46, TOP + 92, 92, 1);
    ctx.save(); ctx.translate(screenWidth / 2, TOP + 92.5); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = alpha(PAL.cinnabar, 0.85); ctx.fillRect(-2, -2, 4, 4); ctx.restore();

    const listTop = codexListTop(), listBot = codexListBottom();
    const scroll = Math.max(0, Math.min(codexScroll, codexMaxScroll()));
    ctx.save();
    ctx.beginPath(); ctx.rect(20, listTop - 4, screenWidth - 40, listBot - listTop + 8); ctx.clip();   // 滚动时行不溢出画框
    let y = listTop - scroll + CODEX_ROW / 2;
    for (const item of ITEMS) {
        const n = player.codex[item.id] || 0;
        const seen = n > 0;
        // v5.10.1 清理（UI §54.4 B 类）：旧三元 else 的 '#4a4e56' 是死值——seen=false 走问号分支、不调 drawItemIcon
        const icol = QUALITY[item.qMax].color;
        // B3 第二批卡片底（v5.5.0）：六色空底按 qMax 九宫格绘制，装备图形叠加居中（切图未就绪则跳过，不影响原布局）
        // v5.8.0 U17：未获得也保留卡片底（品质线索留着），但整体压到 45% 透明度，与已获得一眼区分
        // 卡片中心 43（x 28..58），与 D 稿 D25a 同值
        if (seen) drawSlice9('codex_card_q' + item.qMax, 28, y - 15, 30, 30, 4, 4, 4, 4);
        else {
            ctx.globalAlpha = 0.45;
            drawSlice9('codex_card_q' + item.qMax, 28, y - 15, 30, 30, 4, 4, 4, 4);
            ctx.globalAlpha = 1;
        }
        // v5.8.0 U17：未获得只给问号 —— 旧版把 20 件真图真名全亮出来，图鉴的收集欲在开局就被剧透完
        if (seen) drawItemIcon(item.id, 43, y, 11, icol);
        else {
            ctx.textAlign = 'center'; ctx.fillStyle = alpha(PAL.paper, 0.45); ctx.font = 'bold 15px sans-serif';
            ctx.fillText('？', 43, y + 1);
        }
        // 名称左 / 价格右锚（旧版拼成一条长串，最坏样本 293 > 320 可用 260，直接溢出）
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = seen ? QUALITY[item.qMax].color : alpha(PAL.paper, 0.55);
        ctx.font = '13px sans-serif';
        const priceR = screenWidth - 28;                       // D25f 右锚 347（375）/ 292（320）
        const priceTxt = seen
            ? ('白' + fmtMoney(item.base) + (item.qMax === 5 ? ' → 红' + fmtMoney(item.base * QUALITY[item.qMax].mult) : ''))
            : '';
        ctx.font = '13px sans-serif';
        const priceW = priceTxt ? ctx.measureText(priceTxt).width : 0;
        const nameMax = (priceTxt ? priceR - priceW - 8 : priceR) - 66;
        ctx.fillText(clipToWidth(seen ? item.name : '？？？', nameMax, 13, ''), 66, y);
        if (priceTxt) {
            // 未获得不显示价格（D §10-②，制作人裁：图鉴的欲望来自未知）
            ctx.textAlign = 'right'; ctx.fillStyle = alpha(PAL.bronze, 0.92);
            // 窄屏自缩下限 12px（D §8：只影响 320 上唯一 5 字 q5 名那 1 行）
            let ps = 13; ctx.font = ps + 'px sans-serif';
            while (ctx.measureText(priceTxt).width > priceR - 66 - 52 && ps > 12) { ps -= 1; ctx.font = ps + 'px sans-serif'; }
            ctx.fillText(priceTxt, priceR, y);
        }
        y += CODEX_ROW;
    }
    ctx.restore();
    // 滚动条（仅内容超出时给一条 2px 指示，不做拖动条本体）
    const maxS = codexMaxScroll();
    if (maxS > 0) {
        const trackH = listBot - listTop, barH = Math.max(24, trackH * trackH / (ITEMS.length * CODEX_ROW));
        const barY = listTop + (trackH - barH) * (scroll / maxS);
        ctx.fillStyle = alpha(PAL.bronze, 0.22); ctx.fillRect(screenWidth - 12, listTop, 2, trackH);
        ctx.fillStyle = alpha(PAL.bronze, 0.55); ctx.fillRect(screenWidth - 12, barY, 2, barH);
    }
    drawButton(codexButtons()[0], false);
}
function drawToast() {
    const now = Date.now();
    if (toastMsg && toastMsg.until > now) {
        drawSlice9('panel_default', screenWidth / 2 - 130, 100, 260, 40, 8, 8, 8, 8) ||
        (ctx.fillStyle = 'rgba(15,52,96,0.92)', rr(screenWidth / 2 - 130, 100, 260, 40, 10), ctx.fill());
        // v5.10.1 收口（UI §54.4 补漏）：toast 文字纯白 #fff 出板 → 宣纸 100%（对玄黑 12.89:1）
        ctx.fillStyle = PAL.paper; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '14px sans-serif';
        ctx.fillText(toastMsg.text, screenWidth / 2, 120);
    }
    if (adToast && adToast.until > now) {
        drawSlice9('panel_default', screenWidth / 2 - 120, screenHeight - 180, 240, 40, 8, 8, 8, 8) ||
        (ctx.fillStyle = 'rgba(0,0,0,0.8)', rr(screenWidth / 2 - 120, screenHeight - 180, 240, 40, 10), ctx.fill());
        // v5.10.1 收口（UI §54.4 C 类①）：#ffc107 出板亮黄 → 青铜金（5.13:1，广告收益入口用强调色）
        ctx.fillStyle = '#B08D4F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '13px sans-serif';
        ctx.fillText(adToast.text, screenWidth / 2, screenHeight - 160);
    }
}
// 行动力耗尽面板（叠在棋盘上）：补给或结算，按钮布局与点击同一来源
function drawRefillPanel() {
    ctx.fillStyle = 'rgba(28,36,30,0.86)'; ctx.fillRect(0, 0, screenWidth, screenHeight);   // v5.10.0 遮罩=PAL.ink 86%
    // v5.10.3 版式（UI §58.3）：面板高随按钮数 + 有无灰字自适应 → 3颗306 / 2颗244 / 1颗有灰212 / 1颗无灰182
    // 内容一律相对面板顶算 —— 面板始终以 screenHeight/2 为心，状态切换不横跳
    const R = refillPanelRect();
    drawSlice9('panel_popup', R.x, R.y, R.w, R.h, 12, 12, 12, 12);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // v5.10.1 收口（UI §54.4 C 类③）：#ff5252 纯红出板 → #BE897C（朱砂→宣纸 40%，5.35:1；直换朱砂会掉到 2.67）
    ctx.fillStyle = '#BE897C'; ctx.font = 'bold 26px sans-serif';
    ctx.fillText('行动力耗尽', screenWidth / 2, R.y + REFILL_P.titleC);
    // v5.10.1 收口（UI §54.4 补漏）：#cfd8dc → 宣纸 88%（10.30:1，视觉等价、版内）
    ctx.fillStyle = '#D4D0C2'; ctx.font = '14px sans-serif';
    ctx.fillText('已猎杀 ' + foundCount + '/' + totalSkulls + ' 只 · 战利品 ' + fmtMoney(runValue), screenWidth / 2, R.y + REFILL_P.subC);
    if (refillHasGray()) {
        // v5.10.1 收口（UI §54.4 C 类②）：#6b7099 蓝紫 3.33:1 不达标 → #8F8F84 宣纸 55%（4.87:1）
        ctx.fillStyle = '#8F8F84'; ctx.font = '12px sans-serif';
        ctx.fillText('今日补给已用完', screenWidth / 2, R.y + REFILL_P.grayC);
    }
    refillButtons().forEach(b => drawButton(b, !!b.primary));
}
function render() {
    if (!ctx) return;
    uiButtons = [];   // 每帧重置按钮登记（按压态与点击判定同一来源）
    if (scene === 'login') drawLogin();
    else if (scene === 'menu') drawMenu();
    else if (scene === 'game') { drawGame(); if (refillPending) drawRefillPanel(); }
    else if (scene === 'result') drawResult();
    else if (scene === 'codex') drawCodex();
    else if (scene === 'setting') drawSetting();
    else if (scene === 'eula') drawEula();
    else if (scene === 'rank') drawRank();
    drawToast();
}

// ==================== 主循环 ====================
let lastFrame = Date.now();
function loop() {
    checkAdWatchdog();
    render();
    lastFrame = Date.now();
}

// ==================== 事件绑定 ====================
let touchStart = null;
if (IS_WX) {
    wx.onTouchStart((e) => {
        const t = e.touches[0]; touchStart = { x: t.clientX, y: t.clientY, t: Date.now() };
        if (scene === 'codex' || scene === 'eula') pageDrag = { y: t.clientY, s: scene === 'codex' ? codexScroll : eulaScroll, moved: false };
        const hb = hitUiButton(t.clientX, t.clientY);        // v5.3.0 按压态：命中即记录，切图 press 态生效
        pressedLabel = hb ? hb.label : null;
    });
    if (wx.onTouchMove) wx.onTouchMove((e) => {
        if ((scene !== 'codex' && scene !== 'eula') || !pageDrag || !e.touches || !e.touches[0]) return;
        const dy = e.touches[0].clientY - pageDrag.y;
        if (Math.abs(dy) > 6) pageDrag.moved = true;
        if (!pageDrag.moved) return;
        if (scene === 'codex') codexScroll = Math.max(0, Math.min(pageDrag.s - dy, codexMaxScroll()));
        else eulaScroll = Math.max(0, Math.min(pageDrag.s - dy, eulaMaxScroll()));
    });
    wx.onTouchEnd((e) => {
        if (!touchStart) return;
        const t = e.changedTouches[0];
        const longPress = (Date.now() - touchStart.t) > 420;
        pressedLabel = null;
        if (pageDrag && pageDrag.moved) { pageDrag = null; touchStart = null; return; }   // 拖动不触发点击
        handleTap(t.clientX, t.clientY, longPress);
        touchStart = null;
    });
    if (wx.onTouchCancel) wx.onTouchCancel(() => { touchStart = null; pressedLabel = null; });
} else {
    canvas.addEventListener('mousedown', (e) => {
        const r = canvas.getBoundingClientRect();
        touchStart = { x: e.clientX - r.left, y: e.clientY - r.top, t: Date.now() };
        if (scene === 'codex' || scene === 'eula') pageDrag = { y: e.clientY - r.top, s: scene === 'codex' ? codexScroll : eulaScroll, moved: false };
        pressedLabel = (hitUiButton(e.clientX - r.left, e.clientY - r.top) || {}).label || null;
    });
    canvas.addEventListener('mousemove', (e) => {
        if ((scene !== 'codex' && scene !== 'eula') || !pageDrag) return;
        const r = canvas.getBoundingClientRect();
        const dy = (e.clientY - r.top) - pageDrag.y;
        if (Math.abs(dy) > 6) pageDrag.moved = true;
        if (!pageDrag.moved) return;
        if (scene === 'codex') codexScroll = Math.max(0, Math.min(pageDrag.s - dy, codexMaxScroll()));
        else eulaScroll = Math.max(0, Math.min(pageDrag.s - dy, eulaMaxScroll()));
    });
    canvas.addEventListener('mouseup', (e) => {
        if (!touchStart) return;
        const r = canvas.getBoundingClientRect();
        const longPress = (Date.now() - touchStart.t) > 420 || e.button === 2;
        pressedLabel = null;
        if (pageDrag && pageDrag.moved) { pageDrag = null; touchStart = null; return; }
        handleTap(e.clientX - r.left, e.clientY - r.top, longPress);
        touchStart = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (scene === 'game') scene = 'menu';
        else if (scene === 'rank' || scene === 'codex' || scene === 'setting') scene = 'menu';
        else if (scene === 'eula') scene = 'setting';
    });
}
// ==================== 首次进入 ====================
loadUiSlices();   // v5.3.0 B1 冻结切图预载（未就绪期间走程序化兜底，无白屏风险）
loadMenuBg();     // v5.7.7 主界面/登录页共用背景图（可选资源，未交付走纯色兜底）
track('app_launch', { v: GAME_INFO.version, src: launchSource });
if (launchSource === 'share') {
    track('share_open', { phase: 'launch', lv: launchQuery.lv || '', v: Number(launchQuery.v) || 0 });
    track('share_entry', { src: 'share', lv: launchQuery.lv || '', first_open: firstOpenFlag }); // v5.2.1
}
// v5.7.7 启动落点（发行简报 §32.4 拍板 2/3）：分享进入跳过登录页→主界面（保 share_entry 归因与同盘挑战链路）；
// 设备首次→登录页（点「开始游戏」进教学关）；非首次→直接进 player.level 关。主循环启动必须放在落点之后，避免首帧闪现 menu。
if (launchSource === 'share') scene = 'menu';
else if (firstOpenFlag) scene = 'login';
else startLevel(player.level);
if (typeof setInterval === 'function') setInterval(loop, 33);
else if (IS_WX) (function wxLoop(){ loop(); setTimeout(wxLoop, 33); })();
