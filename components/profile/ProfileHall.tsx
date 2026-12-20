/**
 * ProfileHall - the Profile tab's stage (immersive Stage 6, S2 P1 "the hall").
 *
 *   The caption (name in `tier1Title`, "Generation 2 · Age 45 · Engineering
 *   Manager") sits ABOVE the portrait, then the character as a free-standing
 *   sculpted bust on its own soft contact shadow (no plinth: owner screenshot
 *   2026-12-20, the bust read as sunk into the disc), no decorative pool
 *   behind it. No house behind it:
 *   Home owns the home, and with its bake here the roof rose out of the
 *   head (Stage 6 screenshots). The portrait is the subject of this tab.
 *
 * The equipped Legacy Pass cosmetics travel with the face exactly as on
 * Home's stage: the theme tints a quiet pool behind the avatar, the frame
 * rings it (all four sides, Hard Rule #7).
 *
 * Static: nothing here moves or loops.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { colors } from '@/lib/config/theme';
import { tier1Title, tier3, textCaps } from '@/lib/config/hierarchy';
import { profileIdentityLine } from '@/lib/profile/profileHall';
import { getCosmetic } from '@/lib/cosmetics/cosmetics';
import { responsiveSpacing, scale } from '@/utils/scaling';
import Glow from '@/components/stage/Glow';
import MotionPressable from '@/components/ui/MotionPressable';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';

/** The bust is the subject of this tab: drawn larger now that no plinth shares its height. */
export const HALL_AVATAR_SIZE = scale(152);
const THEME_POOL = HALL_AVATAR_SIZE * 1.4;
/** The bust box, plus room under it for the contact shadow's soft edge. */
const STAGE_HEIGHT = HALL_AVATAR_SIZE + scale(8);

interface HallView {
  name: string;
  line: string;
  profile: unknown;
  sex: string | undefined;
  age: number;
  frameColor: string | null;
  themeColor: string | null;
}

export function selectHall(s: GameState): HallView {
  const profile = s?.userProfile;
  const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || profile?.name || 'Player';
  return {
    name,
    line: profileIdentityLine(s),
    profile,
    sex: profile?.sex || profile?.gender,
    age: s?.date?.age ?? 18,
    frameColor: (s?.equippedCosmetics?.frame && getCosmetic(s.equippedCosmetics.frame)?.color) || null,
    themeColor: (s?.equippedCosmetics?.theme && getCosmetic(s.equippedCosmetics.theme)?.color) || null,
  };
}

export interface ProfileHallProps {
  /** Tap on the portrait: "Your look" (PortraitSheet). */
  onOpenPortrait?: () => void;
}

export default function ProfileHall({ onOpenPortrait }: ProfileHallProps) {
  const view = useGameSelector(selectHall, shallowEqual);

  const header = (
    <View style={styles.caption} testID="profile-hall-caption">
      <Text style={styles.name} numberOfLines={2} accessibilityRole="header" maxFontSizeMultiplier={textCaps.body}>
        {view.name}
      </Text>
      <Text style={styles.line} numberOfLines={2} maxFontSizeMultiplier={textCaps.body} testID="profile-hall-line">
        {view.line}
      </Text>
    </View>
  );

  const portrait = (
    <View style={styles.bust}>
      {view.themeColor ? (
        <Glow
          size={THEME_POOL}
          hue={view.themeColor}
          intensity="quiet"
          style={styles.theme}
          testID="profile-hall-avatar-theme"
        />
      ) : null}
      <View
        style={[styles.avatar, view.frameColor ? [styles.frame, { borderColor: view.frameColor }] : null]}
        pointerEvents="none"
        testID={view.frameColor ? 'profile-hall-avatar-frame' : 'profile-hall-avatar-face'}
      >
        <CharacterAvatar
          source={view.profile as React.ComponentProps<typeof CharacterAvatar>['source']}
          seed={view.name}
          sex={view.sex || 'male'}
          age={view.age}
          size={HALL_AVATAR_SIZE}
          alive
          figure
        />
      </View>
    </View>
  );

  return (
    <View testID="profile-hall">
      {/* The portrait IS the subject here: the bust on its own shadow, no pool
          behind it, no house behind it. With Home's bake as the art, the
          120 pt figure stood in front of the building and the roof read as
          rising out of the head (Stage 6 screenshots). Home owns the home. */}
      {header}
      <View
        testID="profile-hall-scene"
        style={styles.stage}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Portrait of ${view.name}`}
      >
        <View style={styles.slot} pointerEvents="box-none">
          {onOpenPortrait ? (
            <MotionPressable
              testID="profile-hall-avatar"
              onPress={onOpenPortrait}
              accessibilityLabel={`Your look, ${view.name}`}
              accessibilityHint="Opens your portrait"
            >
              {portrait}
            </MotionPressable>
          ) : (
            <View testID="profile-hall-avatar">{portrait}</View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  caption: { alignItems: 'flex-start', gap: responsiveSpacing.xs },
  name: { ...tier1Title, color: colors.dark.text },
  line: { ...tier3, color: colors.dark.textSecondary },
  stage: { height: STAGE_HEIGHT, marginTop: responsiveSpacing.md, alignItems: 'center', justifyContent: 'flex-end' },
  slot: { alignItems: 'center' },
  bust: { width: HALL_AVATAR_SIZE, height: HALL_AVATAR_SIZE, alignItems: 'center' },
  avatar: { position: 'absolute', top: 0 },
  frame: { borderWidth: 2, borderRadius: HALL_AVATAR_SIZE },
  theme: { position: 'absolute', top: (HALL_AVATAR_SIZE - THEME_POOL) / 2, left: (HALL_AVATAR_SIZE - THEME_POOL) / 2 },
});
