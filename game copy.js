// 制霸新手村的骷髅怪 - 扫雷掉宝版 v4.1.0
// v4.1.0：羊了个羊式关卡结构（教学关必过 + 第2关21%雷密度陡坡 + 第3关起阶梯 + 近失结算）
// 主题融合：名字保留「制霸新手村的骷髅怪」，玩法为扫雷+随机掉宝
// 骷髅怪题材包装：雷=骷髅怪、挖格=驱散、掉宝=装备碎片、棋盘=新手村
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

// ==================== 游戏信息 ====================
const GAME_INFO = {
    name: '制霸新手村的骷髅怪',
    version: '4.1.0',
    developer: '郭晓宇',
    email: 'firecser@163.com',
    description: '在新手村驱散骷髅怪，翻开地块收集装备碎片，挑战更高难度的村庄地图。'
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
const DIFFICULTY = [
    { key: 'easy',   name: '村口空地', cols: 9,  rows: 9,  mines: 10, cell: 0,  desc: '9×9 · 10只骷髅' },
    { key: 'mid',    name: '村中广场', cols: 12, rows: 12, mines: 24, cell: 0,  desc: '12×12 · 24只骷髅' },
    { key: 'hard',   name: '村后墓地', cols: 16, rows: 16, mines: 50, cell: 0,  desc: '16×16 · 50只骷髅' }
];

const P_BASE = 0.12;          // 每格基础掉率
const P_CAP = 0.45;           // 掉率封顶
const RARITY_WEIGHT = [70, 22, 7, 1]; // 普通/稀有/史诗/传说
const RARITY_NAME = ['普通', '稀有', '史诗', '传说'];
const RARITY_COLOR = ['#b8c0cc', '#4fc3f7', '#c58af9', '#ffc107'];

// 20 种掉落物：type=coin/gem/item/skin, amount, 稀有度档(0-3)
const LOOT_TABLE = [
    // 普通档 8
    { id:'coin_s', name:'铜币袋', rarity:0, type:'coin', amount:30 },
    { id:'coin_m', name:'银币袋', rarity:0, type:'coin', amount:60 },
    { id:'hintfrag', name:'提示碎片', rarity:0, type:'item', amount:1 },
    { id:'flag', name:'旗子×3', rarity:0, type:'item', amount:3 },
    { id:'insfrag', name:'保险针碎片', rarity:0, type:'item', amount:1 },
    { id:'bean', name:'经验豆×5', rarity:0, type:'item', amount:5 },
    { id:'skinblue', name:'蓝色皮肤碎片', rarity:0, type:'skin', amount:1 },
    { id:'gem5', name:'钻石×5', rarity:0, type:'gem', amount:5 },
    // 稀有档 7
    { id:'coin_l', name:'金币袋', rarity:1, type:'coin', amount:150 },
    { id:'gem20', name:'钻石×20', rarity:1, type:'gem', amount:20 },
    { id:'hint', name:'洞察符', rarity:1, type:'item', amount:1 },
    { id:'insure', name:'保险针', rarity:1, type:'item', amount:1 },
    { id:'xray', name:'透视镜', rarity:1, type:'item', amount:1 },
    { id:'skinpurple', name:'紫色皮肤碎片×2', rarity:1, type:'skin', amount:2 },
    { id:'doublecard', name:'双倍金币卡', rarity:1, type:'item', amount:1 },
    // 史诗档 4
    { id:'gem100', name:'钻石×100', rarity:2, type:'gem', amount:100 },
    { id:'skinsnow', name:'完整皮肤·雪原', rarity:2, type:'skin', amount:1 },
    { id:'sweeper', name:'扫雷器', rarity:2, type:'item', amount:1 },
    { id:'dropbuff', name:'掉率永久+1%', rarity:2, type:'buff', amount:1 },
    // 传说档 1
    { id:'skinstar', name:'完整皮肤·星海', rarity:3, type:'skin', amount:1 },
    { id:'gem500', name:'钻石×500', rarity:3, type:'gem', amount:500 }
];

// ==================== 关卡模式（羊了个羊式：教学关 + 陡坡 + 阶梯）====================
// 第1关 教学关 5×5/3雷 必过（踩雷不死）；第2关 21% 雷密度陡坡；第3关起阶梯上升
const LADDER = [
    null,                                                        // 占位 index0
    { name: '新手教学', cols: 5,  rows: 5,  mines: 3  },         // 第1关：教学，踩雷不死
    { name: '广场风暴', cols: 12, rows: 12, mines: 30 },         // 第2关：险中求胜(21%)
    { name: '村口空地', cols: 9,  rows: 9,  mines: 12 },         // 第3关起：阶梯
    { name: '村中广场', cols: 12, rows: 12, mines: 26 },
    { name: '村后墓地', cols: 16, rows: 16, mines: 48 }
];
function levelCfg(n) {
    let name, cols, rows, mines;
    if (n <= LADDER.length - 1) { const L = LADDER[n]; name = L.name; cols = L.cols; rows = L.rows; mines = L.mines; }
    else { name = '无尽墓地'; cols = 16; rows = 16; mines = Math.min(58, 48 + (n - 5) * 2); }
    const desc = n === 1 ? cols + '×' + rows + ' · ' + mines + '只骷髅 · 不会失败'
                         : cols + '×' + rows + ' · ' + mines + '只骷髅';
    return { key: 'l' + n, name, cols, rows, mines, desc };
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
        coins: 0, gems: 0, dropBuff: 0,      // dropBuff: 永久掉率加成（百分点，上限10）
        items: { hint: 0, insure: 0, xray: 0, sweeper: 0, doublecard: 0, hintfrag: 0, insfrag: 0 },
        skins: { default: true, snow: false, star: false },
        activeSkin: 'default',
        codex: {},                            // 图鉴：id -> 收集数量
        best: { easy: 0, mid: 0, hard: 0 },   // 各难度最佳用时（秒）
        dailyLast: 0,
        level: 1,                             // 关卡模式：当前进行到的关卡（解锁进度）
        maxLevel: 1                           // 历史最高到达关卡
    };
}
let player = safeGet('player', null) || freshPlayer();
if (!player.level) player.level = 1;          // v4.0.0 老档迁移
if (!player.maxLevel) player.maxLevel = 1;
function savePlayer() { safeSet('player', player); }

