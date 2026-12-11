# studio-night calibration (rig `studio-night@1`)

Calibrated on 2026-12-11 against the bake proof (ASSETS.md §3, `tasks/immersive/evidence/*.before-after.jpg`)
and the concept frames (`concept-home.jpg`, `concept-next-week.jpg`: the room, the keys and the
briefcase thumb). Calibration set: the four proof assets (room, business-restaurant, business-bank,
briefcase) plus keys. Signed off for mass baking with the numbers below.

## Verdict

The final rig matches the concept room and the proof within what the eye and the numbers can tell
apart, and it fixes two of the proof's open issues (weak key shadow, cool interior walls). All five
assets pass `npm run art:qa`: saturation 0.21-0.48 (cap 0.55), alpha and mask registration clean,
bytes inside the class budgets.

- `calibration/progression.jpg`: proof, t0, t1, t2, final and the concept crop, for the room and the briefcase.
- `calibration/<id>.final.jpg` for room, business-bank, business-restaurant, briefcase, keys: the v1
  render on a card, the night bake on a card, the bake with its glow mask tinted `#168BFF` on the bare
  canvas (a stand-in for Stage 4's runtime glow), and a 104 pt thumbnail of each.

## Final rig numbers

| Part | Value |
|---|---|
| Tone mapping | ACES filmic, exposure 1.2, sRGB output |
| Key | `#FFE3C2`, 3.4, camera-relative right -1.2 / up 1.7 / toward 0.3 (x radius x 4); PCF soft shadow, radius 3, 2048 map; ground shadow opacity 0.4 |
| Fill | `#F2E8DC` (neutral-warm), 1.3, right 1.0 / up 0.2 / toward 0.6 |
| Rim | `#8FB8FF`, 2.2, right 0.7 / up 0.9 / behind 1.2 |
| Fresnel edge | `#7FB2FF`, pow 4, strength 0.26 (injected into MeshStandardMaterial) |
| Ambient | hemisphere `#E2E6FF` / `#2A2440` 0.7; RoomEnvironment PMREM 0.3 (blur 0.04); metals env x2.6 at roughness 0.34; non-metals env x0.5, roughness capped at 0.6 |
| AO | 64 cosine-weighted hemisphere directions, shadow accumulation; strength 0.7, gamma 1.2, blur 2.2 output px |
| Contact shadow | ground occlusion from the AO passes, opacity 0.6, blur 4 output px, radial falloff 0.8 |
| Base-tone lift | plinths (`foundation`, `display-plinth`, `street-base`) to slate `#2A3A4F`; chalk `#E8E0D0` to `#F0E6D2`; cream `#FAF3DF` to `#F6EBD3`; dark `#293D43` to `#24333F` |
| Grade | identity (saturation 1.0, lift 0); not needed once tone mapping was right |
| Output | rendered at 2x the class size, Lanczos down to @3x class pixels, WebP q85 / alpha q95 |
| Cameras | scene: ortho iso from (6, 4.8, 7), subject 86% of the limiting side. hero: ortho 3/4 front, azimuth 32, 20 degrees down, 78%. collectible: frontal, 8 degrees down, 80% |

## What changed and why

**t0: Khronos Neutral tone mapping, exposure 1.05, proof lights.** The first cut swapped ACES for
Neutral to keep the cream walls from going grey. It did the opposite of what the art bible wants:
Neutral keeps the authored palette at full saturation, so oak floors went orange, walls tan, and the
room dropped from luminance 177 (proof) to 156. The briefcase measured **0.615 mean saturation, over
the 0.55 cap**; the QA script would have failed it. Rejected.

**t1: back to ACES, exposure 1.2.** ACES rolls off the highlights and pulls saturation down where it
matters (room 0.216, briefcase 0.479), and the room landed on the proof's look. Two proof issues were
still visible: the side wall that faces away from the key read grey, and the left wall threw a long
shadow across the floor that the concept frame does not have.

**t2: key up 1.5 to 2.0, fill 1.0 to 1.3.** A steeper key shortened the wall shadow, and a stronger
neutral-warm fill lifted the wall facing away from the key to off-white (room luminance 182). This
overshot: the key shadows under the bed and the counters nearly disappeared, which was the proof's
other complaint ("key shadows softer and weaker than v1").

**t3 / final: key up 1.7, ground shadow opacity 0.3 to 0.4.** The middle elevation keeps a readable
shadow under the bed, chairs and counter without the wall shadow flooding the floor. Final numbers:

| Asset | v1 sat / lum | proof sat / lum | final sat / lum | final WebP | proof WebP |
|---|---|---|---|---|---|
| room | 0.237 / 196 | 0.198 / 177 | 0.210 / 182 | 26.8 KB | 23.0 KB |
| business-bank | 0.236 / 190 | 0.209 / 173 | 0.222 / 176 | 24.2 KB | 20.7 KB |
| business-restaurant | 0.244 / 191 | 0.212 / 173 | 0.223 / 177 | 24.0 KB | 20.5 KB |
| briefcase | 0.515 / 154 | 0.470 / 147 | 0.479 / 144 | 18.2 KB | 18.2 KB |
| keys | 0.521 / 157 | 0.425 / 161 | 0.431 / 160 | 27.5 KB (512 sq) | 23.6 KB (720x540) |

Mean HSV saturation and luminance over opaque pixels (alpha > 200), the asset audit's measure. The
concept-home room crop measures saturation 0.169 and luminance 166 over its lit pixels (L > 100),
against the final room's 0.191 / 192 on the same filter (the proof: 0.181 / 185). Saturation is
within 0.02. The bake is brighter than the mockup on purpose: the concept frame is a composite
with the room under a dark scrim, and the runtime ambient and scrim (Stage 4) darken it on screen,
while a bake that starts dark cannot be lifted without going grey.

Smaller fixes found during calibration:

- **Lamp mask was empty.** The desk lamp's `diffuser` disc sits under the shade and is invisible from
  the iso camera. The `lamp` kind now covers `diffuser` and `shade`. Found by the QA registration
  check ("lit 0"), which is the reason that check fails an empty mask.
- **Mask bytes.** Lossless masks put the `business-bank` union at 2.9 KB, over the 2 KB budget. Masks
  are now lossy WebP with alpha quality 30 (RGB is constant white): 1.9 KB, edges still clean at 3x zoom.
- **Changes from the proof's numbers** besides the ones above: fresnel strength 0.32 to 0.26 and rim
  2.6 to 2.2 (the proof's clay briefcase carried a lilac outline; it still has a faint one, enough to
  separate the silhouette at 104 pt), hemisphere 0.75 to 0.7, metal env 2.8 to 2.6, fill colour
  `#EBE4F0` to `#F2E8DC` (the lavender fill is what turned the proof's interior walls cool), and
  chalk/cream lifted a step further than the proof's remap.

## Not done here, and known limits

- Detail is still the v1 primitive level. The rig lifts it; it does not make a toy sofa premium.
- Hero objects have no plinth. The art bible's generated-art template mentions a small slate plinth;
  the concept's briefcase thumb has none, so the rig only draws the contact shadow. A plinth, if
  wanted, belongs in models.mjs as geometry, not in the rig.
- Software WebGL (SwiftShader) is the slow path. A GPU or Blender/Cycles bake would allow more AO
  directions; the numbers above are what 64 directions buys.
