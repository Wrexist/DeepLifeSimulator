# ASSETS: art inventory, coherence verdict, bake proof, art bible

Auditor: ASSETS (design swarm, 10 Dec 2026). Repo read-only; everything here lives under
`/home/claude/swarm/design/`. Numbers come from `assets/tools/inventory.py` (pixel analysis,
output in `inventory.json`) and `scripts/lib/assetBudget.js` (`measureAssets`).

Contact sheets (every family on the real canvas `#071321`, inside a `#102235` card):
- `assets/00-all-families-overview.png`: one row per family, side by side. Start here.
- `assets/sheets/<family>.png`: one sheet per family, up to 48 tiles each.

Shipped image payload today: **402 images, 33.7 MB** (webp 32.2, png 1.5) against the 45 MB
ratchet, so there is **11.3 MB of headroom**. 39 files in `assets/` are unreferenced and do not ship.

---

## 1. Inventory

"Light" means the share of opaque pixels with luminance above 215, which is how a white floor or
paper slab shows up. "Lum" is the mean luminance of opaque pixels (0-255). Lighting was checked by eye
on the sheets, backed by a luminance-weighted highlight offset.

| Family | Files / MB | Size, format | Made by | Style | Light | Background | Palette | Used by | On the navy UI |
|---|---|---|---|---|---|---|---|---|---|
| **game-assets-v1** renders (`art/game-assets-v1/renders`) | 34 / 3.0 (not shipped) | 1200x900 PNG, alpha | Three.js 0.185 `source/models.mjs` + `build.mjs`, headless SwiftShader | Iso soft-3D cutaway dioramas and props, low detail, matte | Key from upper-left-front plus a strong hemisphere, daylight | Transparent, but scenes carry a **cream foundation slab** and white walls (lum 183, 36% light) | chalk/cream, teal, oak, sage, clay | Source for `scenes/` and `home/`. business-* and furniture are not shipped | **Pasted on.** The bright paper slab floats on navy like a sticker. The daylight key reads as noon |
| **scenes** (`assets/images/scenes`) | 32 / 0.47 | 512-720px WebP, alpha | 16 from the Three.js build above (6 destination + 10 work). 16 `*-modern`/`entry-*` from **Blender/Cycles** (`art/astra-v1/{context,entry,work}-modern`) | Two sub-languages: the iso dioramas and the satin "studio prop" stills | upper-left | Transparent. Dioramas sit on white plinths, Blender props sit on grey slabs | Same cream/teal set, and Blender adds grey satin | `SceneCard` (Work `JobCard`, health tab, Education, Contacts, Hustle dashboard), `entryArtwork.ts` (Scenarios), `perksData` | The dioramas look pasted on, same as above. Blender props sit better but are grey and muddy (mid-grey slab on navy) |
| **home** | 3 / 0.07 | ~800x680 WebP | same Three.js build | iso diorama | daylight | white slab (42% light) | cream | `SceneCard` (city/home/room). `HomeScene` is unmounted | Pasted on |
| **astra-v1 masters** (`art/astra-v1`) | 26 PNG / 16.3 (masters, not shipped). 45 GLB, 24 .blend | 1024-1600px PNG | **Blender 5.2 Cycles** on the owner's RTX 3060, linked `shared-scene.blend` rig, Python build scripts | Satin metal badges, tiers, glossy icons. Gates 1-3 approved, gate 4 heroes rejected | Warm 5200K key upper-left, cool rim | Transparent | Bronze/silver/gold/platinum, navy faces | Runtime: `rewards/` (6), `*-modern` scenes, entry props | **Closest to Atlas already**: lit, rimmed, AO from Cycles. Toy shapes were rejected as "not fitting the game" |
| **rewards** | 6 / 0.05 | 256 WebP alpha | astra-v1 exports | Satin badge/crown/trophy | upper-left | transparent | metals | `rewardArtwork.ts` | Good |
| **achievement-v2** | 159 / **14.1 (42% of payload)** | 512 WebP alpha | GPT image gen (`art/achievement-illustrations-v2/*-prompts.json`), "editorial 3D still life, warm upper-left key, cool blue rim, transparent" | Ornate luxury still lifes in emerald, gold and ivory, **very high detail** | Warm top-left, cool rim | Transparent | Emerald/teal/gold/ivory/violet | `achievementArtwork.ts` | Separates well (rim-lit, dark-friendly), but it is busy at 64px. It is jewellery-box maximalism against the clean Apple/Linear bar, and Atlas says detail stays LOW |
| **iap** | 28 / 5.2 | 1024 WebP alpha | Unknown generator (no prompts in repo) | Saturated cartoon "mobile-game store" 3D: chests, potions, lightning, phoenix, baked "LIFETIME"/"100" text | Mixed | Transparent | Purple/blue/orange/gold, sparkles | `GemShopModal`, `YouthPillModal`, `SubscriptionModal`, `IdentityCard`, `utils/iapArt.ts` | Loud. Reads as a different (casual-F2P) game. 1024px masters shipped for ~80pt tiles |
| **scenarios / mindsets / perks / Achivements(onboarding)** | 13+11+19+2 / 6.7 | 1024 WebP alpha | Unknown generator | Same cartoon-icon 3D as iap, with sparkles and saturated gradients (sat 0.72-0.83) | Mixed | Transparent | Rainbow | `Scenarios.tsx`/`scenarioData`, `lib/mindset/config.ts`, `perksData.ts`, `achievementsData.ts` | **First thing a new player sees, and the furthest from the bar.** Also 1024px for small tiles |
| **life-family-v1** (pets, travel, vehicles) | 52 / 0.51 | 256 WebP, **opaque** | GPT image gen sprite sheets (`art/life-family-v1/prompts.json`) + `scripts/normalize-life-art.cjs` | Painted 2.5D illustration | upper-left | **Baked flat navy `#102334`** (= `artCanvas`) | Naturalistic, warm highlights | `CatalogArt` / `lifeArtAssets.ts` (PetApp, travel, Garage) | Seamless on `artCanvas` cards, but the navy is baked in, so there is no glow, no tint and no light mode (a dark box on a light card). 256px is soft on 3x screens |
| **luxury-v2** | 12 / 0.56 | 768x384 WebP opaque | GPT sheets + `normalize-luxury-art.cjs` | Painted 2.5D | upper-left | baked navy | coral/teal/gold | `luxuryArtAssets.ts` via `CatalogArt` | Same as life-family: coherent between the two, but not a 3D-lit language |
| **media-v2** | 5 / 0.30 | 768x512 WebP opaque | GPT (`art/media-v2/prompts.json`) | Full-bleed creator thumbnail key art | Varies per channel | Full scene | Category-specific | `mediaArtAssets.ts` (creator apps) | Fine. It is content inside content (a "thumbnail"), so exempt from the object rig |
| **vehicles-legacy** (`Vehicles/`) | 14 / 1.2 | 1024 WebP alpha | Unknown | Photoreal cutouts | Studio | Transparent | Real car paint | `require`d in `lib/vehicles/vehicles.ts` (`image:`), **so it ships**. Display moved to life-family-v1 (`docs/PRESENTATION_SYSTEM.md`). Verify any remaining consumer | Photo language: a 7th style |
| **Real Estate** | 18 / 2.5 | 1536x1024 WebP opaque | Unknown | **Neon synthwave night houses** (sat 0.87, lum 26) | Magenta/cyan neon | Baked black | Neon | `RealEstateApp.tsx`, `LegacyPassModal` (hero) | Fights the Zillow DNA directly (Zillow is daylight photo cards) and every other family |
| **AppIcons** | 18 / 0.07 | 256 WebP | Unknown | Flat glyph on a saturated gradient squircle (iOS home-screen DNA) | none | Opaque gradient | One gradient per app | `components/ui/appIconAssets.ts` (phone/computer launchers) | Correct for what it is (chrome icons) |
| **Main_Menu** | 4 / 0.15 | ~1024x1500 WebP | Unknown | Atmospheric near-black photo with one blue spotlight | top | Full-bleed | Black/blue | `MainMenu.tsx`, `utils/menuBackground.ts` | Fits the night mood. Keep as ambient backdrop |
| **death** | 1 / 0.10 | 1024x683 alpha | Unknown | Cartoon gravestone with violet flame | | Transparent | grey/violet | `DeathPopup.tsx` | Cartoon-icon language |
| **deeplife-plus** banner + crest | 2 / 0.14 | WebP | Unknown | Gold glossy crown and a dark ember banner | warm | Mixed | Gold/black | `DeepLifePlusUpsell`, `SubscriptionModal` | OK, premium-gold, close to astra |
| **illustrated characters** | runtime SVG | n/a | `@dicebear/avataaars` via `VectorAvatar.tsx` (`art/illustrated-characters-v1/manifest.json`) | Flat vector | none | Plate | Skin/hair | All avatars | Flat by decision ("no gloss, glow or full-frame shading"). A separate pipeline. Keep |
| portraits (retired) | 6 / 0.19 | 512 opaque | GPT soft-3D | Pixar-ish | upper-left, rim | baked navy | | Still `require`d by `app/(onboarding)/Intro.tsx` | Ships, and it is a third character style next to the avataaars |
| **Dead weight (unreferenced, does not ship)** | Games 5 / 0.6, YouVideo 11 / 2.0, luxury legacy photos 12 / 3.4, media-v1 5 / 0.3 | | | | | | | none | Repo weight only. **`Games/` holds Among Us / Fortnite / League / Minecraft / Valorant likenesses: trademark risk. Delete** |
| app icon | 1 / 1.5 PNG | 1024 | | | | | | `icon.png`, `adaptive-icon.png` (1.6 MB each) | Fine. Crushable later |

