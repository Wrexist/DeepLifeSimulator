# Art reset: locked prompts

Every asset is made in ChatGPT image generation from **one style block plus one subject
line**. To regenerate or add an asset, paste the style block unchanged, then the subject.
Never edit a style block for a single asset: change it here, and re-run the batch.

## Style R: realistic scale model (CHOSEN 2026-12-19)

The owner picked this over style A on `compare-realism.jpg`. Every scene and object uses
it. All assets are made in ONE ChatGPT chat, so earlier images anchor the style, and every
prompt starts with "exactly the same style, camera, lighting and slab as the first
building".

```
STYLE (keep exactly): a photorealistic architectural scale model for a premium mobile
life-sim game, shot like a real museum-quality miniature under studio lighting. Realistic
real-world proportions (not chunky or toy-like), fine detail: real brick mortar, window
frames with glass reflections, weathered paint, actual plants, thin snow with real texture.
Isometric three-quarter camera from about 30 degrees above. The model sits on a thin dark
slate slab with softly rounded corners, the same slab shape for every asset. Blue-hour
lighting: deep cool navy ambient, warm 2700K interior light with physically correct
falloff, soft realistic contact shadows, subtle cool rim light. Natural, believable
colours, no oversaturation. No text, no logos, no people, no watermark. Real transparent
background (alpha, no checkerboard, no white, no black).
```

Objects use the same block with "single object, no slab, soft contact shadow only" and
"generic design, no brand".

## Style A: lit miniature diorama (pilot, not chosen)

```
STYLE (keep exactly): A handcrafted miniature diorama for a premium mobile life-sim game.
Isometric three-quarter view from about 30 degrees above, one self-contained vignette sitting
on a thick rounded-edge base. Tactile materials with real surface detail: painted plaster,
brick, wood grain, brushed metal, fabric, glass, small bevels on every edge, slight wear.
Blue-hour lighting: deep cool navy ambient light, warm 2700K light glowing from windows
and lamps, soft contact shadows, a thin cool rim light. Harmonious rich palette: deep navy,
warm amber, terracotta, sage green, cream, with one saturated focal colour. Lived-in
details that tell a story. Crisp focus everywhere, no tilt-shift blur. No text, no
letters, no logos, no people, no watermark. Transparent background, subject centred with
generous empty margin on all sides.
```

## Style C: bold flat editorial

```
STYLE (keep exactly): A bold flat editorial illustration for a premium mobile life-sim game.
Isometric three-quarter view, clean geometric shapes, no outlines, flat colour blocks with
exactly one shadow plane and one highlight plane per form, very subtle paper grain. Fixed
palette only: deep navy #0B1B33, ink blue #16305C, electric blue #2F6BFF, coral #FF7A59,
sunflower #FFC94A, mint #6FD3B0, off-white #F4EFE6. Night scenes use navy and ink blue with
sunflower light shapes for windows and lamps. Simple, confident, readable at small size,
with one storytelling detail. No text, no letters, no logos, no people, no watermark.
Transparent background, subject centred with generous empty margin on all sides.
```

## Pilot subjects (Phase 0)

| id | Replaces | Shape | Subject line |
|---|---|---|---|
| `home-studio` | `house-studio` / `city` on Home | 4:3 landscape | SUBJECT: a narrow three-storey brick walk-up apartment building at night, one top-floor window warmly lit with a plant on the sill, a bike leaning by the green front door, a bench and a streetlamp on a short pavement, light snow on the roofs |
| `work-underworld` | `city` reused on Work (Criminal) | 4:3 landscape | SUBJECT: a narrow back alley at night behind a closed shop, a roller shutter half open with warm light underneath, a dumpster, wet cobbles reflecting one flickering neon-less lamp, a fire escape, a duffel bag left by the door |
| `briefcase` | `briefcase` | square | SUBJECT: a worn tan leather briefcase with brass clasps, standing upright |
| `phone` | `phone` | square | SUBJECT: a modern smartphone lying at an angle, its dark screen softly lit with a warm glow |
| `coin` | `coin` | square | SUBJECT: a single thick gold coin standing on its edge, embossed with a simple star |
