#!/usr/bin/env python3
"""
Defringe a matted master (art reset, owner report on TestFlight 2.23.0:
"edges are not clear"):

    python3 -I scripts/art/defringe.py <master.png> <out -fixed.png> [--glow N] [--slab N] [--shadow A]

For a master the generator painted on BLACK, rembg keeps two things that are
not the object:

  glow   light the renderer bloomed onto the black backdrop around a lit
         edge: an opaque band of saturated yellow-orange outside the
         object's own rim (the laptop's lid, 2.23.0);
  slab   the hard shadow under the object, near-black and opaque, which on
         the app's navy reads as a dark plate under it.

Both sit on the OUTSIDE of the silhouette, so both are removed by peeling:
up to N passes, each clearing the outline pixels (alpha > 0, next to a
clear pixel) that match the rule, so the peel stops at the first pixel that
is the object (the dark bezel under a glow, the lit metal over a shadow).

  --glow N     peel saturated warm pixels (hue 10-70, saturation >= 0.35,
               value >= 0.40) for N passes. Run on the master's resolution.
  --slab N     peel dark pixels (value < --slab-value, default 0.16) for N passes.
  --slab-below F  peel the slab only below this fraction of the height (the
               shadow is under the object; a dark bezel higher up is object)
  --smooth R   keep the largest blob, fill its holes and open it by R px, so
               the glow's beads (wider than a pixel, narrower than 2R) and
               the peel's ragged steps do not stay as outline; R is a disk
  --shrink N@x0,y0,x1,y1  move the outline in by N px inside that box (master
               px). For a glow that has the rim's own colour; repeatable
  --cut x0,y0,x1,y1  clear everything left of the line (x0,y0)->(x1,y1)
               between its rows: a straight rim with glow outside it
  --clear x0,y0,x1,y1  clear a box: generator junk beside the object
  --shadow A   put back what --slab removed as a SOFT contact shadow: black,
               alpha = A x the removed area blurred, the way the clean heroes
               (coin, pill) carry theirs. Default 0 (no shadow).

Then the colour of the new outline is decontaminated: every pixel within two
pixels of the edge takes the colour of the nearest pixel four deep, mixed by
how near the edge it is, and the alpha edge gets a one-pixel feather. Run
`scripts/art/import-generated.mjs` on the result as usual, and
`python3 -I scripts/art/audit-edges.py <id>` after.
"""
import sys

import numpy as np
from PIL import Image
from scipy import ndimage


def hsv(rgb):
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    nz = d > 0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    i = nz & (mx == r)
    h[i] = (60 * ((g[i] - b[i]) / d[i])) % 360
    i = nz & (mx == g) & ~(mx == r)
    h[i] = 60 * ((b[i] - r[i]) / d[i] + 2)
    i = nz & (mx == b) & ~(mx == r) & ~(mx == g)
    h[i] = 60 * ((r[i] - g[i]) / d[i] + 4)
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    return h, s, mx


def peel(alpha, rule, passes):
    """Clear outline pixels matching `rule` for up to `passes` passes; returns the cleared map."""
    cleared = np.zeros(alpha.shape, bool)
    for _ in range(passes):
        clear = alpha < 10
        edge = (alpha >= 10) & ndimage.binary_dilation(clear, structure=np.ones((3, 3)))
        hit = edge & rule
        if not hit.any():
            break
        alpha[hit] = 0
        cleared |= hit
    return cleared


def decontaminate(rgba, band=2, depth=4):
    """Pull the outline's colour toward the object's, and feather the alpha by a pixel."""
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
    out = np.dstack([rgb, a])
    return np.clip(out, 0, 255).astype(np.uint8)


