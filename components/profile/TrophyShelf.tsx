/**
 * TrophyShelf - Profile's one-row trophy shelf (immersive Stage 6, S2 P1).
 *
 * The five most recently EARNED (claimed) achievements, each lit on a small
 * plinth, then the catalogue count "42 / 159" in number style. The whole row
 * opens the cabinet (AchievementsModal). The count is the same claimed /
 * live-catalogue count the screen has always shown (audit GP-3, VIS2-14).
 */
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { accent, colors } from '@/lib/config/theme';
import { kicker, numberStyles, rhythm, tier4, textCaps } from '@/lib/config/hierarchy';
import type { AchievementRarity } from '@/lib/profile/profileHall';
import { responsiveSpacing, scale } from '@/utils/scaling';
import DepthCard from '@/components/ui/DepthCard';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { TrophyArt, trophyArtFor } from './AchievementTrophy';

export interface ShelfTrophy {
  id: string;
  title: string;
  icon?: React.ComponentProps<typeof Image>['source'];
  rarity: AchievementRarity;
}

export interface TrophyShelfProps {
  trophies: readonly ShelfTrophy[];
  claimed: number;
  total: number;
  /**
   * Achievements complete but not yet claimed (WLP-4). Claiming is by hand, so
   * without this the shelf said "Your first trophy will stand here" to a life
   * with trophies waiting one tap away.
   */
  readyToClaim?: number;
  onBrowse: () => void;
}

const CELL = scale(48);
const ART = scale(36);
/** The plinth bake's top face sits ~45% down its canvas. */
const PLINTH_FACE = 0.45;

export default function TrophyShelf({ trophies, claimed, total, readyToClaim = 0, onBrowse }: TrophyShelfProps) {
  const ready = Number.isFinite(readyToClaim) && readyToClaim > 0 ? Math.floor(readyToClaim) : 0;
  const readyLine = ready > 0 ? `${ready} ready to claim` : null;
  return (
    <DepthCard
      level="e1"
      onPress={onBrowse}
      accessibilityLabel={`Achievements, ${claimed} of ${total} claimed${readyLine ? `, ${readyLine}` : ''}. Browse all`}
      style={styles.card}
      testID="trophy-shelf"
    >
      <Text style={styles.kicker}>Trophies</Text>
      <View style={styles.row}>
        <View style={styles.shelf}>
          {trophies.length === 0 ? (
            <Text style={readyLine ? styles.ready : styles.empty} numberOfLines={2} testID="trophy-shelf-empty">
              {readyLine ? `${readyLine}. Tap to collect.` : 'Your first trophy will stand here.'}
            </Text>
          ) : (
            trophies.map((t) => (
              <View key={t.id} style={styles.cell} testID={`trophy-shelf-item-${t.id}`}>
                <Image
                  source={studioNightArt.plinth.base}
                  style={styles.plinth}
                  resizeMode="contain"
                  resizeMethod="resize"
                  fadeDuration={0}
                  accessible={false}
                />
                <View style={styles.trophy}>
                  <TrophyArt source={trophyArtFor(t)} earned rarity={t.rarity} size={ART} />
                </View>
              </View>
            ))
          )}
        </View>
        <Text
          style={styles.count}
          maxFontSizeMultiplier={textCaps.number}
          testID="trophy-shelf-count"
        >
          {claimed} / {total}
        </Text>
        <ChevronRight size={scale(16)} color={colors.dark.textMuted} />
      </View>
      {readyLine && trophies.length > 0 ? (
        <Text style={styles.ready} numberOfLines={1} testID="trophy-shelf-ready">
          {readyLine}
        </Text>
      ) : null}
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: rhythm.tight },
  kicker: { ...kicker, color: colors.dark.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  shelf: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: scale(2) },
  cell: { width: CELL, height: CELL, alignItems: 'center' },
  plinth: { position: 'absolute', left: 0, top: CELL - CELL * 0.7, width: CELL, height: CELL },
  trophy: { position: 'absolute', top: CELL - CELL * 0.7 + CELL * PLINTH_FACE - ART },
  empty: { ...tier4, color: colors.dark.textSecondary, flex: 1 },
  ready: { ...tier4, color: accent.brandText, flex: 1 },
  count: { ...numberStyles.medium, color: colors.dark.text },
});