## 2. Coherence verdict

**The app speaks about ten visual languages at once:**

1. Iso matte soft-3D dioramas on white slabs (Three.js: scenes, home)
2. Blender satin studio props and badges (astra-v1: rewards, `*-modern`, `entry-*`)
3. Ornate editorial AI still lifes (achievement-v2)
4. Saturated cartoon F2P icons with sparkles (iap, scenarios, mindsets, perks, onboarding achievements, death)
5. Painted 2.5D illustration on baked navy (life-family-v1, luxury-v2)
6. Full-bleed key-art thumbnails (media-v2)
7. Photoreal cutouts (Vehicles legacy)
8. Neon synthwave renders (Real Estate)
9. Flat gradient glyph icons (AppIcons)
10. Flat vector people (avataaars), plus one retired soft-3D portrait set still shipped in Intro

There are also four different background treatments: transparent, transparent on a white slab, baked
`#102334` navy, and baked black.

**Families that fit the Atlas method** (lit, depth, dark-friendly, transparent):
- **astra-v1 / rewards**: closest, because Cycles gives real AO and rim light. Weakness: the `*-modern` props sit on a grey slab and run mid-grey.
- **achievement-v2**: right lighting brief (warm upper-left, cool rim, transparent, made for navy), wrong detail level. Keep it as the trophy-cabinet exception. Detail is the problem; style is not.
- **deeplife-plus crest**, **Main_Menu** backdrops.

