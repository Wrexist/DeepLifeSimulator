import { formatStudyDuration } from '@/utils/educationFormatting';
import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X, GraduationCap, AlertCircle, BookOpen, Check } from 'lucide-react-native';
import Button from '@/components/ui/Button';
import CourseCover from '@/components/education/CourseCover';
import { appStageHue } from '@/lib/config/appIdentity';
import { GameState } from '@/contexts/game/types';
import { quoteEnrollment } from '@/contexts/game/actions/EducationActions';
import {
  getAvailableClasses,
  MAX_CLASSES_PER_SEMESTER,
  type ClassTemplate,
} from '@/lib/education/educationSystem';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, withAlpha, typography } from '@/lib/config/theme';

import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';

export interface EnrollTemplate {
  id: string;
  name: string;
  description: string;
  cost: number;
  duration: number;
}

interface Props {
  visible: boolean;
  template: EnrollTemplate | null;
  gameState: GameState;
  darkMode: boolean;
  onClose: () => void;
  onConfirm: (mode: 'cash' | 'loan', classIds: string[]) => void;
}

/** Short label for a class's summed stat bonuses, e.g. "+4 rep · +1 happy". */
function bonusLabel(c: ClassTemplate): string {
  const parts: string[] = [];
  const b = c.statBonuses || {};
  const short: Record<string, string> = {
    reputation: 'rep', happiness: 'happy', health: 'health', fitness: 'fit', energy: 'energy',
  };
  for (const [k, v] of Object.entries(b)) {
    if (v) parts.push(`+${v} ${short[k] ?? k}`);
  }
  return parts.join(' · ');
}

