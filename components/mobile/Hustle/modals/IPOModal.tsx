/**
 * IPOModal - take a company public, or show post-IPO earnings.
 *
 * For private companies: float percent slider (10/25/40), share price preview,
 * cash raised preview, confirm CTA.
 * For public companies: recent earnings reports + share price ticker.
 */
import React, { useCallback, useState, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TrendingDown, TrendingUp } from 'lucide-react-native';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';
import { accent } from '@/lib/config/theme';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';
import { scale, fontScale, responsiveSpacing, touchTargets } from '@/utils/scaling';
import { launchIPO, quoteIPO } from '@/contexts/game/actions/HustleActions';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { HUSTLE_COLORS } from '../styles/hustleTheme';
import { hustleHaptics } from '../utils/hustleHaptics';
import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { netWorth } from '@/lib/progress/achievements';
import type { CompanyExit } from '../CompanyExitMoment';

const FLOAT_OPTIONS = [10, 25, 40] as const;

interface IPOModalProps {
  visible: boolean;
  companyId: string;
  onDismiss: () => void;
  /**
   * IM3 "#6": called once the IPO has COMMITTED (the company reads public),
   * with what it recorded. The host closes this sheet and opens the "Listed"
   * moment, which replaces the result line. Omitted: the line shows as before.
   */
  onListed?: (exit: Extract<CompanyExit, { kind: 'listed' }>) => void;
}