**Families that half-fit**: life-family-v1 and luxury-v2 are lit upper-left and coherent with each
other. But with navy baked in they can never glow, tint, or sit on another surface (light mode), and
256px is soft at 3x. media-v2 is exempt because it is content.

**Families that fight it**:
- **game-assets-v1 / scenes / home**: daylight and a white slab. The most-seen 3D in the app (Work, Health, Education, Contacts) looks pasted on.
- **Cartoon icon family (iap, scenarios, mindsets, perks)**: saturated, sparkly and loud. It breaks "ONE accent colour", and it is the first impression in onboarding.
- **Real Estate neon**: wrong DNA and wrong palette.
- **Vehicles photos**: a dead language that still ships.

The structural point: the repo already holds **two bake pipelines**. One is Three.js, reproducible
headless here and in CI. The other is Blender/Cycles, higher fidelity but only on the owner's GPU box.
Each family was briefed separately ("upper-left key" appears in almost every prompt), but no single
rig, background rule or camera rule was ever shared across them. The fix is an art bible plus re-bakes,
not more one-off generations.

## 3. Proof: the Atlas "studio night" bake on our own toolchain

Location: `/home/claude/swarm/design/bake-proof/`. This is a copy of `art/game-assets-v1/source` plus
`night.html` (the rig), `night-render.mjs` (the headless driver, system Chrome + SwiftShader, one
browser) and `compose.py` (AO/shadow/glow compositing and the boards). The renders consumed the
**delivered GLBs** (`models/*.glb`), not the factories, which proves the bake works on shipped binaries.
Rerun with:
`/home/claude/swarm/run.sh node /home/claude/swarm/design/bake-proof/night-render.mjs room:scene,business-bank:scene 64 && python3 -I /home/claude/swarm/design/bake-proof/compose.py`

