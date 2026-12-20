# Art reset: plan

Owner, 2026-12-19, on a TestFlight build of 2.22.0 (screenshots in this folder):
"I don't like the assets at all, look boring and bland and cheap. Make a plan to fix all
assets and everything."

## 1. Why the art looks cheap

These causes are measured, not taken from the old docs.

1. **The geometry is programmer art.** All 94 baked assets are built by hand from
   Three.js primitives (boxes, cylinders, a few lathes) in one 1,500-line file,
   `art/game-assets-v1/source/models.mjs`. There are no textures, no bevels, no wear and
   no materials beyond flat colour. However well it is lit, a stack of boxes still reads
   as a stack of boxes. Calibrating the rig further cannot fix this.
2. **The gates lock the blandness in.** `scripts/lib/artQa.mjs` fails any asset with mean
   saturation above 0.55, so every asset ends up in the same muted teal, salmon and cream.
   The byte budgets are 28 KB for a scene and 30 KB for a hero, so detail is compressed away.
3. **The assets are too small for where they are shown.** A scene is baked at 720 x 540 px,
   but Home draws it about full width (about 1,170 px on a 3x phone). The image is
   upscaled about 1.6 times, which is why the building looks soft.
4. **The renderer is a software rasteriser.** The bake runs SwiftShader WebGL with baked
   AO. It cannot do soft global light, real shadows, glass or emissive bounce, which is
   what makes small dioramas look expensive.
5. **Three art styles sit side by side.** Clay 3D renders, the flat DiceBear avatar on a
   plinth, and thin line icons in rings (the skill cards). None of them match the others.
6. **The same asset is used for different meanings.** The Home apartment is also the
   "Underworld / Criminal" scene on Work, so crime looks like a nice flat. The 13 room
   interiors share one box room with the furniture rearranged.
7. **The assets carry no story.** The objects float alone on a dark gradient. They have
   no ground, no weather, no time of day and nothing showing the life is lived in, such
   as mess, a light on or someone home.

The screenshots also show screen-level flaws that make good art look cheap too.
Phase 4 fixes them:
- The tab bar is see-through: "Earn $500" and the card below show through it.
- Work: the top card is cut off under the header, "Criminal level 1" is shown twice
  (the hero line and the card), and "Crime Jobs (Level 1)" is title case.
- Home: the snow strip reads as cotton blobs, the avatar plinth clips the scene, and
  the "What matters now" card hides the bottom of the scene.

## 2. What "good" means here

These are our acceptance bar, judged on a device, not on a contact sheet:
- At arm's length, each scene reads as one specific place in this life: my flat at night
  with the lamp on, not "a building".
- It has one consistent style everywhere: scenes, objects, avatar and icons.
- It is rich but calm. There is real colour, but only one UI accent, and none of the
  decorative glow, shimmer or pulse rules are broken (the art carries the richness, not
  the chrome).
- It is sharp on a Pro Max at full width.
- It stays within the download budget we agree in D3.

## 3. Owner decisions (needed before Phase 1)

**D1, art direction.** Pick one; Phase 0 shows each on your real Home screen before you
commit.
- A. **Lit miniature diorama.** Today's idea done properly: modelled and textured
  miniatures with warm interior light, dusk or night sky and real shadows (Monument
  Valley or Townscaper warmth). Closest to what exists, so the cheapest migration.
- B. **Painted illustration.** A hand-painted 2D look like a picture book or Reigns, with
  scenes as paintings. It is the most "rich" and clashes least with a 2D avatar, but
  animation is limited to fades and parallax layers.
- C. **Bold flat editorial.** A Headspace or Duolingo-like flat vector style with strong
  colour blocks. It is the lightest and sharpest at any size and fits the avatar style
  as it is, but it is the furthest from "3D".

**D2, how the art is made.** Hand-written primitives are ruled out.
- 1. **AI generation with a locked style, plus cleanup** (Higgsfield or Meshy are already
  connected). It is fast and cheap per asset; consistency comes from one style sheet,
  fixed prompts and a review gate. Some assets will need several tries and hand retouching.
- 2. **A licensed asset kit** (for example a Synty POLYGON city or interior pack, about
  $40-150), rendered in Blender Cycles on CI. It is consistent and commercially licensed,
  but other games use it too, so it will look familiar.
- 3. **A freelance artist** for a style sheet plus the 10-15 most-seen assets, with the
  rest done by 1 or 2 in that style. It gives the best quality and is the slowest and
  costliest (budget your call).
- My recommendation is **A with 1**, plus 3 for the style sheet only if the Phase 0 pilot
  does not convince you.

**D3, download budget.** Today the art is about 2 MB. Sharp full-width scenes in A or B
need about 80-150 KB each, so about 6-10 MB for everything. Options: accept about 10 MB,
or keep the heaviest scenes as on-demand downloads.

**D4, avatar.** Either keep DiceBear and restyle the plinth and lighting to match, or move
to an avatar drawn in the chosen style. A new avatar is a big job: faces, ageing, save
format, and see v39 in CLAUDE.md before touching catalog order.