// ==================== 状态机 ====================
let scene = 'menu'; // menu / game / result
let board = [];     // 二维数组 { mine, open, flag, adj, count }
let curDiff = 0;
let LVL = null;             // 关卡模式当前配置；null = 自由难度模式
let curLevel = 1;           // 关卡模式：本局关卡号
let curMode = 'level';      // 'level' | 'free'
function CD() { return LVL || DIFFICULTY[curDiff]; }   // 当前局配置统一入口
let gameStartAt = 0, elapsed = 0;
let openedCount = 0, totalSafe = 0;
let flagsPlaced = 0;
let gameOverWin = false;
let reviveUsed = 0;
let doubleGoldUsed = false;
let lootPopups = [];   // 掉宝飘字动画
let toastMsg = null;
let firstClick = true;
let hoverCell = null;

// ==================== IAA 广告模块（原文复用，已验证稳定）====================
const AD_UNIT_ID = 'adunit-d8eb7685a648ebc1';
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

function showAdToast(text) { adToast = { text, until: Date.now() + 1800 }; }

function ensureRewardedAd() {
    if (rewardedAd) return rewardedAd;
    if (!IS_WX || !wx.createRewardedVideoAd) return null;
    try {
        rewardedAd = wx.createRewardedVideoAd({ adUnitId: AD_UNIT_ID });
        rewardedAd.onError((err) => {
            console.error('激励视频广告加载/播放错误', err);
            adOpen = false;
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
    adCtx = null; showAdToast('广告加载失败，请重试'); resumeAfterAd();
    return true;
}
function showRewardedAd(onReward, slot) {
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
    track('ad_show', { slot: slot || 'unknown', diff: curDiff });
    if (ad && ad.show) {
        ad.show().catch(() => {
            if (ad.load) ad.load().then(() => ad.show().catch(() => finishAd({ isEnded: false }))).catch(() => finishAd({ isEnded: false }));
            else finishAd({ isEnded: false });
        });
    } else finishAd({ isEnded: false });
}

// ==================== 棋盘逻辑 ====================
function buildBoard(d) {
    const grid = [];
    for (let r = 0; r < d.rows; r++) {
        const row = [];
        for (let c = 0; c < d.cols; c++) row.push({ mine: false, open: false, flag: false, adj: 0 });
        grid.push(row);
    }
    return grid;
}
function placeMines(safeR, safeC) {
    const d = CD();
    let placed = 0;
    while (placed < d.mines) {
        const r = (Math.random() * d.rows) | 0, c = (Math.random() * d.cols) | 0;
        if (board[r][c].mine) continue;
        if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue; // 首击保护：3×3 无雷
        board[r][c].mine = true; placed++;
    }
    for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) {
        if (board[r][c].mine) continue;
        let n = 0;
        forEachNeighbor(r, c, (rr, cc) => { if (board[rr][cc].mine) n++; });
        board[r][c].adj = n;
    }
}
function forEachNeighbor(r, c, fn) {
    const d = CD();
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < d.rows && cc >= 0 && cc < d.cols) fn(rr, cc);
    }
}
// 拆除指定格的骷髅怪（教学保护/保险针/复活共用），并正确修正邻接数（v4.0.0 原实现为脏值，此处修复）
function defuseMine(r, c) {
    board[r][c].mine = false; board[r][c].adj = 0;
    forEachNeighbor(r, c, (nr, nc) => { if (!board[nr][nc].mine) board[nr][nc].adj--; });
    board[r][c].open = true; openedCount++;
}
function computeCellSize() {
    const d = CD();
    const topH = 220, botH = 120;
    const availW = screenWidth - 24, availH = screenHeight - topH - botH;
    const size = Math.floor(Math.min(availW / d.cols, availH / d.rows));
    d.cell = size;
}
function startGame(diff) {      // 自由模式入口
    curMode = 'free'; LVL = null;
    startCore(DIFFICULTY[diff]);
}
function startLevel(n) {        // 关卡模式入口
    curMode = 'level'; curLevel = n;
    LVL = levelCfg(n);
    startCore(LVL);
}
function startCore(d) {
    scene = 'game';
    board = buildBoard(d);
    firstClick = true; openedCount = 0; flagsPlaced = 0;
    gameOverWin = false; reviveUsed = 0; doubleGoldUsed = false;
    lootPopups = []; toastMsg = null;
    gameStartAt = Date.now();
    totalSafe = d.cols * d.rows - d.mines;
    computeCellSize();
}
function computeCellSize() {
    const d = CD();
    const topH = 220, botH = 120;
    const availW = screenWidth - 24, availH = screenHeight - topH - botH;
    const size = Math.floor(Math.min(availW / d.cols, availH / d.rows));
    d.cell = size;
}
function openCell(r, c) {
    if (scene !== 'game' || gameOverWin) return;
    const cell = board[r][c];
    if (cell.open || cell.flag) return;
    if (firstClick) { placeMines(r, c); firstClick = false; }
    if (cell.mine) { hitMine(r, c); return; }
    floodOpen(r, c);
    AudioFX.dig();
    checkWin();
}
function floodOpen(r, c) {
    const stack = [[r, c]];
    while (stack.length) {
        const [rr, cc] = stack.pop();
        const cell = board[rr][cc];
        if (cell.open || cell.flag || cell.mine) continue;
        cell.open = true; openedCount++;
        if (cell.adj === 0) forEachNeighbor(rr, cc, (nr, nc) => { if (!board[nr][nc].open && !board[nr][nc].mine) stack.push([nr, nc]); });
        rollLoot(rr, cc);
    }
}
function hitMine(r, c) {
    // 教学关不死：免费拆除，保证"第1关必过"
    if (curMode === 'level' && curLevel === 1) {
        defuseMine(r, c);
        toastMsg = { text: '教学保护：它只是吓唬你，继续！', until: Date.now() + 1600 };
        savePlayer(); checkWin(); return;
    }
    // 保险针自动抵挡
    if (player.items.insure > 0) {
        player.items.insure--;
        defuseMine(r, c);
        toastMsg = { text: '保险针挡下骷髅怪！', until: Date.now() + 1600 };
        AudioFX.beep(180, 0.2, 'square', 0.08);
        savePlayer(); checkWin(); return;
    }
    // 广告复活
    if (reviveUsed < 2) {
        showRewardedAd(() => {
            reviveUsed++;
            defuseMine(r, c);
            toastMsg = { text: '复活成功，继续驱散！', until: Date.now() + 1600 };
            checkWin();
        }, 'revive');
        return;
    }
    endGame(false);
}
function toggleFlag(r, c) {
    if (scene !== 'game' || gameOverWin) return;
    const cell = board[r][c];
    if (cell.open) return;
    cell.flag = !cell.flag;
    flagsPlaced += cell.flag ? 1 : -1;
    AudioFX.beep(cell.flag ? 440 : 300, 0.05, 'square', 0.03);
}
function checkWin() {
    if (openedCount >= totalSafe) endGame(true);
}
function endGame(win) {
    scene = 'result'; gameOverWin = win;
    elapsed = Math.floor((Date.now() - gameStartAt) / 1000);
    if (win) {
        AudioFX.win();
        const bk = CD().key;
        if (bk === 'easy' || bk === 'mid' || bk === 'hard') {
            if (!player.best[bk] || elapsed < player.best[bk]) player.best[bk] = elapsed;
        }
        // 关卡模式通关：解锁下一关
        if (curMode === 'level' && curLevel === player.level && player.level < 999) {
            player.level++;
            if (player.level > player.maxLevel) player.maxLevel = player.level;
            toastMsg = { text: '解锁第 ' + player.level + ' 关！', until: Date.now() + 2400 };
        }
        savePlayer();
    } else AudioFX.boom();
    track('game_end', { diff: curMode === 'level' ? 'l' + curLevel : curDiff, win: win ? 1 : 0, sec: elapsed });
    if (!win) track('near_miss', { diff: curMode === 'level' ? 'l' + curLevel : curDiff, remain: totalSafe - openedCount });
}

