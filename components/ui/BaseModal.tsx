/**
 * BaseModal - the legacy overlay API, now a thin wrapper over `Sheet`.
 *
 * Every BaseModal consumer is a Sheet: one overlay primitive, one surface
 * (glass e3 over the modal scrim, SYSTEM §4.2), one motion, one set of close
 * paths, and the nested AlertHost that lets a `gameAlert` raised inside present.
 * This file only keeps BaseModal's exported API and its DEFAULTS, which differ
 * from Sheet's:
 *
 *   variant            'center'  (Sheet: 'bottom')
 *   maxHeightFraction  0.85      (Sheet: 0.9)
 *
 * Usage:
 *   <BaseModal visible={show} onClose={close} title="Settings">
 *     <Text>Content here</Text>
 *   </BaseModal>
 *
 * New code should use `Sheet` directly.
 */

import React, { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';
import Sheet from '@/components/ui/Sheet';

type ModalVariant = 'center' | 'bottom' | 'fullscreen';

interface BaseModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  variant?: ModalVariant;
  /** Content in the footer area (below the scrollable body) */
  footer?: ReactNode;
  /** Disable the close (X) button */
  hideCloseButton?: boolean;
  /** Additional style for the container */
  containerStyle?: ViewStyle;
  /** Whether content should scroll (default true) */
  scrollable?: boolean;
  /** Max height as fraction of screen (default 0.85) */
  maxHeightFraction?: number;
  /** Test ID for testing */
  testID?: string;
}

/** BaseModal's own defaults, kept so no consumer moves when it changed hosts. */
export const BASE_MODAL_DEFAULTS = {
  variant: 'center',
  maxHeightFraction: 0.85,
} as const;

export default function BaseModal({
  visible,
  onClose,
  title,
  subtitle,
  children,
  variant = BASE_MODAL_DEFAULTS.variant,
  footer,
  hideCloseButton = false,
  containerStyle,
  scrollable = true,
  maxHeightFraction = BASE_MODAL_DEFAULTS.maxHeightFraction,
  testID,
}: BaseModalProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      variant={variant}
      footer={footer}
      hideCloseButton={hideCloseButton}
      containerStyle={containerStyle}
      scrollable={scrollable}
      maxHeightFraction={maxHeightFraction}
      // BaseModal always followed the theme (theme.surface + theme.text), and
      // every consumer's content reads the theme too.
      surface="theme"
      testID={testID}
    >
      {children}
    </Sheet>
  );
}
