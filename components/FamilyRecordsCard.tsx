import { uiPalette, typography, withAlpha, colors } from '@/lib/config/theme';
/**
 * FamilyRecordsCard - the dynasty's personal bests, and where this life
 * stands against them.
 *
 * "Beat your own best life" is the cheapest durable goal a life-sim has, and
 * until this card the only self-comparison in the game was one line inside a
 * modal behind IdentityCard (2026-08-25 retention audit). Read-only over
 * `familyRecords` (derived from previousLives + the live life - nothing
 * stored, nothing granted); renders null on a first life, where a board of
 * empty records would be noise.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Medal } from 'lucide-react-native';
import { useGameSelector, deepEqual } from '@/contexts/game/useGameSelector';
import { safeSettings } from '@/utils/safeGameState';
import { familyRecords, type FamilyRecordRow } from '@/lib/legacy/records';
import { formatMoney } from '@/utils/moneyFormatting';
import { fontScale, scale, responsiveBorderRadius } from '@/utils/scaling';

function valueLabel(row: FamilyRecordRow, value: number): string {
  switch (row.kind) {
    case 'money':
      return formatMoney(value);
    case 'age':
      return `age ${Math.floor(value)}`;
    case 'score':
      return `${Math.round(value)}/100`;
    default:
      return String(Math.round(value));
  }
}

function FamilyRecordsCard() {
  // Records read net worth, life quality, family and companies - arbitrary
  // state - so select the whole snapshot, the WeeklyChallengeCard trade-off.

  const darkMode = useGameSelector((s) => safeSettings(s).darkMode);
  // swarm 3 PERF-1: derived inside the selector and compared by value, so
  // the card re-renders when its view changes, not on every commit.
  const rows = useGameSelector((s) => familyRecords(s), deepEqual);

  if (rows.length === 0) return null;

  return (
    <View style={[styles.card, !darkMode && styles.cardLight]}>
      <View style={styles.header}>
        <Medal size={scale(15)} color="#FBBF24" />
        <Text style={[styles.title, !darkMode && styles.titleLight]}>Family Records</Text>
      </View>
      {rows.map((row) => (
        <View key={row.id} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowLabel, !darkMode && styles.rowLabelLight]}>{row.label}</Text>
            <Text style={styles.rowHolder} numberOfLines={1}>
              {row.currentLeads ? 'This life - new record' : row.bestHolder}
            </Text>
          </View>
          <View style={styles.rowValues}>
            <Text
              style={[
                styles.rowBest,
                !darkMode && styles.rowBestLight,
                row.currentLeads && styles.rowBeaten,
              ]}
            >
              {valueLabel(row, row.currentLeads ? row.current : row.best)}
            </Text>
            {!row.currentLeads && row.current > 0 && (
              <Text style={styles.rowCurrent}>you: {valueLabel(row, row.current)}</Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: scale(16),
    marginBottom: scale(12),
    padding: scale(14),
    borderRadius: responsiveBorderRadius.lg,
    backgroundColor: 'rgba(30, 41, 59, 0.75)',
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.warningLight, 0.28),
    gap: scale(10),
  },
  cardLight: { backgroundColor: uiPalette.white, borderColor: 'rgba(217, 119, 6, 0.3)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: scale(7) },
  title: { color: uiPalette.paper, fontSize: fontScale(14), fontWeight: typography.weight.bold, letterSpacing: 0.3 },
  titleLight: { color: uiPalette.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: scale(10) },
  rowLabel: { color: uiPalette.line, fontSize: fontScale(12), fontWeight: '600' },
  rowLabelLight: { color: uiPalette.slate },
  rowHolder: { color: uiPalette.muted, fontSize: fontScale(11), marginTop: scale(1) },
  rowValues: { alignItems: 'flex-end' },
  rowBest: { color: uiPalette.paper, fontSize: fontScale(13), fontWeight: typography.weight.bold },
  rowBestLight: { color: uiPalette.surface },
  rowBeaten: { color: colors.palette.successLight },
  rowCurrent: { color: uiPalette.lightMuted, fontSize: fontScale(10), marginTop: scale(1) },
});

export default React.memo(FamilyRecordsCard);