export default function IPOModal({ visible, companyId, onDismiss, onListed }: IPOModalProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const { theme } = useTheme();
  const [floatPct, setFloatPct] = useState<number>(25);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const company = (gameState.companies ?? []).find((c: any) => c.id === companyId);
  const overlay = gameState.hustleApp?.companies?.[companyId];
  const isPublic = overlay?.ipo?.status === 'public';

  const quote = quoteIPO(gameState, companyId, floatPct);
  const previewSharePrice = quote.sharePrice;
  const previewCash = quote.cashRaised;
  const busy = useRef(false);
  // Net worth before the float, read at launch: the `moneyIn` cue's base.
  const netWorthBeforeRef = useRef(0);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const ipo = gameState.hustleApp?.companies?.[companyId]?.ipo;
    if (ipo?.status === 'public') {
      void saveGame?.();
      const raised = Math.floor(Math.floor(ipo.sharesOutstandingK * 1000 * ((100 - ipo.ownershipPercent) / 100)) * ipo.sharePrice);
      if (onListed) {
        // The moment carries the feedback (its `moneyIn` cue at the land), so
        // no haptic here: one event, one cue.
        onListed({
          kind: 'listed',
          name: company?.name ?? 'Your company',
          industry: company?.type,
          raised,
          sharePrice: ipo.sharePrice,
          keptPercent: ipo.ownershipPercent,
          netWorthBefore: netWorthBeforeRef.current,
        });
      } else {
        hustleHaptics.success();
        setResultMsg(`Raised $${raised.toLocaleString('en-US')} at $${ipo.sharePrice}/share - you kept ${ipo.ownershipPercent}%`);
      }
    } else {
      hustleHaptics.error();
      setResultMsg('IPO was not completed. Check revenue and resolve any active scandal before trying again.');
    }
    busy.current = false;
    setPending(false);
  }, [pending, gameState, companyId, saveGame, onListed, company?.name, company?.type]);

  const handleLaunch = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    netWorthBeforeRef.current = netWorth(gameState);
    const r = launchIPO(setGameState, gameState, companyId, floatPct);
    if (r.success) setPending(true);
    else { busy.current = false; hustleHaptics.error(); setResultMsg(r.message); }
  }, [setGameState, gameState, companyId, floatPct]);

  if (!visible || !company) return null;

  return (
    <Sheet
      visible={visible}
      onClose={onDismiss}
      variant="bottom"
      maxHeightFraction={0.85}
      testID="hustle-ipo-sheet"
      title={isPublic ? 'Public company' : `Take ${company.name} public`}
      subtitle={
        isPublic && overlay
          ? `Share price $${overlay.ipo.sharePrice.toFixed(2)} · ${overlay.ipo.ownershipPercent}% ownership`
          : 'An IPO raises cash, and you earn only the share you keep. One IPO per company, after 26 weeks.'
      }
    >
      <View>
          {isPublic && overlay ? (
            <>
              <View style={[styles.earningsBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <Text style={[styles.earningsLabel, { color: theme.textSecondary }]}>Recent earnings reports</Text>
                {overlay.ipo.recentEarnings.length === 0 ? (
                  <Text style={[styles.earningsEmpty, { color: theme.textMuted }]}>
                    First earnings report in {Math.max(0, (overlay.ipo.lastEarningsWeek ?? 0) + 12 - (gameState.weeksLived ?? 0))} weeks.
                  </Text>
                ) : (
                  overlay.ipo.recentEarnings.map((e: any) => (
                    <View key={e.week} style={styles.earningsRow}>
                      {e.beat ? (
                        <TrendingUp size={fontScale(14)} color={HUSTLE_COLORS.success} />
                      ) : (
                        <TrendingDown size={fontScale(14)} color={HUSTLE_COLORS.danger} />
                      )}
                      <Text style={[styles.earningsText, { color: theme.text }]}>
                        Life week {weeksSinceLifeStart(e.week, gameState.lifeStartWeek)} · {formatMoney(e.revenue)} revenue · {e.beat ? 'Beat' : 'Missed'}
                      </Text>
                    </View>
                  ))
                )}
              </View>
              {/* The IPO fires from the private branch, but success flips the
                  company to public and re-renders HERE - so the "raised $X"
                  confirmation must also show in the public branch, or a
                  successful IPO would look like it did nothing. */}
              {resultMsg ? <Text style={[styles.resultMsg, { color: theme.text }]}>{resultMsg}</Text> : null}
            </>
          ) : (
            <>
              <View style={styles.floatRow}>
                {FLOAT_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt}
                    onPress={() => { hustleHaptics.tap(); setFloatPct(opt); }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: floatPct === opt }}
                    accessibilityLabel={`Float ${opt} percent`}
                    style={({ pressed }) => [
                      styles.floatBtn,
                      {
                        borderColor: floatPct === opt ? accent.brand : theme.border,
                        backgroundColor: floatPct === opt ? theme.surfaceElevated : theme.surface,
                        borderWidth: floatPct === opt ? 2 : StyleSheet.hairlineWidth,
                      },
                      pressed && { opacity: PRESSED_OPACITY },
                    ]}
                  >
                    <Text style={[styles.floatPct, { color: theme.text }]}>{opt}%</Text>
                    <Text style={[styles.floatSub, { color: theme.textSecondary }]}>
                      Keep {100 - opt}%
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={[styles.preview, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <View style={styles.previewRow}>
                  <Text style={[styles.previewLabel, { color: theme.textSecondary }]}>Share price</Text>
                  <Text style={[styles.previewValue, { color: theme.text }]}>${previewSharePrice.toFixed(2)}</Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={[styles.previewLabel, { color: theme.textSecondary }]}>Cash raised</Text>
                  <Text style={[styles.previewValue, { color: theme.text }]}>
                    ${previewCash.toLocaleString('en-US')}
                  </Text>
                </View>
              </View>

              {!quote.success ? <Text accessibilityRole="alert" style={[styles.resultMsg, { color: theme.textSecondary }]}>{quote.message}</Text> : null}
              <Button
                label="Launch IPO"
                onPress={handleLaunch}
                disabled={!quote.success || pending}
                emphasis="primary"
                size="lg"
                fullWidth
                accessibilityLabel={`IPO ${company.name} with ${floatPct}% float`}
                testID="hustle-ipo-launch"
              />
              {resultMsg ? <Text style={[styles.resultMsg, { color: theme.text }]}>{resultMsg}</Text> : null}
            </>
          )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  floatRow: {
    flexDirection: 'row',
    gap: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.md,
  },
  floatBtn: {
    flex: 1,
    paddingVertical: responsiveSpacing.md,
    borderRadius: scale(12),
    minHeight: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatPct: {
    fontSize: fontScale(18),
    fontWeight: '600',
  },
  floatSub: {
    fontSize: fontScale(12),
    marginTop: 2,
  },
  preview: {
    borderRadius: scale(12),
    borderWidth: StyleSheet.hairlineWidth,
    padding: responsiveSpacing.md,
    gap: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.md,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  previewLabel: {
    fontSize: fontScale(12),
  },
  previewValue: {
    fontSize: fontScale(14),
    fontWeight: '600',
  },
  earningsBox: {
    borderRadius: scale(12),
    borderWidth: StyleSheet.hairlineWidth,
    padding: responsiveSpacing.md,
    gap: responsiveSpacing.sm,
  },
  earningsLabel: {
    fontSize: fontScale(11),
    fontWeight: '600',
  },
  earningsEmpty: {
    fontSize: fontScale(12),
  },
  earningsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  earningsText: {
    fontSize: fontScale(12),
  },
  resultMsg: {
    fontSize: fontScale(12),
    marginTop: responsiveSpacing.sm,
  },
});