export default function EnrollModal({ visible, template, gameState, darkMode, onClose, onConfirm }: Props) {
  const theme = getThemeColors(darkMode);
  const [mode, setMode] = useState<'cash' | 'loan'>('cash');
  // Offered classes for this program (derived once per open - getAvailableClasses
  // shuffles, so we freeze it in state to keep the picker stable across renders).
  const [offered, setOffered] = useState<ClassTemplate[]>([]);
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (visible && template) {
      setMode('cash');
      setOffered(getAvailableClasses(template.id, []));
      setSelected([]);
    }
  }, [visible, template]);

  const quote = useMemo(
    () => (template ? quoteEnrollment(gameState, template) : null),
    [template, gameState]
  );

  const toggleClass = (id: string) => {
    setSelected((cur) => {
      if (cur.includes(id)) return cur.filter((c) => c !== id);
      if (cur.length >= MAX_CLASSES_PER_SEMESTER) return cur; // cap
      return [...cur, id];
    });
  };

  // Auto-pick fallback: if the player skips, seed the first few offered classes
  // so enrolment never blocks on the picker (goal-statement guardrail).
  const resolvedClassIds = (): string[] => {
    if (selected.length > 0) return selected;
    return offered.slice(0, Math.min(MAX_CLASSES_PER_SEMESTER, offered.length)).map((c) => c.id);
  };

  if (!template) return null;

  const isFree = quote?.netCost === 0;
  const paymentMode = isFree ? 'cash' : mode;
  const automaticClasses = offered.slice(0, MAX_CLASSES_PER_SEMESTER);
  const canCash = !!quote && !quote.blockedReason && quote.canAffordCash;
  const canLoan = !!quote?.loan && !quote.blockedReason;

  return (
    // A Sheet (Stage 2 S2D) owns scrim, surface, keyboard avoidance and
    // motion. Back, the X and a tap outside close, as before.
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="center"
      hideCloseButton
      scrollable={false}
      flush
      containerStyle={styles.sheetFrame}
      testID="enroll-sheet"
    >
      <View style={styles.sheet}>
        {/* The course's cover (S3 §A7): the same subject prop on the plinth
            the catalogue card showed, so the sheet reads as that course. */}
        <CourseCover programId={template.id} hue={appStageHue('education')} testID="enroll-cover" />
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.text }]}>{template.name}</Text>
            <Text style={[styles.subtitle, { color: theme.textMuted }]}>
              {formatStudyDuration(quote?.adjustedDuration ?? template.duration)} of study
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
            <X size={scale(20)} color={theme.textSecondary} />
          </Pressable>
        </View>

        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: responsiveSpacing.md }}>
          <Text style={[styles.body, { color: theme.textSecondary }]}>{template.description}</Text>

          {quote && (
            <View style={[styles.quoteCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <Row theme={theme} label="Tuition" value={formatMoney(quote.cost)} />
              {quote.scholarship.totalUSD > 0 && (
                <Row
                  theme={theme}
                  label="Scholarship aid"
                  value={`−${formatMoney(quote.scholarship.totalUSD)}`}
                  accentColor={accent.success}
                />
              )}
              <Row
                theme={theme}
                label="Net cost"
                value={isFree ? 'Free' : formatMoney(quote.netCost)}
                highlight
              />
              {quote.weeksReductionFromPolitics > 0 && (
                <Row
                  theme={theme}
                  label="Politics fast-track"
                  value={`${formatStudyDuration(quote.weeksReductionFromPolitics)} shorter`}
                />
              )}
              {quote.scholarship.eligibility !== 'none' && (
                <View style={styles.eligibilityRow}>
                  <GraduationCap size={scale(13)} color={accent.success} />
                  <Text style={[styles.eligibilityText, { color: accent.success }]}>
                    {quote.scholarship.eligibility === 'full'
                      ? 'Tuition fully covered by aid'
                      : quote.scholarship.eligibility === 'half'
                        ? 'At least half your tuition covered'
                        : 'Partial aid awarded'}
                  </Text>
                </View>
              )}
            </View>
          )}

          {!isFree && <View style={styles.segRow}>
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={`Pay cash, cash on hand ${formatMoney(quote?.cash ?? 0)}`}
              accessibilityState={{ checked: paymentMode === 'cash', disabled: !canCash }}
              onPress={() => setMode('cash')}
              disabled={!canCash}
              style={({ pressed }) => [
                styles.segBtn,
                {
                  borderColor: paymentMode === 'cash' && canCash ? accent.tintBorder : theme.border,
                  backgroundColor: paymentMode === 'cash' && canCash ? accent.tint : theme.surfaceElevated,
                  opacity: canCash ? 1 : 0.45,
                },
                pressed && { opacity: PRESSED_OPACITY },
              ]}
            >
              <Text style={[styles.segText, { color: paymentMode === 'cash' && canCash ? accent.brandText : theme.text }]}>
                Pay cash
              </Text>
              <Text style={[styles.segSub, { color: theme.textMuted }]}>
                Cash on hand: {formatMoney(quote?.cash ?? 0)}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={`Student loan, ${quote?.loan ? `${quote.loan.termWeeks} weeks at ${(quote.loan.rateAPR * 100).toFixed(2)}% APR` : 'no loan needed'}`}
              accessibilityState={{ checked: paymentMode === 'loan', disabled: !canLoan }}
              onPress={() => setMode('loan')}
              disabled={!canLoan}
              style={({ pressed }) => [
                styles.segBtn,
                {
                  borderColor: paymentMode === 'loan' && canLoan ? accent.tintBorder : theme.border,
                  backgroundColor: paymentMode === 'loan' && canLoan ? accent.tint : theme.surfaceElevated,
                  opacity: canLoan ? 1 : 0.45,
                },
                pressed && { opacity: PRESSED_OPACITY },
              ]}
            >
              <Text style={[styles.segText, { color: paymentMode === 'loan' && canLoan ? accent.brandText : theme.text }]}>
                Student loan
              </Text>
              <Text style={[styles.segSub, { color: theme.textMuted }]}>
                {quote?.loan ? `${quote.loan.termWeeks} weeks · ${(quote.loan.rateAPR * 100).toFixed(2)}% APR` : 'No loan needed'}
              </Text>
            </Pressable>
          </View>}

          {isFree && (
            <Text style={[styles.body, { color: theme.textSecondary }]}>
              No payment or loan needed. Your cash stays unchanged.
            </Text>
          )}

          {!canCash && !quote?.blockedReason && paymentMode === 'cash' && quote && (
            <View style={[styles.errorRow, { backgroundColor: withAlpha(accent.danger, 0.1) }]}>
              <AlertCircle size={scale(14)} color={accent.dangerText} />
              <Text style={[styles.errorText, { color: accent.dangerText }]}>
                Need {formatMoney(quote.netCost - quote.cash)} more cash to enroll.
              </Text>
            </View>
          )}

          {quote && !isFree && !quote.blockedReason && (paymentMode === 'loan' ? quote.loan && (
            <View style={[styles.quoteCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <Row theme={theme} label="Weekly payment" value={`~${formatMoney(quote.loan.weeklyPayment)}/wk`} highlight />
              <Row theme={theme} label="Amount borrowed" value={formatMoney(quote.loan.principal)} />
              <Row theme={theme} label="Total interest" value={`~${formatMoney(quote.loan.totalInterest)}`} />
              <Row theme={theme} label="Total repaid" value={`~${formatMoney(quote.loan.totalRepaid)}`} />
              <Text style={[styles.body, { color: theme.textSecondary }]}>
                Payments start next game week, while you study. Totals assume all {quote.loan.termWeeks} payments are made on time at this rate. Missed payments can increase your debt.
              </Text>
              <Text style={[styles.body, { color: theme.textSecondary }]}>
                The loan pays tuition directly. Your {formatMoney(quote.cash)} cash stays available for living costs. Pausing or withdrawing does not cancel the loan.
              </Text>
            </View>
          ) : quote.canAffordCash && (
            <View style={[styles.quoteCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <Row theme={theme} label="Cash after tuition" value={formatMoney(quote.cashAfterTuition)} highlight />
              <Text style={[styles.body, { color: theme.textSecondary }]}>
                Keep enough for food, bills and existing loans. Tuition is not refunded if you withdraw.
              </Text>
            </View>
          ))}
          {quote?.blockedReason && (
            <Text accessibilityRole="alert" style={[styles.body, { color: accent.dangerText }]}>{quote.blockedReason}</Text>
          )}

          {offered.length > 0 && (
            <View style={{ gap: responsiveSpacing.xs }}>
              <View style={styles.classHeaderRow}>
                <BookOpen size={scale(14)} color={theme.textSecondary} />
                <Text style={[styles.classHeader, { color: theme.text }]}>
                  Choose your classes
                </Text>
                <Text style={[styles.classCount, { color: theme.textMuted }]}>
                  {selected.length > 0
                    ? `${selected.length}/${MAX_CLASSES_PER_SEMESTER}`
                    : `${automaticClasses.length} auto-picked`}
                </Text>
              </View>
              <Text style={[styles.body, { color: theme.textSecondary }]}>
                {selected.length === 0
                  ? `On enrollment, we will choose: ${automaticClasses.map((c) => c.name).join(', ')}. Select any classes below to replace this selection.`
                  : `Your ${selected.length} selected ${selected.length === 1 ? 'class' : 'classes'} will be used. Clear all to use the automatic selection.`}
              </Text>
              {offered.map((c) => {
                const on = selected.includes(c.id);
                const atCap = !on && selected.length >= MAX_CLASSES_PER_SEMESTER;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => toggleClass(c.id)}
                    disabled={atCap}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on, disabled: atCap }}
                    accessibilityLabel={`${c.name}${on ? ', selected' : ''}`}
                    style={({ pressed }) => [
                      styles.classTile,
                      {
                        borderColor: on ? accent.tintBorder : theme.border,
                        backgroundColor: on ? accent.tint : theme.surfaceElevated,
                        opacity: atCap ? 0.45 : 1,
                      },
                      pressed && { opacity: PRESSED_OPACITY },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.classTitle, { color: theme.text }]} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={[styles.classMeta, { color: theme.textMuted }]} numberOfLines={1}>
                        {c.category} · diff {c.difficulty}/3{bonusLabel(c) ? ` · ${bonusLabel(c)}` : ''}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.classCheck,
                        { borderColor: on ? accent.fill : theme.border, backgroundColor: on ? accent.fill : 'transparent' },
                      ]}
                    >
                      {on && <Check size={scale(12)} color={theme.text} />}
                    </View>
                  </Pressable>
                );
              })}
              <Text style={[styles.classHint, { color: theme.textMuted }]}>
                Choose up to {MAX_CLASSES_PER_SEMESTER} classes. Classes grant stat bonuses when you graduate.
              </Text>
            </View>
          )}
        </ScrollView>

        {/* The ONE primary on the sheet (S3 §A7): enrols through the same
            onConfirm with the same gating; disabled when the chosen mode
            cannot pay, exactly as before. */}
        <Button
          emphasis="primary"
          size="lg"
          fullWidth
          label={isFree ? 'Enroll free' : paymentMode === 'cash' ? `Pay ${formatMoney(quote?.netCost ?? 0)} & enroll` : 'Sign loan & enroll'}
          accessibilityLabel={isFree ? 'Enroll free' : paymentMode === 'cash' ? `Enroll and pay ${formatMoney(quote?.netCost ?? 0)}` : 'Enroll with student loan'}
          disabled={paymentMode === 'cash' ? !canCash : !canLoan}
          onPress={() => {
            if (paymentMode === 'cash' ? canCash : canLoan) onConfirm(paymentMode, resolvedClassIds());
          }}
          testID="enroll-confirm"
        />
      </View>
    </Sheet>
  );
}