// ==================== 掉宝系统 ====================
function rollLoot(r, c) {
    const p = Math.min(P_CAP, P_BASE * (1 + player.dropBuff * 0.01) * (doubleGoldUsed ? 2 : 1));
    if (Math.random() >= p) return;
    // 抽稀有度档
    let roll = Math.random() * 100, acc = 0, rarity = 0;
    for (let i = 0; i < RARITY_WEIGHT.length; i++) { acc += RARITY_WEIGHT[i]; if (roll < acc) { rarity = i; break; } }
    const pool = LOOT_TABLE.filter(x => x.rarity === rarity);
    const item = pool[(Math.random() * pool.length) | 0];
    grantLoot(item, r, c);
}
function grantLoot(item, r, c) {
    const d = CD();
    const ox = 12 + c * d.cell + d.cell / 2;
    const oy = 220 + r * d.cell + d.cell / 2;
    lootPopups.push({ x: ox, y: oy, text: '+' + item.name, color: RARITY_COLOR[item.rarity], until: Date.now() + 1400 });
    AudioFX.loot(item.rarity);
    player.codex[item.id] = (player.codex[item.id] || 0) + 1;
    switch (item.type) {
        case 'coin': player.coins += item.amount; break;
        case 'gem': player.gems += item.amount; break;
        case 'buff':
            if (player.dropBuff < 10) player.dropBuff += item.amount;
            else player.gems += 50;
            break;
        case 'skin':
            if (item.id === 'skinsnow') player.skins.snow = true;
            else if (item.id === 'skinstar') player.skins.star = true;
            else if (item.id === 'skinblue') player.coins += 10;
            else if (item.id === 'skinpurple') player.coins += 30;
            break;
        case 'item':
            const map = { hintfrag:'hintfrag', insfrag:'insfrag', hint:'hint', insure:'insure', xray:'xray', sweeper:'sweeper', doublecard:'doublecard', flag:null, bean:null };
            const key = map[item.id];
            if (key) player.items[key] = (player.items[key] || 0) + item.amount;
            else if (item.id === 'bean') player.coins += 5;
            break;
    }
    savePlayer();
}