## 3a. Owner answers (2026-12-19)

- **D1:** the pilot tries **A, lit miniature diorama** and **C, bold flat editorial**. You
  pick one on TestFlight.
- **D2:** the art is made **with ChatGPT image generation, driven in your Chrome** (Claude
  in Chrome with your ChatGPT sign-in), using one locked style prompt per direction. The
  prompts live in `tasks/art-reset/prompts.md`, so every asset can be regenerated in the
  same style.
- **D3: keep the app small.** Only the most-seen scenes ship in the binary. Everything
  else downloads on demand and falls back to today's asset until it has arrived.
- **D4:** keep today's avatar faces and restyle the plinth and light to match.

## 3b. Direction chosen (2026-12-19)

**Style A, lit miniature diorama.** The owner picked it from the pilot sheets
(`pilot-A-diorama.jpg` vs `pilot-C-flat.jpg`), so the TestFlight switch in Phase 0 is no
longer needed.

What follows from it:
- **No new glow masks.** AI images have no part ids, and the windows and lamps are
  already lit in the art. The glow-mask animation is retired for the new assets.
- **Hotspots are drawn by hand.** For each new scene they are rectangles over the image,
  checked on the contact sheet, replacing `sceneHotspots.generated.ts` entries.
- **Every object prompt says "generic design, no brand".** The pilot phone came out
  looking like an iPhone.
- **A background is cut out when it is not transparent.** ChatGPT sometimes returns a
  white or checkered background; those are cut out with rembg before import, and the art
  QA checks the alpha.

## 3c. Realism (2026-12-19)

After the first two batches, the owner asked for a more realistic look that matches
across all assets and with the app. He picked **style R, a realistic scale model**
(`compare-realism.jpg`, option 2) over the miniature look. Batches 1 and 2 are redone
in R; the style block is in `prompts.md`. Consistency comes from one chat for every
asset, the same slab, camera, light and scale, and the app's navy as the review
background.

## 3d. Masks and hotspots after all (2026-12-19)

§3b said the new scenes would get no glow masks and hand-drawn hotspots. On wiring the
34 style-R scenes in, the masks were kept instead, because Home's hotspots, the clinic's
pulse and every stage's lit-part cue already read them: `scripts/art/derive-masks.mjs`
derives each registered part from the new image (by colour inside a search box written
down per scene) and `node scripts/gen-mask-bounds.cjs` turns them into the hotspot table.
Check `masks-R-contact.jpg` after every re-import. Scenes ship at 1080x810 q70 (class
`scene-r`), 4,299 KB for the 34.

## 4. Phases

Every phase is one PR with the usual gates and a device check by you before merge.