function Row({
  theme,
  label,
  value,
  highlight,
  accentColor,
}: {
  theme: ReturnType<typeof getThemeColors>;
  label: string;
  value: string;
  highlight?: boolean;
  accentColor?: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text
        style={[
          styles.rowValue,
          {
            color: accentColor ?? (highlight ? theme.text : theme.textSecondary),
            fontWeight: highlight ? '800' : '600',
          },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Panel layout (Stage 2 S2D): the Sheet owns fill, border, radius and shadow.
  sheetFrame: { maxHeight: '90%' },
  sheet: {
    padding: responsiveSpacing.lg,
    gap: responsiveSpacing.md,
    flexShrink: 1,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  title: { fontSize: responsiveFontSize.lg, fontWeight: typography.weight.bold },
  subtitle: { fontSize: responsiveFontSize.sm, marginTop: 2 },
  body: { fontSize: responsiveFontSize.sm },
  quoteCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    gap: 4,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: responsiveSpacing.xs },
  rowLabel: { fontSize: responsiveFontSize.sm, flexShrink: 1 },
  rowValue: { fontSize: responsiveFontSize.sm, flexShrink: 1 },
  eligibilityText: { fontSize: responsiveFontSize.xs, fontWeight: typography.weight.bold },
  eligibilityRow: { flexDirection: 'row', alignItems: 'center', gap: scale(5), marginTop: scale(4) },
  classHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  classHeader: { flex: 1, fontSize: responsiveFontSize.sm, fontWeight: typography.weight.bold },
  classCount: { fontSize: responsiveFontSize.xs, fontWeight: '600' },
  classTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
  },
  classTitle: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  classMeta: { fontSize: responsiveFontSize.xs, marginTop: 2 },
  classCheck: {
    width: scale(20),
    height: scale(20),
    borderRadius: scale(6),
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  classHint: { fontSize: responsiveFontSize.xs, fontStyle: 'italic' },
  segRow: { flexDirection: 'row', gap: responsiveSpacing.xs },
  segBtn: {
    ...minTouchTargetStyle,
    flex: 1,
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  segText: { fontSize: responsiveFontSize.sm, fontWeight: typography.weight.bold },
  segSub: { fontSize: responsiveFontSize.xs, marginTop: 2 },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
  },
  errorText: { flex: 1, fontSize: responsiveFontSize.sm, fontWeight: '600' },
});
