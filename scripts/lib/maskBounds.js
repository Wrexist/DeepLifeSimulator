/**
 * Normalised alpha bounds of a glow mask (Immersive 2 IM1-01 support).
 *
 * Pure: takes a decoded RGBA image ({ width, height, data }) and returns the
 * bounding box of every pixel whose alpha is above ALPHA_THRESHOLD, as
 * { x, y, w, h } in 0-1 of the image (rounded OUTWARD to 3 decimals, so the
 * box always covers the mask). Null for an empty mask.
 */
const ALPHA_THRESHOLD = 24;

function floor3(n) { return Math.floor(n * 1000) / 1000; }
function ceil3(n) { return Math.ceil(n * 1000 - 1e-9) / 1000; }

function maskBounds(img, threshold = ALPHA_THRESHOLD) {
  const { width, height, data } = img;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const left = floor3(x0 / width), top = floor3(y0 / height);
  const right = Math.min(1, ceil3((x1 + 1) / width)), bottom = Math.min(1, ceil3((y1 + 1) / height));
  return { x: left, y: top, w: Math.round((right - left) * 1000) / 1000, h: Math.round((bottom - top) * 1000) / 1000 };
}

/** Does `b` cover every pixel above the threshold? (The test's "cover the mask" property.) */
function boundsCover(img, b, threshold = ALPHA_THRESHOLD) {
  const { width, height, data } = img;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= threshold) continue;
      if (x / width < b.x - 1e-9 || (x + 1) / width > b.x + b.w + 1e-6) return false;
      if (y / height < b.y - 1e-9 || (y + 1) / height > b.y + b.h + 1e-6) return false;
    }
  }
  return true;
}

module.exports = { ALPHA_THRESHOLD, maskBounds, boundsCover };
