"""Compose the studio-night passes and build before/after boards. Proof only."""
import json, os, sys, io
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
RAW, OUT, CUR = os.path.join(ROOT, 'out/raw'), os.path.join(ROOT, 'out'), os.path.join(ROOT, 'current')
BG = (7, 19, 33)       # theme dark900 #071321 (screen canvas)
CARD = (16, 34, 53)    # theme dark800 #102235 (card)
ACCENT = np.array([22, 139, 255], np.float32) / 255  # theme primary #168BFF
AO_STRENGTH, AO_GAMMA, CONTACT = 0.75, 1.2, 0.6

def f32(im): return np.asarray(im, np.float32) / 255

def compose(id_):
    b = f32(Image.open(f'{RAW}/{id_}.beauty.png').convert('RGBA'))
    a = f32(Image.open(f'{RAW}/{id_}.ao.png').convert('RGBA'))
    m = f32(Image.open(f'{RAW}/{id_}.mask.png').convert('L'))
    ratio, groundOcc, cov = a[..., 0], a[..., 1], a[..., 2]
    # soften AO a touch so it reads as occlusion, not noise
    ratio = f32(Image.fromarray((ratio * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2)))
    shade = 1 - AO_STRENGTH * (1 - np.clip(ratio, 0, 1) ** AO_GAMMA)
    obj = cov > 0.5
    rgb = b[..., :3].copy(); alpha = b[..., 3].copy()
    rgb[obj] *= shade[obj][:, None]
    # contact shadow layer (black), under the beauty pass (which already carries the key shadow)
    gA = np.where(obj, 0, f32(Image.fromarray((groundOcc * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))) * CONTACT)
    ys, xs = np.nonzero(obj)
    if len(xs):
        cx, cy = xs.mean(), ys.max() - (ys.max() - ys.min()) * 0.15
        span = max(xs.max() - xs.min(), ys.max() - ys.min())
        yy, xx = np.mgrid[0:gA.shape[0], 0:gA.shape[1]]
        fall = np.clip(1 - np.hypot((xx - cx) / span, (yy - cy) / (span * 0.6)) / 0.8, 0, 1) ** 1.5
        gA = gA * fall
        alpha = np.where(obj, alpha, alpha * fall)  # fade the key shadow too, no hard frustum edge
    outA = alpha + gA * (1 - alpha)
    outRGB = np.where(outA[..., None] > 0, rgb * alpha[..., None] / np.maximum(outA[..., None], 1e-6), 0)
    rest = np.dstack([outRGB, outA])
    # active state: parts lit from within + soft outer glow in the accent
    mm = Image.fromarray((m * 255).astype(np.uint8))
    g1 = f32(mm.filter(ImageFilter.GaussianBlur(6))); g2 = f32(mm.filter(ImageFilter.GaussianBlur(26)))
    glow = np.clip(0.9 * g1 + 1.1 * g2, 0, 1)
    act_rgb = rest[..., :3] * rest[..., 3:4]  # premultiplied
    act_rgb = act_rgb * (1 - m[..., None] * 0.65) + m[..., None] * (0.35 * ACCENT + 0.65 * np.array([0.85, 0.93, 1.0]))  # part glows
    act_rgb = act_rgb + glow[..., None] * ACCENT * 0.9
    act_a = np.clip(rest[..., 3] + glow * 0.75 * (1 - rest[..., 3]), 0, 1)
    act = np.dstack([np.clip(act_rgb / np.maximum(act_a[..., None], 1e-6), 0, 1), act_a])
    return rest, act, m

def to_img(x): return Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8), 'RGBA')

def trim(im, pad=16):
    bb = im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
    return im.crop(bb) if bb else im

def webp_bytes(im, size=(720, 540), q=85):
    buf = io.BytesIO(); im.resize(size, Image.LANCZOS).save(buf, 'WEBP', quality=q, alpha_quality=95, method=6); return buf.getvalue()

def fit(im, w, h):
    im = trim(im); im.thumbnail((w, h), Image.LANCZOS); return im

def radial(w, h, color, strength):
    y, x = np.mgrid[0:h, 0:w]; d = np.sqrt(((x - w * .45) / (w * .6)) ** 2 + ((y - h * .4) / (h * .6)) ** 2)
    k = np.clip(1 - d, 0, 1) ** 2 * strength
    base = np.array(CARD, np.float32) / 255
    return Image.fromarray((np.clip(base * (1 - k[..., None]) + np.array(color) / 255 * k[..., None], 0, 1) * 255).astype(np.uint8))

def font(sz):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf']:
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

