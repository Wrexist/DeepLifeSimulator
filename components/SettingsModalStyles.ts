import { colors, elevation, uiPalette } from '@/lib/config/theme';
/**
 * Styles for SettingsModal.
 *
 * Extracted verbatim from components/SettingsModal.tsx to keep the modal logic
 * readable. Static module-level StyleSheet — no component-scope dependencies.
 */
import { Platform, StyleSheet } from 'react-native';
import {
  responsivePadding,
  responsiveFontSize,
  responsiveSpacing,
  responsiveBorderRadius,
  scale,
  fontScale,
} from '@/utils/scaling';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { getShadow } from '@/utils/shadow';

export const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    backdropFilter: 'none',
  },
  blurOverlay: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    padding: responsivePadding.large,
  },
  overlayDark: {
    backgroundColor: elevation.e0.fill,
    backdropFilter: 'none',
  },
  // Stage 6 (S2 S-1): Settings is a full-height grouped list on the canvas,
  // not a centred card. One column, at most 560 pt wide on a tablet.
  sheetFrame: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  modal: {
    flex: 1,
    width: '100%',
    maxWidth: 560,
    backgroundColor: elevation.e0.fill,
    overflow: 'hidden',
  },
  header: {
    padding: responsivePadding.large,
    paddingBottom: responsivePadding.medium,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
    backgroundColor: '#FAFBFC',
  },
  glassHeader: { backgroundColor: elevation.e0.fill, paddingHorizontal: responsiveSpacing.md, paddingVertical: responsiveSpacing.sm },
  glassOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    borderRadius: 20,
  },
  glassTitleIcon: { width: scale(24), height: scale(24), alignItems: 'center', justifyContent: 'center', marginRight: responsiveSpacing.compact },
  glassCloseButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: elevation.e1.fill, alignItems: 'center', justifyContent: 'center' },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -responsiveSpacing.sm },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontSize: responsiveFontSize.xl,
    fontWeight: 'bold',
    color: uiPalette.surface,
  },
  titleDark: {
    color: uiPalette.paper,
  },
  closeButton: {
    borderRadius: scale(20),
    overflow: 'hidden',
  },
  content: { flex: 1 },
  contentInner: {
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.sm,
    paddingBottom: responsiveSpacing.xl,
  },
  /** Space between grouped sections (iOS: a clear gap, no rules). */
  groups: { gap: responsiveSpacing.lg },
  privacyRequest: { gap: responsiveSpacing.sm },
  settingItem: {
    marginBottom: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    overflow: 'hidden',
  },
  settingItemDark: {},
  settingItemBlur: {
    borderRadius: responsiveBorderRadius.lg,
    overflow: 'hidden',
  },
  settingItemGradient: { padding: responsiveSpacing.compact, borderRadius: responsiveBorderRadius.md, flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  settingInfo: {
    flex: 1,
  },
  settingHeader: { flexDirection: 'row', alignItems: 'center' },
  settingIconContainer: { width: scale(28), height: scale(28), borderRadius: responsiveBorderRadius.sm, alignItems: 'center', justifyContent: 'center', marginRight: responsiveSpacing.sm },
  settingTextContainer: {
    flex: 1,
  },
  settingTitle: {
    fontSize: responsiveFontSize.base,
    fontWeight: '600',
    color: uiPalette.surface,
    marginBottom: 2,
  },
  settingTitleDark: {
    color: uiPalette.paper,
  },
  settingDescription: { fontSize: responsiveFontSize.sm, lineHeight: fontScale(18), color: colors.dark.textSecondary },
  settingDescriptionDark: { color: colors.dark.textSecondary },
  switchContainer: {
    marginLeft: responsiveSpacing.sm,
  },
  // Enhanced Tab Styles
  tabContainer: { marginBottom: responsiveSpacing.md },
  tabContainerDark: {
    backgroundColor: uiPalette.slate,
  },
  settingsTab: {
    flex: 1,
    borderRadius: responsiveBorderRadius.md,
    overflow: 'hidden',
  },
  activeSettingsTab: {},
  activeTabGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.md,
    ...Platform.select({
      ios: {
        ...getShadow(4, '#000'),
      },
      android: {
        elevation: 3,
      },
      web: {
        ...getShadow(4, '#000'),
      },
    }),
  },
  inactiveTab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
  },
  tabIcon: {
    marginRight: responsiveSpacing.xs,
  },
  settingsTabText: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '500',
    color: uiPalette.lightMuted,
  },
  settingsTabTextDark: {
    color: uiPalette.muted,
  },
  activeSettingsTabText: {
    fontSize: responsiveFontSize.sm,
    fontWeight: '600',
    color: uiPalette.white,
  },
  
  // Enhanced Action Button Styles
  actionButtonContainer: { marginBottom: responsiveSpacing.sm, borderRadius: responsiveBorderRadius.md, overflow: 'hidden' },
  // On-theme glass action row (see SettingsActionButton). Dark surface + a
  // tinted icon chip + left-aligned label — the accent never fills the button.
  glassActionButton: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: responsiveSpacing.sm, paddingHorizontal: responsiveSpacing.compact, backgroundColor: uiPalette.surface, borderRadius: responsiveBorderRadius.md, borderWidth: 1, borderColor: colors.dark.border, gap: responsiveSpacing.compact },
  glassActionIconChip: {
    width: scale(36),
    height: scale(36),
    borderRadius: scale(18),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  glassActionLabel: {
    flex: 1,
    color: uiPalette.paper,
    fontWeight: '600',
    fontSize: responsiveFontSize.base,
  },
  dangerIconContainer: {
    width: scale(36),
    height: scale(36),
    borderRadius: scale(18),
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: responsiveSpacing.sm,
    ...Platform.select({
      ios: {
        ...getShadow(4, '#EF4444'),
      },
      android: {
        elevation: 3,
      },
      web: {
        ...getShadow(4, '#EF4444'),
      },
    }),
  },
  dangerTitle: {
    fontSize: responsiveFontSize.base,
    fontWeight: '600',
    color: '#EF4444',
  },
  completedBadge: {
    width: scale(24),
    height: scale(24),
    borderRadius: scale(12),
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.5)',
  },
  goalTitle: {
    display: 'none',
  },
  goalDesc: {
    display: 'none',
  },
  // Discord Button Styles
  discordButtonContainer: {
    marginBottom: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    overflow: 'visible',
    position: 'relative',
    ...Platform.select({
      ios: {
        ...getShadow(16, '#5865F2'),
      },
      android: {
        elevation: 8,
      },
      web: {
        ...getShadow(16, '#5865F2'),
      },
    }),
  },
  discordButtonGlow: {
    position: 'absolute',
    top: -4,
    left: -4,
    right: -4,
    bottom: -4,
    borderRadius: responsiveBorderRadius.lg + 4,
    zIndex: 0,
  },
  discordButtonGlowGradient: {
    flex: 1,
    borderRadius: responsiveBorderRadius.lg + 4,
  },
  discordButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: responsiveSpacing.lg,
    paddingHorizontal: responsiveSpacing.lg,
    borderRadius: responsiveBorderRadius.lg,
    position: 'relative',
    zIndex: 1,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  discordButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  discordButtonIcon: {
    marginRight: responsiveSpacing.sm,
  },
  discordButtonTextContainer: {
    flex: 1,
    alignItems: 'center',
  },
  discordButtonText: {
    color: uiPalette.white,
    fontWeight: '700',
    fontSize: responsiveFontSize.base + 2,
    textAlign: 'center',
  },
  discordButtonRewardText: {
    color: uiPalette.white,
    fontWeight: '500',
    fontSize: responsiveFontSize.sm,
    marginTop: 2,
    opacity: 0.9,
  },
  discordBadge: {
    backgroundColor: '#10B981',
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: 4,
    borderRadius: responsiveBorderRadius.md,
    marginLeft: responsiveSpacing.sm,
    ...Platform.select({
      ios: {
        ...getShadow(4, '#10B981'),
      },
      android: {
        elevation: 3,
      },
      web: {
        ...getShadow(4, '#10B981'),
      },
    }),
  },
  discordBadgeText: {
    color: uiPalette.white,
    fontWeight: '700',
    fontSize: responsiveFontSize.xs,
    letterSpacing: 0.5,
  },
  // Liquid Glass Reward Popup
  rewardOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    zIndex: Z_INDEX.MODAL,
  },
  rewardOverlayTouch: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rewardCard: {
    width: '82%',
    maxWidth: scale(340),
    borderRadius: responsiveBorderRadius.xl + 4,
    overflow: 'hidden',
    // Solid slate panel so the card reads as a real surface (the indigo film
    // and accent stripe are gone: one accent, E14 L2).
    backgroundColor: 'rgba(15,23,42,0.97)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.35,
        shadowRadius: 24,
      },
      android: { elevation: 16 },
    }),
  },
  rewardGradient: {
    alignItems: 'center',
    paddingTop: scale(8),
    paddingBottom: scale(24),
    paddingHorizontal: scale(24),
  },
  rewardGemContainer: {
    marginBottom: scale(16),
  },
  rewardGemCircle: {
    width: scale(64),
    height: scale(64),
    borderRadius: scale(32),
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 12,
      },
      android: { elevation: 8 },
    }),
  },
  rewardTitle: {
    fontSize: fontScale(22),
    fontWeight: '700',
    color: uiPalette.white,
    letterSpacing: 0.5,
    marginBottom: scale(8),
  },
  rewardAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(6),
    backgroundColor: colors.dark.surfaceInset,
    paddingHorizontal: scale(16),
    paddingVertical: scale(8),
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    marginBottom: scale(12),
  },
  rewardAmountText: {
    fontSize: fontScale(26),
    fontWeight: '800',
    color: colors.dark.text,
  },
  rewardAmountLabel: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: colors.dark.textSecondary,
  },
  rewardMessage: {
    fontSize: fontScale(14),
    color: 'rgba(255, 255, 255, 0.75)',
    textAlign: 'center',
    lineHeight: fontScale(20),
    marginBottom: scale(20),
  },
  rewardDismissButton: {
    width: '100%',
    borderRadius: responsiveBorderRadius.lg,
    overflow: 'hidden',
  },
  rewardDismissGradient: {
    paddingVertical: scale(14),
    alignItems: 'center',
    borderRadius: responsiveBorderRadius.lg,
  },
  rewardDismissText: {
    fontSize: fontScale(16),
    fontWeight: '700',
    color: uiPalette.white,
    letterSpacing: 0.5,
  },
  actionButtonDisabled: {
    opacity: 0.6,
  },
});
