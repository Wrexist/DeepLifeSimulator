#!/usr/bin/env python3
"""
Edge audit for the shipped studio-night art (art reset; owner report on
TestFlight 2.23.0: "edges are not clear").

    python3 -I scripts/art/audit-edges.py [id,id ...] [--sheet] [--name=<prefix>] [--json <file>]

Reads every image `art/studio-night/manifest.json` lists from
`assets/images/studio-night/` (the shipped files, at their shipped size) and
scores what a matte leaves behind when the generator painted the object on a
black backdrop:

  glow      share of the object's outline band (its outer 3 px) that is the
            generator's bloom: pure, bright yellow (hue 45-62, saturation
            >= 0.8, value >= 0.55). rembg keeps that light as part of the
            object, and on the app's navy it reads as a ragged yellow fringe
            (the laptop's lid in 2.23.0: 5.7%). GATED.
  darkedge  share of the object's bottom edge that is a hard near-black step
            (opaque and dark, clear two pixels below): a kept shadow plate
            (the laptop's base in 2.23.0: 67.5%). ADVISORY: every diorama's
            base and every season strip's kerb is a dark slab by design
            (25-82% on the clean set), so it cannot gate. Read it beside the
            contact sheet.
  haze      share of the canvas that is faint alpha (1-24) away from the
            object: rembg's haze, a grey veil on navy. ADVISORY.

What these scores can NOT do, measured on the 2.23.0 set: tell a studio rim
light from a matte fringe by colour alone. The renders are rim-lit on purpose
(a gold plinth rim, a lit phone frame, white banknote edges), and every
broader colour rule tried (outline vs the colour just inside it, outline
noise, dark outline lines) ranked twenty visually clean heroes above the
laptop. The glow rule is narrow on purpose, and the contact sheets are the
review; `ACCEPTED` names the assets whose glow score is their own light, each
with what the sheet shows.

Every glow mask beside an image (`<id>.mask.<part>.webp`) is scored too:

  holes     area that filling the mask's holes adds where the image is
            opaque, percent of the mask (the phone's screen in 2.23.0: pink
            holes in a blue screen). Not scored on the `edge` part, which is
            a ring by design; the middle of a ring light is clear in the
            picture and is not counted.
  blocky    hard edge: share of the mask's outline where the alpha falls
            from >= 50% to < 8% in one pixel (a staircase of whole pixels;
            2.23.0's one-pixel feather stepped 160 -> 0). A coverage edge
            passes through the values in between. Steps that coincide with
            the image's own outline (a gem's mask is the gem) are not counted.
  outside   share of the lit mask (alpha >= 128) where the image is clear.

A FAIL is printed per row against LIMITS (glow and the three mask scores);
the exit code is 1 when any row fails, so the audit can gate. `--sheet`
writes the contact sheets to tasks/art-reset/edge-audit/: each asset
composited at 1x on the app background (#14243F) and the dark navy
(#0B1424), its worst outline crop at 3x (nearest neighbour), and its masks
tinted over it.

Run it with `python3 -I`, like the other art scripts.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
DIR = os.path.join(ROOT, 'assets', 'images', 'studio-night')
OUT = os.path.join(ROOT, 'tasks', 'art-reset', 'edge-audit')

BACKGROUNDS = {'app': (0x14, 0x24, 0x3F), 'navy': (0x0B, 0x14, 0x24)}

# Outline band: the outer BAND px of the object.
BAND = 3

LIMITS = {
    # Percent of the outline band. 2.23.0: the laptop 5.7, every other hero
    # and scene <= 3.3 (business-restaurant's lit sign).
    'glow': 4.0,
    'holes': 1.0,
    # Percent of the mask outline that is a hard step. The 2.23.0 masks (a
    # one-pixel feather, 160 -> 0) measured 60-100.
    'blocky': 25.0,
    'outside': 1.0,
}

# Parts that are rings by design: holes are their shape.
RING_PARTS = {'edge'}

# Assets whose glow score is their own light, reviewed on the contact sheet.
ACCEPTED = {
    'season-summer': 'sunlit grass tips along the lamp-lit kerb, not a matte (edges-scene sheet)',
    'season-autumn': 'lit yellow leaves on the kerb edge, not a matte (edges-scene sheet)',
    'season-spring': 'sunlit grass tips along the kerb, not a matte (edges-scene sheet)',
}


def luma(rgb):
    return rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114


def hsv(rgb):
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    d = np.maximum(mx - mn, 1e-6)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, (60 * (g - b) / d) % 360,
                 np.where(mx == g, 60 * ((b - r) / d + 2), 60 * ((r - g) / d + 4)))
    return h, np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0), mx / 255


def load(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)


def glow_map(img):
    """Outline pixels (outer BAND px) that are the generator's yellow bloom."""
    a = img[..., 3]
    depth = ndimage.distance_transform_edt(a >= 128)
    band = (a > 15) & (depth <= BAND)
    h, s, v = hsv(img[..., :3])
    return band & (h >= 45) & (h <= 62) & (s >= 0.8) & (v >= 0.55), band


