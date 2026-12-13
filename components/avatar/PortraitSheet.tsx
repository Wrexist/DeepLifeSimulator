import { useTheme } from '@/hooks/useTheme';
import { gameAlert } from '@/utils/gameAlert';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import BaseModal from '@/components/ui/BaseModal';
import PortraitPicker from '@/components/onboarding/PortraitPicker';
import CharacterAvatar from './CharacterAvatar';
import MotionPressable from '@/components/ui/MotionPressable';
import { isPortraitId, type PortraitId } from '@/lib/avatar/portraits';
import { accent, colors } from '@/lib/config/theme';
import { scale, fontScale } from '@/utils/scaling';
import { haptic } from '@/utils/haptics';

/** Where browsing starts for a player who has no portrait yet. */
const DEFAULT_BROWSE_PORTRAIT: PortraitId = 'portrait-v1:ember';

/** Mounted only while open. A cancelled selection never writes to the save. */
export default function PortraitSheet({ onClose }: { onClose: () => void }) {
  const { theme } = useTheme();
  const profile = useGameSelector(s => s.userProfile);
  const setGameState = useSetGameState();
  const { saveGame } = useGameActions();
  // VIS2-13: a custom-avatar character has NO portrait. The sheet used to seed
  // the picker with Ember, so the preview showed a stranger with a check mark
  // as if that were the current look. Now `selected` starts undefined for them:
  // the preview shows their own avatar, and the picker only mounts once they
  // choose to browse (it always highlights one portrait, so mounting it is a
  // choice, not a claim about the current look).
  const currentPortrait = isPortraitId(profile?.avatarId) ? profile.avatarId : undefined;
  const [selected, setSelected] = useState<PortraitId | undefined>(currentPortrait);
  const [saving, setSaving] = useState(false);
  const apply = async (avatarId: PortraitId | undefined) => {
    if (saving) return;
    setSaving(true);
    setGameState(prev => ({ ...prev, userProfile: { ...prev.userProfile, avatarId } }));
    try { await saveGame(); haptic.success(); onClose(); } catch { gameAlert('Could not save your look', 'Your selection is visible in this session. Please try saving again.'); } finally { setSaving(false); }
  };
  return <BaseModal visible onClose={onClose} title="Your look" subtitle="A portrait for your story. Your identity and progress stay with you.">
    <View style={styles.preview}>
      <CharacterAvatar source={{ ...profile, avatarId: selected ?? profile?.avatarId }} size={scale(160)} circular={false} />
      {selected === undefined && <Text style={[styles.currentCaption, { color: theme.textSecondary }]}>Your custom avatar</Text>}
    </View>
    {selected !== undefined ? <>
      <PortraitPicker value={selected} onChange={setSelected} />
      <MotionPressable disabled={saving} onPress={() => { void apply(selected); }} style={styles.confirm} accessibilityLabel="Use this portrait">
        <Text style={styles.confirmText}>{saving ? 'Saving…' : 'Use this portrait'}</Text>
      </MotionPressable>
      <MotionPressable disabled={saving} onPress={() => { void apply(undefined); }} style={[styles.custom, { backgroundColor: theme.surfaceInteractive }]} accessibilityLabel="Use my custom avatar">
        <Text style={[styles.confirmText, { color: theme.text }]}>Use my custom avatar</Text>
      </MotionPressable>
    </> : (
      <MotionPressable disabled={saving} onPress={() => setSelected(DEFAULT_BROWSE_PORTRAIT)} style={styles.confirm} accessibilityLabel="Browse portraits">
        <Text style={styles.confirmText}>Browse portraits</Text>
      </MotionPressable>
    )}
  </BaseModal>;
}
const styles = StyleSheet.create({
  preview: { alignItems: 'center', marginBottom: scale(16), gap: scale(8) },
  currentCaption: { fontSize: fontScale(13) },
  // A11Y-5: accent.fill (white 5.7:1); accent.info was 3.7:1.
  confirm: { backgroundColor: accent.fill, borderRadius: scale(12), minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: scale(16) },
  custom: { backgroundColor: colors.dark.surfaceInteractive, borderRadius: scale(12), minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: scale(8) },
  confirmText: { color: colors.dark.text, fontSize: fontScale(14), fontWeight: '600' },
});
