// Browser half of the studio-night bake. Builds a model from the shared
// factories in art/game-assets-v1/source/models.mjs (imported, never forked),
// lights it with the one rig in rig.mjs, and returns raw passes: beauty, AO +
// contact shadow, and one mask per glow kind. bake.mjs composites them.
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { catalog as v1Catalog, heroCatalog } from '../game-assets-v1/source/models.mjs';
import { RIG, CAMERAS, glowKindOf } from './rig.mjs';

const catalog = { ...v1Catalog, ...heroCatalog };

const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const TONE = { neutral: T.NeutralToneMapping, aces: T.ACESFilmicToneMapping, agx: T.AgXToneMapping, none: T.NoToneMapping };
const scene = new T.Scene();
const pmrem = new T.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), RIG.env.blur).texture;
scene.environmentIntensity = RIG.env.intensity;
const rig = new T.Group();
scene.add(rig);

let W = 0, H = 0, model = null, ground = null, camera = null, center = null, radius = 1;

const color = (c) => new T.Color(c);
function tune(src, name) {
  const m = src.clone();
  const hex = m.color.getHexString();
  if (RIG.materials.plinthNames.includes(name)) m.color.set(RIG.materials.plinth);
  else if (RIG.materials.remap[hex]) m.color.set(RIG.materials.remap[hex]);
  if (m.metalness < 0.1) {
    m.roughness = Math.min(m.roughness, RIG.env.dielectricMaxRoughness);
    m.envMapIntensity = RIG.env.dielectric;
  } else {
    m.envMapIntensity = RIG.env.metal;
    m.roughness = RIG.env.metalRoughness;
  }
  const rimColor = color(RIG.fresnel.color);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rimColor = { value: rimColor };
    sh.uniforms.rimStrength = { value: RIG.fresnel.strength };
    sh.fragmentShader = 'uniform vec3 rimColor; uniform float rimStrength;\n' + sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       vec3 vdir = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
       float fr = pow(1.0 - clamp(dot(normal, vdir), 0.0, 1.0), ${RIG.fresnel.power.toFixed(1)});
       totalEmissiveRadiance += rimColor * fr * rimStrength;`);
  };
  m.customProgramCacheKey = () => 'studio-night-' + RIG.fresnel.power;
  return m;
}

function camBasis() {
  const fwd = new T.Vector3();
  camera.getWorldDirection(fwd);
  const right = new T.Vector3().crossVectors(fwd, camera.up).normalize();
  const up = new T.Vector3().crossVectors(right, fwd).normalize();
  return { fwd, right, up };
}
function shadowCam(light, softness) {
  light.castShadow = true;
  light.shadow.mapSize.set(RIG.key.shadowMap, RIG.key.shadowMap);
  const r = radius * 2.5;
  Object.assign(light.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: radius * 8 });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.normalBias = 0.02;
  light.shadow.radius = softness;
  light.target.position.copy(center);
  light.target.updateMatrixWorld();
}
function place(light, spec) {
  const { fwd, right, up } = camBasis();
  const d = radius * 4;
  // `toward` is toward the camera, i.e. against the view direction.
  light.position.copy(center).addScaledVector(right, spec.right * d).addScaledVector(up, spec.up * d).addScaledVector(fwd, -spec.toward * d);
  light.target.position.copy(center);
  light.target.updateMatrixWorld();
}
function buildRig() {
  rig.clear();
  rig.add(new T.HemisphereLight(RIG.hemi.sky, RIG.hemi.ground, RIG.hemi.intensity));
  for (const k of ['key', 'fill', 'rim']) {
    const s = RIG[k];
    const l = new T.DirectionalLight(s.color, s.intensity);
    place(l, s);
    if (k === 'key') shadowCam(l, s.shadowRadius);
    rig.add(l, l.target);
  }
}

function cameraDirection(cfg) {
  if (cfg.direction) return new T.Vector3(...cfg.direction).normalize();
  const az = cfg.azimuthDeg * Math.PI / 180, el = cfg.elevationDeg * Math.PI / 180;
  return new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}
// Fit an orthographic frustum to the subject's projected silhouette so it
// fills `fill` of the limiting dimension, centred, optionally lifted.
function frame(cfg) {
  const dir = cameraDirection(cfg);
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, radius * 40);
  camera.position.copy(center).addScaledVector(dir, radius * 10);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  const inv = camera.matrixWorldInverse, v = new T.Vector3();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  model.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
  });
  const aspect = W / H;
  const h = Math.max((x1 - x0) / aspect, y1 - y0) / cfg.fill;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - (cfg.lift || 0) * h;
  Object.assign(camera, { left: cx - h * aspect / 2, right: cx + h * aspect / 2, top: cy + h / 2, bottom: cy - h / 2 });
  camera.updateProjectionMatrix();
  return { silhouette: [+(x1 - x0).toFixed(3), +(y1 - y0).toFixed(3)] };
}

window.load = (job) => {
  if (!catalog[job.model]) throw new Error('Unknown model ' + job.model);
  W = job.width; H = job.height;
  renderer.setSize(W, H);
  if (model) scene.remove(model);
  if (ground) scene.remove(ground);
  model = catalog[job.model].build();
  const kinds = {};
  let meshes = 0, triangles = 0;
  model.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    o.material = tune(o.material, o.name);
    o.castShadow = o.receiveShadow = true;
    const k = glowKindOf(o.name);
    if (k) kinds[k] = (kinds[k] || 0) + 1;
  });
  scene.add(model);
  model.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(model);
  center = box.getCenter(new T.Vector3());
  const size = box.getSize(new T.Vector3());
  radius = Math.max(size.x, size.y, size.z) * 0.75;
  const framing = frame({ ...CAMERAS[job.view], ...(job.camera || {}) });
  ground = new T.Mesh(new T.PlaneGeometry(radius * 12, radius * 12), new T.ShadowMaterial({ opacity: RIG.key.shadowOpacity }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = box.min.y - 0.001;
  ground.receiveShadow = true;
  scene.add(ground);
  buildRig();
  return { meshes, triangles, kinds, ...framing };
};

const png = () => renderer.domElement.toDataURL('image/png').split(',')[1];

window.beauty = () => {
  renderer.toneMapping = TONE[RIG.toneMapping];
  renderer.toneMappingExposure = RIG.exposure;
  renderer.outputColorSpace = T.SRGBColorSpace;
  rig.visible = true; ground.visible = true;
  renderer.render(scene, camera);
  return png();
};

// AO by shadow accumulation. Packs R = occlusion ratio on the object,
// G = ground occlusion (contact shadow), B = object coverage.
window.ao = () => {
  const K = RIG.ao.directions;
  const white = new T.MeshLambertMaterial({ color: 0xffffff });
  const saved = new Map();
  model.traverse((o) => { if (o.isMesh) { saved.set(o, o.material); o.material = white; } });
  rig.visible = false;
  renderer.toneMapping = T.NoToneMapping;
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  const gsave = ground.material;
  ground.material = new T.ShadowMaterial({ opacity: 1 });
  const L = new T.DirectionalLight(0xffffff, 1);
  scene.add(L, L.target);
  const rt = new T.WebGLRenderTarget(W, H);
  const buf = new Uint8Array(W * H * 4);
  const accS = new Float32Array(W * H), accU = new Float32Array(W * H), accG = new Float32Array(W * H), cov = new Uint8Array(W * H);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < K; k++) {
    const u = (k + rnd()) / K, v = rnd();
    const phi = 2 * Math.PI * u, ct = Math.sqrt(1 - v * 0.92), st = Math.sqrt(1 - ct * ct);
    const dir = new T.Vector3(Math.cos(phi) * st, ct, Math.sin(phi) * st);
    L.position.copy(center).addScaledVector(dir, radius * 4);
    shadowCam(L, 3);
    for (const shadow of [true, false]) {
      L.castShadow = shadow; ground.visible = shadow;
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
      renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
      renderer.setRenderTarget(null);
      if (shadow) for (let i = 0, p = 0; i < W * H; i++, p += 4) { accS[i] += buf[p]; accG[i] += buf[p + 3]; }
      else for (let i = 0, p = 0; i < W * H; i++, p += 4) { accU[i] += buf[p]; if (buf[p + 3] > cov[i]) cov[i] = buf[p + 3]; }
    }
  }
  scene.remove(L, L.target);
  rt.dispose();
  ground.material = gsave; ground.visible = true; rig.visible = true;
  model.traverse((o) => { if (o.isMesh) o.material = saved.get(o); });
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'); const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (H - 1 - y) * W + x, o = (y * W + x) * 4; // readPixels is bottom-up
    img.data[o] = Math.round((accU[i] > 1 ? Math.min(1, accS[i] / accU[i]) : 1) * 255);
    img.data[o + 1] = Math.round(Math.min(255, accG[i] / K));
    img.data[o + 2] = cov[i];
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png').split(',')[1];
};

// One mask per glow kind: that kind's parts white, everything else black, so
// the part is occluded exactly as in the beauty pass. Ground hidden.
window.masks = (kinds) => {
  const black = new T.MeshBasicMaterial({ color: 0x000000 }), white = new T.MeshBasicMaterial({ color: 0xffffff });
  const saved = new Map();
  model.traverse((o) => { if (o.isMesh) saved.set(o, o.material); });
  ground.visible = false;
  renderer.toneMapping = T.NoToneMapping;
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  const out = {};
  for (const kind of kinds) {
    model.traverse((o) => { if (o.isMesh) o.material = glowKindOf(o.name) === kind ? white : black; });
    renderer.render(scene, camera);
    out[kind] = png();
  }
  model.traverse((o) => { if (o.isMesh) o.material = saved.get(o); });
  ground.visible = true;
  return out;
};

window.ready = true;
