#!/usr/bin/env python3
"""
Matte one generated avatar bust (owner decision 2026-12-20, lib/avatar/bust.ts):

    python3 -I scripts/art/matte-bust.py <raw.png> <out.png>

Called by scripts/art/import-busts.mjs for each `dlsav-<key>.png`; prints one
line of JSON: {"how": "alpha"|"rembg"}.

1. Background. A master whose four corners are already transparent keeps
   its alpha. Anything else (the generator's white or magenta backdrops) is
   matted with rembg `isnet-general-use`, the model matte-fallback.py uses.
2. Clean-up. Alpha under 10 is cleared (rembg leaves a haze out to the
   canvas edge that `trim` would keep), then the largest blob is kept with
   its holes filled, so a stray speck cannot widen the trim box.
3. Edge. The defringe step of scripts/art/defringe.py: every pixel within
   two pixels of the edge takes the colour of the nearest pixel four deep,
   mixed by how near the edge it is, and the alpha edge gets a one-pixel
   feather, so no backdrop colour survives as a halo on the app's navy.
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage


def decontaminate(rgba, band=2, depth=4):
    """Pull the outline's colour toward the object's, and feather the alpha by a pixel (defringe.py)."""
    rgb = rgba[..., :3].astype(np.float32)
    a = rgba[..., 3].astype(np.float32)
    solid = a >= 128
    d_in = ndimage.distance_transform_edt(solid)
    deep = d_in >= depth
    if not deep.any():
        return rgba
    _, idx = ndimage.distance_transform_edt(~deep, return_indices=True)
    ref = rgb[idx[0], idx[1]]
    near = (a > 0) & (d_in <= band)
    w = np.clip(1.0 - d_in / (band + 1.0), 0, 1)[..., None] * near[..., None]
    rgb = rgb * (1 - w) + ref * w
    soft = ndimage.gaussian_filter(a, 0.6)
    a = np.where(d_in > 2, a, np.minimum(a, soft))
    return np.clip(np.dstack([rgb, a]), 0, 255).astype(np.uint8)


def matte(im):
    w, h = im.size
    corners = [im.getpixel((x, y))[3] for x, y in [(2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3)]]
    if max(corners) < 10:
        return im, 'alpha'
    from rembg import new_session, remove  # heavy; only when needed
    return remove(im, session=new_session('isnet-general-use')), 'rembg'


def clean(rgba):
    alpha = rgba[..., 3].copy()
    alpha[alpha < 10] = 0
    solid = alpha >= 128
    lab, n = ndimage.label(solid)
    if n > 1:
        sizes = ndimage.sum(solid, lab, index=range(1, n + 1))
        keep = lab == (1 + int(np.argmax(sizes)))
        keep = ndimage.binary_fill_holes(keep)
        # Keep the soft edge around the kept blob, drop everything else.
        alpha[~ndimage.binary_dilation(keep, iterations=3)] = 0
    rgba[..., 3] = alpha
    return rgba


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    src, dst = sys.argv[1], sys.argv[2]
    im, how = matte(Image.open(src).convert('RGBA'))
    rgba = decontaminate(clean(np.array(im.convert('RGBA'))))
    Image.fromarray(rgba).save(dst)
    print(json.dumps({'how': how}))


if __name__ == '__main__':
    main()
