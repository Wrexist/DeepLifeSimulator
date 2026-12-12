import { uiPalette } from '@/lib/config/theme';
import React from 'react';
import {
  Animated,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOnboardingScreenAnimation } from '@/hooks/useOnboardingScreenAnimation';
import { responsivePadding } from '@/utils/scaling';


interface OnboardingScreenShellV2Props {
  children: React.ReactNode;
  floatingButton?: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  showParticles?: boolean;
  /** Plain game background for focused editing surfaces. */
  quiet?: boolean;
  /** Reserve footer space so controls cannot cover the scrolling editor. */
  footerInFlow?: boolean;
}

export default function OnboardingScreenShellV2({
  children,
  floatingButton,
  contentContainerStyle,
  showParticles = false,
  quiet = false,
  footerInFlow = false,
}: OnboardingScreenShellV2Props) {
  const insets = useSafeAreaInsets();
  const { opacity, translateY, rotate } = useOnboardingScreenAnimation({
    duration: 1000,
    offsetY: 50,
    // No drifting background orbs any more (the plain pass); only the
    // optional particles still read `rotate`.
    rotateBackground: !quiet && !!showParticles,
  });

  return (
    <View style={styles.container}>
      {/* Main content */}
      <Animated.View
        style={[
          styles.content,
          {
            opacity,
            transform: [{ translateY }],
            // Just the safe-area inset plus a small breathing gap. The screen's
            // own glass header already supplies its top padding, so the old
            // flat +50 here was pure dead space above the title.
            paddingTop: insets.top + 8,
          },
          contentContainerStyle,
        ]}
      >
        {children}
      </Animated.View>

      {/* Floating button */}
      {floatingButton ? (
        <View style={[footerInFlow ? styles.flowFooter : styles.floatingButtonWrap, { bottom: 0, paddingBottom: Math.max(16, insets.bottom), paddingTop: 12, backgroundColor: uiPalette.navy }]}>
          {floatingButton}
        </View>
      ) : null}

      {/* Optional floating particles */}
      {showParticles ? (
        <View style={styles.particlesContainer}>
          {[...Array(8)].map((_, index) => (
            <Animated.View
              key={index}
              style={[
                styles.particle,
                {
                  left: `${(index * 12.5) % 100}%`,
                  top: `${(index * 15) % 100}%`,
                  transform: [{ rotate }],
                },
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flowFooter: {
    paddingHorizontal: responsivePadding.horizontal,
  },
  container: {
    flex: 1,
    backgroundColor: uiPalette.navy,
    overflow: 'hidden',
  },
  content: {
    flex: 1,
  },
  floatingButtonWrap: {
    position: 'absolute',
    left: responsivePadding.large,
    right: responsivePadding.large,
    zIndex: 10,
  },
  particlesContainer: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  },
  particle: {
    position: 'absolute',
    width: 4,
    height: 4,
    backgroundColor: 'rgba(59,130,246,0.3)',
    borderRadius: 2,
  },
});
