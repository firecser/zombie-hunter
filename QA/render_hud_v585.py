# QA/render_hud_v585.py — 把 preview_hud_v585.js 导出的绘制指令用真实切图栅格化，肉眼验收版式
# 位置/尺寸全部来自生产代码（不复制算式），本脚本只负责「按指令画像素」。
import json, os, re
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
data = json.load(open(os.path.join(ROOT, 'QA', 'out_hud_v585.json'), encoding='utf-8'))
W, H, ops = data['W'], data['H'], data['ops']
S = 2  # @2x

def hex2rgba(c, a=None):
    if c.startswith('rgba'):
        parts = [p.strip() for p in c[5:-1].split(',')]
        r, g, b = int(parts[0]), int(parts[1]), int(parts[2])
        al = float(parts[3])
        return (r, g, b, int((a if a is not None else 1) * al * 255))
    if c.startswith('rgb('):
        parts = [p.strip() for p in c[4:-1].split(',')]
        return (int(parts[0]), int(parts[1]), int(parts[2]), int((a or 1) * 255))
    n = c.lstrip('#')
    if len(n) == 3:
        n = ''.join(ch * 2 for ch in n)
    return (int(n[0:2], 16), int(n[2:4], 16), int(n[4:6], 16), int((a if a is not None else 1) * 255))

FONTS = {'r': 'C:/Windows/Fonts/msyh.ttc', 'b': 'C:/Windows/Fonts/msyhbd.ttc'}
def get_font(spec):
    m = re.search(r'(\d+(?:\.\d+)?)px', spec)
    size = int(round(float(m.group(1)) * S)) if m else 26
    bold = 'bold' in spec
    return ImageFont.truetype(FONTS['b' if bold else 'r'], size)

canvas = Image.new('RGBA', (W * S, H * S), hex2rgba('#1a1c2c'))
layer = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
dr = ImageDraw.Draw(layer)

def text_w(t, font):
    box = dr.textbbox((0, 0), t, font=font)
    return box[2] - box[0]

for op in ops:
    k = op['op']
    a = op.get('alpha', 1)
    if k == 'rect':
        col = op['color']
        if isinstance(col, dict) or col is None:
            continue
        box = [op['x'] * S, op['y'] * S, (op['x'] + op['w']) * S, (op['y'] + op['h']) * S]
        if op.get('strokeOnly'):
            dr.rectangle(box, outline=hex2rgba(col, a), width=max(1, int(op.get('lw', 1))))
        else:
            dr.rectangle(box, fill=hex2rgba(col, a))
    elif k == 'lg':
        g = op['g']['stops']
        x0, y0, x1, y1 = op['x0'] * S, op['y0'] * S, op['x1'] * S, op['y1'] * S
        top, bot = int(min(y0, y1)), int(max(y0, y1))
        for y in range(top, bot):
            t = (y - y0) / max(1, (y1 - y0))
            # 找相邻两 stop 插值
            c = g[-1][1]
            for i in range(len(g) - 1):
                p0, c0 = g[i]; p1, c1 = g[i + 1]
                if p0 <= t <= p1:
                    w = (t - p0) / max(1e-6, (p1 - p0))
                    r0 = hex2rgba(c0); r1 = hex2rgba(c1)
                    c = tuple(int(r0[j] + (r1[j] - r0[j]) * w) for j in range(4))
                    break
            else:
                c = hex2rgba(g[0][1] if t < g[0][0] else g[-1][1])
            if isinstance(c, str):
                c = hex2rgba(c)
            dr.line([(0, y), (W * S, y)], fill=c, width=1)
    elif k == 'text':
        f = get_font(op['font'])
        t = op['t']
        x, y = op['x'] * S, op['y'] * S
        tw = text_w(t, f)
        if op['align'] == 'right':
            x -= tw
        elif op['align'] == 'center':
            x -= tw / 2
        asc, desc = f.getmetrics()
        if op['baseline'] == 'middle':
            y -= (asc + desc) / 2
        else:
            y -= asc
        dr.text((x, y), t, font=f, fill=hex2rgba(op['color'], a))
    elif k == 'img':
        try:
            im = Image.open(op['src']).convert('RGBA')
        except Exception as e:
            print('图片读取失败', op['src'], e); continue
        tile = im.crop((int(op['sx']), int(op['sy']), int(op['sx'] + op['sw']), int(op['sy'] + op['sh'])))
        dw, dh = max(1, int(round(op['dw'] * S))), max(1, int(round(op['dh'] * S)))
        tile = tile.resize((dw, dh), Image.LANCZOS)
        if a < 1:
            al = tile.split()[3].point(lambda v: int(v * a))
            tile.putalpha(al)
        layer.alpha_composite(tile, (int(round(op['dx'] * S)), int(round(op['dy'] * S))))
    # pathfill / pathstroke 不还原（箭头/圆角兜底路径，本帧图片已就位，不参与验收）

out = Image.alpha_composite(canvas, layer)
# 棋盘示意：仅画格子边框，证明 HUD 块底 164 / 棋盘顶 172 的分界与格子不重叠
bd = ImageDraw.Draw(out)
bx, by = 12 * S, 172 * S
cell = 21 * S
for r in range(16):
    for c in range(16):
        if (r + c) % 3 == 0:
            bd.rectangle([bx + c * cell, by + r * cell, bx + (c + 1) * cell, by + (r + 1) * cell],
                         outline=(60, 70, 90, 120), width=1)
TAG = sys.argv[3] if len(sys.argv) > 3 else 'hint12'
dst = os.path.join(ROOT, 'QA', '截图', 'hud_v585_%s_%dx%d@2x.png' % (TAG, W, H))
os.makedirs(os.path.dirname(dst), exist_ok=True)
out.convert('RGB').save(dst)
print('saved', dst, out.size)
