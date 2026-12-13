/** Flat gold HUD circle. Still: the 5 s gleam loop went in the plain pass. */
import React from 'react';
import { StyleSheet, View, ViewStyle, Pressable } from 'react-native';
import { Store } from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';
import { accent } from '@/lib/config/theme';

/** One flat gold fill (plain pass, 2026-12: the light-to-deep metal gradient
 *  was decoration). Identical in both themes: the HUD sits on a dark bar in both. */
const GOLD_FILL = accent.gold;

interface GoldStoreButtonProps {
  onPress: () => void;
  /** The shared HUD icon-button style, so this keeps the exact footprint of the
   *  Help and Settings buttons beside it. */
  buttonStyle?: ViewStyle | ViewStyle[];
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

function GoldStoreButton({
  onPress,
  buttonStyle,
  accessibilityLabel = 'Open Shop',
  accessibilityHint = 'Tap to open the shop for gems, upgrades, perks, and Remove Ads',
}: GoldStoreButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [buttonStyle, pressed && { opacity: 0.85 }]}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
    >
      <View style={styles.fill}>
        <Svg pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill, { zIndex: -1 }]}
          width="100%" height="100%" viewBox="0 0 44 44">
          <Circle cx={22} cy={22} r={21.5} fill={GOLD_FILL} />
        </Svg>
        <Store size={22} color="#7C2D12" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: {
    zIndex: 0,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default React.memo(GoldStoreButton);
