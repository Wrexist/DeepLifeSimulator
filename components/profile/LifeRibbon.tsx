/**
 * LifeRibbon - the body of the Profile tab (IM4-08).
 *
 * The life's milestones as a vertical ribbon, newest first, read from
 * `buildLifeRibbon` (lib/profile/lifeRibbon.ts): jobs, people met, marriages,
 * births, homes, first trips and the big moments. Each row has a small object
 * from the studio-night set where one fits (a briefcase for a job, a stroller
 * for a birth, keys for a home, a suitcase for a trip), otherwise a quiet
 * glyph, then the age and week of this life, the title and one muted line.
 *
 * Read-only. Nothing moves, nothing glows (chrome stays quiet). The newest
 * rows show here; "See all N" opens `LifeRibbonSheet`, which lists the same
 * N items with the same rows (it used to open the This Life timeline, a
 * different list, so the count did not match what opened). Degrees have no
 * recorded week, so they are listed under the ribbon rather than placed on it.
 */
import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { Star, Users } from 'lucide-react-native';
import type { GameState } from '@/contexts/game/types';
import { studioNightArt } from '@/components/stage/studioNightArt';
import Chip from '@/components/ui/Chip';
import DepthCard from '@/components/ui/DepthCard';
import { buildLifeRibbon, type LifeRibbon as LifeRibbonData, type RibbonKind, type RibbonItem } from '@/lib/profile/lifeRibbon';
import { elevation, getThemeColors, radius } from '@/lib/config/theme';
import { rhythm, tier2, tier3, tier4 } from '@/lib/config/hierarchy';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { responsiveSpacing, scale } from '@/utils/scaling';

/** Rows shown on the tab; the rest are behind "See all". */
export const RIBBON_ROWS_SHOWN = 8;

const OBJECT: Partial<Record<RibbonKind, ImageSourcePropType>> = {
  job: studioNightArt.briefcase.base,
  jobEnd: studioNightArt.briefcase.base,
  marriage: studioNightArt.frame.base,
  birth: studioNightArt.stroller.base,
  home: studioNightArt.keys.base,
  trip: studioNightArt.suitcase.base,
  wealth: studioNightArt.coinStack.base,
  degree: studioNightArt.gradCap.base,
};
const GLYPH: Partial<Record<RibbonKind, React.ComponentType<{ size?: number; color?: string }>>> = { met: Users, event: Star };

export interface LifeRibbonProps {
  state: GameState;
  darkMode: boolean;
  /** Opens the full ribbon (`LifeRibbonSheet`): every item counted in "See all N". */
  onSeeAll: () => void;
}

function Thumb({ kind, muted }: { kind: RibbonKind; muted: string }) {
  const art = OBJECT[kind];
  if (art) {
    return (
      <Image
        source={art}
        style={[styles.thumb, kind === 'jobEnd' && styles.thumbPast]}
        resizeMode="contain"
        resizeMethod="resize"
        fadeDuration={0}
        accessible={false}
      />
    );
  }
  const Glyph = GLYPH[kind] ?? Star;
  return (
    <View style={[styles.thumb, styles.glyphWell, { backgroundColor: elevation.inset.fill }]}>
      <Glyph size={scale(16)} color={muted} />
    </View>
  );
}

/**
 * The ribbon rows themselves, shared by the tab (newest few) and the full
 * sheet (all of them), so "See all N" opens exactly those N.
 */
