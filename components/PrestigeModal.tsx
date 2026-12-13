/**
 * PrestigeModal - the prestige decision (immersive Stage 8, audit/S2.md §6 M3,
 * read through the plain rules).
 *
 *   review   the crown on the plinth, then the payoff before the cost: the
 *            prestige points this run as the number (counts on open; Reduce
 *            Motion shows it settled), the facts (net worth, generation,
 *            legacy points) and how the points add up. Then the two paths as
 *            selectable cards with no per-path hue, the shared HeirPicker
 *            inline under "Continue with an heir", and what carries over and
 *            what resets as two plain lists.
 *   confirm  the same sheet's second state: the irreversible items in plain
 *            words (prestige is a gain, so nothing here is styled destructive).
 *   land     a plain "Prestige N" state with the points earned. No confetti:
 *            the GenerationHandover sheet celebrates the handover from state.
 *
 * One primary, brand fill: "Prestige as {heir}" / "Prestige: fresh start".
 * Nothing loops while the sheet is open.
 *
 * Presentation only: the gates, `executePrestige(selectedPath, selectedChildId)`,
 * and the save retry are the same code as before. A landed prestige closes
 * the sheet; the root GenerationHandover celebrates it.
 */
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Image, View, Text, StyleSheet } from 'react-native';
import LifeStoryModal from './LifeStoryModal';
import { useGame } from '@/contexts/game';
import { calculatePrestigePoints } from '@/lib/prestige/prestigePoints';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { getBonusById } from '@/lib/prestige/prestigeBonuses';
import { prestigePregnancyBlock } from '@/lib/prestige/prestigeExecution';
import { prestigeNetWorth, inheritedFamilyBusinessIds } from '@/lib/prestige/prestigeNetWorth';
import { calculateChildInheritance } from '@/lib/prestige/childStats';
import { computeInheritance } from '@/lib/legacy/inheritance';
import { geneticTraitViews } from '@/lib/legacy/genetics';
import { legacyPointsAvailable } from '@/lib/legacy/legacyShop';
import { childParentSources } from '@/lib/avatar/family';
import { colors } from '@/lib/config/theme';
import { radius } from '@/lib/config/depth';
import { textCaps, textStyles, tier3, tier4 } from '@/lib/config/hierarchy';
import { duration } from '@/lib/config/motion';
import { rewardArtwork } from '@/lib/config/rewardArtwork';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import HeirPicker, { type HeirCandidate } from '@/components/heir/HeirPicker';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';
import DepthCard from '@/components/ui/DepthCard';
import NumberHero from '@/components/ui/NumberHero';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCue } from '@/hooks/useCue';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import { gameAlert } from '@/utils/gameAlert';
import { setPrestigeSheetOpen } from '@/utils/prestigeSheetGate';
import { characterName } from '@/utils/characterName';

interface PrestigeModalProps {
  visible: boolean;
  onClose: () => void;
}

/** Copy, exported so the tests read the same strings the sheet shows. */
export const PRESTIGE_COPY = {
  title: 'Prestige',
  pointsLabel: 'Prestige points this run',
  freshTitle: 'Fresh start',
  freshLine: 'Start again at 18. Your prestige bonuses apply.',
  heirTitle: 'Continue with an heir',
  heirLine: 'One of your children carries on. Heirs earn 25% more prestige points.',
  heirUnavailable: 'You need a child to continue with an heir.',
  chooseHeir: 'Choose an heir to continue.',
  freshPrimary: 'Prestige: fresh start',
  heirPrimaryNoHeir: 'Prestige with an heir',
  heirPrimary: (name: string) => `Prestige as ${name}`,
  retry: 'Retry save',
  saveRetryReason: 'Your new life needs saving. Retry without resetting again.',
  inheritedBusiness: 'Inherited family businesses do not count.',
  confirmTitle: 'Before you prestige',
  confirmLine: 'This cannot be undone. These end with this life:',
} as const;

