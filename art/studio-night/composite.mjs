// Node half of the bake: AO, contact shadow and grade, on raw pixel arrays.
// Pure functions over { width, height, data } so they are cheap to reason
// about; bake.mjs does the decoding and encoding. Port of the proof's
// compose.py (tasks/immersive/studio-night-rig/) without numpy.
import { RIG } from './rig.mjs';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// Gaussian approximated by three box blurs (separable, O(n) per pass).
function boxesForGauss(sigma, n = 3) {
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  return Array.from({ length: n }, (_, i) => (i < m ? wl : wu));
}
function boxH(src, dst, w, h, r) {
  const k = 1 / (r + r + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w; let acc = 0;
    for (let x = -r - 1; x < r; x++) acc += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      acc += src[row + Math.min(w - 1, x + r)] - src[row + Math.max(0, x - r - 1)];
      dst[row + x] = acc * k;
    }
  }
}
function boxV(src, dst, w, h, r) {
  const k = 1 / (r + r + 1);
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r - 1; y < r; y++) acc += src[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      acc += src[Math.min(h - 1, y + r) * w + x] - src[Math.max(0, y - r - 1) * w + x];
      dst[y * w + x] = acc * k;
    }
  }
}
export function blur(plane, w, h, sigma) {
  if (sigma <= 0) return plane.slice();
  let a = plane.slice(), b = new Float32Array(plane.length);
  for (const size of boxesForGauss(sigma)) {
    const r = (size - 1) / 2;
    boxH(a, b, w, h, r); boxV(b, a, w, h, r);
  }
  return a;
}

/**
 * beauty, ao: Uint8 RGBA arrays at the render size. `scale` is the
 * supersample factor, so blur radii stay in OUTPUT pixels.
 * Returns straight-alpha Uint8 RGBA.
 */
export function composite(beauty, ao, w, h, scale = 1) {
  const n = w * h;
  const ratio = new Float32Array(n), groundOcc = new Float32Array(n), obj = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    ratio[i] = ao[p] / 255; groundOcc[i] = ao[p + 1] / 255; obj[i] = ao[p + 2] > 127 ? 1 : 0;
  }
  const r = blur(ratio, w, h, RIG.ao.blur * scale);
  const g = blur(groundOcc, w, h, RIG.contact.blur * scale);
  // Object bounds for the radial falloff of the ground shadows.
  let sx = 0, cnt = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (obj[y * w + x]) {
    sx += x; cnt++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const cx = cnt ? sx / cnt : w / 2, cy = cnt ? y1 - (y1 - y0) * 0.15 : h / 2;
  const span = cnt ? Math.max(x1 - x0, y1 - y0, 1) : Math.max(w, h);
  const { strength, gamma } = RIG.ao;
  const { saturation, lift } = RIG.grade;
  const out = new Uint8ClampedArray(n * 4);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const p = i * 4;
    let R = beauty[p] / 255, G = beauty[p + 1] / 255, B = beauty[p + 2] / 255, A = beauty[p + 3] / 255;
    let gA = 0;
    if (obj[i]) {
      const shade = 1 - strength * (1 - Math.pow(clamp01(r[i]), gamma));
      R *= shade; G *= shade; B *= shade;
      if (saturation !== 1 || lift !== 0) {
        const l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
        R = lift + (1 - lift) * (l + (R - l) * saturation);
        G = lift + (1 - lift) * (l + (G - l) * saturation);
        B = lift + (1 - lift) * (l + (B - l) * saturation);
      }
    } else {
      const d = Math.hypot((x - cx) / span, (y - cy) / (span * 0.6)) / RIG.contact.falloff;
      const fall = Math.pow(clamp01(1 - d), 1.5);
      gA = g[i] * RIG.contact.opacity * fall;
      A *= fall; // fade the key shadow too: no hard frustum edge
    }
    const oA = A + gA * (1 - A);
    const k = oA > 0 ? A / oA : 0;
    out[p] = clamp01(R * k) * 255; out[p + 1] = clamp01(G * k) * 255; out[p + 2] = clamp01(B * k) * 255; out[p + 3] = oA * 255;
  }
  return out;
}

/** Mask render (white part on black object, transparent background) to a
 * white-on-transparent RGBA mask: RGB always 255, alpha = part coverage. */
export function maskToAlpha(mask, w, h) {
  const n = w * h, out = new Uint8ClampedArray(n * 4);
  let lit = 0;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const a = Math.round((mask[p] * mask[p + 3]) / 255);
    out[p] = out[p + 1] = out[p + 2] = 255; out[p + 3] = a;
    if (a > 127) lit++;
  }
  return { data: out, lit };
}

export function unionMasks(masks) {
  const out = new Uint8ClampedArray(masks[0].length);
  out.fill(255);
  for (let p = 3; p < out.length; p += 4) { let a = 0; for (const m of masks) if (m[p] > a) a = m[p]; out[p] = a; }
  return out;
}