def darkedge_map(img):
    """Opaque near-black pixels with clear two pixels below: a hard dark bottom edge."""
    a = img[..., 3]
    lum = luma(img[..., :3])
    hard = np.zeros(a.shape, bool)
    edge = np.zeros(a.shape, bool)
    hard[:-2] = (a[:-2] >= 200) & (lum[:-2] < 24) & (a[2:] < 30)
    edge[:-2] = (a[:-2] >= 128) & (a[2:] < 30)
    return hard, edge


def score_image(img):
    g, band = glow_map(img)
    hard, edge = darkedge_map(img)
    alpha = img[..., 3]
    near = ndimage.binary_dilation(alpha >= 25, iterations=3)
    haze = (alpha > 0) & (alpha < 25) & ~near
    return {
        'glow': round(100.0 * g.sum() / max(1, int(band.sum())), 2),
        'darkedge': round(100.0 * hard.sum() / max(1, int(edge.sum())), 1),
        'haze': round(100.0 * haze.sum() / alpha.size, 2),
        '_map': g | hard,
    }


def score_mask(mask_rgba, img_alpha, ring=False):
    a = mask_rgba[..., 3]
    lit = a >= 128
    area = int(lit.sum())
    if not area:
        return {'holes': 100.0, 'blocky': 0.0, 'outside': 0.0}
    # A hole where the picture itself is clear (the middle of a ring light)
    # is the object's shape, not a defect.
    hole = ndimage.binary_fill_holes(lit) & ~lit & (img_alpha >= 128)
    holes = 0.0 if ring else 100.0 * hole.sum() / max(1, area + hole.sum())
    # Hard edge: lit pixels with a 4-neighbour that is (nearly) clear, i.e.
    # the alpha falls from >= 50% to < 8% in one pixel, as a share of all lit
    # pixels with an unlit neighbour. A coverage edge passes through the
    # values in between.
    lit_px = a >= 128
    unlit_n = np.zeros(a.shape, bool)
    clear_n = np.zeros(a.shape, bool)
    for sl_a, sl_b in (((slice(1, None), slice(None)), (slice(None, -1), slice(None))),
                       ((slice(None, -1), slice(None)), (slice(1, None), slice(None))),
                       ((slice(None), slice(1, None)), (slice(None), slice(None, -1))),
                       ((slice(None), slice(None, -1)), (slice(None), slice(1, None)))):
        # Only inside the picture: where the mask follows the image's own
        # outline (a gem's facets, a card's rim) its edge is the image's.
        inside = img_alpha[sl_b] >= 128
        unlit_n[sl_a] |= (a[sl_b] < 128) & inside
        clear_n[sl_a] |= (a[sl_b] < 20) & inside
    edge = lit_px & unlit_n
    blocky = 100.0 * (edge & clear_n).sum() / max(1, edge.sum())
    outside = 100.0 * (lit & (img_alpha < 128)).sum() / area
    return {'holes': round(holes, 2), 'blocky': round(blocky, 2), 'outside': round(outside, 2)}


def manifest_ids():
    with open(os.path.join(ROOT, 'art', 'studio-night', 'manifest.json')) as fh:
        doc = json.load(fh)
    assets = doc['assets'] if isinstance(doc, dict) else doc
    return [(a['id'], a.get('class', '?')) for a in assets if not a.get('pending')]


