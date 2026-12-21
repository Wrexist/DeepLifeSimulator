/**
 * EmptyStage - the stage with nothing on it (audit/S3.md §1.4).
 *
 * Where an app has a stage, its empty state is quiet and intentional: one
 * line and one primary, with at most the object the app is about drawn
 * small and unlit above them (keys for property, a passport for travel). No
 * plinth (owner screenshots 2026-12-20: a bare plinth floating in an empty
 * app read as a missing image), and no glow: a pool behind nothing is
 * decoration (plain pass, 2026-12). The line and the button sit left, like
 * every other empty state.
 *
 * The line sits UNDER the object, never on it (no text over art). The object
 * is decorative; the line and the button are the content. With no object
 * there is no art box at all, only the words.
 */
import React from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import Button from '@/components/ui/Button';

export interface EmptyStageProps {
  /** One line: what will stand here ("Your companion will live here"). */
  line: string;
  /** The app's own object (a studio-night bake), drawn small and unlit. Omit for words only. */
  object?: ImageSourcePropType;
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

/** The object's box, and how far its light is down: present, not lit (nothing is owned yet). */
export const EMPTY_OBJECT_SIZE = scale(96);
export const EMPTY_OBJECT_OPACITY = 0.7;

export default function EmptyStage({ line, object, action, style, testID }: EmptyStageProps) {
  const { theme } = useTheme();
  return (
    <View style={[styles.root, style]} testID={testID}>
      {object ? (
        <View
          style={styles.stage}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Image
            source={object}
            style={styles.object}
            resizeMode="contain"
            resizeMethod="resize"
            fadeDuration={0}
            accessible={false}
            testID={testID ? `${testID}-object` : undefined}
          />
        </View>
      ) : null}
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
  stage: { alignSelf: 'center', alignItems: 'center', justifyContent: 'flex-end', marginBottom: responsiveSpacing.md },
  object: { width: EMPTY_OBJECT_SIZE, height: EMPTY_OBJECT_SIZE, opacity: EMPTY_OBJECT_OPACITY },
  line: { fontSize: fontScale(15), textAlign: 'left' },
  button: { marginTop: responsiveSpacing.md, minWidth: scale(180) },
});
