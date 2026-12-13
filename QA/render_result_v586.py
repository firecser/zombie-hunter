# QA/render_result_v586.py — 把 preview_result_v586.js 导出的绘制指令用真实切图栅格化。
# 位置/尺寸全部来自生产代码（不复制算式）；本脚本只负责「按指令画像素」。
# 圆角由 quadraticCurveTo 细分 6 段近似，与浏览器渲染的差异 <0.3px。
import json, os, re, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = sys.argv[1] if len(sys.argv) > 1 else 'out_result_v586.json'
TAG = sys.argv[2] if len(sys.argv) > 2 else 'img'

data = json.load(open(os.path.join(ROOT, 'QA', NAME), encoding='utf-8'))
W, H, ops = data['W'], data['H'], data['ops']
import os as _os
_sv = float(_os.environ.get('SHOT_SCALE', '2'))
S = int(_sv) if abs(_sv - round(_sv)) < 1e-9 else _sv

def hex2rgba(c, a=None):
    if isinstance(c, dict):
        return (0, 0, 0, 0)
    if c.startswith('rgba'):
        p = [x.strip() for x in c[5:-1].split(',')]
        return (int(p[0]), int(p[1]), int(p[2]), int(float(p[3]) * (a if a is not None else 1) * 255))
    if c.startswith('rgb('):
        p = [x.strip() for x in c[4:-1].split(',')]
        return (int(p[0]), int(p[1]), int(p[2]), int((a if a is not None else 1) * 255))
    n = c.lstrip('#')
    if len(n) == 3:
        n = ''.join(ch * 2 for ch in n)
    return (int(n[0:2], 16), int(n[2:4], 16), int(n[4:6], 16), int((a if a is not None else 1) * 255))

FONTS = {'r': 'C:/Windows/Fonts/msyh.ttc', 'b': 'C:/Windows/Fonts/msyhbd.ttc'}
_fc = {}
def get_font(spec, scale=1):
    m = re.search(r'(\d+(?:\.\d+)?)px', spec)
    size = int(round(float(m.group(1)) * S * scale)) if m else 26
    key = ('b' if 'bold' in spec else 'r', size)
    if key not in _fc:
        _fc[key] = ImageFont.truetype(FONTS[key[0]], size)
    return _fc[key]

_imgc = {}
def get_img(p):
    if p not in _imgc:
        _imgc[p] = Image.open(p).convert('RGBA')
    return _imgc[p]

base = Image.new('RGBA', (int(W * S), int(H * S)), hex2rgba('#1a1c2c'))
dr = ImageDraw.Draw(base)