def main():
    args = sys.argv[1:]
    if len(args) < 2:
        print(__doc__)
        sys.exit(2)
    src, dst = args[0], args[1]
    opt = lambda k, d: type(d)(args[args.index(k) + 1]) if k in args else d
    glow, slab, shadow = opt('--glow', 0), opt('--slab', 0), opt('--shadow', 0.0)
    slab_below, smooth, slab_v = opt("--slab-below", 0.0), opt("--smooth", 0), opt("--slab-value", 0.16)
    rgba = np.array(Image.open(src).convert('RGBA'))
    rgb = rgba[..., :3].astype(np.float32) / 255
    alpha = rgba[..., 3].copy()
    h, s, v = hsv(rgb)
    removed_glow = peel(alpha, (h >= 10) & (h <= 70) & (s >= 0.35) & (v >= 0.40), glow) if glow else None
    # Hand cut: a glow as wide as the rim it sits on and the same colour as
    # it (the laptop's lid) cannot be told apart by colour, so the outline is
    # moved in by N px inside a box read off the master.
    for spec in [args[i + 1] for i, a in enumerate(args) if a == '--shrink']:
        n, box = spec.split('@')
        x0, y0, x1, y1 = (int(v) for v in box.split(','))
        yy, xx = np.mgrid[-int(n):int(n) + 1, -int(n):int(n) + 1]
        core = ndimage.binary_erosion(alpha >= 128, structure=xx * xx + yy * yy <= int(n) ** 2)
        region = np.zeros(alpha.shape, bool)
        region[y0:y1, x0:x1] = True
        alpha[region & ~core] = 0
    # Hand cut along a straight edge: clear everything left of the directed
    # line (x0,y0)->(x1,y1), between its two rows. For a glow band outside a
    # straight rim (the laptop lid's left edge).
    H, W = alpha.shape
    gy, gx = np.mgrid[0:H, 0:W]
    for spec in [args[i + 1] for i, a in enumerate(args) if a == '--cut']:
        x0, y0, x1, y1 = (float(v) for v in spec.split(','))
        side = (x1 - x0) * (gy - y0) - (y1 - y0) * (gx - x0)
        alpha[(side > 0) & (gy >= y0) & (gy <= y1)] = 0
    for spec in [args[i + 1] for i, a in enumerate(args) if a == '--clear']:
        x0, y0, x1, y1 = (int(v) for v in spec.split(','))
        alpha[y0:y1, x0:x1] = 0
    below = np.zeros(alpha.shape, bool)
    below[int(alpha.shape[0] * slab_below):] = True
    removed_slab = peel(alpha, (v < slab_v) & below, slab) if slab else None
    # One object, no holes, no beads: the largest blob, holes filled, opened
    # by `smooth` px so the peel's ragged steps do not become the outline.
    solid = alpha >= 128
    if smooth:
        yy, xx = np.mgrid[-smooth:smooth + 1, -smooth:smooth + 1]
        disk = xx * xx + yy * yy <= smooth * smooth
        opened = ndimage.binary_opening(solid, structure=disk)
        lab, n = ndimage.label(opened)
        if n:
            keep = lab == (1 + int(np.argmax(ndimage.sum(opened, lab, index=range(1, n + 1)))))
            keep = ndimage.binary_fill_holes(keep)
            alpha[~ndimage.binary_dilation(keep, iterations=1)] = 0
    rgba[..., 3] = alpha
    rgba = decontaminate(rgba)
    if shadow and removed_slab is not None and removed_slab.any():
        sh = ndimage.gaussian_filter(removed_slab.astype(np.float32), 6) * shadow * 255
        a = rgba[..., 3].astype(np.float32) / 255
        sa = sh / 255 * (1 - a)
        out_a = a + sa
        rgb_o = rgba[..., :3].astype(np.float32) * (a / np.maximum(out_a, 1e-6))[..., None]
        rgba = np.dstack([rgb_o, out_a * 255]).clip(0, 255).astype(np.uint8)
    Image.fromarray(rgba).save(dst)
    print(f'{dst}: glow {int(removed_glow.sum()) if removed_glow is not None else 0} px, '
          f'slab {int(removed_slab.sum()) if removed_slab is not None else 0} px')


if __name__ == '__main__':
    main()
