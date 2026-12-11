/**
 * ProfileHall - the Profile tab's stage (immersive Stage 6, S2 P1 "the hall").
 *
 *   The caption (name in `tier1Title`, "Generation 2 · Age 45 · Engineering
 *   Manager") sits ABOVE the portrait, then the character standing 120 pt
 *   tall on the slate plinth over one quiet warm pool. No house behind it:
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
import { Image, StyleSheet, Text, View } from 'react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { accent, colors } from '@/lib/config/theme';
import { tier1Title, tier3, textCaps } from '@/lib/config/hierarchy';
import { profileIdentityLine } from '@/lib/profile/profileHall';
import { getCosmetic } from '@/lib/cosmetics/cosmetics';
import { responsiveSpacing, scale } from '@/utils/scaling';
import Glow from '@/components/stage/Glow';
import { studioNightArt } from '@/components/stage/studioNightArt';
import MotionPressable from '@/components/ui/MotionPressable';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';

export const HALL_AVATAR_SIZE = scale(120);
const PLINTH_SIZE = scale(168);
/** The plinth bake's top face sits about 45% down its canvas; its base ends near 70%. */
const PLINTH_FACE = 0.45;
const PLINTH_BASE = 0.7;
const PLINTH_TOP = HALL_AVATAR_SIZE - PLINTH_SIZE * PLINTH_FACE;
const THEME_POOL = HALL_AVATAR_SIZE * 1.6;
const STAGE_HEIGHT = PLINTH_TOP + PLINTH_SIZE * PLINTH_BASE + scale(16);
const STAGE_POOL = STAGE_HEIGHT * 1.6;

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
    <View style={styles.plinth}>
      <Image
        source={studioNightArt.plinth.base}
        style={styles.plinthArt}
        resizeMode="contain"
        resizeMethod="resize"
        fadeDuration={0}
        accessible={false}
      />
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
        />
      </View>
    </View>
  );

  return (
    <View testID="profile-hall">
      {/* The portrait IS the subject here: a quiet warm pool and the face on
          its plinth, no house behind it. With Home's bake as the art, the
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
        <Glow size={STAGE_POOL} hue={accent.warning} intensity="quiet" style={styles.pool} />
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
  pool: { position: 'absolute', top: (STAGE_HEIGHT - STAGE_POOL) / 2 },
  slot: { alignItems: 'center' },
  plinth: { width: PLINTH_SIZE, height: PLINTH_TOP + PLINTH_SIZE * PLINTH_BASE, alignItems: 'center' },
  plinthArt: { position: 'absolute', left: 0, top: PLINTH_TOP, width: PLINTH_SIZE, height: PLINTH_SIZE },
  avatar: { position: 'absolute', top: 0 },
  frame: { borderWidth: 2, borderRadius: HALL_AVATAR_SIZE },
  theme: { position: 'absolute', top: -HALL_AVATAR_SIZE * 0.3, left: (PLINTH_SIZE - THEME_POOL) / 2 },
});