def blend(pts, color, alpha, grad=None, bbox=None):
    """半透明图元：画到临时层再合成，避免 alpha 覆盖"""
    layer = Image.new('RGBA', base.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    if grad is not None:
        x0, y0, x1, y1 = [v * S for v in (grad['x0'], grad['y0'], grad['x1'], grad['y1'])]
        stops = grad['stops']
        top, bot = int(min(y0, y1)), int(max(y0, y1))
        mask = Image.new('L', layer.size, 0)
        ImageDraw.Draw(mask).polygon([tuple(v) for v in pts], fill=255)
        h = max(1, bot - top)
        for yy in range(top, bot):
            t = (yy - y0) / h
            t = min(1, max(0, t))
            lo = stops[0]; hi = stops[-1]
            for i in range(len(stops) - 1):
                if stops[i][0] <= t <= stops[i + 1][0]:
                    lo, hi = stops[i], stops[i + 1]
                    break
            span = max(1e-6, hi[0] - lo[0])
            k = (t - lo[0]) / span
            c0 = hex2rgba(lo[1]); c1 = hex2rgba(hi[1])
            col = tuple(int(c0[j] + (c1[j] - c0[j]) * k) for j in range(3))
            al = int((c0[3] if len(c0) > 3 else 255) * (1 - k) + (c1[3] if len(c1) > 3 else 255) * k)
            if 0 <= yy < layer.size[1]:
                ld.line([(0, yy), (layer.size[0], yy)], fill=col + (int(al * alpha),))
        layer.putalpha(Image.composite(layer.getchannel('A'), Image.new('L', layer.size, 0), mask))
        base.alpha_composite(layer)
        return
    ld.polygon([tuple(v) for v in pts], fill=color[:3] + (int(color[3] * alpha),))
    base.alpha_composite(layer)

for op in ops:
    k = op['op']; a = op.get('alpha', 1)
    if k == 'polyfill':
        pts = [(v[0] * S, v[1] * S) for v in op['pts']]   # 逻辑 → @2x（漏乘会让所有多边形偏到一半处）
        if len(pts) < 3:
            continue
        col = hex2rgba(op['color'], a)
        if col[3] >= 255:
            dr.polygon(pts, fill=col[:3])
        else:
            blend(pts, col, 1)
    elif k == 'gradpoly':
        blend([(v[0] * S, v[1] * S) for v in op['pts']], (0, 0, 0, 0), a, grad=op['g'])
    elif k == 'text':
        f = get_font(op['font'])
        al = op['align']; bl = op['baseline']
        if bl == 'middle':
            anchor = {'left': 'lm', 'center': 'mm', 'right': 'rm'}.get(al, 'lm')
        else:
            anchor = {'left': 'ls', 'center': 'ms', 'right': 'rs'}.get(al, 'ls')
        col = hex2rgba(op['color'], a)
        txt = op['t']
        if op.get('rot'):
            # 旋转文字（菱形旁的极少用）：画到临时小图再旋转
            tw = int(dr.textlength(txt, font=f)) + 8
            th = int(f.size * 1.6) + 8
            tmp = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
            ImageDraw.Draw(tmp).text((tw // 2, th // 2), txt, font=f, fill=col, anchor='mm')
            tmp = tmp.rotate(-op['rot'] * 180 / 3.14159, expand=True, resample=Image.BICUBIC)
            base.alpha_composite(tmp, (int(op['x'] * S - tmp.width / 2), int(op['y'] * S - tmp.height / 2)))
        else:
            if col[3] >= 255:
                dr.text((op['x'] * S, op['y'] * S), txt, font=f, fill=col[:3], anchor=anchor)
            else:
                layer = Image.new('RGBA', base.size, (0, 0, 0, 0))
                ImageDraw.Draw(layer).text((op['x'] * S, op['y'] * S), txt, font=f, fill=col, anchor=anchor)
                base.alpha_composite(layer)
    elif k == 'img':
        im = get_img(op['src'])
        box = (int(round(op['sx'])), int(round(op['sy'])), int(round(op['sx'] + op['sw'])), int(round(op['sy'] + op['sh'])))
        tile = im.crop(box)
        dw, dh = int(round(op['dw'] * S)), int(round(op['dh'] * S))
        if dw <= 0 or dh <= 0:
            continue
        tile = tile.resize((dw, dh), Image.LANCZOS)
        if a < 1:
            al = tile.getchannel('A').point(lambda v: int(v * a))
            tile.putalpha(al)
        base.alpha_composite(tile, (int(round(op['dx'] * S)), int(round(op['dy'] * S))))
    elif k == 'line':
        col = hex2rgba(op['color'], a)
        lw = max(1, int(round(op['lw'] * S)))
        layer = Image.new('RGBA', base.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).line([(op['x1'] * S, op['y1'] * S), (op['x2'] * S, op['y2'] * S)], fill=col, width=lw)
        base.alpha_composite(layer)
    elif k == 'rectstroke':
        col = hex2rgba(op['color'], a)
        layer = Image.new('RGBA', base.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).rectangle([op['x'] * S, op['y'] * S, (op['x'] + op['w']) * S, (op['y'] + op['h']) * S], outline=col, width=max(1, int(round(op['lw'] * S))))
        base.alpha_composite(layer)
    elif k == 'circle':
        g = op.get('g')
        if isinstance(g, dict) and g.get('stops'):
            # 径向渐变 → 同心圆近似
            layer = Image.new('RGBA', base.size, (0, 0, 0, 0))
            ld = ImageDraw.Draw(layer)
            steps = 26
            for i in range(steps, 0, -1):
                t = i / steps
                lo = g['stops'][0]; hi = g['stops'][-1]
                for j in range(len(g['stops']) - 1):
                    if g['stops'][j][0] <= t <= g['stops'][j + 1][0]:
                        lo, hi = g['stops'][j], g['stops'][j + 1]
                        break
                span = max(1e-6, hi[0] - lo[0]); kk = (t - lo[0]) / span
                c0 = hex2rgba(lo[1]); c1 = hex2rgba(hi[1])
                col = tuple(int(c0[j] + (c1[j] - c0[j]) * kk) for j in range(3))
                al = int((c0[3] + (c1[3] - c0[3]) * kk) * (a if a else 1))
                rx, ry = op['r'] * t * S, op['ry'] * t * S
                ld.ellipse([op['x'] * S - rx, op['y'] * S - ry, op['x'] * S + rx, op['y'] * S + ry], fill=col + (al,))
            base.alpha_composite(layer)

dst = os.path.join(ROOT, 'QA', '截图', '%s_%dx%d@%gx.png' % (TAG, W, H, S))
os.makedirs(os.path.dirname(dst), exist_ok=True)
base.convert('RGB').save(dst)
print('saved', dst, base.size)
