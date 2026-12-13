/**
 * UX-8 (OfferCenterModal half): the close circle is drawn at scale(34), below
 * the 44pt minimum, and had no hitSlop. It must carry one sized from the drawn
 * width so the touch target reaches 44pt.
 */
import fs from 'fs';
import path from 'path';
import { MIN_TOUCH_TARGET, hitSlopToMinTarget } from '@/utils/touchTargets';
import { scale } from '@/utils/scaling';

const SRC = fs.readFileSync(path.join(__dirname, '../../components/OfferCenterModal.tsx'), 'utf8');

describe('OfferCenterModal close button', () => {
  it('declares a hitSlop that matches the drawn size of closeBtn', () => {
    const width = SRC.match(/closeBtn:\s*{\s*width:\s*scale\((\d+)\)/);
    expect(width).not.toBeNull();
    const drawn = Number(width![1]);

    const button = SRC.match(/<(?:TouchableOpacity|Pressable)[^>]*?style={(?:styles\.closeBtn|\(\{ pressed \}\) => \[styles\.closeBtn[^\]]*\])}[\s\S]*?>/);
    expect(button).not.toBeNull();
    expect(button![0]).toContain(`hitSlop={hitSlopToMinTarget(scale(${drawn}))}`);

    const slop = hitSlopToMinTarget(scale(drawn));
    expect(scale(drawn) + slop.left + slop.right).toBeGreaterThanOrEqual(scale(MIN_TOUCH_TARGET));
    expect(scale(drawn) + slop.top + slop.bottom).toBeGreaterThanOrEqual(scale(MIN_TOUCH_TARGET));
  });
});
