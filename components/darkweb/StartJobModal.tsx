import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { X, Target } from 'lucide-react-native';
import { DarkWebJobTemplate, JOB_TEMPLATES } from '@/lib/darkweb/jobs';
import { DarkWebState } from '@/contexts/game/types';
import { darkWebJobsStartedInWeek, MAX_DARKWEB_JOBS_PER_WEEK } from '@/lib/darkweb/operations';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { hitSlopToMinTarget, minTouchTargetStyle } from '@/utils/touchTargets';
import { getThemeColors, accent, typography } from '@/lib/config/theme';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface Props {
  visible: boolean;
  darkWeb: DarkWebState;
  /** `weeksLived` now, for the one-job-a-week limit. */
  weeksLived: number;
  darkMode: boolean;
  onClose: () => void;
  onStart: (templateId: string) => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  'data-theft': 'Data Theft',
  fraud: 'Fraud',
  corporate: 'Corporate',
  crypto: 'Crypto',
};

export default function StartJobModal({ visible, darkWeb, weeksLived, darkMode, onClose, onStart }: Props) {
  const theme = getThemeColors(darkMode);
  const [selected, setSelected] = useState<DarkWebJobTemplate | null>(null);
  // startJob refuses past the weekly limit, so say so here instead of a silent no-op.
  const weekFull = darkWebJobsStartedInWeek(darkWeb, weeksLived) >= MAX_DARKWEB_JOBS_PER_WEEK;

  useEffect(() => {
    if (!visible) setSelected(null);
  }, [visible]);

  // A template already running can't be started again (startJob rejects it),
  // so show it disabled with an "In progress" tag instead of a silent no-op.
  const isTemplateActive = (tpl: DarkWebJobTemplate): boolean =>
    (darkWeb.activeJobs ?? []).some((j) => j.templateId === tpl.id && j.status === 'in-progress');

  const meetsSkillReqs = (tpl: DarkWebJobTemplate): boolean => {
    if (!tpl.requiresSkills) return true;
    for (const [skill, min] of Object.entries(tpl.requiresSkills)) {
      const lvl = darkWeb.skills[skill as keyof typeof darkWeb.skills]?.level ?? 0;
      if (lvl < (min ?? 0)) return false;
    }
    return true;
  };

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
      testID="start-job-sheet"
    >
      <View style={styles.sheet}>
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: theme.text }]}>Start a Job</Text>
          <Pressable onPress={onClose} hitSlop={hitSlopToMinTarget(scale(20))} style={({ pressed }) => [minTouchTargetStyle, pressed && { opacity: PRESSED_OPACITY }]} accessibilityRole="button" accessibilityLabel="Close">
            <X size={scale(20)} color={theme.textSecondary} />
          </Pressable>
        </View>

        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: responsiveSpacing.sm }}>
          {JOB_TEMPLATES.map((tpl) => {
            const alreadyRunning = isTemplateActive(tpl);
            const eligible = meetsSkillReqs(tpl) && !alreadyRunning;
            const active = selected?.id === tpl.id;
            return (
              <Pressable accessibilityRole="button"
                key={tpl.id}
                disabled={!eligible}
                onPress={() => setSelected(tpl)}
                style={({ pressed }) => [
                  styles.tplCard,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: active ? accent.info : theme.border,
                    borderWidth: active ? 2 : 1,
                    opacity: eligible ? 1 : 0.5,
                  },
                  pressed && { opacity: PRESSED_OPACITY },
                ]}
              >
                <View style={styles.tplHeader}>
                  <Target size={scale(14)} color={accent.info} />
                  <Text style={[styles.tplName, { color: theme.text }]}>{tpl.name}</Text>
                  <Text style={[styles.tplPayout, { color: alreadyRunning ? theme.textMuted : accent.success }]}>
                    {alreadyRunning ? 'In progress' : `${tpl.payoutBtc.toFixed(3)} ₿`}
                  </Text>
                </View>
                <Text style={[styles.tplDesc, { color: theme.textMuted }]}>{tpl.description}</Text>
                <View style={styles.tplFoot}>
                  <Text style={[styles.tplMeta, { color: theme.textMuted }]}>
                    {CATEGORY_LABEL[tpl.category]} · {tpl.stages.length} stages
                  </Text>
                  {tpl.requiresSkills && (
                    <Text
                      style={[
                        styles.tplMeta,
                        { color: eligible ? theme.textMuted : accent.danger },
                      ]}
                    >
                      Needs:{' '}
                      {Object.entries(tpl.requiresSkills)
                        .map(([s, lvl]) => `${s} ${lvl}`)
                        .join(', ')}
                    </Text>
                  )}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        {weekFull && (
          <Text style={[styles.tplMeta, { color: theme.textMuted }]}>
            You can take on one job a week. Come back next week.
          </Text>
        )}
        <Pressable accessibilityRole="button"
          disabled={!selected || weekFull}
          onPress={() => selected && !weekFull && onStart(selected.id)}
          style={({ pressed }) => [styles.confirm, { backgroundColor: selected && !weekFull ? accent.info : theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <Text style={styles.confirmText}>Start Job</Text>
        </Pressable>
      </View>
    </Sheet>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: responsiveFontSize.lg, fontWeight: typography.weight.bold },
  tplCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    gap: 4,
  },
  tplHeader: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  tplName: { flex: 1, fontSize: responsiveFontSize.md, fontWeight: typography.weight.bold },
  tplPayout: { fontSize: responsiveFontSize.sm, fontWeight: typography.weight.bold },
  tplDesc: { fontSize: responsiveFontSize.sm },
  tplFoot: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  tplMeta: { fontSize: responsiveFontSize.xs },
  confirm: {
    paddingVertical: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.lg,
    alignItems: 'center',
  },
  confirmText: { color: 'white', fontSize: responsiveFontSize.md, fontWeight: typography.weight.bold },
});
