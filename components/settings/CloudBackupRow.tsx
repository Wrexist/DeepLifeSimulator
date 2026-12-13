import { elevation, uiPalette, withAlpha, colors, typography } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * Settings → "Cloud backup".
 *
 * Renders nothing at all unless the `cloudSave` flag is on (both
 * EXPO_PUBLIC_ENABLE_CLOUD_SAVE and EXPO_PUBLIC_CLOUD_SAVE_URL) - a row that
 * cannot do anything is worse than no row, because the player will try it.
 *
 * Four actions beyond backup/restore's two: a transfer code out, a transfer
 * code in, and a delete. Delete is the GDPR article 17 path and erases more
 * than the backup - leaderboard entries too - which the confirm copy states,
 * because "delete backup" would otherwise undersell what it does.
 *
 * Restore is behind a confirm dialog: it replaces the game currently in
 * memory. The one case that is NOT a choice is a cloud copy that sits behind
 * the live game - `fetchCloudRestoreCandidate` refuses that outright and this
 * shows the refusal (`CLOUD_RESTORE_OLDER_MESSAGE`) rather than offering an
 * "overwrite anyway" escape hatch, which would only ever destroy progress.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { CloudUpload, CloudDownload, Smartphone, KeyRound, Trash2 } from 'lucide-react-native';
import ConfirmDialog from '@/components/ConfirmDialog';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import {
  formatLastBackupLabel,
  getLastCloudBackupAt,
  isCloudBackupEnabled,
  type CloudRestoreOutcome,
} from '@/services/cloudBackup';
import CloudTransferModal, { type TransferMode } from '@/components/settings/CloudTransferModal';
import { deleteCloudSave } from '@/lib/progress/cloud';
import { resolveDeviceId } from '@/utils/deviceIdentity';
import { fontScale, responsiveBorderRadius, responsiveSpacing, scale, touchTargets, verticalScale } from '@/utils/scaling';
import { gameAlert } from '@/utils/gameAlert';


/**
 * Alert title for a restore verdict. Exported so the wording is testable
 * without mounting the row and driving an Alert.
 *
 * Three answers, not two:
 *  - 'older' is the weeksLived-regression refusal - a real answer, not an
 *    error, so it gets its own title and the explanatory message;
 *  - an applied-but-UNSAVED restore is live in memory only, and a title reading
 *    "Backup Restored" over that is the half-truth that gets it lost;
 *  - everything else is "nothing happened".
 */
export function restoreAlertTitle(outcome: CloudRestoreOutcome): string {
  if (outcome.status === 'applied') {
    return outcome.persisted ? 'Backup Restored' : 'Restored - Not Saved Yet';
  }
  return outcome.status === 'older' ? 'Cloud Save Is Older' : 'Nothing Restored';
}

