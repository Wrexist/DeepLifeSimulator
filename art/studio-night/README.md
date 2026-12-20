# studio-night: the one bake rig

Every Three.js render in the immersive program goes through this folder
(tasks/immersive/audit/ASSETS.md §4). The geometry stays in
`art/game-assets-v1/source/models.mjs`, which is imported here and never copied.

| File | Role |
|---|---|
| `rig.mjs` | The rig: every light, tone mapping, AO, contact shadow, material lift, camera rule and glow-part list. Plain data. Change numbers here and record why in `CALIBRATION.md` |
| `manifest.json` | One entry per asset: `id`, `model` (catalog id in models.mjs), `view` (camera rule), `class` (size class), `parts` (glow kinds that get masks), optional `camera` override, optional `pending: true` for an asset declared before it is baked |
| `stage.html`, `stage.mjs` | Browser half: builds the model, lights it, returns beauty, AO and mask passes |
| `composite.mjs` | Node half: AO, contact shadow, grade, mask conversion |
| `bake.mjs` | The driver behind `npm run bake` |
| `calibrate.mjs` | Review boards (v1 vs night vs tinted mask) into `calibration/` |
| `contact.mjs` | `npm run bake:contact`: `out/CONTACT.jpg` (every asset, labelled, on `#071321`) and `out/CONTACT-masks.jpg` (each mask tinted over its image). Look at these after every bake |
| `out/` | Baked outputs plus `index.json` (rig version, bytes, sha256 per file) |

## Run

```sh
npm run bake:install                     # once: three, playwright, sharp into art/studio-night/node_modules
npm run bake                             # every manifest asset
npm run bake -- room,briefcase           # a subset
npm run bake -- room --out /tmp/x --png  # elsewhere, plus supersampled PNG masters in <out>/masters
npm run art:qa                           # the QA gate (CI runs it on art/ changes)
```

The bake runs headless Chrome with software WebGL (SwiftShader), like
`art/game-assets-v1/source/build.mjs`. It uses `/usr/bin/google-chrome` when present,
`CHROME_PATH` if set, otherwise Playwright's own Chromium (`npx playwright install chromium`).
On the 2-CPU box, a scene takes about 8-9 s and a hero 4-5 s. AO is 85% of that.

## Outputs and the mask format

For an asset `<id>` with glow parts, for example `room` with `window, screen, lamp`:

- `out/<id>.webp`: the rest state. Transparent background, size from its class (@3x pixels).
- `out/<id>.mask.<part>.webp`: one per glow kind. **White RGB everywhere, alpha = that part's
  coverage**, occluded exactly as in the image and registered pixel for pixel with it.
- `out/<id>.mask.webp`: the union of all its parts, same format.

The format is chosen so Stage 4 needs no shader. In React Native, put the mask over the image in
the same frame and give it `tintColor`: tint replaces the white and keeps the alpha, so
`<Image source={mask} tintColor={accent} />` is the lit part, and a blurred copy of the same image
behind it is the outer glow. Opacity and scale animate on the native driver. Use the per-part file
when the meaning is per part (window = home, screen = job or study, lamp = a close bond, vault = the
bank) and the union for "the whole object is active". Assets with no glow parts ship no mask.

Glow kinds and the node names they cover are in `rig.mjs` `GLOW_PARTS` (window, screen, lamp,
vault, led, clasp, for the Stage 3 heroes chip, edge, gem, seal, candle, and since Immersive 2 Stage D inlay, mic,
camera, backdrop). A new model can also name a part `emit-<kind>-...`. The bake fails if the
manifest asks for a kind the model does not have.

## Size classes and budgets

The classes live in `scripts/lib/artQa.mjs` (`SIZE_CLASSES`) so the bake and the gate read one
table:

| Class | Pixels | WebP | Image budget | Mask budget (each) |
|---|---|---|---|---|
| scene | 720x540 | q85, alpha q95 | 28 KB | 2 KB |
| hero | 512x512 | q85, alpha q95 | 30 KB | 2 KB |
| collectible | 384x384 | q80, alpha q95 | 40 KB | 2 KB |
| strip | 720x180 | q80, alpha q95 | 14 KB | 2 KB |
| scene-r | 1080x810 | q70, alpha q90 | 204 KB | 6 KB |
| hero-r | 512x512 | q70, alpha q70 | 50 KB | 2 KB |
| strip-r | 1080x270 | q70, alpha q70 | 52 KB | 2 KB |

