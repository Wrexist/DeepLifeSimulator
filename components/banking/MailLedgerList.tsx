/**
 * MailLedgerList - the account's transactions, from its mail (IM4-07).
 *
 * Shared by the phone Bank and the desktop Bank Pro account pages, so the two
 * cannot disagree. Rows come from `mailLedger` (lib/banking/mailLedger.ts):
 * payslips in, receipts for money that left out, bills collected weekly as
 * "Billed", and a statement's closing balance as a plain marker. Grouped by the week the document arrived, newest first.
 *
 * The sign is the only colour: money in is `accent.success`, money out is
 * `accent.dangerText`, a balance is plain text, and a bill collected weekly
 * (tuition, an insurance term) is unsigned, muted and labelled "Billed". Amounts are the full figure
 * and wrap rather than shrink or cut off (numbers never truncate). The list
 * is read-only; nothing here is pressable.
 *
 * The heading says where the rows come from, because the mail does not cover
 * every weekly cost and the list must not pass for a complete ledger.
 */
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowDownLeft, ArrowUpRight, FileText } from 'lucide-react-native';
import type { GameState } from '@/contexts/game/types';
import SectionTitle from '@/components/ui/SectionTitle';
import { accent, elevation, getThemeColors, radius } from '@/lib/config/theme';
import { formatLedgerAmount, mailLedger, type LedgerEntry } from '@/lib/banking/mailLedger';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { responsiveBorderRadius, responsiveFontSize, responsiveSpacing, scale } from '@/utils/scaling';

/** Weeks shown; the mail itself keeps about a year. */
export const LEDGER_WEEKS_SHOWN = 12;

export interface MailLedgerListProps {
  state: Pick<GameState, 'mail' | 'lifeStartWeek'>;
  darkMode: boolean;
  testID?: string;
}

const amountColor = (e: LedgerEntry, text: string, muted: string) =>
  e.kind === 'income' ? accent.success : e.kind === 'charge' ? accent.dangerText : e.kind === 'billed' ? muted : text;

export default function MailLedgerList({ state, darkMode, testID = 'bank-mail-ledger' }: MailLedgerListProps) {
  const theme = getThemeColors(darkMode);
  const weeks = useMemo(() => mailLedger(state as GameState).slice(0, LEDGER_WEEKS_SHOWN), [state]);

  return (
    <View testID={testID} style={styles.root}>
      <SectionTitle title="Transactions" subtitle="From your payslips, bills and statements. Weekly costs between them are not listed." />
      {weeks.length === 0 ? (
        <Text testID={`${testID}-empty`} style={[styles.empty, { color: theme.textMuted }]}>
          Your first payslip or bill will appear here.
        </Text>
      ) : (
        weeks.map((w) => (
          <View key={w.week} testID={`${testID}-week-${w.week}`} style={styles.week}>
            <Text style={[styles.weekLabel, { color: theme.textMuted }]} accessibilityRole="header">
              {formatLifeWeek(w.week, state.lifeStartWeek)}
            </Text>
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {w.entries.map((e, i) => {
                const Icon = e.kind === 'income' ? ArrowDownLeft : e.kind === 'charge' ? ArrowUpRight : FileText;
                const amount = formatLedgerAmount(e);
                return (
                  <View
                    key={e.id}
                    testID={`${testID}-row-${e.id}`}
                    accessible
                    accessibilityLabel={`${e.memo}, ${e.issuer}, ${e.kind === 'balance' ? 'balance ' : e.kind === 'billed' ? 'billed ' : ''}${amount}`}
                    // A row divider is structural (Hard Rule #7's allowed case).
                    style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}
                  >
                    <View style={[styles.iconWell, { backgroundColor: elevation.inset.fill }]}>
                      <Icon size={scale(16)} color={theme.textMuted} />
                    </View>
                    <View style={styles.text}>
                      <Text style={[styles.memo, { color: theme.text }]}>{e.memo}</Text>
                      <Text style={[styles.issuer, { color: theme.textMuted }]}>{e.issuer}</Text>
                    </View>
                    <View style={styles.amountCol}>
                      <Text testID={`${testID}-amount-${e.id}`} style={[styles.amount, { color: amountColor(e, theme.text, theme.textMuted) }]}>
                        {amount}
                      </Text>
                      {/* A bill collected week by week: what was billed, not
                          what left the account this week. */}
                      {e.kind === 'billed' ? (
                        <Text testID={`${testID}-billed-${e.id}`} style={[styles.issuer, styles.billed, { color: theme.textMuted }]}>Billed</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: responsiveSpacing.sm },
  empty: { fontSize: responsiveFontSize.sm, textAlign: 'left' },
  week: { gap: responsiveSpacing.xs },
  weekLabel: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  card: {
    paddingHorizontal: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
  },
  iconWell: {
    width: scale(34),
    height: scale(34),
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0 },
  memo: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  issuer: { fontSize: responsiveFontSize.xs, marginTop: 1 },
  // Never shrinks: the memo column gives way and wraps instead.
  amountCol: { flexShrink: 0, alignItems: 'flex-end' },
  billed: { textAlign: 'right' },
  amount: { flexShrink: 0, fontSize: responsiveFontSize.md, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'right' },
});