**The rig (one rig for everything):**
- **Key**: warm `#FFE3C2`, intensity 3.6, upper-left of frame (camera-relative: -1.2 right, +1.5 up, -0.3 toward camera), soft PCF shadow.
- **Fill**: neutral-warm `#EBE4F0`, 1.1, from camera-right and low. A cool fill turned cream walls lavender-grey, the "muddy mid-grey" Atlas warns about.
- **Rim**: `#8FB8FF`, 2.6, from behind upper-right, plus a fresnel edge term (pow 4, 0.32) injected into `MeshStandardMaterial`. This is what separates the silhouette from `#071321`.
- **Ambient**: hemisphere `#E2E6FF`/`#2A2440` at 0.75, plus a `RoomEnvironment` PMREM at 0.3 (metals x2.8, roughness 0.34). Without the environment, gold renders as brown plastic.
- **AO**: 64 cosine-weighted hemisphere directions, each a shadow-casting light on a white Lambert scene. AO = shadowed / unshadowed, applied at 0.75 strength with a 2 px blur. The same passes give a ground-occlusion **contact shadow** through a `ShadowMaterial` plane, with a radial falloff so no frustum edge shows.
- **Material tuning**: foundations and plinths remapped to slate `#2A3A4F`, so the object sits *in* the dark instead of on paper. Walls stay warm (`#EADFC9`). Non-metals get roughness ≤ 0.6 (satin, not clay).
- **Glow mask**: a per-part pass (regex on node names: `screen|window-glass|diffuser|status-light|vault-wheel|clasp|...`) rendered white-on-black with correct occlusion. At runtime the mask is tinted with the accent and given a soft outer glow for the active state.

**Results** (software WebGL at 1200x900, so this is a slow-path upper bound; WebP 720x540 q85 is the runtime size):

| Asset | Beauty | AO (64 dirs) | Mask | Current WebP | Night WebP | Mask WebP |
|---|---|---|---|---|---|---|
| room (home scene) | 0.44 s | 8.6 s | 0.10 s | 17.8 KB | 23.0 KB | 1.4 KB |
| business-restaurant | 0.25 s | 7.6 s | 0.10 s | 15.7 KB | 20.5 KB | 1.1 KB |
| business-bank | 0.26 s | 7.7 s | 0.06 s | 15.7 KB | 20.7 KB | 1.7 KB |
| briefcase (hero 3/4) | 0.17 s | 6.1 s | 0.06 s | 10.9 KB | 18.2 KB | 0.9 KB |
| keys (hero, bonus) | 0.15 s | 5.4 s | 0.06 s | 15.2 KB | 23.6 KB | 0.7 KB |

The whole 34-asset family re-bakes in about 5 minutes on this 2-CPU box. Night renders are
**+30-65% bytes** (AO gradients compress worse). Re-baking costs about
**+0.1 MB** for the 19 Three.js scene/home WebPs, and masks add about 50 KB. That is negligible against the 11.3 MB headroom.

**What worked:**
- The dark slate plinth plus contact shadow kills the "sticker" look outright.
- The rim and fresnel give clean separation at 104pt list size (see the thumbnail row on each board).
- The environment map makes gold read as gold.
- Mask glow (window light, laptop screen, vault wheel, clasp) is a convincing "lit from within" active state for about 1 KB per asset.