export function RibbonRows({
  rows,
  undated,
  lifeStartWeek,
  theme,
  idPrefix = 'profile-ribbon',
}: {
  rows: readonly RibbonItem[];
  /** testID prefix per row, so the tab and the sheet never share ids. */
  idPrefix?: string;
  undated: LifeRibbonData['undated'];
  lifeStartWeek: number | undefined;
  theme: ReturnType<typeof getThemeColors>;
}) {
  return (
    <>
    {rows.length === 0 ? (
      <Text testID="profile-life-ribbon-empty" style={[styles.empty, { color: theme.textMuted }]}>
        Your first job, the people you meet and the places you go will appear here.
      </Text>
    ) : (
      rows.map((r, i) => (
        <View
          key={r.id}
          testID={`${idPrefix}-${r.id}`}
          style={styles.row}
          accessible
          accessibilityLabel={`Age ${r.age}, ${formatLifeWeek(r.week, lifeStartWeek)}. ${r.title}${r.detail ? `. ${r.detail}` : ''}`}
        >
          <View style={styles.railCol}>
            <Thumb kind={r.kind} muted={theme.textMuted} />
            {/* The thread between milestones: a hairline guide, the
                structural case Hard Rule #7 allows. */}
            {i < rows.length - 1 ? <View style={[styles.rail, { backgroundColor: theme.border }]} /> : null}
          </View>
          <View style={styles.body}>
            <Text style={[styles.when, { color: theme.textMuted }]}>
              Age {r.age} · {formatLifeWeek(r.week, lifeStartWeek)}
            </Text>
            <Text style={[styles.rowTitle, { color: theme.text }]}>{r.title}</Text>
            {r.detail ? <Text style={[styles.detail, { color: theme.textSecondary }]}>{r.detail}</Text> : null}
          </View>
        </View>
      ))
    )}
    {undated.length > 0 ? (
      <>
      {/* A row divider (structural, Hard Rule #7's allowed case). */}
      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <View testID="profile-life-ribbon-undated" style={styles.undated}>
        <Thumb kind="degree" muted={theme.textMuted} />
        <View style={styles.body}>
          {/* The save records THAT a degree was earned, not when, so these
              rows carry a plain heading instead of a date. "Earned, week not
              recorded" read as a bug report (owner, 2026-12-20). */}
          <Text style={[styles.when, { color: theme.textMuted }]}>Qualifications</Text>
          <Text style={[styles.rowTitle, { color: theme.text }]}>{undated.map((u) => u.title).join(', ')}</Text>
        </View>
      </View>
      </>
    ) : null}
    </>
  );
}

export default function LifeRibbon({ state, darkMode, onSeeAll }: LifeRibbonProps) {
  const theme = getThemeColors(darkMode);
  const ribbon = useMemo(() => buildLifeRibbon(state), [state]);
  const rows: RibbonItem[] = ribbon.items.slice(0, RIBBON_ROWS_SHOWN);
  const more = ribbon.items.length - rows.length;

  return (
    <View testID="profile-life-ribbon" style={styles.root}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
          Your life so far
        </Text>
        {ribbon.items.length > 0 ? (
          <Chip
            label={more > 0 ? `See all ${ribbon.items.length}` : 'See all'}
            onPress={onSeeAll}
            accessibilityLabel={`See all ${ribbon.items.length} milestones of this life`}
          />
        ) : null}
      </View>

      <DepthCard level="e1" padding="none" style={styles.card}>
        <RibbonRows rows={rows} undated={ribbon.undated} lifeStartWeek={state.lifeStartWeek} theme={theme} />
      </DepthCard>
    </View>
  );
}

const THUMB = scale(40);

const styles = StyleSheet.create({
  root: { gap: rhythm.tight },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: rhythm.tight },
  title: { ...tier2, flexShrink: 1 },
  card: { paddingHorizontal: responsiveSpacing.md, paddingVertical: responsiveSpacing.sm },
  empty: { ...tier3, paddingVertical: responsiveSpacing.sm, textAlign: 'left' },
  row: { flexDirection: 'row', gap: responsiveSpacing.sm },
  railCol: { alignItems: 'center', width: THUMB },
  thumb: { width: THUMB, height: THUMB },
  thumbPast: { opacity: 0.55 },
  glyphWell: { borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  rail: { flex: 1, width: StyleSheet.hairlineWidth, minHeight: rhythm.tight },
  body: { flex: 1, paddingBottom: responsiveSpacing.md, paddingTop: scale(2) },
  when: { ...tier4, fontVariant: ['tabular-nums'] },
  rowTitle: { ...tier3, fontWeight: '600' },
  detail: { ...tier4 },
  divider: { height: StyleSheet.hairlineWidth },
  undated: { flexDirection: 'row', gap: responsiveSpacing.sm, paddingTop: responsiveSpacing.sm },
});