export default function CloudBackupRow() {
  const { backUpToCloud, restoreFromCloud } = useGameActions();
  const enabled = isCloudBackupEnabled();
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [busy, setBusy] = useState<'backup' | 'restore' | 'delete' | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [transfer, setTransfer] = useState<TransferMode | null>(null);

  const refreshStatus = useCallback(async () => {
    const at = await getLastCloudBackupAt();
    setLastBackupAt(at);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refreshStatus();
  }, [enabled, refreshStatus]);

  const handleBackUp = useCallback(async () => {
    if (busy) return;
    setBusy('backup');
    try {
      const result = await backUpToCloud();
      await refreshStatus();
      gameAlert(result.success ? 'Cloud Backup' : 'Backup Failed', result.message);
    } finally {
      setBusy(null);
    }
  }, [backUpToCloud, busy, refreshStatus]);

  const handleRestore = useCallback(async () => {
    if (busy) return;
    setBusy('restore');
    try {
      const outcome = await restoreFromCloud();
      gameAlert(restoreAlertTitle(outcome), outcome.message);
    } finally {
      setBusy(null);
    }
  }, [busy, restoreFromCloud]);

  const handleDelete = useCallback(async () => {
    if (busy) return;
    setBusy('delete');
    try {
      const userId = await resolveDeviceId();
      if (!userId) {
        // No identity means nothing was ever uploaded under one, so there is
        // nothing to erase - and saying "deleted" would be a lie.
        gameAlert('Nothing to delete', 'This device has no cloud backup.');
        return;
      }
      const result = await deleteCloudSave(userId);
      await refreshStatus();
      gameAlert(
        result.success ? 'Cloud Backup Deleted' : 'Delete Failed',
        result.success
          ? 'Your cloud backup and any leaderboard entries for this device have been erased. Your local save is untouched.'
          : (result.error ?? 'Could not reach the server.')
      );
    } finally {
      setBusy(null);
    }
  }, [busy, refreshStatus]);

  if (!enabled) return null;

  return (
    <>
      {/* A flat e1 surface with a hairline border, like a grouped list row. */}
      <View style={[styles.card, { backgroundColor: elevation.e1.fill }]}>
        <Text style={styles.title}>Cloud backup</Text>
        <Text style={styles.status}>{formatLastBackupLabel(lastBackupAt)}</Text>
        <Text style={styles.hint}>
          A copy of this device&apos;s save is kept in the cloud. It is tied to this device, not to an account.
        </Text>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back up this game to the cloud now"
            disabled={busy !== null}
            onPress={() => void handleBackUp()}
            style={({ pressed }) => [styles.action, busy !== null && styles.actionDisabled, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <CloudUpload size={scale(14)} color="#38BDF8" />
            <Text style={styles.actionText}>{busy === 'backup' ? 'Backing up…' : 'Back up now'}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Restore this game from the cloud backup"
            disabled={busy !== null}
            onPress={() => setConfirmRestore(true)}
            style={({ pressed }) => [styles.action, busy !== null && styles.actionDisabled, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <CloudDownload size={scale(14)} color="#FBBF24" />
            <Text style={[styles.actionText, styles.actionTextWarning]}>
              {busy === 'restore' ? 'Restoring…' : 'Restore from cloud'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Get a code to move this save to a new phone"
            disabled={busy !== null}
            onPress={() => setTransfer('show')}
            style={({ pressed }) => [styles.action, busy !== null && styles.actionDisabled, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <Smartphone size={scale(14)} color="#38BDF8" />
            <Text style={styles.actionText}>Move to a new phone</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enter a transfer code from another device"
            disabled={busy !== null}
            onPress={() => setTransfer('enter')}
            style={({ pressed }) => [styles.action, busy !== null && styles.actionDisabled, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <KeyRound size={scale(14)} color="#38BDF8" />
            <Text style={styles.actionText}>I have a code</Text>
          </Pressable>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete this device's cloud backup permanently"
            disabled={busy !== null}
            onPress={() => setConfirmDelete(true)}
            style={({ pressed }) => [styles.action, busy !== null && styles.actionDisabled, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <Trash2 size={scale(14)} color="#F87171" />
            <Text style={[styles.actionText, styles.actionTextDanger]}>
              {busy === 'delete' ? 'Deleting…' : 'Delete cloud backup'}
            </Text>
          </Pressable>
        </View>
      </View>

      <ConfirmDialog
        visible={confirmRestore}
        title="Restore from cloud?"
        message="This replaces the game you are playing right now with the cloud backup. It cannot be undone."
        confirmText="Restore"
        cancelText="Cancel"
        destructive
        type="danger"
        onConfirm={() => {
          setConfirmRestore(false);
          void handleRestore();
        }}
        onCancel={() => setConfirmRestore(false)}
      />

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete cloud backup?"
        message="This permanently erases this device's cloud backup and any leaderboard entries it has. Your local save stays on this phone. This cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        destructive
        type="danger"
        onConfirm={() => {
          setConfirmDelete(false);
          void handleDelete();
        }}
        onCancel={() => setConfirmDelete(false)}
      />

      <CloudTransferModal
        visible={transfer !== null}
        mode={transfer ?? 'show'}
        onClose={() => setTransfer(null)}
        onClaimed={() => void refreshStatus()}
      />
    </>
  );
}

// Full four-sided border, never a one-sided accent stripe (CLAUDE.md Hard Rule #7).
const styles = StyleSheet.create({
  // No `backgroundColor`: the surface is painted by the gradient above, which
  // reads `borderRadius` off this style to clip itself.
  card: {
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.white, 0.1),
    gap: verticalScale(4),
    marginBottom: responsiveSpacing.md,
    padding: responsiveSpacing.md,
  },
  title: {
    color: uiPalette.paper,
    fontSize: fontScale(15),
    fontWeight: typography.weight.bold,
  },
  status: {
    color: uiPalette.muted,
    fontSize: fontScale(12),
    fontWeight: '600',
  },
  hint: {
    color: uiPalette.lightMuted,
    fontSize: fontScale(11),
  },
  actions: {
    flexDirection: 'row',
    gap: scale(16),
    marginTop: verticalScale(6),
  },
  action: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: scale(6),
    paddingVertical: verticalScale(4),
    // A11Y-10: ~24 pt tall -> the 44 pt minimum.
    minHeight: touchTargets.minimum,
  },
  actionDisabled: {
    opacity: 0.6,
  },
  actionText: {
    color: '#38BDF8',
    fontSize: fontScale(12),
    fontWeight: typography.weight.bold,
  },
  actionTextWarning: {
    color: colors.palette.warningLight,
  },
  actionTextDanger: {
    color: colors.palette.dangerLight,
  },
});
