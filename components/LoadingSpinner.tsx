import { uiPalette, accent, colors, withAlpha, radius, elevationStyle } from '@/lib/config/theme';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MotiView } from '@/components/anim/MotiStub';
import { Loader } from 'lucide-react-native';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { fontScale } from '@/utils/scaling';

interface LoadingSpinnerProps {
  visible: boolean;
  message?: string;
  variant?: 'default' | 'overlay' | 'inline' | 'compact';
  size?: 'small' | 'large';
  color?: string;
}

export default function LoadingSpinner({
  visible,
  message = 'Loading...',
  variant = 'default',
  size = 'large',
  color = accent.info,
}: LoadingSpinnerProps) {
  if (!visible) return null;

  const iconSize = size === 'large' ? 40 : 24;

  const renderContent = () => (
    <View style={styles.content}>
      <MotiView
        from={{ rotate: '0deg' }}
        animate={{ rotate: '360deg' }}
        transition={{
          type: 'timing',
          duration: 1500,
          loop: true,
          repeatReverse: false,
        }}
        style={[styles.spinnerContainer, !message && { marginBottom: 0 }]}
      >
        <Loader size={iconSize} color={color} />
      </MotiView>
      {message ? <Text style={[styles.message, { color }]}>{message}</Text> : null}
    </View>
  );

  if (variant === 'overlay') {
    return (
      <View style={styles.overlay}>
        <View style={[styles.overlayGradient, { backgroundColor: withAlpha(colors.palette.black, 0.7) }]}>
          <View style={styles.overlayContent}>
            {renderContent()}
          </View>
        </View>
      </View>
    );
  }

  if (variant === 'inline') {
    return (
      <View style={styles.inlineContainer}>
        {renderContent()}
      </View>
    );
  }

  if (variant === 'compact') {
    return renderContent();
  }

  return (
    <View style={styles.defaultContainer}>
      {renderContent()}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: Z_INDEX.LOADING,
  },
  overlayGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayContent: {
    backgroundColor: withAlpha(uiPalette.white, 0.95),
    borderRadius: radius.card,
    padding: 24,
    ...elevationStyle('e3'),
  },
  defaultContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  inlineContainer: {
    padding: 16,
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
  },
  spinnerContainer: {
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    fontSize: fontScale(16),
    color: uiPalette.slate,
    textAlign: 'center',
    fontWeight: '500',
  },
});

