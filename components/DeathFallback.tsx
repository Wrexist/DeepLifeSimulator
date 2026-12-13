import React, { useCallback } from 'react';
import { Modal, View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { accent, colors as theme, getThemeColors, typography } from '@/lib/config/theme';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import { useOnboarding } from '@/src/features/onboarding/OnboardingContext';
import { NEW_LIFE_SLOT_UNSET } from '@/src/features/onboarding/slotSafety';
import { suspendLifeAutosave } from '@/utils/autosaveSuspension';
import { logger } from '@/utils/logger';
import { scale, fontScale } from '@/utils/scaling';

/**
 * TICK-2: the death screen of last resort.
 *
 * When `DeathPopup` fails to render (a throw in its heir or inheritance maths,
 * a lazy chunk that will not load), its error boundary used to clear
 * `showDeathPopup`. That flag is the only death gate on the weekly tick, so the
 * character simply kept living: a free revive, and with `deathRibbonPaidForLife`
 * already set the next real death paid nothing.
 *
 * This screen is shown instead and the death stands. It is imported eagerly and
 * computes nothing about the life - no heirs, no inheritance - so it cannot fail
 * for the reasons the real screen did. It offers a retry of the real screen and
 * two ways out that leave the dead life on disk exactly as it is:
 *
 *  - Start New Life: the save-slot picker, the same route the real screen takes
 *    when it has no slot to reuse. The dead save is not deleted here; the picker
 *    owns overwriting a slot.
 *  - Main Menu: Continue reloads the save from disk, which reopens the death.
 *
 * Both suspend the ambient autosave BEFORE the in-memory flag is lowered (the
 * SAVE2-3 ordering), so no living copy of the dead character can be written.
 */
export interface DeathFallbackProps {
  /** Remount the real death screen. */
  onRetry: () => void;
}

export default function DeathFallback({ onRetry }: DeathFallbackProps) {
  const darkMode = useGameSelector((s) => s?.settings?.darkMode !== false);
  const setGameState = useSetGameState();
  const router = useRouter();
  const { setState: setOnboardingState } = useOnboarding();
  const c = getThemeColors(darkMode);

  const leaveDeadLife = useCallback(
    (reason: string) => {
      suspendLifeAutosave(reason);
      // In memory only: the fallback is rendered from this flag and would
      // otherwise sit over the menus. The death itself is kept on disk.
      setGameState((prev) => (prev.showDeathPopup ? { ...prev, showDeathPopup: false } : prev));
    },
    [setGameState],
  );

  const handleNewLife = useCallback(() => {
    try {
      leaveDeadLife('death fallback -> save slots');
      setOnboardingState((prev) => ({ ...prev, slot: NEW_LIFE_SLOT_UNSET }));
      router.replace('/(onboarding)/SaveSlots');
    } catch (error) {
      logger.error('[DeathFallback] Failed to open save slots:', error);
    }
  }, [leaveDeadLife, setOnboardingState, router]);

  const handleMainMenu = useCallback(() => {
    try {
      leaveDeadLife('death fallback -> main menu');
      router.replace('/(onboarding)/MainMenu');
    } catch (error) {
      logger.error('[DeathFallback] Failed to open main menu:', error);
    }
  }, [leaveDeadLife, router]);

  return (
    <Modal visible transparent={false} animationType="none" onRequestClose={() => {}}>
      <View style={[styles.container, { backgroundColor: c.background }]}>
        <Text style={[styles.title, { color: c.text }]}>Your life has ended</Text>
        <Text style={[styles.body, { color: c.textSecondary }]}>
          The death screen could not be shown. Your save is safe. You can try again, start a new life,
          or return to the main menu.
        </Text>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, { backgroundColor: accent.info }, pressed && { opacity: 0.8 }]}
          onPress={onRetry}

        >
          <Text style={styles.buttonText}>Try Again</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, { backgroundColor: c.surfaceElevated }, pressed && { opacity: 0.8 }]}
          onPress={handleNewLife}

        >
          <Text style={[styles.buttonText, { color: c.text }]}>Start New Life</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, { backgroundColor: c.surfaceElevated }, pressed && { opacity: 0.8 }]}
          onPress={handleMainMenu}

        >
          <Text style={[styles.buttonText, { color: c.text }]}>Main Menu</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'flex-start',
    padding: scale(24),
  },
  title: {
    fontSize: fontScale(24),
    fontWeight: typography.weight.bold,
    marginBottom: scale(12),
    textAlign: 'left',
  },
  body: {
    fontSize: fontScale(15),
    lineHeight: fontScale(21),
    marginBottom: scale(24),
    textAlign: 'left',
  },
  button: {
    width: '100%',
    maxWidth: scale(320),
    paddingVertical: scale(14),
    borderRadius: scale(12),
    alignItems: 'center',
    marginBottom: scale(12),
  },
  buttonText: {
    fontSize: fontScale(16),
    fontWeight: '600',
    color: theme.palette.white,
  },
});