**What did not, or is not done yet:**
- The key-light cast shadows came out softer and weaker than v1's crisp noon shadows. Tune `shadow.radius` and the frustum per class.
- Interior walls facing away from the key still drift cool. Any interior needs the warm fill.
- Shadow-accumulation AO at 28 samples ghosted chair silhouettes on the walls. 64 samples plus blur fixes that.
- The hero camera is only a first pass.
- Detail is still the v1 primitive level. The rig lifts it, but it does not make a toy sofa premium. Calibrate against references (Atlas, Apple Wallet, the approved astra gate 3 badges) before any batch.
- Blender/Cycles AO beats this approach if the owner's GPU box is in the loop.

Before/after boards (current on a card | night bake | active-state glow over the runtime radial ambient,
plus a 104pt thumbnail test, timings and sizes):
- `bake-proof/out/room.before-after.png`
- `bake-proof/out/business-restaurant.before-after.png`
- `bake-proof/out/business-bank.before-after.png`
- `bake-proof/out/briefcase.before-after.png` (plus `keys.before-after.png`)

Per asset, `out/<id>.night.png` is the transparent 1200x900 rest state, `.night-active.png` is the glow
variant, `.glowmask.png` is the runtime mask, and `out/raw/` holds the passes.

## 4. Art bible: the immersive program

**Principle: the chrome stays quiet, the world carries the depth.** Art is objects and places lit as
if they sit in a dark studio, with a soft light under them. It is never flat illustration sitting on a
coloured box.

### 4.1 Lighting: one rig, `studio-night`
The values are in §3. They live in one shared file (`art/rig/studio-night.{mjs,blend}`) that both
pipelines import. The Blender `shared-scene.blend` is updated to match: 5200K key upper-left, cool rim
`#8FB8FF` back-right, low warm fill, AO on. **No family may define its own lights.** The prompts for
generated art must state the same rig in the same words (template in 4.8).

