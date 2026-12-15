/**
 * LifeRibbonSheet - the whole life ribbon, behind the Profile tab's
 * "See all N" (Immersive 2 Stage E fix, juror P2-3).
 *
 * The tab shows the newest `RIBBON_ROWS_SHOWN` items of `buildLifeRibbon`;
 * this sheet shows all of them, with the same rows (`RibbonRows`), so the
 * count on the chip is the count of what opens. It used to open the This
 * Life timeline, which is a different list (`buildLifeTimeline`: no people
 * met, no homes, no trips, plus journal nudges), so "See all 23" could open
 * nine rows. The This Life timeline is still reachable from Your Story.
 *
 * Read-only, nothing moves. Back, the close button and a swipe down close.
 */
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import type { GameState } from '@/contexts/game/types';
import Sheet from '@/components/ui/Sheet';
import { RibbonRows } from '@/components/profile/LifeRibbon';
import { buildLifeRibbon } from '@/lib/profile/lifeRibbon';
import { getThemeColors } from '@/lib/config/theme';
import { responsiveSpacing } from '@/utils/scaling';

export interface LifeRibbonSheetProps {
  visible: boolean;
  onClose: () => void;
  state: GameState;
  darkMode: boolean;
}

export default function LifeRibbonSheet({ visible, onClose, state, darkMode }: LifeRibbonSheetProps) {
  const theme = getThemeColors(darkMode);
  const ribbon = useMemo(() => (visible ? buildLifeRibbon(state) : null), [visible, state]);
  if (!visible || !ribbon) return null;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="bottom"
      title="Your life so far"
      subtitle={`${ribbon.items.length} milestone${ribbon.items.length === 1 ? '' : 's'}, newest first`}
      scrollable={false}
      maxHeightFraction={0.85}
      testID="life-ribbon-sheet"
    >
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator>
        <RibbonRows
          rows={ribbon.items}
          undated={ribbon.undated}
          lifeStartWeek={state.lifeStartWeek}
          theme={theme}
          idPrefix="life-ribbon-sheet-row"
        />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // flexShrink so the list bounds inside the maxHeight sheet (the soft-lock
  // class __tests__/render/modalListsShrink.test.ts ratchets).
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingBottom: responsiveSpacing.md },
});
