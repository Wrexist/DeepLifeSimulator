# Edge audit (TestFlight 2.23.0: "edges are not clear")

`python3 -I scripts/art/audit-edges.py --sheet --name=<prefix>` writes these sheets. One row per
asset: on the app background `#14243F`, on the dark navy `#0B1424`, its worst outline crop at 3x
(nearest neighbour), and its masks tinted over it.

- `before-*.jpg`: origin/main at 37779bbc (release 2.23.0), 54 of 90 assets failing (the laptop's glow, and 99 of 100 masks hard-edged, 55 holed).
- `after-*.jpg`: this branch, 0 failing.

What failed and what was done:

| Asset | Before | After | Fix |
|---|---|---|---|
| `laptop` | glow 5.68%, darkedge 67.5% (advisory) | glow 0.00%, darkedge 0.0% | re-matted from `dlsr-laptop-fixed.png` with `scripts/art/defringe.py` (below), re-imported, mask re-derived |
| `phone` screen mask | holes 4.92%, blocky 100% | holes 0%, blocky 0% | new `quad` rule: the screen polygon, supersampled, 1.2 px edge |
| 53 more assets' masks (100 masks) | holes up to 63.2% (55 masks over 1%), blocky up to 100% (99 over 25%) | every mask holes 0%, blocky 0% | `derive-masks.mjs`: hole fill (not on the `edge` ring), Gaussian 1.2 px coverage edge, clipped to the image |

The laptop's yellow bloom has the lid rim's own colour, so it could not be peeled by colour; the
lid's left edge is a straight cut along the rim, read off the master (coordinates in master px,
1254x1254):

```sh
python3 -I scripts/art/defringe.py dlsr-laptop-fixed.png out/dlsr-laptop-fixed.png \
  --glow 4 --cut 84.5,327,161,800 --shrink '5@40,240,170,330' --clear 0,790,166,1100 \
  --slab 80 --slab-value 0.24 --slab-below 0.64 --smooth 4 --shadow 0.35
node scripts/art/import-generated.mjs out --only laptop
node scripts/art/derive-masks.mjs laptop && node scripts/gen-mask-bounds.cjs
```

Every other image was reviewed on the sheets at 1x and 3x and has no fringe, slab or checker
left; the only `glow` scores above the limit are the three season strips' sunlit grass and leaves
(`ACCEPTED` in the script).