**Phase 0, pilot (about 1 week).** Make the Home scene (the apartment and the house for
your current home), the Work crime scene and three objects (briefcase, phone, coin) in
each candidate direction. Put them on a dev-only switch so you can flip directions on
TestFlight. You pick D1 and D2 on the device. Nothing else changes.
The deliverables are a style sheet (palette, light, camera, materials, do and don't),
the prompt or recipe file, and the pilot assets.

**Phase 1, pipeline and gates.**
- Replace the saturation cap with a palette check against the style sheet (in or out of
  the palette, not "dull enough").
- Set new size classes so a scene ships at its display width at 3x.
- Set byte budgets from D3.
- Make a new bake or import path for the chosen method, keeping the manifest, the
  mask format (glow parts still light up) and `art:qa`.
- Keep the old assets until each one is replaced, so nothing is ever missing.

**Phase 2, the screens people see most.**
- Home: one scene per housing tier, a time-of-day sky and a household.
- Work: a distinct scene per career family, including a real underworld scene.
- The moment scenes and the onboarding paths.
- These come to about 20 assets that make up most of the screen time.

**Phase 3, everything else.** Replace the remaining about 70 objects and interiors, plus
the season strips, vehicles, luxury, pets and business scenes. Every interior gets its
own room instead of one box room with the furniture moved around. Replace the line icons
in the skill cards with objects in the same style.

**Phase 4, screen polish.**
- Make the tab bar opaque (or properly blurred).
- Fix the Work header overlap and the doubled "Criminal level 1".
- Change title case to sentence case.
- Let the Home scene sit fully above the card.
- Rework the avatar plinth to fit D4.

**Phase 5, sweep and release.**
- Contact sheet and device screenshots of every screen.
- A rerun of the screenshot and ASO assets, since the store screenshots show the old art.
- A version bump and TestFlight.

## 5. What stays the same

- Save format: art is not saved, except the avatar indices (D4).
- The glow-mask contract and the `cue()` and Reduce Motion rules.
- One accent colour, plain copy, and the rule that a mask never adds a decorative glow
  the owner banned.

## 6. Risks

- **AI style drift across about 90 assets.** Mitigation: one style sheet, fixed seeds and
  prompts in the repo, and a contact-sheet review per batch.
- **Licences.** Mitigation: use only generators and kits whose terms allow commercial
  use, and record the source per asset in the manifest.
- **App size.** Mitigation: D3, WebP at measured quality, and on-demand packs if needed.
- **It takes weeks, not days.** Mitigation: Phase 2 alone changes how the app feels, and
  each phase ships on its own.

## 7. Status and remaining batches (2026-12-19)

- **PR #315:** the 34 style-R scenes, with masks derived from the art, the new QA class
  and the studio-night budget at 5,530 KB. The owner says "looks really good".
- **Batch O, running in ChatGPT:**
  - 55 objects (sofa ... gym-bag), the recycling scene and the four season strips;
  - a regenerated city master, because the first one has a checkerboard in the bus shelter.
- **Batch X, queued after O:**
  - 5 unique legacy scenes in `assets/images/scenes` (contacts-, health-, work-food-,
    work-office- and work-study-modern). The other 16 files there duplicate the studio-night
    ids, so the code should point to the studio-night files instead of keeping copies.
  - 14 vehicles, replacing the real-brand `_final` cutouts.
  - 12 luxury items (`luxury-v2`).
- **Batch O and X, imported (2026-12-20, branch `claude/art-reset-objects`, stacked on #315):**
  - 49 heroes in the new `hero-r` class (512x512, q70, alpha q70: 875 KB against the
    bake's 951 KB), masks re-derived (`masks-objects-R-contact.jpg`). Not imported: `card`
    (WalletDeck crops a FRONTAL slab and its chip by pixel rects; the new master is angled:
    needs a straight-on regeneration), and `sofa`, `chair`, `plant`, `coffee-table`,
    `cold-wallet` (no screen requires them; the masters are kept).
  - Season strips at 1080x270 (`strip-r`), `work-recycling`, and `city` from the city-v2 master.
  - Vehicles: the art the app DRAWS is `assets/images/life-family-v1/vehicles` (CarOnPlinth,
    CatalogArt), not `assets/images/Vehicles`. The 14 cars and motorcycles there are now
    transparent 512 px style-R renders on one ground line. The real-brand
    `assets/images/Vehicles/*_final.webp` cutouts are GONE: `lib/vehicles` required them as
    `image`, nothing read it, and every build shipped them (470 KB). `light_jet` and
    `utility_helicopter` keep their old opaque art (pending).
  - Luxury: 10 of 12 `luxury-v2` lots at 1024x512, transparent, on the card's art canvas.
    Pending (old art kept): `racehorse`, `rare_watch_collection` (no masters yet).
  - `assets/images/scenes` and `assets/images/home`: their only consumer, `SceneCard`, was
    not reachable from the app (only tests imported it, to assert it was absent), so it was
    deleted with both folders. The five new legacy masters (contacts-, health-, work-food-,
    work-office-, work-study-modern) are therefore not imported; they are ready if a screen
    wants them.
- **The last five (2026-12-20, branch `claude/art-reset-last5`):** `racehorse` and
  `rare_watch_collection` (luxury-v2, 1024x512; luxury-v2 is now 12 of 12 style R; rembg dropped
  the horse's paddock ground), `light_jet` and `utility_helicopter` (vehicles, 512 px on the
  shared ground line; `VEHICLE_GROUND_LINE` re-measured to 0.87 for both, the opaque art was
  0.80 / 0.72), and `card` from a straight-on master (WalletDeck's `SLAB` 57/138/399x236 and
  `CHIP` 97/211/58x50 re-measured; its `edge` mask comes from a new `rim` rule in
  derive-masks). Every shipped studio-night hero, vehicle and lot is now style R. The importer
  now zeroes alpha below 10 before trimming: rembg's faint haze reached the canvas edges and
  shrank the fit (the card came out 372 instead of 400 px wide). Sheet:
  `last5-R-shipped-contact.jpg`, masks `masks-card-R-contact.jpg`.
- **Matte fallback:** `scripts/art/matte-fallback.py` runs before the importer. It applies the
  importer's own colour cut to every master without real alpha and mattes it with rembg
  (`isnet-general-use`) when the border stays opaque or more than 0.5% of the subject is
  background-coloured (a checker seen through glass, a dark subject on black). When rembg eats
  more than the cut keeps (a dark diorama on black: health-modern) the checker-aware colour cut
  wins. Every matted result, and every existing `-fixed` file, also gets enclosed checker
  regions of the master's own border colours cleared (the desk's patch between candle and pot).
  In batch O it caught all 5 masters ChatGPT returned painted (city-v2, health-modern, laptop,
  v-cruiser_motorcycle, work-recycling) and the 5 earlier hand-fixed ones.
- **Kept for now:** pets (life-family-v1), achievement-v2, AppIcons, rewards, media-v2 and
  Main_Menu. These are detailed illustrations or UI, not the cheap procedural set.
- **Unused folders:** `Real Estate` and `death` were deleted (batch O). `luxury` is NOT
  unused: `scripts/lib/storeFrameSystem.mjs` composites its plates into the App Store frames
  and `__tests__/tooling/storeFrameClaims.test.ts` checks they exist. It never ships in the
  binary; retire it with the Phase 5 store rerun.