def composite(img, bg):
    a = img[..., 3:4] / 255.0
    out = img[..., :3] * a + np.array(bg, np.float32) * (1 - a)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def worst_crop(fmap, size):
    """The square of `size` px holding the most flagged pixels (or the centre)."""
    h, w = fmap.shape
    if not fmap.any():
        return (w - size) // 2, (h - size) // 2
    dens = ndimage.uniform_filter(fmap.astype(np.float32), size)
    y, x = np.unravel_index(np.argmax(dens), dens.shape)
    return int(np.clip(x - size // 2, 0, w - size)), int(np.clip(y - size // 2, 0, h - size))


HUES = {'window': (242, 196, 107), 'screen': (22, 139, 255), 'lamp': (245, 178, 92), 'candle': (247, 185, 85),
        'vault': (226, 194, 122), 'led': (89, 215, 196), 'mic': (240, 112, 106), 'camera': (226, 85, 107),
        'backdrop': (111, 213, 138), 'clasp': (255, 92, 205), 'gem': (120, 255, 120), 'seal': (80, 220, 255),
        'chip': (255, 230, 60), 'edge': (255, 120, 60), 'inlay': (190, 120, 255)}


def failures(row):
    bad = [] if row['id'] in ACCEPTED else [k for k in ('glow',) if row[k] > LIMITS[k]]
    bad += [f'{m["part"]}.{k}' for m in row['masks'] for k in ('holes', 'blocky', 'outside') if m[k] > LIMITS[k]]
    return bad


def tile(cls, img, row, masks, tw=240):
    """One contact row: app bg, navy bg, 3x worst crop, masks tinted over the image."""
    h, w = img.shape[:2]
    th = int(round(tw * h / w))
    panels = [composite(img, bg).resize((tw, th), Image.LANCZOS) for bg in BACKGROUNDS.values()]
    crop = th // 3
    x, y = worst_crop(row['_map'], crop)
    panels.append(composite(img[y:y + crop, x:x + crop], BACKGROUNDS['app']).resize((th, th), Image.NEAREST))
    over = np.asarray(composite(img, BACKGROUNDS['navy'])).astype(np.float32) * 0.55
    for part, m in masks:
        hue = np.array(HUES.get(part, (255, 255, 255)), np.float32)
        a = m[..., 3:4] / 255.0 * 0.75
        over = over * (1 - a) + hue * a
    panels.append(Image.fromarray(over.astype(np.uint8)).resize((tw, th), Image.LANCZOS))
    t = Image.new('RGB', (sum(p.width for p in panels) + 8 * (len(panels) - 1), th + 22), (7, 19, 33))
    xx = 0
    for p in panels:
        t.paste(p, (xx, 22))
        xx += p.width + 8
    bad = failures(row)
    label = (f'{row["id"]} ({cls})  glow {row["glow"]}%  darkedge {row["darkedge"]}%  haze {row["haze"]}%'
             + ''.join(f'  {m["part"]}: holes {m["holes"]} blocky {m["blocky"]} out {m["outside"]}' for m in row['masks'])
             + ('   FAIL ' + ','.join(bad) if bad else '')
             + ('   (accepted: ' + ACCEPTED[row['id']] + ')' if row['id'] in ACCEPTED else ''))
    ImageDraw.Draw(t).text((6, 5), label, fill=(255, 120, 110) if bad else (232, 238, 245))
    return t


def write_sheets(tiles, name, per_sheet=12):
    os.makedirs(OUT, exist_ok=True)
    files = []
    for i in range(0, len(tiles), per_sheet):
        chunk = tiles[i:i + per_sheet]
        sheet = Image.new('RGB', (max(t.width for t in chunk), sum(t.height + 6 for t in chunk)), (7, 19, 33))
        y = 0
        for t in chunk:
            sheet.paste(t, (0, y))
            y += t.height + 6
        f = os.path.join(OUT, f'{name}-{i // per_sheet + 1:02d}.jpg')
        sheet.save(f, quality=70)
        files.append(os.path.relpath(f, ROOT))
    return files


def main():
    args = sys.argv[1:]
    sheet = '--sheet' in args
    json_out = args[args.index('--json') + 1] if '--json' in args else None
    name = next((a.split('=', 1)[1] for a in args if a.startswith('--name=')), 'edges')
    wanted = set()
    for a in args:
        if not a.startswith('--') and a != json_out:
            wanted.update(a.split(','))
    files = sorted(os.listdir(DIR))
    rows, tiles, failed = {}, {'hero': [], 'scene': []}, 0
    for asset, cls in manifest_ids():
        if wanted and asset not in wanted:
            continue
        path = os.path.join(DIR, f'{asset}.webp')
        if not os.path.exists(path):
            continue
        img = load(path)
        row = {'id': asset, **score_image(img), 'masks': []}
        masks = []
        for f in files:
            if f.startswith(f'{asset}.mask.') and f.endswith('.webp') and f.count('.') == 3:
                part = f.split('.')[2]
                m = load(os.path.join(DIR, f))
                masks.append((part, m))
                row['masks'].append({'part': part, **score_mask(m, img[..., 3], part in RING_PARTS)})
        bad = failures(row)
        failed += bool(bad)
        mtxt = ' '.join(f'{m["part"]}[h{m["holes"]:.1f} b{m["blocky"]:.0f} o{m["outside"]:.1f}]' for m in row['masks'])
        print(f'{asset:24s} {cls:8s} glow {row["glow"]:5.2f}  darkedge {row["darkedge"]:5.1f}  haze {row["haze"]:5.2f}  {mtxt}'
              + (f'  FAIL {",".join(bad)}' if bad else '') + ('  (accepted)' if asset in ACCEPTED else ''))
        if sheet:
            tiles['scene' if cls.startswith(('scene', 'strip')) else 'hero'].append(tile(cls, img, row, masks))
        rows[asset] = {k: v for k, v in row.items() if not k.startswith('_')}
    print(f'{len(rows)} assets, {failed} failing')
    if sheet:
        for kind, ts in tiles.items():
            if ts:
                for f in write_sheets(ts, f'{name}-{kind}'):
                    print(f)
    if json_out:
        with open(json_out, 'w') as fh:
            json.dump(rows, fh, indent=1, sort_keys=True)
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
