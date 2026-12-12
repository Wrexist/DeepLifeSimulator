/**
 * EmptyStage - the stage with nothing on it (audit/S3.md §1.4).
 *
 * Where an app has a stage, its empty state is that same stage, empty: the
 * slate plinth at 40% under a quiet glow, one line, one primary. It replaces
 * the icon-in-a-disc `EmptyState` in Pets, the Real Estate portfolio, Garage
 * and the Luxury collection, so "you own nothing yet" reads as a place
 * waiting for its object rather than an error screen.
 *
 * The line sits UNDER the plinth, never on it (no text over art). The plinth
 * is decorative; the line and the button are the content.
 */
import React from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { accent } from '@/lib/config/theme';
import { useTheme } from '@/hooks/useTheme';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import Button from '@/components/ui/Button';
import Glow from './Glow';
import { studioNightArt } from './studioNightArt';

export interface EmptyStageProps {
  /** One line: what will stand here ("Your companion will live here"). */
  line: string;
  /** The one primary action, when the screen has one. */
  action?: { label: string; onPress: () => void; disabled?: boolean };
  /** The app's identity hue for the pool (`appStageHue`). */
  hue?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const PLINTH_W = scale(200);
const POOL = scale(260);

export default function EmptyStage({ line, action, hue = accent.brand, style, testID }: EmptyStageProps) {
  const { theme } = useTheme();
  return (
    <View style={[styles.root, style]} testID={testID}>
      <View style={styles.stage} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Glow hue={hue} intensity="quiet" size={POOL} style={styles.pool} />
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
  root: { alignItems: 'center', paddingVertical: responsiveSpacing.lg },
  stage: { width: POOL, height: scale(150), alignItems: 'center', justifyContent: 'flex-end' },
  pool: { position: 'absolute', top: scale(150) / 2 - POOL / 2, left: 0 },
  plinth: { width: PLINTH_W, height: PLINTH_W * 0.5, opacity: 0.4 },
  line: { marginTop: responsiveSpacing.md, fontSize: fontScale(15), textAlign: 'center' },
  button: { marginTop: responsiveSpacing.md, minWidth: scale(180) },
});