`scene-r`, `hero-r` and `strip-r` are the art reset's generated art (below), not bake classes.
`hero-r` has the same pixel size as `hero`, so the studio-night budget reads each file's class
from the manifest. New scene imports use alpha q70 too (the 34 scenes of #315 are still q90).

Masks are lossy WebP with alpha quality 30: the RGB is constant white (re-whitened after the resize,
which otherwise turns clear pixels black and makes the encoder pay for the shape twice), so only alpha costs bytes, and
the runtime blurs the edge anyway. Lossless measured 2.9 KB for the `business-bank` union.

## The QA gate

`npm run art:qa` checks every file in `out/` against the manifest: pixel size, alpha coverage
(at least 10% clear, 3% solid, clear corners), mean HSV saturation of opaque pixels <= 0.80 (a
sanity ceiling for a broken file since the art reset; it was a 0.55 style cap that forced the muted
look the owner rejected), each mask non-empty and inside the image's alpha (<= 1% of lit mask
pixels outside), and bytes. A manifest entry with no image FAILS unless it carries `"pending": true` (then it is listed, not failed); a file no entry
explains fails. `--all` prints passing rows too. The checks are unit-tested in
`__tests__/tooling/artQa.test.ts`; CI runs the gate in `.github/workflows/art-qa.yml`.

Nothing in `out/` ships until code `require()`s it (Stage 4 onward). Masters (`--png`) and
`node_modules/` are gitignored.

## What is in the manifest

58 assets: the 34 v1 models re-baked (room and home gained a window-sill candle, the death
moment's one lit region; work-lost-items was rebuilt so the keys lie flat and the magnifier is one
object), plus the Stage 3 heroes from `heroCatalog` in `models.mjs`: card slab (frontal, blank face
for the RN gradient), wallet, coin, coin stacks, cold wallet, gem, two gem piles, pill, pill bottle,
phone, diploma, grad cap, book stack, server rack, the portrait plinth (round and wide), a memorial
with a candle, and the house-exterior kit (studio walk-up, condo, suburban, townhouse, penthouse,
mansion). Heroes carry a contact shadow only, no plinth. In the condo and the walk-up only the
player's own floor is a `window`; the rest are `pane`, so "lights on" means this home.
`heroCatalog` is separate from `catalog` so the v1 GLB build is unchanged.

The manifest now holds 87 assets. Immersive 2 Stage B added 7: `room-shared` and `room-bedsit` (the two cheapest rentals,
same four parts as `room`), `office-exec` (the corner office, the top tier of the default workplace),
and four `season-*` ground strips in the `strip` class (720x180, no parts, framed frontally by a
manifest `camera` override). Every house exterior now also carries `screen` (a study window,
`emit-screen-study`) and `lamp` (a living-room window, `emit-lamp-living`), picked per pane by the
`pick` option of `windows()` in models.mjs, so the render is unchanged and only the masks moved.
Stage B (B3) then added 2 more, for the household's vehicle on Home's plinth: `car-sedan` (a compact
sedan) and `motorbike`, both ORIGINAL generic models with no badge, grille logo or brand cue, hero
class, one `lamp` part each (headlights, and on the car the cabin glass as the interior light), named
`emit-lamp-*`. They replace nothing: the photographic `lib/vehicles` `_final` cutouts are still
required by the vehicle catalogue and the store-frame scripts.

Immersive 2 Stage D added 6 (93 in all). Five Market possessions as ORIGINAL, badge-free heroes, one
lit part each where light means "this is yours": `bicycle` (headlamp, `lamp`; wheels are dark discs,
not wire spokes, and the camera fill is 0.72, both to stay inside the 30 KB hero budget), `guitar`
(rosette and strings, the new `inlay` kind), `suit-hanger` (a jacket on a valet stand; buttons and tie
clip, `clasp`), `passport` (embossed seal, `seal`) and `gym-bag` (a holdall with a membership fob,
`chip`). And `creator-desk`, a scene for YouVideo and Streaming whose gear each has its own kind so
each lights when owned: the PC (monitor and tower glass, `screen`), the softbox (`lamp`), the boom
mic (`mic`), the webcam (`camera`) and the green screen (`backdrop`). Its desk is built in place,
not with `desk()`, which carries a laptop screen and a lamp shade that would leak into those masks.
The same stage shipped the Stage 5 `destination-cafe` and `destination-lounge` bakes unchanged.