### 4.2 Camera rules per asset class
| Class | Camera | Framing |
|---|---|---|
| Scenes and places (rooms, businesses, destinations, home tiers) | Orthographic iso, azimuth 40° (v1's `(6,4.8,7)`), **~28-30° down** | Fits 86% of width. Plinth visible. Cutaway walls on back and left |
| Hero objects (wallet, phone, car, keys, briefcase, diploma, coin, gem) | Orthographic or long-lens (≤20° FOV), **3/4 front, ~20° down, turned 30-35°** | Subject 78% of the square. Contact shadow inside the canvas |
| Collectibles and badges (achievements, rewards, tiers) | Frontal, 0-10° down (the approved astra gate 3) | 80% of the square, centred |
| Portraits | Flat avataaars (kept). If ever 3D: head and shoulders, eye line at 40%, same rim | Plate supplied by the UI |
| Pets ("Tamagotchi stage") | 3/4 front on a shared round stage plinth | Pet 70%, stage baked into the asset |

### 4.3 Background rule
**Transparent always.** No baked navy and no white slab. The **plinth or stage is part of the object**,
in slate `#2A3A4F`, so it reads on `#071321`, `#102235` and the light surfaces. Ambient radial glows are
**runtime** (RN gradient behind the image) and are never baked. Glass only on overlays.

### 4.4 Palette constraints
Objects keep their material colours: oak, cream, teal `#346862`, sage, clay, gold `#C5A363`, slate.
Saturation stays at or below about 0.55 mean (cartoon families measure 0.72-0.87). **No baked accent
blue**: `#168BFF` is reserved for runtime glow and state. Semantic green/amber/red never appear in art.
No baked text or numerals (the iap "LIFETIME"/"100" art breaks this). Numbers are heroes in UI type.

### 4.5 Glow and mask conventions
- Every interactive or "ownable" asset ships `<id>.webp` plus `<id>.mask.webp`: an 8-bit L channel, white = emissive parts (screens, windows, lamps, vault wheels, card chips, LEDs).
- Node naming: an `emit-` prefix (or the regex list above) marks glow parts in `models.mjs` and `.blend` files.
- Runtime: active = mask tinted with an accent gradient + 2-radius soft outer glow + scale 1.0→1.02, in ~400 ms ease-out. Reduce Motion shows the end state without the tween. Never a flat fill-bucket colour.
- Optional `<id>.tint.webp` for recolourable parts (car paint, card face) is a later phase.

### 4.6 Output sizes, formats and budgets (ratchet: 45 MB, now 33.7)
| Class | Runtime size | Format | Budget each |
|---|---|---|---|
| Scene cards | 720x540 (96pt tall at 3x needs about 288) | WebP q85, alpha q95 | ≤ 28 KB + mask ≤ 2 KB |
| Thumbnails | Reuse the scene WebP. No second size | | |
| Hero objects | 512x512 | WebP q85 | ≤ 30 KB + mask |
| Collectibles (achievements) | **384x384** (now 512, about 90 KB avg) | WebP q80 | ≤ 40 KB |
| Full-bleed (media, menu) | ≤ 1024 on the long edge | WebP q80 opaque | ≤ 80 KB |

Masters (PNG 3x, GLB, .blend) stay under `art/`, which does not ship. Cutting the 1024px masters that
ship today (iap, scenarios, mindsets, perks, Vehicles: about 13 MB) down to 512 hero size saves about
**8-9 MB**. That pays for the whole program several times over.

### 4.7 Naming
`assets/images/<class>/<id>.webp`, `<id>.mask.webp`, with lower-kebab class names (`scenes`, `heroes`,
`collectibles`, `places`, `pets`). Retire the Title-Case folders with spaces (`Real Estate`,
`Main_Menu`, `Achivements` (sic)). Each family keeps a `manifest.json` (source, rig version,
sha256, bytes) like life-family-v1 does today, plus a `rig: studio-night@1` field.

### 4.8 Generated-art prompt template (for what Three.js cannot build)
"…studio-night product still: warm 5200K key light from upper-left, soft neutral fill, cool blue rim
light from back-right separating the silhouette, soft ambient occlusion in every seam, soft contact
shadow on a small slate plinth. TRUE TRANSPARENT background. Satin and machined materials, LOW detail,
one clear silhouette readable at 64px. Mean saturation restrained, no blue glow, no sparkles, no text,
no numerals, no logos. 3/4 front, 20° down." Then run a QA script: alpha present, saturation ≤ 0.55,
no luminance-215 slab, and a 104pt thumbnail check on `#071321`.

### 4.9 Re-render vs replace vs keep
| Family | Decision | Why |
|---|---|---|
| scenes (Three.js 16) + home (3) | **RE-RENDER** with studio-night + masks (S: about 5 min of compute plus calibration) | Same meshes. Fixes the pasted-on look. Gives glow states to Work, Home, Education, Contacts |
| `*-modern` / `entry-*` Blender props | **RE-RENDER** in Blender with the updated shared rig and slate plinth, lifted out of mid-grey (owner's box) | Approved shapes, just muddy |
| business-* / furniture (unshipped) | **RE-RENDER and adopt** for the Company app (business scenes) and home-tier cards | Assets exist and are free |
| rewards / astra badges | **KEEP** | Already the target language |
| achievement-v2 | **KEEP the art, re-encode** to 384px (saves about 5-6 MB). Long-term, simplify the busiest 20 | Right light, too much detail |
| iap, scenarios, mindsets, perks, onboarding achievements, death | **REPLACE** with studio-night hero objects (most map to props we can build or generate) | Off-brand cartoon language, 1024px masters shipped |
| Real Estate neon | **REPLACE** with a Three.js house-exterior kit (5-6 archetypes, window glow mask = "owned / lights on") or Zillow-style generated daylight-dusk photo cards | Wrong DNA and palette |
| Vehicles legacy photos | **DELETE** the `require`s once no consumer remains. Re-generate the life-family vehicles transparent under the rig | Dead language that still ships about 1.2 MB |
| life-family-v1 pets / travel / vehicles, luxury-v2 | **REPLACE in phase 2** with transparent regenerations under the rig, at 512px. Pets move onto a baked stage plinth | Baked navy blocks glow, tint and light mode. 256px is soft |
| media-v2 | **KEEP** (content thumbnails) | |
| AppIcons | **KEEP** (chrome) | iOS DNA |
| Main_Menu | **KEEP** as ambient backdrop | |
| avataaars | **KEEP** (separate decision) | Drop the retired `portraits/` from `Intro.tsx` so only one people style ships |
| Games/, YouVideo/, luxury/ photos, media/ | **DELETE** from the repo | Dead. `Games/` is an IP risk |

## 5. Hero objects needed for the DNA transplant

| App and DNA | Hero object(s) | Build in Three.js `models.mjs`? | Notes |
|---|---|---|---|
| Bank → Apple Wallet deck | Card slab (rounded box, chip, edge bevel) baked **blank** as a shine/edge overlay. Wallet base | **Yes** (RoundedBox + chip box). Card faces stay **RN gradients** | Masks: chip and edge highlight. The deck stacking is layout, not art |
| Stocks → Apple Stocks rows | None (sparkline and pill are UI). Optional small sector glyphs | n/a | Do not add art. Numbers are the heroes |
| Crypto | Coin (cylinder, rim torus, embossed disc), cold-wallet stick | **Yes** | Metal needs the environment map, which the proof shows works |
| Education → Coursera cards | Diploma scroll + ribbon, grad cap, subject props (book stack, flask, gavel, stethoscope) as course covers | **Yes** for scroll, cap, books (the `work-study` factory exists). Generated or Blender for flask and stethoscope | Progress ring is UI |
| Pet → Tamagotchi stage | Round stage plinth (Three.js) + pet character | Stage **yes**. Pets **need generated art** (primitives read as toys) | Regenerate the 19 breeds transparent, 3/4 front, same rig |
| Real estate → Zillow cards | House exteriors per tier (studio, condo, suburban, villa, penthouse, mansion) with window glow mask | **Yes**: extend `building()`/`city()` into an exterior kit. Or generate dusk "photo" cards for literal Zillow | Recommend Three.js so it is coherent with Home scenes and lights up when owned |
| Vehicle → car marketplace | 3/4 front car per class (hatch, sedan, SUV, sports, bike, jet, heli, yacht) | Primitive car **no** (the `work-vehicle` one is a toy). **Generated or Blender** | The biggest generated batch. 16 items |
| Phone / Mobile apps | Phone slab with screen mask | **Yes** (laptop factory pattern). Screen content stays runtime | |
| Work | Briefcase, laptop, keys (exist). ID badge, hard hat, chef knife | Yes for most | Re-render the existing ones first |
| Home | room / home / city tiers (exist) + a "mansion" tier | Yes | Window glow = night at home |
| Company → business HQ | 5 business scenes **already exist unshipped** | **Yes** (re-render only) | Free win |
| Gems / IAP / Youth Pill / Plus | Gem (faceted icosahedron), pill capsule, crown, gift box | **Yes** (gem and pill trivially). Crown: reuse astra | Replaces the cartoon store family |
| Health | Clinic scene (exists), pill bottle, heart-rate band | Yes | |
| Death | Simple stone plinth with candle glow mask | Yes | Replaces the cartoon gravestone |

Rule of thumb: **geometry-simple, material-driven objects** (cards, coins, gems, phones, houses, rooms,
furniture, scrolls) are Three.js. They are reproducible in CI, rig-consistent, and nearly free.
**Organic or brand-shaped objects** (animals, cars, aircraft, yachts, food) need Blender (owner's
box) or prompted generation under the 4.8 template plus the QA script.

## 6. Top 5 asset moves (impact order)

1. **Re-bake scenes/home with studio-night + masks** (S, H). This fixes the most-seen pasted-on art (Work, Health, Education, Contacts, Home) and unlocks glow states. The pipeline is proven here. Cost is about +0.1 MB.
2. **Replace the cartoon icon family in onboarding** (scenarios, mindsets, perks) with rig-lit hero objects (M, H). This is the first impression and the worst offender against the bar.
3. **Real Estate → Three.js house-exterior kit with window-glow ownership** (M, H). It also gives Home its tier ladder.
4. **Re-encode the payload** (S, M): 1024px masters to 512, achievement-v2 to 384, drop the shipping Vehicles photos and the retired portraits. This frees about 12-15 MB of the 45 MB ratchet for the program. Delete the dead folders (`Games/` is an IP risk).
5. **Publish the shared rig file and prompt template, with a QA script in CI** (S, H, long-term). This stops the eleventh language from being born.
