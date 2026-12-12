/**
 * EmptyStage - the stage with nothing on it (audit/S3.md §1.4).
 *
 * Where an app has a stage, its empty state is that same stage, empty: the
 * slate plinth at 40%, one line, one primary. No glow under it: a pool
 * behind an empty plinth is decoration (plain pass, 2026-12). The line and
 * the button sit left, like every other empty state. It replaces
 * the icon-in-a-disc `EmptyState` in Pets, the Real Estate portfolio, Garage
 * and the Luxury collection, so "you own nothing yet" reads as a place
 * waiting for its object rather than an error screen.
 *
 * The line sits UNDER the plinth, never on it (no text over art). The plinth
 * is decorative; the line and the button are the content.
 */
import React from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import Button from '@/components/ui/Button';
import { studioNightArt } from './studioNightArt';

export interface EmptyStageProps {
  /** One line: what will stand here ("Your companion will live here"). */
  line: string;
  /** The one primary action, when the screen has one. */
  action?: { label: string; onPress: () => void; disabled?: boolean };
  /**
   * @deprecated Ignored. The empty stage no longer draws a pool; kept so the
   * existing call sites compile.
   */
  hue?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const PLINTH_W = scale(200);
const STAGE_W = scale(260);

export default function EmptyStage({ line, action, style, testID }: EmptyStageProps) {
  const { theme } = useTheme();
  return (
    <View style={[styles.root, style]} testID={testID}>
      <View style={styles.stage} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Image
          source={studioNightArt.plinth.base}
          style={styles.plinth}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          testID={testID ? `${testID}-plinth` : undefined}
        />
      </View>
      <Text style={[styles.line, { color: theme.textMuted }]}>{line}</Text>
      {action ? (
        <Button
          label={action.label}
          onPress={action.onPress}
          disabled={action.disabled}
          emphasis="primary"
          style={styles.button}
          testID={testID ? `${testID}-action` : undefined}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'flex-start', paddingVertical: responsiveSpacing.lg },
  // The art keeps its place in the middle of the band; the text does not.
  stage: { alignSelf: 'center', width: STAGE_W, height: scale(150), alignItems: 'center', justifyContent: 'flex-end' },
  plinth: { width: PLINTH_W, height: PLINTH_W * 0.5, opacity: 0.4 },
  line: { marginTop: responsiveSpacing.md, fontSize: fontScale(15), textAlign: 'left' },
  button: { marginTop: responsiveSpacing.md, minWidth: scale(180) },
});
