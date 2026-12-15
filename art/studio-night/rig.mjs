// The studio-night rig: ONE set of numbers for every Three.js render in the
// immersive program (tasks/immersive/audit/ASSETS.md §4.1). No family defines
// its own lights. stage.mjs (browser, Three.js) and composite.mjs (Node) both
// read this file, so a number changed here changes every bake.
//
// Plain data on purpose: no imports, so Node, the browser page and a future
// Blender exporter can all read it. CALIBRATION.md records why each number is
// what it is; change them there and here together.

export const RIG_VERSION = 'studio-night@1';

export const RIG = {
  // ACES filmic. Khronos Neutral was tried first and kept the oak and clay
  // palette at full saturation (briefcase 0.615, over the 0.55 cap) and the
  // room dark and orange; see CALIBRATION.md.
  toneMapping: 'aces',
  exposure: 1.2,

  // Ambient: cool sky, dusk-violet ground. Low, so the key does the modelling.
  hemi: { sky: '#E2E6FF', ground: '#2A2440', intensity: 0.7 },

  // Studio reflection map (RoomEnvironment PMREM). Metals need something to
  // reflect or gold reads as brown plastic.
  env: { intensity: 0.3, blur: 0.04, metal: 2.6, metalRoughness: 0.34, dielectric: 0.5, dielectricMaxRoughness: 0.6 },

  // Lights are CAMERA-RELATIVE (right, up, toward-camera multipliers of
  // radius * 4), so every asset gets the same light whatever its camera.
  key: { color: '#FFE3C2', intensity: 3.4, right: -1.2, up: 1.7, toward: 0.3, shadowRadius: 3, shadowMap: 2048, shadowOpacity: 0.4 },
  fill: { color: '#F2E8DC', intensity: 1.3, right: 1.0, up: 0.2, toward: 0.6 },
  rim: { color: '#8FB8FF', intensity: 2.2, right: 0.7, up: 0.9, toward: -1.2 },
  // Fresnel edge term injected into MeshStandardMaterial: separates the
  // silhouette from the #071321 canvas at list size.
  fresnel: { color: '#7FB2FF', power: 4, strength: 0.26 },

  // Base-tone lift: palette colours (sRGB hex as authored in models.mjs) are
  // remapped to their night values, and plinths go to slate so the object sits
  // IN the dark instead of on paper.
  materials: {
    plinthNames: ['foundation', 'display-plinth', 'street-base'],
    plinth: '#2A3A4F',
    remap: {
      'e8e0d0': '#F0E6D2', // chalk walls: warm, lifted out of grey
      'faf3df': '#F6EBD3', // cream
      '293d43': '#24333F', // dark
    },
  },

  // Ambient occlusion by shadow accumulation: N cosine-weighted hemisphere
  // directions, each a shadow-casting light on a white Lambert scene.
  ao: { directions: 64, strength: 0.7, gamma: 1.2, blur: 2.2 },
  // Contact shadow from the same passes (ground occlusion), with a radial
  // falloff so the shadow frustum never shows an edge.
  contact: { opacity: 0.6, blur: 4, falloff: 0.8 },

  // Grade applied to object pixels after AO, before the downsample. Kept at
  // identity unless calibration needs it; saturation is capped by QA at 0.55.
  grade: { saturation: 1.0, lift: 0.0 },

  // Render at supersample x the output size, then Lanczos down. 2 is enough
  // for clean edges; AO cost scales with the pixel count.
  supersample: 2,
};

// Camera rules per class (ASSETS.md §4.2). Direction is the camera position
// relative to the subject; `fill` is the fraction of the limiting canvas
// dimension the subject's projected silhouette occupies.
export const CAMERAS = {
  // Orthographic iso, v1's azimuth (6, 4.8, 7), ~30 degrees down.
  scene: { direction: [6, 4.8, 7], fill: 0.86 },
  // 3/4 front, ~20 degrees down, turned ~32 degrees.
  hero: { azimuthDeg: 32, elevationDeg: 20, fill: 0.78 },
  // Frontal, ~8 degrees down (the approved astra gate 3 badges).
  collectible: { azimuthDeg: 0, elevationDeg: 8, fill: 0.8 },
};

// Glow parts: node names in models.mjs that each mask kind covers. Masks
// exist so Stage 4 can tint and glow them at runtime (ASSETS.md §4.5).
// New models should name emissive parts `emit-<kind>-...`, matched too.
export const GLOW_PARTS = {
  window: ['window-glass', 'window'],
  screen: ['screen', 'register-screen', 'control-panel'],
  lamp: ['diffuser', 'shade'],
  vault: ['vault-wheel', 'vault-spoke'],
  led: ['status-light'],
  clasp: ['clasp'],
  // Stage 3 hero objects: named emit-<kind>-... in models.mjs, so the lists
  // stay empty and the prefix does the matching.
  chip: [], // card chip (Bank wallet deck)
  edge: [], // card edge highlight
  gem: [], // the whole gem (premium currency)
  seal: [], // diploma wax seal
  candle: [], // candle flame (room/home sill, memorial)
  // Immersive 2 Stage D: the guitar's rosette and strings, and the creator
  // desk's gear (each piece its own kind so each lights when it is owned).
  inlay: [], // guitar rosette + strings
  mic: [], // creator desk microphone
  camera: [], // creator desk webcam
  backdrop: [], // creator desk green screen
};

export function glowKindOf(name) {
  const m = /^emit-([a-z]+)/.exec(name || '');
  if (m && GLOW_PARTS[m[1]]) return m[1];
  for (const [kind, names] of Object.entries(GLOW_PARTS)) if (names.includes(name)) return kind;
  return null;
}
