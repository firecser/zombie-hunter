/**
 * 微信小游戏 · 开放数据域（子域）v5.2.0
 * 职责：按【关卡/难度分组】读取好友单局最佳带出价值，渲染到 sharedCanvas 交主域绘制。
 * 隐私：好友数据只在本域内使用，不外传、不落主域库。
 */
const sharedCanvas = wx.getSharedCanvas();
const sctx = sharedCanvas.getContext('2d');

let cache = { key: '', list: [], at: 0 };
let curLevelKey = 'l1';

function fmt(n) {
    n = Number(n) || 0;
    if (n >= 10000) return (n / 10000).toFixed(1) + 'w';
    return String(n);
}

function parseVal(kv) {
    try {
        const raw = kv && kv.value;
        if (!raw) return 0;
        const n = Number(raw);
        if (Number.isFinite(n)) return n;
        const o = JSON.parse(raw);
        return Number(o.v || o.value || 0) || 0;
    } catch (e) { return 0; }
}

function drawEmpty(width, height, title, sub) {
    sharedCanvas.width = width;
    sharedCanvas.height = height;
    sctx.clearRect(0, 0, width, height);
    sctx.fillStyle = '#9fb0c4';
    sctx.font = 'bold 15px sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(title || '还没有好友上榜', width / 2, height / 2 - 12);
    sctx.fillStyle = 'rgba(160,180,200,0.8)';
    sctx.font = '12px sans-serif';
    sctx.fillText(sub || '分享给好友，一起冲榜', width / 2, height / 2 + 14);
}

function drawRank(width, height, list) {
    sharedCanvas.width = width;
    sharedCanvas.height = height;
    sctx.clearRect(0, 0, width, height);

    if (!list || !list.length) { drawEmpty(width, height); return; }

    const rowH = 42, gap = 5;
    list.slice(0, 8).forEach((item, i) => {
        const y = i * (rowH + gap);
        if (y > height - rowH) return;

        sctx.fillStyle = i < 3 ? 'rgba(255, 210, 74, 0.10)' : 'rgba(255,255,255,0.05)';
        sctx.beginPath();
        const r = 9, w = width - 4;
        sctx.moveTo(2 + r, y);
        sctx.arcTo(2 + w, y, 2 + w, y + rowH, r);
        sctx.arcTo(2 + w, y + rowH, 2, y + rowH, r);
        sctx.arcTo(2, y + rowH, 2, y, r);
        sctx.arcTo(2, y, 2 + w, y, r);
        sctx.closePath();
        sctx.fill();

        sctx.textAlign = 'left';
        sctx.textBaseline = 'middle';
        sctx.fillStyle = i < 3 ? '#ffd23a' : '#7f93a8';
        sctx.font = 'bold 14px sans-serif';
        sctx.fillText(String(i + 1), 12, y + rowH / 2);

        const ax = 40, ay = y + rowH / 2, ar = 13;
        sctx.save();
        sctx.beginPath();
        sctx.arc(ax, ay, ar, 0, Math.PI * 2);
        sctx.fillStyle = 'rgba(120,150,180,0.35)';
        sctx.fill();
        sctx.clip();
        if (item.avatarUrl) {
            try {
                const img = wx.createImage();
                img.onload = () => { try { sctx.drawImage(img, ax - ar, ay - ar, ar * 2, ar * 2); } catch (e) {} };
                img.src = item.avatarUrl;
            } catch (e) {}
        }
        sctx.restore();

        sctx.fillStyle = '#e6f0fa';
        sctx.font = 'bold 13px sans-serif';
        const name = String(item.nickname || '好友').slice(0, 8);
        sctx.fillText(name, 60, y + rowH / 2);

        sctx.textAlign = 'right';
        sctx.fillStyle = '#ffd23a';
        sctx.font = 'bold 13px sans-serif';
        sctx.fillText('¥' + fmt(item.value), width - 14, y + rowH / 2);
    });
}

function fetchAndDraw(width, height, levelKey) {
    const key = levelKey || curLevelKey;
    wx.getFriendCloudStorage({
        keyList: ['bestValue_' + key],
        success(res) {
            const list = (res.data || [])
                .map(d => {
                    const kv = (d.KVDataList || []).find(x => x.key === 'bestValue_' + key);
                    return {
                        nickname: d.nickname || (d.WXContext && d.WXContext.nickname) || '好友',
                        avatarUrl: d.avatarUrl || (d.WXContext && d.WXContext.avatarUrl) || '',
                        value: parseVal(kv)
                    };
                })
                .filter(x => x.value > 0)
                .sort((a, b) => b.value - a.value);
            cache = { key: width + 'x' + height + ':' + key, list, at: Date.now() };
            drawRank(width, height, list);
        },
        fail() {
            cache = { key: width + 'x' + height + ':' + key, list: [], at: Date.now() };
            drawEmpty(width, height);
        }
    });
}

wx.onMessage(msg => {
    if (!msg || msg.type !== 'showRank') return;
    const w = Math.max(1, Math.round(msg.width || 300));
    const h = Math.max(1, Math.round(msg.height || 400));
    if (msg.levelKey) curLevelKey = msg.levelKey;
    const key = w + 'x' + h + ':' + curLevelKey;
    if (key === cache.key && Date.now() - cache.at < 1500) { drawRank(w, h, cache.list); return; }
    fetchAndDraw(w, h, curLevelKey);
});