def board(id_, title, rest, act, cur, timing, sizes):
    PW, PH, M = 560, 420, 24
    W, H = M + 3 * (PW + M), 96 + PH + 150 + 150
    S = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(S)
    d.text((M, 18), f'{title}  -  before / after on the app canvas (#071321) and card (#102235)', font=font(22), fill=(232, 238, 246))
    d.text((M, 50), f'Studio-night rig: warm key upper-left, cool fill, blue rim + fresnel edge, {timing["aoSamples"]}-direction shadow-accumulated AO, contact shadow, transparent bg. Glow from a per-part mask.', font=font(14), fill=(140, 156, 178))
    labels = ['CURRENT (v1 render, as shipped/archived)', 'STUDIO NIGHT BAKE (rest state)', 'ACTIVE STATE: mask glow (#168BFF) + runtime radial ambient']
    for i, (im, bgk) in enumerate([(cur, 'card'), (rest, 'card'), (act, 'radial')]):
        x = M + i * (PW + M); y = 96
        panel = Image.new('RGB', (PW, PH), CARD) if bgk == 'card' else radial(PW, PH, (22, 139, 255), 0.22)
        f = fit(im, PW - 60, PH - 60); panel.paste(f, ((PW - f.width) // 2, (PH - f.height) // 2), f)
        mk = Image.new('L', (PW, PH), 0); ImageDraw.Draw(mk).rounded_rectangle([0, 0, PW - 1, PH - 1], radius=28, fill=255)
        S.paste(panel, (x, y), mk)
        d.text((x + 4, y + PH + 8), labels[i], font=font(15), fill=(200, 212, 228))
    # small-size row: what a 104pt list thumbnail at 3x looks like (312px) on the bare canvas
    y2 = 96 + PH + 44
    d.text((M, y2 - 4), 'Thumbnail test at list size (104pt, iPhone SE) on the bare canvas: left current, right night bake', font=font(14), fill=(140, 156, 178))
    for j, im in enumerate([cur, rest]):
        t = fit(im, 156, 117); S.paste(t, (M + j * 200, y2 + 22), t)
    # numbers
    d.text((M + 460, y2 + 24), f'Render time (software WebGL, 1200x900): beauty {timing["beautyMs"]} ms, AO {timing["aoMs"]} ms, mask {timing["maskMs"]} ms', font=font(14), fill=(200, 212, 228))
    d.text((M + 460, y2 + 48), f'Runtime WebP 720x540 q85: current {sizes["curWebp"]/1024:.1f} KB  ->  night {sizes["nightWebp"]/1024:.1f} KB; glow mask (L, webp) {sizes["maskWebp"]/1024:.1f} KB', font=font(14), fill=(200, 212, 228))
    d.text((M + 460, y2 + 72), f'Glow parts in mask: {timing["glowParts"]}  |  camera rule: {"scene - iso ortho, 30 deg down" if timing["view"]=="scene" else "hero - 3/4 front ortho, ~22 deg down"}', font=font(14), fill=(200, 212, 228))
    p = os.path.join(OUT, f'{id_}.before-after.png'); S.save(p, optimize=True); return p

if __name__ == '__main__':
    timings = json.load(open(os.path.join(OUT, 'timings.json')))
    titles = {'room': 'Home scene: starter room', 'business-restaurant': 'Business scene: restaurant', 'business-bank': 'Business scene: bank', 'briefcase': 'Hero prop: work bag (briefcase)', 'keys': 'Hero prop: house keys'}
    summary = {}
    for id_, t in timings.items():
        rest, act, m = compose(id_)
        ri, ai = to_img(rest), to_img(act)
        ri.save(os.path.join(OUT, f'{id_}.night.png'), optimize=True); ai.save(os.path.join(OUT, f'{id_}.night-active.png'), optimize=True)
        Image.fromarray((m * 255).astype(np.uint8), 'L').save(os.path.join(OUT, f'{id_}.glowmask.png'), optimize=True)
        cur = Image.open(os.path.join(CUR, f'{id_}.png')).convert('RGBA')
        mb = io.BytesIO(); Image.fromarray((m * 255).astype(np.uint8), 'L').resize((720, 540)).save(mb, 'WEBP', quality=80, method=6)
        sizes = {'curWebp': len(webp_bytes(cur)), 'nightWebp': len(webp_bytes(ri)), 'maskWebp': len(mb.getvalue()),
                 'nightPng1200': os.path.getsize(os.path.join(OUT, f'{id_}.night.png'))}
        p = board(id_, titles.get(id_, id_), ri, ai, cur, t, sizes)
        summary[id_] = {**t, **sizes, 'board': p}; print(id_, json.dumps(summary[id_]))
    json.dump(summary, open(os.path.join(OUT, 'summary.json'), 'w'), indent=2)
