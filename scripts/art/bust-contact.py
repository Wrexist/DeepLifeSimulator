#!/usr/bin/env python3
"""
Contact sheet for the imported avatar busts:

    python3 -I scripts/art/bust-contact.py [out.png]

Reads art/avatar-bust/manifest.json and assets/images/avatar-bust/*.webp and
draws each bust the two ways the app does (components/avatar/BustAvatar.tsx):

  figure  on the plinth with ProfileHall's geometry (avatar box 120 pt, plinth
          168 pt, the box's bottom on the plinth's top face at 45% of its
          canvas), with the contact shadow, at 2x;
  disc    the head crop in a circle at 24, 46 and 72 px over the app's
          elevated surface colour, at 1x (what a 1x screen shows), plus the
          72 px one at 3x.

Default output: tasks/art-reset/avatar-bust/sheet.png.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
NAVY = (8, 17, 32, 255)
SURFACE = (24, 32, 52, 255)  # colors.dark.surfaceElevated, close enough for a review sheet
# Mirrors BUST_SHADOW in components/avatar/BustAvatar.tsx.
SHADOW = {'cy': 0.97, 'rx': 0.4, 'ry': 0.045, 'opacity': 0.55}


def shadow(size):
    # Taller than the box: the shadow spills below its bottom edge, as the
    # component's does (it is drawn outside the box, never clipped by it).
    w, h = size, int(size * 1.12)
    layer = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(layer)
    rx, ry, cy = SHADOW['rx'] * w, SHADOW['ry'] * w, SHADOW['cy'] * w
    d.ellipse([w / 2 - rx, cy - ry, w / 2 + rx, cy + ry], fill=int(255 * SHADOW['opacity']))
    layer = layer.filter(ImageFilter.GaussianBlur(ry * 0.6))
    out = Image.new('RGBA', (w, h), (7, 4, 10, 0))
    out.putalpha(layer)
    return out


def figure_tile(bust, plinth, scale=2):
    A, P = 120 * scale, 168 * scale
    top = A - int(P * 0.45)
    H = top + int(P * 0.72) + 10 * scale
    tile = Image.new('RGBA', (P + 40, H + 30), NAVY)
    ox = 20
    tile.alpha_composite(plinth.resize((P, P), Image.LANCZOS), (ox, 10 + top))
    ax = ox + (P - A) // 2
    tile.alpha_composite(shadow(A), (ax, 10))
    tile.alpha_composite(bust.resize((A, A), Image.LANCZOS), (ax, 10))
    return tile


def disc(bust, head, px, ss=4):
    """Render at `ss` x and downsample, like the device's image filtering."""
    S = px * ss
    D = S / (2 * head['r'])  # displayed bust size so the head circle fills the disc
    img = bust.resize((max(1, round(D)), max(1, round(D))), Image.LANCZOS)
    full = Image.new('RGBA', (S, S), SURFACE)
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    layer.paste(img, (round(S / 2 - head['cx'] * D), round(S / 2 - head['cy'] * D)), img)
    full.alpha_composite(layer)
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, S - 1, S - 1], fill=255)
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    out.paste(full, (0, 0), mask)
    return out.resize((px, px), Image.LANCZOS)


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tasks/art-reset/avatar-bust/sheet.png')
    manifest = json.load(open(os.path.join(ROOT, 'art/avatar-bust/manifest.json')))['busts']
    plinth = Image.open(os.path.join(ROOT, 'assets/images/studio-night/plinth.webp')).convert('RGBA')
    tiles = []
    for key, entry in manifest.items():
        bust = Image.open(os.path.join(ROOT, 'assets/images/avatar-bust', key + '.webp')).convert('RGBA')
        fig = figure_tile(bust, plinth)
        row_h = 72 * 3 + 20
        tile = Image.new('RGBA', (fig.width, fig.height + row_h + 24), NAVY)
        tile.alpha_composite(fig, (0, 0))
        x = 12
        y = fig.height + 8
        for px in (24, 46, 72):
            d = disc(bust, entry['head'], px)
            tile.alpha_composite(d, (x, y + 72 - px))
            x += px + 10
        big = disc(bust, entry['head'], 72 * 3)
        tile.alpha_composite(big.resize((140, 140), Image.LANCZOS), (x + 6, y))
        ImageDraw.Draw(tile).text((12, tile.height - 20), key, fill=(200, 210, 230, 255))
        tiles.append(tile)
    cols = min(3, len(tiles))
    rows = (len(tiles) + cols - 1) // cols
    W, H = tiles[0].width, max(t.height for t in tiles)
    sheet = Image.new('RGBA', (W * cols, H * rows), NAVY)
    for i, t in enumerate(tiles):
        sheet.alpha_composite(t, ((i % cols) * W, (i // cols) * H))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    sheet.convert('RGB').save(out_path, optimize=True)
    print(out_path, sheet.size)


if __name__ == '__main__':
    main()