// ==================== 输入 ====================
function cellAt(x, y) {
    const d = CD();
    const bx = 12, by = 220;
    if (x < bx || y < by) return null;
    const c = Math.floor((x - bx) / d.cell), r = Math.floor((y - by) / d.cell);
    if (r < 0 || r >= d.rows || c < 0 || c >= d.cols) return null;
    return { r, c };
}
function handleTap(x, y, longPress) {
    if (scene === 'menu') { menuTap(x, y); return; }
    if (scene === 'result') { resultTap(x, y); return; }
    if (scene === 'game') {
        const cell = cellAt(x, y);
        if (!cell) { hudTap(x, y); return; }
        if (longPress) toggleFlag(cell.r, cell.c);
        else openCell(cell.r, cell.c);
    }
}
function hudTap(x, y) {
    // 顶部返回按钮
    if (x > screenWidth - 90 && y < 60) { scene = 'menu'; return; }
    // 道具按钮区（底部一排）
    const bw = 64, gap = 8, total = 4 * bw + 3 * gap;
    const sx = (screenWidth - total) / 2, sy = screenHeight - 104;
    for (let i = 0; i < 4; i++) {
        if (x >= sx + i * (bw + gap) && x <= sx + i * (bw + gap) + bw && y >= sy && y <= sy + 48) {
            useItem(i); return;
        }
    }
}
function useItem(idx) {
    const keys = ['hint', 'xray', 'sweeper', 'doublecard'];
    const key = keys[idx];
    if (!player.items[key]) { toastMsg = { text: '没有该道具', until: Date.now() + 1200 }; return; }
    if (key === 'doublecard') {
        if (doubleGoldUsed) { toastMsg = { text: '本局已用', until: Date.now() + 1200 }; return; }
        doubleGoldUsed = true; player.items[key]--;
        toastMsg = { text: '本局掉率翻倍！', until: Date.now() + 1600 };
    } else if (key === 'hint') {
        for (let r = 0; r < CD().rows; r++) for (let c = 0; c < CD().cols; c++) {
            if (!board[r][c].open && !board[r][c].mine) { toggleFlag(r, c); player.items[key]--; toastMsg = { text: '标记一个安全格', until: Date.now() + 1400 }; return; }
        }
    } else if (key === 'xray') {
        toastMsg = { text: '透视镜：雷区闪现', until: Date.now() + 2000 };
        xrayUntil = Date.now() + 2000; player.items[key]--;
    } else if (key === 'sweeper') {
        let done = false;
        for (let r = 0; r < CD().rows && !done; r++) for (let c = 0; c < CD().cols && !done; c++) {
            if (!board[r][c].open && !board[r][c].mine) { floodOpen(r, c); done = true; }
        }
        player.items[key]--; checkWin();
    }
    savePlayer();
}
let xrayUntil = 0;

