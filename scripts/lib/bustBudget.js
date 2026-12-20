/**
 * The shipped avatar-bust budget (assets/images/avatar-bust).
 *
 * The avatar is a sculpted bust picked from a fixed set (lib/avatar/bust.ts,
 * owner decision 2026-12-20), imported by scripts/art/import-busts.mjs into
 * the `bust` size class (384x384 WebP with alpha, scripts/lib/artQa.mjs).
 * Like the studio-night family (studioNightBudget.js) it is held two ways:
 * every file against its class budget, and the family against a ceiling that
 * is only ever raised by what an import measured, in the commit that ships it.
 *
 *   pilot (6 busts, measured 2026-12-20, q88 / alpha 80,
 *          21.3-27.3 KB each)                       140.4 KB  (6 files)
 *                                                   -------
 *   full set (132 busts, measured 2026-12-20, same
 *          encoder, fine-hair files stepped down to fit
 *          30 KB; pilots pruned)                  3026.7 KB  (132 files)
 *                                                   -------
 *   ceiling: the measured total, rounded up to 1 KB    3027 KB
 *
 * Inside ASSET_BUDGET_MB (assetBudget.js). Raise the ceiling only by what a
 * later import measures, and add its row above.
 */
const fs = require('fs');
const path = require('path');

const AVATAR_BUST_BUDGET_KB = 3027;

/**
 * @param {string} dir the shipped folder
 * @param {string[]} files registered file names
 * @param {{width:number,height:number,maxBytes:number}} cls the `bust` size class
 * @param {(buf: Buffer) => ({width:number,height:number}|null)} sizeOf WebP header reader
 */
function evaluateBusts(dir, files, cls, sizeOf) {
  const violations = [];
  let totalBytes = 0;
  for (const f of files) {
    const buf = fs.readFileSync(path.join(dir, f));
    totalBytes += buf.length;
    const size = sizeOf(buf);
    if (!size) violations.push(`${f}: not a WebP`);
    else if (size.width !== cls.width || size.height !== cls.height) {
      violations.push(`${f}: ${size.width}x${size.height}, the bust class is ${cls.width}x${cls.height}`);
    }
    if (buf.length > cls.maxBytes) violations.push(`${f}: ${(buf.length / 1024).toFixed(1)} KB > ${cls.maxBytes / 1024} KB bust budget`);
  }
  if (totalBytes > AVATAR_BUST_BUDGET_KB * 1024) {
    violations.push(`family total ${(totalBytes / 1024).toFixed(1)} KB > ${AVATAR_BUST_BUDGET_KB} KB ceiling`);
  }
  return { totalBytes, violations };
}

module.exports = { AVATAR_BUST_BUDGET_KB, evaluateBusts };