Immersive 2 Stage E added 1 (94 in all): `travel-map`, the Travel app's world map (IM4-02). A
plate of water with the land raised on it as a stylised 90 x 45 pixel grid (4 degrees of longitude
by 3 of latitude per cell), rasterised once from public-domain Natural Earth land outlines and kept
as plain rows in `models.mjs` (`MAP_GRID`, `travelMap`). Scene class, framed square to the plate
(azimuth 0, elevation 58, fill 0.96) so a lon/lat maps to the image by one affine step; no glow
parts, because the app draws the pins (lit = visited). `lib/travel/mapCoordinates.ts` carries the
same grid and camera numbers: change them together.

After any bake that changes a shipped mask, run `node scripts/gen-mask-bounds.cjs`: it rewrites
`lib/home/sceneHotspots.generated.ts` (normalised alpha bounds of every shipped mask, with a sha256
per file that `__tests__/tooling/maskBounds.test.ts` checks).


## Generated art (art reset, 2026-12-19)

The owner rejected the baked look as cheap (`tasks/art-reset/PLAN.md`). 34 scenes are now
generated photoreal scale models (style R, `tasks/art-reset/prompts.md`): the 33 baked scenes
except `work-recycling` and `travel-map`, plus `work-underworld` (the Work tab's crime scene,
which used to borrow `city`). Their manifest entries carry `"source": "generated"`,
`"class": "scene-r"` and the PNG master's name; the bake skips them and their old outputs
left `out/`. The pipeline:

```sh
node scripts/art/import-generated.mjs <masters dir>   # cut, fit, 1080x810 WebP q70 into assets/images/studio-night
node scripts/art/derive-masks.mjs --sheet             # the registry's masks, from the images; tasks/art-reset/masks-R-contact.jpg
node scripts/gen-mask-bounds.cjs                      # the hotspot table
npm run art:qa                                        # checks generated files where they ship
```

A generated image has no part ids, so `derive-masks.mjs` finds each part by colour inside a
search box written down per scene (`HINTS`): a lit window, a night window, a screen, an LED. Where
the image shows the thing but not a light (an unlit monitor), the box itself is the mask and the
script says so. Same mask format as the bake, minus the union `<id>.mask.webp`, which nothing ships.
Look at the contact sheet after every run.

Batch O (2026-12-20) did the same for the objects: 49 heroes in `hero-r` (`card` followed from a
straight-on master, with WalletDeck's SLAB / CHIP rects re-measured and its `edge` mask from the
`rim` rule; `sofa` has a master but no screen requires it), the four
season strips in `strip-r`, `work-recycling`, and a new `city` master. Heroes keep the bake's
frame (fit inside 0.1094-0.8906 of the canvas, centred), and the plinths and Home's car and
motorbike stand on the baked bottom edge, so the layouts tuned on the bakes still land. Their
masks come from the same `derive-masks.mjs` HINTS (review sheet
`tasks/art-reset/masks-objects-R-contact.jpg`). Before importing a batch, run
`python3 -I scripts/art/matte-fallback.py <masters dir>`: it mattes, with rembg, every master
whose painted background the importer's colour cut would not remove cleanly (see the script).

Edges (TestFlight 2.23.0, "edges are not clear"). After an import, run
`python3 -I scripts/art/audit-edges.py --sheet` and look at the sheets it writes to
`tasks/art-reset/edge-audit/`: every asset at 1x on `#14243F` and `#0B1424`, its worst outline
at 3x, and its masks. It gates the generator's yellow bloom kept on an outline (`glow`) and
holed, hard-stepped or misregistered masks; it reports, without gating, hard dark bottom edges
(a kept shadow plate) and haze. A rim light and a matte fringe are not separable by colour
(the script says why), so the sheet is the review. A master whose bloom or shadow plate
survived rembg goes through `python3 -I scripts/art/defringe.py` (peel, hand cuts, soft
shadow; the laptop's line is in `tasks/art-reset/edge-audit/README.md`) before the import.
Derived masks are hole-filled and edged with a 1.2 px Gaussian, and a screen seen at an angle
is a `quad` (the phone's).