// ==================== 菜单/结算按钮布局 ====================
function menuButtons() {
    const bw = 220, bh = 56, cx = screenWidth / 2;
    const sy = 290;
    const btns = [];
    // 关卡主按钮（第1关教学 → 第2关陡坡 → 阶梯）
    const lv = levelCfg(player.level);
    btns.push({
        x: cx - bw / 2, y: sy, w: bw, h: bh, kind: 'level',
        label: '第 ' + player.level + ' 关 · ' + lv.name, sub: lv.desc
    });
    // 自由挑战三档（v4.0.0 经典模式保留）
    DIFFICULTY.forEach((d, i) => btns.push({
        x: cx - bw / 2, y: sy + (bh + 14) * (i + 1), w: bw, h: bh, kind: 'free', diff: i,
        label: '自由 · ' + d.name, sub: d.desc
    }));
    return btns;
}
function menuTap(x, y) {
    for (const b of menuButtons()) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
            if (b.kind === 'level') startLevel(player.level);
            else startGame(b.diff);
            return;
        }
    }
    // 底部：图鉴 / 每日宝箱
    const by = screenHeight - 150;
    if (y >= by && y <= by + 44) {
        if (x >= 20 && x <= 20 + 130) { scene = 'codex'; return; }
        if (x >= screenWidth - 150 && x <= screenWidth - 20) { dailyChest(); return; }
    }
}
function dailyChest() {
    const today = new Date().toDateString();
    if (player.dailyLast === today) { toastMsg = { text: '今日宝箱已领', until: Date.now() + 1400 }; return; }
    showRewardedAd(() => {
        player.coins += 200; player.gems += 30; player.dailyLast = today; savePlayer();
        toastMsg = { text: '宝箱：+200金币 +30钻石', until: Date.now() + 2200 };
    }, 'daily_chest');
}
function resultTap(x, y) {
    const bw = 200, bh = 52, cx = screenWidth / 2;
    const sy = screenHeight / 2 + 60;
    if (x >= cx - bw / 2 && x <= cx + bw / 2 && y >= sy && y <= sy + bh) {
        if (curMode === 'level') startLevel(curLevel); else startGame(curDiff);
        return;
    }
    if (x >= cx - bw / 2 && x <= cx + bw / 2 && y >= sy + bh + 14 && y <= sy + 2 * bh + 14) { scene = 'menu'; return; }
    // 双倍金币（仅胜利）
    if (gameOverWin && !doubleGoldUsed) {
        const dy = sy + 2 * bh + 28;
        if (x >= cx - bw / 2 && x <= cx + bw / 2 && y >= dy && y <= dy + bh) {
            showRewardedAd(() => {
                const bk = CD().key;
                const bonus = Math.floor((player.best[bk] || 60) * 7);
                player.coins += bonus; doubleGoldUsed = true; savePlayer();
                toastMsg = { text: '双倍金币 +' + bonus, until: Date.now() + 2000 };
            }, 'double_gold');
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
function drawButton(b, primary) {
    ctx.save();
    ctx.fillStyle = primary ? '#0f3460' : '#2d2f44';
    rr(b.x, b.y + 4, b.w, b.h, 8); ctx.fill();
    ctx.fillStyle = primary ? '#ffc107' : '#4a4e69';
    rr(b.x, b.y, b.w, b.h, 8); ctx.fill();
    ctx.strokeStyle = '#0f3460'; ctx.lineWidth = 2; rr(b.x, b.y, b.w, b.h, 8); ctx.stroke();
    ctx.fillStyle = primary ? '#1a1c2c' : '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + (b.sub ? b.h / 2 - 8 : b.h / 2));
    if (b.sub) { ctx.font = '12px sans-serif'; ctx.fillStyle = primary ? '#333' : '#b8c0cc'; ctx.fillText(b.sub, b.x + b.w / 2, b.y + b.h / 2 + 12); }
    ctx.restore();
}
function drawSkull(x, y, size) {
    ctx.save();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath(); ctx.arc(x, y - size * 0.08, size * 0.42, Math.PI, 0); ctx.lineTo(x + size * 0.32, y + size * 0.18); ctx.lineTo(x - size * 0.32, y + size * 0.18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e8e8'; rr(x - size * 0.3, y + size * 0.12, size * 0.6, size * 0.26, 4); ctx.fill();
    ctx.fillStyle = '#1a1c2c';
    ctx.beginPath(); ctx.arc(x - size * 0.16, y, size * 0.1, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x + size * 0.16, y, size * 0.1, 0, 7); ctx.fill();
    ctx.fillRect(x - size * 0.04, y + size * 0.13, size * 0.08, size * 0.1);
    ctx.fillStyle = '#666';
    for (let i = -2; i <= 2; i++) ctx.fillRect(x + i * size * 0.11 - 1, y + size * 0.2, 2, size * 0.16);
    ctx.restore();
}
function drawMenu() {
    ctx.fillStyle = '#1a1c2c'; ctx.fillRect(0, 0, screenWidth, screenHeight);
    ctx.fillStyle = '#ffc107'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('制霸新手村的骷髅怪', screenWidth / 2, 110);
    ctx.font = '14px sans-serif'; ctx.fillStyle = '#b8c0cc';
    ctx.fillText('驱散骷髅怪 · 挖出装备碎片', screenWidth / 2, 150);
    drawSkull(screenWidth / 2, 215, 54);
    menuButtons().forEach((b, i) => drawButton(b, i === 0));
    // 金币/钻石
    ctx.textAlign = 'left'; ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#ffc107'; ctx.fillText('金币 ' + player.coins, 20, 34);
    ctx.fillStyle = '#4fc3f7'; ctx.fillText('钻石 ' + player.gems, 20, 58);
    ctx.textAlign = 'right'; ctx.fillStyle = '#b8c0cc'; ctx.font = '12px sans-serif';
    ctx.fillText('掉率+' + player.dropBuff + '%', screenWidth - 20, 34);
    // 底部按钮
    const by = screenHeight - 150;
    drawButton({ x: 20, y: by, w: 130, h: 44, label: '图鉴' }, false);
    drawButton({ x: screenWidth - 150, y: by, w: 130, h: 44, label: '每日宝箱' }, true);
    ctx.textAlign = 'center'; ctx.fillStyle = '#6b7099'; ctx.font = '11px sans-serif';
    ctx.fillText('长按格子插旗 · 关卡+自由模式 · v' + GAME_INFO.version, screenWidth / 2, screenHeight - 20);
}
function drawGame() {
    ctx.fillStyle = '#1a1c2c'; ctx.fillRect(0, 0, screenWidth, screenHeight);
    const d = CD();
    // HUD
    ctx.fillStyle = '#ffc107'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = 'bold 16px sans-serif';
    ctx.fillText('金币 ' + player.coins, 12, 30);
    ctx.fillStyle = '#4fc3f7'; ctx.fillText('钻 ' + player.gems, 130, 30);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff';
    ctx.fillText('骷髅 ' + flagsPlaced + '/' + d.mines, screenWidth - 12, 30);
    ctx.textAlign = 'center'; ctx.fillStyle = '#b8c0cc'; ctx.font = '13px sans-serif';
    ctx.fillText(d.name + ' · ' + Math.floor(elapsedNow()) + 's', screenWidth / 2, 56);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ff7043'; ctx.font = '14px sans-serif';
    ctx.fillText('返回', screenWidth - 16, 84);
    // 棋盘
    const bx = 12, by = 220;
    for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) {
        const cell = board[r][c], x = bx + c * d.cell, y = by + r * d.cell;
        const s = d.cell;
        ctx.save();
        if (cell.open) {
            ctx.fillStyle = '#16213e'; ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
            if (cell.mine) drawSkull(x + s / 2, y + s / 2, s * 0.9);
            else if (cell.adj > 0) {
                ctx.fillStyle = ['#4fc3f7','#81c784','#ff8a65','#ba68c8','#ffd54f','#4dd0e1','#e57373','#b0bec5'][cell.adj - 1];
                ctx.font = 'bold ' + Math.floor(s * 0.5) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(String(cell.adj), x + s / 2, y + s / 2);
            }
        } else {
            ctx.fillStyle = '#4a4e69'; ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
            ctx.fillStyle = '#6b7099'; ctx.fillRect(x + 2, y + 2, s - 4, 3);
            if (cell.flag) { ctx.fillStyle = '#ff7043'; ctx.font = 'bold ' + Math.floor(s * 0.5) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('旗', x + s / 2, y + s / 2); }
            else if (xrayUntil > Date.now() && cell.mine) { drawSkull(x + s / 2, y + s / 2, s * 0.7); }
        }
        ctx.strokeStyle = '#0f3460'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
        ctx.restore();
    }
    // 道具栏
    const keys = ['hint','xray','sweeper','doublecard'], labels = ['洞察','透视','扫雷','翻倍'];
    const bw = 64, gap = 8, total = 4 * bw + 3 * gap, sx = (screenWidth - total) / 2, sy = screenHeight - 104;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
        const x = sx + i * (bw + gap), n = player.items[keys[i]] || 0;
        ctx.fillStyle = n > 0 ? '#4a4e69' : '#2d2f44'; rr(x, sy, bw, 48, 8); ctx.fill();
        ctx.strokeStyle = '#0f3460'; ctx.lineWidth = 2; rr(x, sy, bw, 48, 8); ctx.stroke();
        ctx.fillStyle = n > 0 ? '#fff' : '#666'; ctx.font = '14px sans-serif'; ctx.fillText(labels[i], x + bw / 2, sy + 18);
        ctx.fillStyle = '#ffc107'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('×' + n, x + bw / 2, sy + 36);
    }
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
function drawResult() {
    drawGame();
    ctx.fillStyle = 'rgba(10,12,24,0.82)'; ctx.fillRect(0, 0, screenWidth, screenHeight);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = gameOverWin ? '#ffc107' : '#e53935'; ctx.font = 'bold 30px sans-serif';
    ctx.fillText(gameOverWin ? '村庄已净化！' : '被骷髅怪抓住了', screenWidth / 2, screenHeight / 2 - 90);
    ctx.fillStyle = '#fff'; ctx.font = '16px sans-serif';
    ctx.fillText('用时 ' + elapsed + 's · ' + (curMode === 'level' ? '第' + curLevel + '关 ' : '') + CD().name, screenWidth / 2, screenHeight / 2 - 50);
    if (!gameOverWin) {   // 近失结算：差几格就赢，强化"差一点"
        ctx.fillStyle = '#ffc107'; ctx.font = 'bold 15px sans-serif';
        ctx.fillText('还差 ' + (totalSafe - openedCount) + ' 格就净化完成！', screenWidth / 2, screenHeight / 2 - 74);
    }
    ctx.fillStyle = '#b8c0cc'; ctx.font = '14px sans-serif';
    ctx.fillText('金币 ' + player.coins + ' · 钻石 ' + player.gems, screenWidth / 2, screenHeight / 2 - 24);
    const bw = 200, bh = 52, cx = screenWidth / 2, sy = screenHeight / 2 + 20;
    drawButton({ x: cx - bw / 2, y: sy, w: bw, h: bh, label: '再玩一局' }, true);
    drawButton({ x: cx - bw / 2, y: sy + bh + 14, w: bw, h: bh, label: '返回村庄' }, false);
    if (gameOverWin && !doubleGoldUsed) drawButton({ x: cx - bw / 2, y: sy + 2 * bh + 28, w: bw, h: bh, label: '看广告·双倍金币' }, false);
}
function drawCodex() {
    ctx.fillStyle = '#1a1c2c'; ctx.fillRect(0, 0, screenWidth, screenHeight);
    ctx.fillStyle = '#ffc107'; ctx.textAlign = 'center'; ctx.font = 'bold 24px sans-serif';
    ctx.fillText('装备图鉴', screenWidth / 2, 60);
    const got = Object.keys(player.codex).length;
    ctx.fillStyle = '#b8c0cc'; ctx.font = '13px sans-serif';
    ctx.fillText('已收集 ' + got + '/' + LOOT_TABLE.length, screenWidth / 2, 90);
    let y = 130;
    for (const item of LOOT_TABLE) {
        const n = player.codex[item.id] || 0;
        ctx.textAlign = 'left'; ctx.fillStyle = n > 0 ? RARITY_COLOR[item.rarity] : '#444';
        ctx.font = '13px sans-serif';
        ctx.fillText((n > 0 ? '◆ ' : '◇ ') + item.name + (n > 0 ? ' ×' + n : ''), 30, y);
        y += 26; if (y > screenHeight - 70) break;
    }
    drawButton({ x: screenWidth / 2 - 90, y: screenHeight - 60, w: 180, h: 44, label: '返回' }, false);
}
function drawToast() {
    const now = Date.now();
    if (toastMsg && toastMsg.until > now) {
        ctx.fillStyle = 'rgba(15,52,96,0.92)'; rr(screenWidth / 2 - 130, 100, 260, 40, 10); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '14px sans-serif';
        ctx.fillText(toastMsg.text, screenWidth / 2, 120);
    }
    if (adToast && adToast.until > now) {
        ctx.fillStyle = 'rgba(0,0,0,0.8)'; rr(screenWidth / 2 - 120, screenHeight - 180, 240, 40, 10); ctx.fill();
        ctx.fillStyle = '#ffc107'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '13px sans-serif';
        ctx.fillText(adToast.text, screenWidth / 2, screenHeight - 160);
    }
}
function render() {
    if (!ctx) return;
    if (scene === 'menu') drawMenu();
    else if (scene === 'game') drawGame();
    else if (scene === 'result') drawResult();
    else if (scene === 'codex') drawCodex();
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
    });
    wx.onTouchEnd((e) => {
        if (!touchStart) return;
        const t = e.changedTouches[0];
        const longPress = (Date.now() - touchStart.t) > 420;
        handleTap(t.clientX, t.clientY, longPress);
        touchStart = null;
    });
} else {
    canvas.addEventListener('mousedown', (e) => { const r = canvas.getBoundingClientRect(); touchStart = { x: e.clientX - r.left, y: e.clientY - r.top, t: Date.now() }; });
    canvas.addEventListener('mouseup', (e) => {
        if (!touchStart) return;
        const r = canvas.getBoundingClientRect();
        const longPress = (Date.now() - touchStart.t) > 420 || e.button === 2;
        handleTap(e.clientX - r.left, e.clientY - r.top, longPress);
        touchStart = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && scene === 'game') scene = 'menu'; });
}
if (typeof setInterval === 'function') setInterval(loop, 33);
else if (IS_WX) (function wxLoop(){ loop(); setTimeout(wxLoop, 33); })();

// ==================== 首次进入 ====================
track('app_launch', { v: GAME_INFO.version });