/** What a prestige resets, and what it keeps. Words, not colours. */
export const PRESTIGE_RESETS = [
  'Money, items, properties and companies',
  'Career progress',
  'Relationships outside the family tree',
] as const;
export const PRESTIGE_KEEPS = [
  'Prestige points and bonuses',
  'Achievements and gems',
  'Family tree and lineage',
] as const;

/** The crown on the square plinth bake: its share of the art box, and its top. */
const CROWN_SHARE = 0.39;
const CROWN_TOP = 0.156;

type Path = 'reset' | 'child';

function PrestigeModal({ visible, onClose }: PrestigeModalProps) {
  const { gameState, executePrestige, saveGame } = useGame();
  const [selectedPath, setSelectedPath] = useState<Path>('reset');
  const [selectedChildId, setSelectedChildId] = useState<string | undefined>();
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [showLifeStory, setShowLifeStory] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [pendingSave, setPendingSave] = useState<{ points: number; level: number; heir: boolean } | null>(null);
  const reducedMotion = useReducedMotion();
  const fire = useCue();

  // Presentation only: while this sheet is up (including a failed save's
  // "Retry save"), the generation handover holds (utils/prestigeSheetGate).
  useEffect(() => {
    if (!visible) return undefined;
    setPrestigeSheetOpen(true);
    return () => setPrestigeSheetOpen(false);
  }, [visible]);

  const prestigeData = gameState?.prestige;
  const familyChildren = gameState?.family?.children;
  const children = useMemo(() => familyChildren || [], [familyChildren]);
  // SOC-8: the model refuses to prestige while a partner is expecting (the
  // baby would be erased); the button says so instead of silently no-opping.
  // Not while a save retry is pending - the prestige has already happened.
  const pregnancyBlock = gameState ? prestigePregnancyBlock(gameState) : null;
  const needsHeir = selectedPath === 'child' && children.length > 0 && !selectedChildId;
  const confirmDisabled = saving || (!pendingSave && (
    !!pregnancyBlock || (selectedPath === 'child' && children.length > 0 && !selectedChildId)
  ));

  const hasInheritedBusiness = useMemo(
    () => !!gameState && visible && inheritedFamilyBusinessIds(gameState).length > 0,
    [gameState, visible],
  );

  // Only calculate net worth when the sheet is visible to prevent unnecessary calculations
  const currentNetWorth = useMemo(() => {
    if (!gameState || !visible) return 0;
    // LATE-1: the same figure executePrestige gates and scores on (inherited
    // family businesses left out), or the sheet offers a prestige the model refuses.
    return prestigeNetWorth(gameState);
  }, [gameState, visible, gameState?.stats?.money, gameState?.bankSavings, gameState?.realEstate, gameState?.stocks]);

  const pointsBreakdown = useMemo(() => {
    if (!gameState || !visible) return null;
    return calculatePrestigePoints(
      gameState,
      currentNetWorth,
      prestigeData || { prestigeLevel: 0, prestigePoints: 0, totalPrestiges: 0, lifetimeStats: {
        totalMoneyEarned: 0,
        totalWeeksLived: 0,
        maxNetWorth: 0,
        achievementsUnlocked: 0,
        generationsCompleted: 0,
        totalChildren: 0,
        careersMaxed: 0,
        propertiesOwned: 0,
        companiesBuilt: 0,
      }, unlockedBonuses: [], prestigeHistory: [] },
      selectedPath
    );
  }, [visible, gameState, currentNetWorth, prestigeData?.prestigeLevel, prestigeData?.prestigePoints, prestigeData?.totalPrestiges, selectedPath]);

  // The heirs, for the shared picker. Inheritance is the same arithmetic the
  // child path applies (`computeInheritance` estate -> `calculateChildInheritance`,
  // plus the child's own savings, never below zero), read here, never applied.
  const heirCandidates = useMemo<HeirCandidate[]>(() => {
    if (!gameState || !visible || children.length === 0) return [];
    const estate = computeInheritance(gameState).totalNetWorth;
    const parents = childParentSources(gameState);
    return children.map((child) => {
      const age = Math.max(18, Math.floor(child.age || 18));
      return {
        id: child.id,
        name: child.name,
        age,
        gender: child.gender,
        line: `Age ${age}`,
        inheritance: Math.max(0, calculateChildInheritance(estate, child)) + Math.max(0, child.savings || 0),
        genes: geneticTraitViews(child.geneticTraits).map((v) => v.name).slice(0, 3),
        source: parents,
      };
    });
  }, [gameState, visible, children]);


  const handleConfirm = async () => {
    if (savingRef.current) return;
    if (pendingSave) {
      savingRef.current = true;
      setSaving(true);
      try {
        if (await saveGame(true)) {
          setPendingSave(null);
          setShowConfirmation(false);
          onClose();
        }
      } finally { savingRef.current = false; setSaving(false); }
      return;
    }
    if (selectedPath === 'child' && !selectedChildId && children.length > 0) {
      return;
    }

    const prestigeLevel = prestigeData?.prestigeLevel || 0;
    const threshold = getPrestigeThreshold(prestigeLevel);

    if (currentNetWorth < threshold) {
      // Exact dollars: thresholds past the first are not whole millions
      // ($12,500,000 at level 1), and `toFixed(0)` printed "$13M".
      gameAlert(
        'Cannot Prestige',
        `You need at least $${threshold.toLocaleString('en-US')} net worth to prestige.\n\nCurrent: $${Math.floor(currentNetWorth).toLocaleString('en-US')}\nRequired: $${threshold.toLocaleString('en-US')}`
      );
      return;
    }

    // Capture the landed numbers BEFORE executing - the prestige resets
    // the very state they are derived from.
    const earnedPoints = pointsBreakdown?.total ?? 0;
    const newLevel = prestigeLevel + 1;
    const heir = selectedPath === 'child' && !!selectedChildId;

    savingRef.current = true;
    setSaving(true);
    try {
      const outcome = await executePrestige(selectedPath, selectedChildId);
      const result = { points: earnedPoints, level: newLevel, heir };
      if (outcome === 'saved') {
        // The sheet closes on a landed prestige; the root GenerationHandover
        // sheet celebrates it from state (cue 'prestige'), once. Keeping a
        // landed state here stacked a second Modal under it.
        setShowConfirmation(false);
        onClose();
      } else if (outcome === 'save-failed') {
        setPendingSave(result);
      }
    } finally { savingRef.current = false; setSaving(false); }
  };


  const choosePath = (path: Path) => {
    if (path === 'child' && children.length === 0) return;
    if (path !== selectedPath) fire('select');
    setSelectedPath(path);
  };

  const handlePrimary = () => {
    if (confirmDisabled) {
      return;
    }
    if (showConfirmation || pendingSave) {
      void handleConfirm();
    } else {
      setShowConfirmation(true);
    }
  };

  const selectedHeir = heirCandidates.find((c) => c.id === selectedChildId) ?? null;
  const pathLabel = selectedPath === 'child'
    ? (selectedHeir ? PRESTIGE_COPY.heirPrimary(selectedHeir.name) : PRESTIGE_COPY.heirPrimaryNoHeir)
    : PRESTIGE_COPY.freshPrimary;
  const primaryLabel = pendingSave ? PRESTIGE_COPY.retry : pathLabel;
  // One plain reason under the buttons when the primary cannot act.
  const reason = pendingSave
    ? PRESTIGE_COPY.saveRetryReason
    : pregnancyBlock
      ? pregnancyBlock
      : needsHeir
        ? PRESTIGE_COPY.chooseHeir
        : null;

  const generation = gameState?.generationNumber || 1;
  const legacyPoints = gameState ? legacyPointsAvailable(gameState.legacyPoints, gameState.legacyUpgrades) : 0;
  const locked = saving || !!pendingSave;
  const requestClose = locked ? () => {} : onClose;

  const crownSize = STAGE_HEIGHT.hero * CROWN_SHARE;
  const stage = (
    <HeroStage
      source={studioNightArt.plinth.base}
      size="hero"
      glow="none"
      idle="none"
      scrimEdges={false}
      testID="prestige-stage"
    >
      <View pointerEvents="none" style={styles.crownBox}>
        <View style={{ width: STAGE_HEIGHT.hero, height: STAGE_HEIGHT.hero }}>
          <Image
            source={rewardArtwork.crown}
            resizeMode="contain"
            fadeDuration={0}
            accessible={false}
            testID="prestige-crown"
            style={{
              position: 'absolute',
              width: crownSize,
              height: crownSize,
              top: STAGE_HEIGHT.hero * CROWN_TOP,
              left: (STAGE_HEIGHT.hero - crownSize) / 2,
            }}
          />
        </View>
      </View>
    </HeroStage>
  );

  const factRow = (label: string, value: string, first = false, testID?: string) => (
    <View
      key={label}
      style={[styles.factRow, !first && styles.factRowDivided]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label} ${value}`}
      testID={testID}
    >
      <Text style={styles.factLabel} maxFontSizeMultiplier={textCaps.chrome} numberOfLines={1}>{label}</Text>
      <Text style={styles.factValue} maxFontSizeMultiplier={textCaps.chrome} numberOfLines={1}>{value}</Text>
    </View>
  );

  const plainList = (items: readonly string[], testID: string) => (
    <View testID={testID} style={styles.list}>
      {items.map((item) => (
        <Text key={item} style={styles.listItem} maxFontSizeMultiplier={textCaps.chrome}>
          {item}
        </Text>
      ))}
    </View>
  );

  const renderReview = () => {
    if (!pointsBreakdown) return null;
    const b = pointsBreakdown;
    const plus = (n: number) => `+${n.toLocaleString('en-US')}`;
    const breakdown: [string, string][] = [['Net worth', plus(b.basePoints)]];
    if (b.achievementBonus > 0) breakdown.push(['Achievements', plus(b.achievementBonus)]);
    if (b.achievementHunterBonus > 0) breakdown.push(['Achievement hunter', plus(b.achievementHunterBonus)]);
    if (b.generationBonus > 0) breakdown.push(['Generations', plus(b.generationBonus)]);
    if (b.ageBonus > 0) breakdown.push(['Age', plus(b.ageBonus)]);
    if (b.careerBonus > 0) breakdown.push(['Maxed careers', plus(b.careerBonus)]);
    if (b.propertyBonus > 0) breakdown.push(['Properties', plus(b.propertyBonus)]);
    if (b.companyBonus > 0) breakdown.push(['Companies', plus(b.companyBonus)]);
    if (b.childBonus > 0) breakdown.push(['Children', plus(b.childBonus)]);
    if (b.multiplier > 1) breakdown.push(['Prestige multiplier', `×${b.multiplier.toFixed(2)}`]);
    if (selectedPath === 'child') breakdown.push(['Heir bonus', `+${b.childPathBonus}%`]);

    // The catalogue NAME, once per bonus with its level. This printed the raw
    // id with underscores swapped for spaces ("starting money 1"), once per
    // stacked level.
    let bonusLine: string | null = null;
    if (prestigeData && prestigeData.unlockedBonuses.length > 0) {
      const levels = new Map<string, number>();
      for (const id of prestigeData.unlockedBonuses) levels.set(id, (levels.get(id) ?? 0) + 1);
      const names = [...levels.entries()].map(([id, level]) => {
        const name = getBonusById(id)?.name ?? id.replace(/_/g, ' ');
        return level > 1 ? `${name} x${level}` : name;
      });
      bonusLine = names.length > 5
        ? `${names.slice(0, 5).join(', ')} and ${names.length - 5} more`
        : names.join(', ');
    }

    const heirUnavailable = children.length === 0;
    const generationValue = selectedPath === 'child' ? `${generation} → ${generation + 1}` : `${generation}`;

    return (
      <View style={styles.body}>
        {stage}

        <View style={styles.payoff}>
          <Text style={styles.label} maxFontSizeMultiplier={textCaps.chrome}>{PRESTIGE_COPY.pointsLabel}</Text>
          <NumberHero
            value={b.total}
            from={0}
            countUp={!reducedMotion}
            countDuration={duration.celebrate}
            format={(n) => `+${Math.round(n).toLocaleString('en-US')}`}
            accessibilityLabel={`${PRESTIGE_COPY.pointsLabel}, ${b.total.toLocaleString('en-US')}`}
            size="hero"
            testID="prestige-points"
          />
        </View>

        <View style={styles.facts} testID="prestige-facts">
          {factRow('Net worth', formatMoney(currentNetWorth), true, 'prestige-fact-networth')}
          {factRow('Generation', generationValue, false, 'prestige-fact-generation')}
          {factRow('Legacy points', legacyPoints.toLocaleString('en-US'), false, 'prestige-fact-legacy')}
        </View>
        {hasInheritedBusiness ? <Text style={styles.note}>{PRESTIGE_COPY.inheritedBusiness}</Text> : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
            How the points add up
          </Text>
          <View style={styles.facts} testID="prestige-breakdown">
            {breakdown.map(([label, value], i) => factRow(label, value, i === 0))}
          </View>
        </View>

        <View style={styles.section} accessibilityRole="radiogroup">
          <Text style={styles.sectionTitle} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
            How to continue
          </Text>
          <DepthCard
            onPress={() => choosePath('reset')}
            selected={selectedPath === 'reset'}
            padding="md"
            accessibilityLabel={`${PRESTIGE_COPY.freshTitle}. ${PRESTIGE_COPY.freshLine}`}
            testID="prestige-path-reset"
          >
            <View style={styles.pathRow}>
              <View style={styles.pathText}>
                <Text style={styles.pathTitle} maxFontSizeMultiplier={textCaps.chrome}>{PRESTIGE_COPY.freshTitle}</Text>
                <Text style={styles.pathLine} maxFontSizeMultiplier={textCaps.chrome}>{PRESTIGE_COPY.freshLine}</Text>
              </View>
              <CharacterAvatar
                source={gameState.userProfile}
                seed={gameState.userProfile?.name}
                sex={gameState.userProfile?.sex || 'male'}
                age={18}
                size={scale(48)}
              />
            </View>
          </DepthCard>
          <DepthCard
            onPress={() => choosePath('child')}
            selected={selectedPath === 'child'}
            disabled={heirUnavailable}
            padding="md"
            accessibilityLabel={`${PRESTIGE_COPY.heirTitle}. ${heirUnavailable ? PRESTIGE_COPY.heirUnavailable : PRESTIGE_COPY.heirLine}`}
            testID="prestige-path-child"
          >
            <Text style={styles.pathTitle} maxFontSizeMultiplier={textCaps.chrome}>{PRESTIGE_COPY.heirTitle}</Text>
            <Text style={styles.pathLine} maxFontSizeMultiplier={textCaps.chrome} testID="prestige-path-child-line">
              {heirUnavailable ? PRESTIGE_COPY.heirUnavailable : PRESTIGE_COPY.heirLine}
            </Text>
          </DepthCard>
          {/* Outside the card: an accessible card would hide the figures
              (each its own button) from VoiceOver. */}
          {selectedPath === 'child' && !heirUnavailable ? (
            <HeirPicker
              candidates={heirCandidates}
              selectedId={selectedChildId ?? null}
              onSelect={(id) => {
                setSelectedPath('child');
                setSelectedChildId(id);
              }}
              player={{
                name: characterName(gameState) || 'You',
                profile: gameState.userProfile,
                sex: gameState.userProfile?.sex,
                age: gameState.date?.age ?? 18,
              }}
              testID="prestige-heir-picker"
            />
          ) : null}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
            Carries over
          </Text>
          {plainList(PRESTIGE_KEEPS, 'prestige-keeps')}
          <Text style={styles.sectionTitle} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
            Resets
          </Text>
          {plainList(PRESTIGE_RESETS, 'prestige-resets')}
        </View>

        {bonusLine ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
              Your bonuses
            </Text>
            <Text style={styles.listItem} maxFontSizeMultiplier={textCaps.chrome}>{bonusLine}</Text>
          </View>
        ) : null}
      </View>
    );
  };

  const renderConfirm = () => {
    if (!pointsBreakdown) return null;
    return (
      <View style={styles.body} testID="prestige-confirm">
        <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
          {PRESTIGE_COPY.confirmTitle}
        </Text>
        <Text style={styles.line} maxFontSizeMultiplier={textCaps.chrome}>{PRESTIGE_COPY.confirmLine}</Text>
        {plainList(PRESTIGE_RESETS, 'prestige-confirm-resets')}
        <Text style={styles.line} maxFontSizeMultiplier={textCaps.chrome}>You keep:</Text>
        {plainList(PRESTIGE_KEEPS, 'prestige-confirm-keeps')}
        <View style={styles.facts}>
          {factRow('You earn', `${pointsBreakdown.total.toLocaleString('en-US')} prestige points`, true, 'prestige-confirm-points')}
        </View>
        <Button
          label="Read your life story"
          emphasis="plain"
          onPress={() => setShowLifeStory(true)}
          testID="prestige-life-story"
        />
      </View>
    );
  };


  const footer = (
    <View style={styles.footer}>
      {reason ? (
        <Text accessibilityRole="alert" style={styles.reason} maxFontSizeMultiplier={textCaps.chrome} testID="prestige-reason">
          {reason}
        </Text>
      ) : null}
      <Button
        label={primaryLabel}
        onPress={handlePrimary}
        size="lg"
        fullWidth
        loading={saving}
        disabled={confirmDisabled}
        testID="prestige-primary"
      />
      <Button
        label={showConfirmation ? 'Back' : 'Cancel'}
        onPress={showConfirmation ? () => setShowConfirmation(false) : onClose}
        emphasis="plain"
        fullWidth
        disabled={locked}
        testID="prestige-secondary"
      />
    </View>
  );

  if (!visible) return null;

  return (
    <>
      <Sheet
        visible={visible}
        onClose={requestClose}
        variant="fullscreen"
        surface="dark"
        title={PRESTIGE_COPY.title}
        dismissible={!locked}
        dismissOnScrim={false}
        footer={footer}
        testID="prestige-sheet"
      >
        <View pointerEvents={saving ? 'none' : 'auto'}>
          {showConfirmation ? renderConfirm() : renderReview()}
        </View>
      </Sheet>
      <LifeStoryModal visible={showLifeStory} onClose={() => setShowLifeStory(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: responsiveSpacing.md, paddingBottom: responsiveSpacing.md },
  crownBox: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center' },
  payoff: { gap: responsiveSpacing.xs, alignItems: 'flex-start' },
  label: { ...tier4, color: colors.dark.textSecondary },
  title: { ...textStyles.h1, color: colors.dark.text },
  line: { ...tier3, color: colors.dark.textSecondary },
  note: { ...tier4, color: colors.dark.textMuted },
  section: { gap: responsiveSpacing.sm, marginTop: responsiveSpacing.sm },
  sectionTitle: { ...textStyles.h3, color: colors.dark.text },
  facts: {
    alignSelf: 'stretch',
    borderRadius: radius.card,
    backgroundColor: colors.dark.surfaceInset,
    paddingHorizontal: responsiveSpacing.md,
  },
  factRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.md,
    minHeight: scale(44),
    paddingVertical: responsiveSpacing.sm,
  },
  // A row divider (structural, Hard Rule #7's allowed exception).
  factRowDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.dark.border },
  factLabel: { ...tier3, color: colors.dark.textSecondary, flexShrink: 1 },
  factValue: { ...textStyles.bodyStrong, color: colors.dark.text, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
  pathRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.md },
  pathText: { flex: 1 },
  pathTitle: { ...textStyles.h3, color: colors.dark.text },
  pathLine: { ...tier4, color: colors.dark.textSecondary, marginTop: responsiveSpacing.xs },
  list: { gap: responsiveSpacing.xs },
  listItem: { ...tier3, color: colors.dark.textSecondary },
  reason: { ...tier4, color: colors.dark.textSecondary },
  footer: { gap: responsiveSpacing.xs },
});

export default React.memo(PrestigeModal);
