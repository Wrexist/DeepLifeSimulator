import { uiPalette, radius } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * AchievementsModal - the full AchievementsProgress list (a windowed FlatList) in a
 * fullscreen sheet, opened from the Home summary card's "View all". Keeps every
 * bit of the achievements feature intact, just off the Home tab by default.
 */
import React from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { X } from 'lucide-react-native';
import AchievementsProgress from '@/components/AchievementsProgress';
import { scale } from '@/utils/scaling';
import Sheet from '@/components/ui/Sheet';

interface AchievementsModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function AchievementsModal({ visible, onClose }: AchievementsModalProps) {
  // A fullscreen Sheet (Stage 2 S2D): it owns the surface, the motion and
  // the safe-area insets, so the content no longer pads for them itself.
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="fullscreen"
      hideCloseButton
      scrollable={false}
      flush
      // Dark in both themes: AchievementsProgress draws its header and cards
      // in hard-coded light-on-dark colours (it sat on navy before Stage 2).
      surface="dark"
      testID="achievements-sheet"
    >
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.close, pressed && { opacity: PRESSED_OPACITY }]}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Close achievements"
          >
            <X size={scale(22)} color={uiPalette.paper} />
          </Pressable>
        </View>
        {/* PERF-1: the list scrolls (and windows) itself - no outer ScrollView. */}
        <AchievementsProgress contentPaddingBottom={scale(40)} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: scale(12), paddingBottom: scale(2) },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: uiPalette.surface },
});
