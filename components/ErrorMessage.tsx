import { uiPalette, typography, accent, colors as themeColors, duration, elevationStyle, withAlpha, radius } from '@/lib/config/theme';
import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotiView } from '@/components/anim/MotiStub';
import { X, RefreshCw, Info, AlertCircle, AlertOctagon, XCircle, FileText } from 'lucide-react-native';
import { hitSlopToMinTarget, MIN_TOUCH_TARGET } from '@/utils/touchTargets';
import { fontScale, responsiveBorderRadius } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface ErrorMessageProps {
 visible: boolean;
 title?: string;
 message: string;
 severity?: 'info'|'warning'|'error'|'critical';
 onDismiss?: () => void;
 onRetry?: () => void;
 /**
  * Called when the player taps "Report" on a real error (error/critical).
  * Wired from UIUXOverlay to send a comprehensive diagnostic report.
  */
 onReport?: () => void;
 autoDismiss?: boolean;
 dismissAfter?: number;
 /** Position in the visible banner stack - offsets each so they don't overlap. */
 stackIndex?: number;
}

export default function ErrorMessage({
 visible,
 title,
 message,
 severity = 'error',
 onDismiss,
 onRetry,
 onReport,
 autoDismiss = false,
 dismissAfter = 5000,
 stackIndex = 0,
}: ErrorMessageProps) {
 const insets = useSafeAreaInsets();
 React.useEffect(() => {
 if (visible && autoDismiss && onDismiss) {
 const timer = setTimeout(onDismiss, dismissAfter);
 return () => clearTimeout(timer);
 }
 return;
 }, [visible, autoDismiss, onDismiss, dismissAfter]);

 if (!visible) return null;
 // Nothing to say: an empty banner (icon + X only) reads as a broken event.
 if (!message?.trim() && !title?.trim()) return null;

 const getSeverityColors = () => {
 switch (severity) {
 case 'info':
 return [accent.info, uiPalette.blue];
 case 'warning':
 return [accent.warning, themeColors.palette.warningLight];
 case 'critical':
 return ['#DC2626', accent.danger];
 default: // error
 return [accent.danger, themeColors.palette.dangerLight];
 }
 };

 const getIcon = () => {
 switch (severity) {
 case 'info':
 return Info;
 case 'warning':
 // Friendly rounded icon - no alarming yellow triangle for advisories.
 return AlertCircle;
 case 'critical':
 return AlertOctagon;
 default:
 return XCircle;
 }
 };

 // Real errors (error/critical) are the only place we surface a "Report"
 // action - gameplay advisories (info/warning) stay quiet and dismissible.
 const isRealError = severity === 'error' || severity === 'critical';

 const colors = getSeverityColors();
 const IconComponent = getIcon();

 return (
 <MotiView
 from={{ opacity: 0, translateY: -20 }}
 animate={{ opacity: 1, translateY: 0 }}
 exit={{ opacity: 0, translateY: -20 }}
 transition={{ type: 'timing', duration: duration.base }}
 style={[
 styles.container,
 // Sit below the status bar / notch, and stagger multiple banners so they
 // don't render superimposed (each ~96pt tall incl. margin).
 { marginTop: insets.top + 8 + stackIndex * 96 },
 ]}
 >
 <View style={[styles.gradient, { backgroundColor: (colors as [string, string])[0] }]}>
 <View style={styles.content}>
 <View style={styles.header}>
 <IconComponent size={24} color={uiPalette.white} strokeWidth={2.4} />
 <View style={styles.textContainer}>
 {title && <Text style={styles.title}>{title}</Text>}
 <Text style={styles.message}>{message}</Text>
 </View>
 {onDismiss && (
 <Pressable onPress={onDismiss} style={({ pressed }) => [styles.dismissButton, pressed && { opacity: PRESSED_OPACITY }]} hitSlop={hitSlopToMinTarget(28)} accessibilityRole="button" accessibilityLabel="Dismiss">
 <X size={20} color={uiPalette.white}/>
 </Pressable>
 )}
 </View>
 
 {(onRetry || (isRealError && onReport)) && (
 <View style={styles.actions}>
 {onRetry && (
 <Pressable accessibilityRole="button" onPress={onRetry} style={({ pressed }) => [styles.retryButton, pressed && { opacity: PRESSED_OPACITY }]}>
 <RefreshCw size={16} color={uiPalette.white}/>
 <Text style={styles.retryText}>Retry</Text>
 </Pressable>
 )}
 {isRealError && onReport && (
 <Pressable accessibilityRole="button" onPress={onReport} style={({ pressed }) => [styles.supportButton, pressed && { opacity: PRESSED_OPACITY }]}>
 <FileText size={16} color={uiPalette.white}/>
 <Text style={styles.supportText}>Report</Text>
 </Pressable>
 )}
 </View>
 )}
 </View>
 </View>
 </MotiView>
 );
}

const styles = StyleSheet.create({
 container: {
 margin: 16,
 borderRadius: responsiveBorderRadius.lg,
 ...elevationStyle('e3'),
 },
 gradient: {
 borderRadius: responsiveBorderRadius.lg,
 padding: 16,
 },
 content: {
 flex: 1,
 },
 header: {
 flexDirection: 'row',
 alignItems: 'flex-start',
 },
 textContainer: {
 flex: 1,
 },
 title: {
 fontSize: fontScale(16),
 fontWeight: typography.weight.bold,
 color: uiPalette.white,
 marginBottom: 4,
 },
 message: {
 fontSize: fontScale(14),
 color: uiPalette.white,
 lineHeight: fontScale(20),
 },
 dismissButton: {
 padding: 4,
 marginLeft: 8,
 },
 actions: {
 flexDirection: 'row',
 justifyContent: 'flex-end',
 marginTop: 12,
 gap: 8,
 },
 retryButton: {
 flexDirection: 'row',
 alignItems: 'center',
 backgroundColor: withAlpha(uiPalette.white, 0.2),
 paddingHorizontal: 12,
 paddingVertical: 6,
 borderRadius: radius.control,
 minHeight: MIN_TOUCH_TARGET, // A11Y-10: ~28 pt -> 44 pt
 },
 retryText: {
 color: uiPalette.white,
 fontSize: fontScale(12),
 fontWeight: '600',
 marginLeft: 4,
 },
 supportButton: {
 flexDirection: 'row',
 alignItems: 'center',
 backgroundColor: withAlpha(uiPalette.white, 0.2),
 paddingHorizontal: 12,
 paddingVertical: 6,
 borderRadius: radius.control,
 minHeight: MIN_TOUCH_TARGET, // A11Y-10: ~28 pt -> 44 pt
 },
 supportText: {
 color: uiPalette.white,
 fontSize: fontScale(12),
 fontWeight: '600',
 marginLeft: 4,
 },});

