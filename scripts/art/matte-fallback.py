#!/usr/bin/env python3
"""
Matte fallback for generated art (art reset, style R):

    python3 -I scripts/art/matte-fallback.py <masters dir> [--dry] [--force id,id]

Run it on a batch of ChatGPT masters BEFORE `scripts/art/import-generated.mjs`.

ChatGPT returns three kinds of background: real alpha (fine), a flat colour
(white or black), and a checkerboard PAINTED into the pixels. The importer cuts
a flat or checker background by flood-filling the border colours inwards
(`clearFlatBackground`, exact colours within 10 levels). That cut fails in two
ways, both seen in the 2026-12 batches:

  1. the border is still opaque after the cut (the background is not one or
     two flat colours: a gradient, a glow, a soft shadow on black);
  2. the cut leaves a visible checker or backdrop: background-coloured pixels
     the flood cannot reach (inside a bus shelter, between spokes), or a dark
     subject on a black backdrop, where the same colour is both.

This script runs the SAME cut (a port of `clearFlatBackground`, kept in step
with it) on every master that has no `-fixed` sibling and no real alpha, and
measures both failures. When either shows, it mattes the master with rembg
(`isnet-general-use`) and writes `dlsr-<id>-fixed.png` beside it, which the
importer then prefers. Real alpha and clean cuts are left alone.

Thresholds: (1) any opaque pixel on the border after the cut; (2) more than
0.5% of the subject's opaque pixels still within the cut's tolerance of a
background colour.
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

TOL = 10
RESIDUAL_LIMIT = 0.005


def learn_background(rgb):
    """The one or two border colours the importer learns (8-level buckets, >10% of samples)."""
    h, w, _ = rgb.shape
    xs = np.arange(0, w, 7)
    ys = np.arange(0, h, 7)
    samples = np.concatenate([rgb[0, xs], rgb[h - 1, xs], rgb[ys, 0], rgb[ys, w - 1]]).astype(int)
    keys = np.round(samples / 8).astype(int)
    uniq, counts = np.unique(keys, axis=0, return_counts=True)
    order = np.argsort(-counts)[:2]
    return [uniq[i] * 8 for i in order if counts[i] > len(samples) * 0.1]


def colour_cut(rgba):
    """Port of clearFlatBackground: returns (alpha after cut, background mask, bg colours)."""
    rgb = rgba[..., :3].astype(int)
    alpha = rgba[..., 3].copy()
    colours = learn_background(rgb)
    is_bg = np.zeros(alpha.shape, bool)
    for c in colours:
        is_bg |= np.all(np.abs(rgb - c) <= TOL, axis=-1)
    labels, _ = ndimage.label(is_bg)  # 4-connected, like the flood fill
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    reached = np.isin(labels, border[border > 0])
    alpha[reached] = 0
    return alpha, is_bg, colours


def checker_components(rgb, alpha, colours):
    """Labels of enclosed checker regions still opaque in `alpha` (see checker_cut)."""
    if len(colours) != 2:
        return np.zeros(alpha.shape, bool)
    rgb = rgb.astype(int)
    first = np.all(np.abs(rgb - colours[0]) <= TOL, axis=-1)
    second = np.all(np.abs(rgb - colours[1]) <= TOL, axis=-1)
    labels, n = ndimage.label((first | second) & (alpha > 0))
    if not n:
        return np.zeros(alpha.shape, bool)
    idx = np.arange(1, n + 1)
    size = ndimage.sum(np.ones_like(labels), labels, index=idx)
    share = ndimage.sum(first, labels, index=idx) / np.maximum(size, 1)
    keep = idx[(size >= 64) & (share >= 0.2) & (share <= 0.8)]
    return np.isin(labels, keep)


def checker_cut(rgba):
    """
    The colour cut, plus the checker the flood cannot reach: an enclosed region
    of background colour made of BOTH learned colours (each at least 20% of it,
    at least 64 px) is a painted checker seen through the subject, so it goes
    too. One colour alone (snow, a white wall) is subject and stays.
    """
    alpha, _, colours = colour_cut(rgba)
    alpha[checker_components(rgba[..., :3], alpha, colours)] = 0
    return alpha


def clear_residue(master_rgba, result_rgba):
    """
    rembg keeps a checker it takes for part of the subject (a patch between
    the candle and the pot on the desk, 2026-12): clear the enclosed checker
    regions of the master's own border colours from a matted result too.
    Returns the number of pixels cleared.
    """
    colours = learn_background(master_rgba[..., :3].astype(int))
    hit = checker_components(master_rgba[..., :3], result_rgba[..., 3], colours)
    result_rgba[..., 3][hit] = 0
    return int(hit.sum())


def assess(path):
    """None when the master needs nothing, else the reason it needs a matte."""
    im = Image.open(path).convert('RGBA')
    rgba = np.array(im)
    a = rgba[..., 3]
    if np.mean(a < 10) > 0.05:  # the importer's "already transparent" rule
        return None
    alpha, is_bg, colours = colour_cut(rgba)
    edge = np.concatenate([alpha[0], alpha[-1], alpha[:, 0], alpha[:, -1]])
    if np.any(edge > 128):
        return f'border still opaque after the colour cut ({np.mean(edge > 128):.1%})'
    solid = alpha > 128
    residual = np.sum(is_bg & solid) / max(1, np.sum(solid))
    if residual > RESIDUAL_LIMIT:
        return f'{residual:.1%} of the subject is background-coloured (checker or dark-on-black)'
    return None


def matte(path, out, session):
    """
    rembg, unless it eats the subject. isnet drops the dark walls and floor of
    a diorama on black (health-modern, 2026-12), so the checker-aware colour
    cut is computed too and wins when it keeps at least 25% more of the
    picture and its border is clear. A smaller lead is a halo or a soft
    shadow, or a checker seen through glass that only rembg removes (the
    city's bus shelter: cut 1.06x, rembg clean). On a dark subject over black the cut eats
    the subject instead (a black motorbike's tyres) and rembg keeps more.
    Returns which one was written. Look at the result on the contact sheet.
    """
    from rembg import remove
    im = Image.open(path).convert('RGBA')
    rgba = np.array(im)
    by_rembg = np.array(remove(im.convert('RGB'), session=session).convert('RGBA'))
    residue = clear_residue(rgba, by_rembg)
    cut_alpha = checker_cut(rgba)
    edge = np.concatenate([cut_alpha[0], cut_alpha[-1], cut_alpha[:, 0], cut_alpha[:, -1]])
    kept_cut = np.sum(cut_alpha > 128)
    kept_rembg = np.sum(by_rembg[..., 3] > 128)
    if not np.any(edge > 128) and kept_cut > kept_rembg * 1.25:
        rgba[..., 3] = cut_alpha
        Image.fromarray(rgba).save(out)
        return f'colour cut (keeps {kept_cut / kept_rembg:.2f}x what rembg keeps)'
    Image.fromarray(by_rembg).save(out)
    return f'rembg{f", {residue} px of enclosed checker cleared" if residue else ""}'


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        sys.exit(2)
    src = args[0]
    dry = '--dry' in args
    force = set()
    if '--force' in args:
        force = set(args[args.index('--force') + 1].split(','))
    files = sorted(f for f in os.listdir(src) if f.endswith('.png') and f.startswith(('dlsr-', 'dls-art-')))
    fixed = {f.replace('-fixed.png', '.png') for f in files if f.endswith('-fixed.png')}
    session = None
    # A -fixed file made earlier (by hand, or by an older run) still gets the
    # residue pass: the master's checker must not survive in it either.
    for f in sorted(fixed):
        fixed_path = os.path.join(src, f[:-4] + '-fixed.png')
        if not os.path.exists(os.path.join(src, f)):
            continue
        master = np.array(Image.open(os.path.join(src, f)).convert('RGBA'))
        result = np.array(Image.open(fixed_path).convert('RGBA'))
        if master.shape != result.shape:
            continue
        cleared = clear_residue(master, result)
        if cleared:
            print(f'{os.path.basename(fixed_path)}: {cleared} px of enclosed checker cleared')
            if not dry:
                Image.fromarray(result).save(fixed_path)
    for f in files:
        if f.endswith('-fixed.png') or f in fixed:
            continue
        ident = f.split('-', 1)[1][:-4] if f.startswith('dlsr-') else f[len('dls-art-'):-4]
        reason = 'forced' if ident in force else assess(os.path.join(src, f))
        if not reason:
            continue
        out = os.path.join(src, f[:-4] + '-fixed.png')
        print(f'{f}: {reason} -> {"(dry)" if dry else os.path.basename(out)}')
        if dry:
            continue
        if session is None:
            from rembg import new_session
            session = new_session('isnet-general-use')
        print(f'  wrote {matte(os.path.join(src, f), out, session)}')


if __name__ == '__main__':
    main()
