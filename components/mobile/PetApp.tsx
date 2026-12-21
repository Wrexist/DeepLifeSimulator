import { STAT_IDENTITY, weeklyStatDeltaPresentation } from '@/lib/config/statIdentity';
import { uiPalette , getThemeColors, accent, actionColors, withAlpha } from '@/lib/config/theme';
/**
 * PetApp - Tamagotchi (immersive Stage 7 wave B, audit/S3.md §A9).
 *
 *   - Pets tab   → the companion's whole portrait, no plinth
 *                  (`PetStage`, a `HeroStage size="hero"` on the oak pool, idle
 *                  drift on), its name and age as the caption ABOVE the art,
 *                  three Tamagotchi meters (fullness, happiness, health:
 *                  neutral, amber/red only when low) and Feed / Play / Vet as
 *                  three equal secondary buttons. Two or more companions: a
 *                  horizontal pager of stages with dots. No companion: the
 *                  empty plinth (`EmptyStage`) with one primary "Adopt".
 *                  "View full profile" drills into the per-pet PAGE (traits,
 *                  life stage, bond, care log, toy chest, the full care pad).
 *   - Shop tab   → food and toys as flat rows (glyph, name, muted effect,
 *                  price, one Buy); breeds as cards with the whole painting
 *                  as a tile, the name, price and Adopt right under it. A big adoption opens `AcquireSheet` (S3 §1.3).
 *   - Vet tab    → a clinic: patient health stage over service cards.
 *   - Compete tab→ an arena: wins stage over competition cards.
 *
 * All logic still delegates to the pure libs in `lib/pets/` and the actions in
 * PetActions. Presentation only.
 *
 * Identity: the oak hue (`appStageHue('pet')`) lives only in the stage pools
 * and the active segment icon. Actions use the one global accent.
 */

import { useTimerManager } from '@/hooks/useTimerManager';
import { cue } from '@/utils/cue';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useAppBack } from '@/hooks/useAppBack';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable } from 'react-native';
import {
  Smile,
  HeartPulse,
  Zap,
  Bone,
  Stethoscope,
  Trophy,
  Medal,
  ShoppingBag,
  Skull,
  PawPrint,
  Star,
  Shield,
  ChevronRight,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import {
  RowGlyph,
  rowGlyph,
  PET_FOOD_GLYPH,
  PET_TOY_GLYPH,
  VET_SERVICE_GLYPH,
  ROW_GLYPH_FALLBACK,
} from '@/components/ui/rowGlyphs';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  PET_BREEDS,
  PET_FOODS,
  PET_TOYS,
  VET_SERVICES,
  PET_COMPETITIONS,
  findBreed,
  findToy,
  findSickness,
  vetServicePrice,
  MAX_PETS_OWNED,
} from '@/lib/pets/catalog';
import { ageInYears, lifeStage, bandFor, isPastLifespan } from '@/lib/pets/lifecycle';
import { effectiveHungerDecay } from '@/lib/pets/decay';
import { bondingSummary } from '@/lib/pets/bonding';
import {
  evaluatePetForCompetition,
  petThatCompetedThisWeek,
  requirementLabel,
} from '@/lib/pets/competition';
import {
  buyPet,
  feedPet,
  buyFood,
  buyToy,
  playWithPet,
  petSleep,
  payForVet,
  enterCompetition,
} from '@/contexts/game/actions/PetActions';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';

import { CRITICAL_VITAL } from '@/lib/config/hierarchy';
import {
  responsiveFontSize as fs,
  responsiveSpacing as sp,
  responsiveBorderRadius as br,
  scale,
  touchTargets,
  getAppScreenBottomPadding,
} from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import { getGlassCard, getGlassIconContainer, getPlatformShadows } from '@/utils/glassmorphismStyles';
import ProgressRing from '@/components/ui/ProgressRing';
import ProgressBar from '@/components/ui/ProgressBar';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import SectionTitle from '@/components/ui/SectionTitle';
import Chip from '@/components/ui/Chip';
import KeyValueRow from '@/components/ui/KeyValueRow';
import EmptyState from '@/components/ui/EmptyState';
import AppStage from '@/components/stage/AppStage';
import EmptyStage from '@/components/stage/EmptyStage';
import AcquireSheet from '@/components/stage/AcquireSheet';
import Button from '@/components/ui/Button';
import PetStage, { PetPortrait, petArtSource, type PetMood, type PetReaction, type PetReactionKind } from '@/components/pets/PetStage';
import PetMeter from '@/components/pets/PetMeter';
import PetPager from '@/components/pets/PetPager';
import { MODAL_HANDOFF_MS, purchaseGetsMoment, PRESSED_OPACITY } from '@/lib/config/motion';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { appStageHue } from '@/lib/config/appIdentity';
import BaseModal from '@/components/ui/BaseModal';
import { useToast } from '@/contexts/ToastContext';
import { Pet } from '@/contexts/game/types';
import { gameAlert } from '@/utils/gameAlert';

const WEEKS_PER_YEAR = 52; // display constant only - mirrors lib/pets/lifecycle

// Identity (S3 §1.1, Stage 7): the oak hue from APP_IDENTITY lives ONLY in
// the AppStage pool and the active segment icon. The app used to wear
// `accent.gold` as a wash on every button, bubble, chip and the stage mat
// (the olive cards the screenshot review rejected). Buttons are now the one
// global accent's secondary skin; bubbles and chips are neutral. Gold stays
// only on the bond stars, where it means a rating.
const HUE = appStageHue('pet');
const SECONDARY_FILL = accent.tint;
const SECONDARY_RIM = accent.tintBorder;

const clampPct = (n: number): number => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));

/**
 * The pet `bondingSummary` is warning about. It reports only THAT a pet is
 * critical (`hasCriticalPet`), and the Pets tab needs WHICH one to put it on
 * the stage - so this mirrors its rule (health at the shared critical line,
 * or hunger <= 10) rather than inventing a second ladder for the same word.
 */
const isCriticalPet = (p: Pet): boolean =>
  !p.isDead && ((p.health ?? 0) <= CRITICAL_VITAL || (p.hunger ?? 100) <= 10);

/**
 * IM2 W7: the stage's look follows the pet's state. Critical (the banner's
 * rule), sick, or fullness under 20 is `low`: the lights go down on the pet,
 * so the one happy painting never grins under a red banner.
 */
export const petMood = (p: Pet): PetMood =>
  isCriticalPet(p) || !!p.isSick || (p.hunger ?? 100) < 20 ? 'low' : 'ok';

// Vital → semantic color (kept as data encoding across the whole app).
const HEALTH_C = STAT_IDENTITY.health.color;
const HAPPY_C = STAT_IDENTITY.happiness.color;
const HUNGER_C = accent.warning;
const ENERGY_C = STAT_IDENTITY.energy.color;

/** S3 §1.3: an adoption worth this share of cash (before the buy) or more gets the AcquireSheet. */
export function adoptGetsSheet(price: number, cashBefore: number): boolean {
  return purchaseGetsMoment(price, cashBefore);
}

/** The adoption the AcquireSheet presents: real cash before / after the buy. */
interface Adopted {
  name: string;
  breedId: string;
  breedName: string;
  lifespan: number;
  before: number;
  after: number;
}

type TabType = 'pets' | 'shop' | 'vet' | 'compete';

const TABS: { key: TabType; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { key: 'pets', label: 'Pets', icon: PawPrint },
  { key: 'shop', label: 'Shop', icon: ShoppingBag },
  { key: 'vet', label: 'Vet', icon: Stethoscope },
  { key: 'compete', label: 'Compete', icon: Trophy },
];

interface PetAppProps {
  onBack: () => void;
}

export default function PetApp({ onBack }: PetAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);

  const [activeTab, setActiveTab] = useState<TabType>('pets');
  // A pet in critical condition is what the tab is about when there is one,
  // so it opens on the stage - but only as the INITIAL pick. The lazy
  // initializer runs once, so a companion the player taps on the rail is
  // never overridden by a later health swing, and the `?? pets[0]` fallback
  // below still covers the ordinary case.
  const [selectedPetId, setSelectedPetId] = useState<string | null>(
    () => (gameState.pets ?? []).find(isCriticalPet)?.id ?? null
  );
  const [detailPetId, setDetailPetId] = useState<string | null>(null); // Pets-tab drill-down
  useAppBack(detailPetId != null, () => setDetailPetId(null));
  const [buyModal, setBuyModal] = useState<string | null>(null); // breed id
  const [petName, setPetName] = useState('');
  // The adoption moment (S3 §1.3). `adopted` stays in state after Done so the
  // sheet can play its exit; `adoptedOpen` drives visibility.
  const [adopted, setAdopted] = useState<Adopted | null>(null);
  const [adoptedOpen, setAdoptedOpen] = useState(false);
  // The purchase moment opens after the buy modal has closed (MODAL_HANDOFF_MS).
  const { setTimeout: scheduleHandoff } = useTimerManager(); // stable (useCallback inside)
  // The quieter success for a small adoption: one line under the stage.
  const [welcomeLine, setWelcomeLine] = useState<string | null>(null);

  const pets = useMemo(() => (gameState.pets ?? []).filter((p) => !p.isDead), [gameState.pets]);
  const deadPets = useMemo(() => (gameState.pets ?? []).filter((p) => p.isDead), [gameState.pets]);
  const sickPetCount = pets.filter((p) => p.isSick).length;
  const vaccinatedPetCount = pets.filter((p) => p.vaccinated).length;
  const bonding = useMemo(() => bondingSummary(pets), [pets]);
  const criticalPet = useMemo(() => pets.find(isCriticalPet), [pets]);
  const week = gameState.weeksLived || 0;
  const money = gameState.stats?.money ?? 0;
  // One show entry a week between ALL pets, and a cap on living pets - the same
  // rules `enterCompetition` / `buyPet` enforce, read here so the screen says so
  // before the tap rather than after it.
  const enteredThisWeek = petThatCompetedThisWeek(gameState.pets, week);
  const atPetCap = pets.length >= MAX_PETS_OWNED;

  // The hand-rolled `styles.toast` + timer pair is now the app-wide toast.
  const flash = useCallback((message: string) => {
    showToast(message, 'info');
  }, [showToast]);

  // Tab switch also exits any pet-profile drill-down so the Pets tab returns to
  // the roster instead of re-opening a stale profile.
  const goTab = useCallback((id: TabType) => {
    setDetailPetId(null);
    setWelcomeLine(null);
    setActiveTab(id);
  }, []);

  // IM1-10: a care action that succeeded makes the pet react on its stage
  // (presentation only; the action already ran). One request at a time, keyed
  // by a nonce so the same reaction twice still plays twice.
  const [reaction, setReaction] = useState<(PetReaction & { petId: string }) | null>(null);
  const nonceRef = useRef(0);
  const react = useCallback((petId: string, kind: PetReactionKind) => {
    nonceRef.current += 1;
    setReaction({ petId, kind, nonce: nonceRef.current });
  }, []);
  const onReactionPlayed = useCallback((nonce: number) => {
    setReaction((r) => (r && r.nonce === nonce ? null : r));
  }, []);

  const handleBuy = useCallback(
    (breedId: string, name: string) => {
      // Presentation only: read before the buy, to pick the moment shown
      // after it. `buyPet` charges exactly `breed.price` on success.
      const cashBefore = gameState.stats?.money ?? 0;
      const breed = findBreed(breedId);
      const r = buyPet(gameState, setGameState, breedId, name, { updateMoney });
      if (r.success) {
        saveGame();
        setSelectedPetId(r.petId ?? null);
        setBuyModal(null);
        setPetName('');
        setDetailPetId(null);
        setActiveTab('pets');
        if (breed && adoptGetsSheet(breed.price, cashBefore)) {
          setWelcomeLine(null);
          setAdopted({
            name: name || breed.name,
            breedId: breed.id,
            breedName: breed.name,
            lifespan: breed.lifespan,
            before: cashBefore,
            after: cashBefore - breed.price,
          });
          scheduleHandoff(() => setAdoptedOpen(true), MODAL_HANDOFF_MS);
        } else {
          // A small charge still gets the money-out cue (S3 §1.3).
          if (breed && breed.price > 0) cue('moneyOut', { amount: breed.price, cash: cashBefore, initiated: 'player', key: `buy:pet:${breedId}` });
          setWelcomeLine(r.message);
        }
        return;
      }
      // Failures unchanged: the action's own reason, as a toast.
      flash(r.message);
    },
    [gameState, setGameState, saveGame, flash, scheduleHandoff]
  );

  const handleFeed = useCallback(
    (petId: string, foodId: string) => {
      const r = feedPet(gameState, setGameState, petId, foodId);
      if (r.success) {
        saveGame();
        react(petId, 'settle');
      }
      flash(r.message);
    },
    [gameState, setGameState, saveGame, flash, react]
  );

  // BUG FIX: the care-pad "Feed" button only switched to the Shop tab - it never
  // fed the pet, unlike Play/Sleep which act directly. Feed with the cheapest
  // food the player actually owns; only route to the shop when the pantry is empty.
  const handleFeedFromInventory = useCallback(
    (petId: string) => {
      const inventory = gameState.petFood ?? {};
      // Search the FULL catalog cheapest-first (a hardcoded 3-id list here
      // ignored organic/gourmet/treats and falsely reported "Out of food").
      const ownedFoodId = [...PET_FOODS]
        .sort((a, b) => a.price - b.price)
        .map((f) => f.id)
        .find((id) => (inventory[id] ?? 0) > 0);
      if (!ownedFoodId) {
        flash('Out of food - buy some from the shop.');
        goTab('shop');
        return;
      }
      handleFeed(petId, ownedFoodId);
    },
    [gameState, flash, goTab, handleFeed]
  );

  const handleBuyFood = useCallback(
    (foodId: string) => {
      const r = buyFood(gameState, setGameState, foodId, 1, { updateMoney });
      if (r.success) saveGame();
      flash(r.message);
    },
    [gameState, setGameState, saveGame, flash]
  );

  const handleBuyToy = useCallback(
    (petId: string, toyId: string) => {
      const r = buyToy(gameState, setGameState, petId, toyId, { updateMoney });
      if (r.success) saveGame();
      flash(r.message);
    },
    [gameState, setGameState, saveGame, flash]
  );

  const handlePlay = useCallback(
    (petId: string) => {
      const r = playWithPet(gameState, setGameState, petId);
      if (r.success) {
        saveGame();
        react(petId, 'hop');
      }
      flash(r.message);
    },
    [gameState, setGameState, saveGame, flash, react]
  );

  const handleSleep = useCallback(
    (petId: string) => {
      const r = petSleep(gameState, setGameState, petId);
      if (r.success) saveGame();
      flash(r.message);
    },
    [gameState, setGameState, saveGame, flash]
  );

  const handleVet = useCallback(
    (petId: string, serviceId: string) => {
      const r = payForVet(gameState, setGameState, petId, serviceId, { updateMoney }, week);
      if (r.success) {
        saveGame();
        react(petId, 'settle');
      }
      flash(r.message);
    },
    [gameState, setGameState, saveGame, flash, week, react]
  );

  // The outcome is a seeded draw made inside the action (same life + same week =
  // same result), so there is nothing to roll here and nothing a re-tap changes.
  const handleCompete = useCallback(
    (petId: string, compId: string) => {
      const r = enterCompetition(gameState, setGameState, petId, compId);
      if (r.success) {
        saveGame();
        gameAlert(r.won ? 'You won' : 'You did not place', r.message);
      } else {
        flash(r.message);
      }
    },
    [gameState, setGameState, saveGame, flash]
  );

  const selectedPet = pets.find((p) => p.id === selectedPetId) ?? pets[0];
  const detailPet = detailPetId ? pets.find((p) => p.id === detailPetId) ?? null : null;

  // A week-stamp → human readout for the care log ("Week 12 · 3w ago").
  const fmtWeek = (w: number | undefined): string => {
    if (typeof w !== 'number') return 'Never';
    const delta = week - w;
    const label = formatLifeWeek(w, gameState.lifeStartWeek);
    if (delta <= 0) return `${label} · this week`;
    return `${label} · ${delta}w ago`;
  };

  // The care buttons: equal secondary buttons, the existing handlers. The
  // stage shows Feed / Play / Vet (S3 §A9's three); the profile page adds
  // Sleep, the fourth action the pet has.
  const renderCarePad = (p: Pet, withSleep = false) => (
    <View style={styles.carePad} testID={withSleep ? 'pet-care-pad-full' : 'pet-care-pad'}>
      <Button label="Feed" emphasis="secondary" style={styles.careBtn} fullWidth onPress={() => handleFeedFromInventory(p.id)} accessibilityLabel={`Feed ${p.name}`} />
      <Button label="Play" emphasis="secondary" style={styles.careBtn} fullWidth onPress={() => handlePlay(p.id)} accessibilityLabel={`Play with ${p.name}`} />
      {withSleep ? (
        <Button label="Sleep" emphasis="secondary" style={styles.careBtn} fullWidth onPress={() => handleSleep(p.id)} accessibilityLabel={`Let ${p.name} sleep`} />
      ) : null}
      <Button label="Vet" emphasis="secondary" style={styles.careBtn} fullWidth onPress={() => goTab('vet')} accessibilityLabel={`Take ${p.name} to the vet`} />
    </View>
  );

  // The three Tamagotchi meters. "Fullness", not "Hunger": the stat rises
  // when the pet is fed and the pet is in danger when it is LOW, so the
  // honest word for a high bar is full, not hungry.
  const renderMeters = (p: Pet, withEnergy = false) => (
    <View style={styles.meters} testID="pet-meters">
      <PetMeter label="Fullness" value={p.hunger ?? 0} testID="pet-meter-fullness" />
      <PetMeter label="Happiness" value={p.happiness ?? 0} testID="pet-meter-happiness" />
      <PetMeter label="Health" value={p.health ?? 0} testID="pet-meter-health" />
      {withEnergy ? <PetMeter label="Energy" value={p.energy ?? 0} testID="pet-meter-energy" /> : null}
    </View>
  );

  // The caption above the stage's art: name, then breed / stage / age, muted.
  const renderCaption = (p: Pet, detail = false) => {
    const breed = findBreed(p.type);
    const stage = lifeStage(p, breed);
    return (
      <View testID="pet-stage-caption">
        <Text style={[styles.stageName, { color: theme.text }]} numberOfLines={1} accessibilityRole="header">{p.name}</Text>
        <Text style={[styles.stageSub, { color: theme.textSecondary }]} numberOfLines={1}>
          {breed?.name ?? 'Unknown'} · {stage} · {ageInYears(p)}y{detail ? ` (${p.age ?? 0}w)` : ' old'}
        </Text>
      </View>
    );
  };

  // Status chips shared by the stage and the profile identity block.
  const renderStatusChips = (p: Pet, stage: string, past: boolean) => {
    const sick = p.isSick && p.sickness ? findSickness(p.sickness) : null;
    return (
      <View style={styles.chipWrap}>
        <Chip label={stage} />
        {p.vaccinated ? (
          <Chip label="Vaccinated" tone="success" icon={<Shield size={scale(11)} color={accent.success} />} />
        ) : (
          <Chip label="Unvaccinated" tone="warning" icon={<Shield size={scale(11)} color={accent.warning} />} />
        )}
        {p.isSick ? (
          <Chip label={sick ? sick.name : (p.sickness ?? 'Sick')} tone="danger" icon={<Skull size={scale(11)} color={accent.danger} />} />
        ) : null}
        {past ? <Chip label="Past lifespan" tone="warning" /> : null}
      </View>
    );
  };

  // The Pets tab's stage (Stage 7 wave B): the companion's portrait, or,
  // with two or more, a pager of stages with dots.
  const renderPetStage = (p: Pet) =>
    pets.length >= 2 ? (
      <PetPager
        pets={pets}
        selectedId={p.id}
        onSelect={(id) => {
          setWelcomeLine(null);
          setSelectedPetId(id);
        }}
        hue={HUE}
        renderCaption={(x) => renderCaption(x)}
        moodOf={petMood}
        reaction={reaction}
        onReactionPlayed={onReactionPlayed}
      />
    ) : (
      <PetStage
        breedId={p.type}
        size="hero"
        hue={HUE}
        header={renderCaption(p)}
        accessibilityLabel={`${p.name} on the stage`}
        testID="pet-stage"
        interactive
        mood={petMood(p)}
        reaction={reaction && reaction.petId === p.id ? reaction : null}
        onReactionPlayed={onReactionPlayed}
      />
    );

  const renderPets = () => {
    return (
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      >
        {pets.length === 0 || !selectedPet ? (
          // The empty plinth (S3 §1.4): one line, one primary.
          <EmptyStage
            line="Your companion will live here"
            action={{ label: 'Adopt', onPress: () => goTab('shop') }}
            hue={HUE}
            testID="pet-empty-stage"
          />
        ) : (
          <View style={styles.section}>
            {renderPetStage(selectedPet)}
            {welcomeLine ? (
              <Text style={[styles.welcome, { color: theme.textSecondary }]} testID="pet-welcome-line">
                {welcomeLine}
              </Text>
            ) : null}
            {renderMeters(selectedPet)}
            {/* Directly under the meters: a dying pet is the reason to be on
                this tab, and the care buttons it points at are right below.
                Named, because the stage may be showing a different companion. */}
            {bonding.hasCriticalPet ? (
              <View style={[styles.warningBanner, { backgroundColor: withAlpha(accent.danger, 0.12), borderColor: withAlpha(accent.danger, 0.3) }]}>
                <Skull size={scale(14)} color={accent.danger} />
                <Text style={[styles.warningText, { color: accent.dangerText }]}>
                  {criticalPet ? `${criticalPet.name} is` : 'A pet is'} in critical condition - feed or visit the vet.
                </Text>
              </View>
            ) : null}
            {renderCarePad(selectedPet)}
            <Button
              label="View full profile"
              emphasis="plain"
              onPress={() => setDetailPetId(selectedPet.id)}
              accessibilityLabel={`View ${selectedPet.name}'s full profile`}
              iconRight={<ChevronRight size={scale(16)} color={accent.brandText} />}
              style={styles.profileBtn}
            />
          </View>
        )}

        {/* Only with a companion. With none, the card was all zeros ("0 / 0 / 0",
            "0 companions", "No sick pets", "0 vaccinated") under an empty state
            that already says so (VIS2-25). */}
        {pets.length > 0 ? (
        <View testID="pet-bond-card" style={[getGlassCard(darkMode, 6), styles.bondCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Companion bonus" right={<Text style={[styles.cardMeta, { color: theme.textMuted }]}>{`${pets.length}/${MAX_PETS_OWNED} companions`}</Text>} />
          <StatStrip
            items={[
              { label: 'Happiness / wk', ...weeklyStatDeltaPresentation(bonding.playerHappinessDelta) },
              { label: 'Health / wk', ...weeklyStatDeltaPresentation(bonding.playerHealthDelta) },
              { label: 'Healthy pets', value: bonding.healthyPetCount },
            ]}
          />
          <View style={styles.chipWrap}>
            {sickPetCount ? (
              <Chip label={`${sickPetCount} sick`} tone="danger" icon={<Skull size={scale(11)} color={accent.danger} />} />
            ) : (
              <Chip label="No sick pets" />
            )}
            <Chip label={`${vaccinatedPetCount} vaccinated`} icon={<Shield size={scale(11)} color={theme.textSecondary} />} />
          </View>
        </View>
        ) : null}

        {deadPets.length > 0 ? (
          <View style={styles.section}>
            <SectionTitle title="In memoriam" />
            {deadPets.map((p) => (
              <View
                key={p.id}
                style={[getGlassCard(darkMode, 6), styles.memoryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <PetPortrait breedId={p.type} size={scale(40)} />
                <View style={styles.headerText}>
                  <Text style={[styles.cardName, { color: theme.text }]}>{p.name}</Text>
                  <Text style={[styles.cardSub, { color: theme.textSecondary }]}>
                    {findBreed(p.type)?.name} · lived {ageInYears(p)} years
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    );
  };

  // ── Pet profile PAGE (list → detail) ──────────────────────────────────────
  const renderDetail = (p: Pet) => {
    const breed = findBreed(p.type);
    const stage = lifeStage(p, breed);
    const past = isPastLifespan(p, breed);
    const ageW = p.age ?? 0;
    const lifespanW = (breed?.lifespan ?? 1) * WEEKS_PER_YEAR;
    const ageFraction = lifespanW > 0 ? ageW / lifespanW : 0;
    const lifeProgress = clampPct(ageFraction * 100);
    const band = bandFor(ageFraction);
    const effHunger = breed ? effectiveHungerDecay(breed, ageFraction) : 0;
    const contrib = bonding.perPet.find((x) => x.petId === p.id);
    const ownedToyIds = p.toys ?? p.ownedToys ?? [];
    const ownedToys = ownedToyIds.map(findToy).filter((t): t is NonNullable<typeof t> => !!t);
    const bond = Math.max(0, Math.min(5, Math.round(((p.health ?? 0) + (p.happiness ?? 0)) / 2 / 20)));

    return (
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      >
        {/* Identity: the same stage as the Pets tab (Stage 7 wave B). */}
        <View>
          <View style={styles.heroInner}>
            <PetStage
              breedId={p.type}
              size="hero"
              hue={HUE}
              header={renderCaption(p, true)}
              accessibilityLabel={`${p.name} on the stage`}
              testID="pet-stage"
              interactive
              mood={petMood(p)}
              reaction={reaction && reaction.petId === p.id ? reaction : null}
              onReactionPlayed={onReactionPlayed}
            />
            {/* Bond level (0-5 stars) derived from happiness + health -
                presentation of existing state, not a new stat. It lives here
                rather than on the stage: it is a thing you look up. */}
            <View
              style={styles.bondRow}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`Bond ${bond} of 5`}
            >
              {[0, 1, 2, 3, 4].map((i) => (
                <Star
                  key={i}
                  size={scale(15)}
                  color={i < bond ? accent.gold : theme.textMuted}
                  fill={i < bond ? accent.gold : 'transparent'}
                />
              ))}
              <Text style={[styles.bondLabelInline, { color: theme.textSecondary }]}>Bond</Text>
            </View>
            {renderStatusChips(p, stage, past)}
          </View>
        </View>

        {/* Vitals: the same neutral meters as the stage, plus energy. */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Vitals" />
          {renderMeters(p, true)}
        </View>

        {/* Life stage */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Life stage" />
          <StatBar label="Lifespan" value={lifeProgress} color={accent.brand} theme={theme} />
          <View style={styles.chipWrap}>
            <Chip label={stage} />
            <Chip label={`${ageInYears(p)} / ${breed?.lifespan ?? '?'} yrs`} tone="info" />
            <Chip label={`${Math.round(lifeProgress)}% of life`} tone="success" />
            {past ? <Chip label="Living on borrowed time" tone="danger" icon={<Skull size={scale(11)} color={accent.danger} />} /> : null}
          </View>
        </View>

        {/* Breed traits */}
        {breed ? (
          <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SectionTitle title={`${breed.name} traits`} />
            <View style={styles.chipWrap}>
              <Chip label={`Base hunger -${breed.hungerDecayPerWeek}/wk`} tone="warning" icon={<Bone size={scale(11)} color={HUNGER_C} />} />
              <Chip label={`Now -${Math.round(effHunger)}/wk`} tone="warning" />
              <Chip label={`Rest +${breed.energyRecoveryPerWeek}/wk`} tone="info" icon={<Zap size={scale(11)} color={ENERGY_C} />} />
              <Chip label={`Illness ${(breed.illnessChancePerWeek * 100).toFixed(1)}%/wk`} tone="warning" />
              <Chip label={`Age illness ×${band.illnessMultiplier}`} tone="warning" />
            </View>
          </View>
        ) : null}

        {/* Bond contribution */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Bond with you" />
          <View style={styles.bondRowStats}>
            <StatStrip
              items={[
                { label: 'Happiness / wk', ...weeklyStatDeltaPresentation(contrib?.happinessContribution ?? 0) },
                { label: 'Health / wk', ...weeklyStatDeltaPresentation(contrib?.healthContribution ?? 0) },
              ]}
            />
          </View>
        </View>

        {/* Care log */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Care log" />
          <KeyValueRow label="Competition wins" value={p.competitionWins ?? 0} />
          <KeyValueRow label="Last vet visit" value={fmtWeek(p.lastVetVisit)} />
          <KeyValueRow label="Last slept" value={fmtWeek(p.lastSleepWeek)} />
          <KeyValueRow
            label="Last competed"
            value={fmtWeek(p.lastCompetitionWeek)}
            divider={!p.weeksAtZeroHealth}
          />
          {p.weeksAtZeroHealth ? (
            <KeyValueRow label="Weeks at 0 HP" value={p.weeksAtZeroHealth} tint={accent.danger} divider={false} />
          ) : null}
        </View>

        {/* Toy chest */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Toy chest" right={<Chip label={`${ownedToys.length}`} />} />
          {ownedToys.length > 0 ? (
            <View style={styles.chipWrap}>
              {ownedToys.map((t) => (
                <Chip key={t.id} label={`${t.name} +${t.fun}`} />
              ))}
            </View>
          ) : (
            <EmptyState
              compact
              observation={`${p.name} has no toys`}
              nudge="A toy adds fun on every play, which is what keeps happiness up."
              ctaLabel="Browse the shop"
              onCtaPress={() => goTab('shop')}
            />
          )}
        </View>

        {renderCarePad(p, true)}
      </ScrollView>
    );
  };

  const renderShop = () => (
    <ScrollView
      style={styles.flex1}
      contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
    >
      {/* The shop's stage (Stage 7 wave A): companions against the cap as
          the one number, number-only; who you are shopping for is the muted
          line. Replaces the Recipe B context card. */}
      <View style={styles.heroInner}>
        <AppStage
          testID="pet-stage"
          hue={HUE}
          number={{
            value: pets.length,
            label: 'Pet shop · companions',
            format: (n) => `${n} / ${MAX_PETS_OWNED}`,
            testID: 'pet-stage-companions',
          }}
        />
        <Text style={[styles.heroSub, { color: theme.textSecondary }]}>
          {selectedPet
            ? `Shopping for ${selectedPet.name}. Stock up on food and toys, or adopt a new friend.`
            : 'Adopt a companion to start caring for it.'}
        </Text>
      </View>

      {/* Food: a flat list (S3 §A9). Glyph, name, the effect muted, the
          price, one Buy. Feed stays as a plain link once it is in the pantry
          (it feeds THIS food; the stage's Feed picks the cheapest owned). */}
      <View style={styles.section}>
        <SectionTitle title="Food" />
        <View style={[getGlassCard(darkMode, 6), styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]} testID="pet-food-list">
          {PET_FOODS.map((f, i) => {
            const owned = gameState.petFood?.[f.id] ?? 0;
            return (
              <View
                key={f.id}
                testID={`pet-food-row-${f.id}`}
                style={[styles.row, i > 0 && [styles.rowDivider, { borderTopColor: theme.border }]]}
              >
                <View style={styles.rowGlyph}>
                  <RowGlyph icon={rowGlyph(PET_FOOD_GLYPH, f.id, ROW_GLYPH_FALLBACK.petFood)} color={theme.textSecondary} testID={`pet-food-glyph-${f.id}`} />
                </View>
                <View style={styles.headerText}>
                  <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>{f.name}</Text>
                  <Text style={[styles.cardSub, { color: theme.textMuted }]} numberOfLines={1}>
                    +{f.nutrition} fullness{f.healthBonus ? ` · +${f.healthBonus} health` : ''}{owned ? ` · ${owned} in pantry` : ''}
                  </Text>
                </View>
                <Text style={[styles.rowPrice, { color: theme.text }]}>{formatMoney(f.price)}</Text>
                <View style={styles.rowActions}>
                  {selectedPet && owned > 0 ? (
                    <Button
                      label="Feed"
                      emphasis="plain"
                      onPress={() => handleFeed(selectedPet.id, f.id)}
                      accessibilityLabel={`Feed ${f.name} to ${selectedPet.name}`}
                    />
                  ) : null}
                  <Button
                    label="Buy"
                    emphasis="plain"
                    onPress={() => handleBuyFood(f.id)}
                    accessibilityLabel={`Buy ${f.name}`}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {selectedPet ? (
        <View style={styles.section}>
          <SectionTitle title={`Toys for ${selectedPet.name}`} />
          <View style={[getGlassCard(darkMode, 6), styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {PET_TOYS.map((toy, i) => {
              const owned = (selectedPet.toys ?? selectedPet.ownedToys ?? []).includes(toy.id);
              return (
                <View
                  key={toy.id}
                  style={[styles.row, i > 0 && [styles.rowDivider, { borderTopColor: theme.border }]]}
                >
                  <View style={styles.rowGlyph}>
                    <RowGlyph icon={rowGlyph(PET_TOY_GLYPH, toy.id, ROW_GLYPH_FALLBACK.petToy)} color={theme.textSecondary} testID={`pet-toy-glyph-${toy.id}`} />
                  </View>
                  <View style={styles.headerText}>
                    <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>{toy.name}</Text>
                    <Text style={[styles.cardSub, { color: theme.textMuted }]}>+{toy.fun} fun on play</Text>
                  </View>
                  <Text style={[styles.rowPrice, { color: theme.text }]}>{formatMoney(toy.price)}</Text>
                  <View style={styles.rowActions}>
                    <Button
                      label={owned ? 'Owned' : 'Buy'}
                      emphasis="plain"
                      disabled={owned}
                      onPress={() => handleBuyToy(selectedPet.id, toy.id)}
                      accessibilityLabel={owned ? `${toy.name} already owned` : `Buy ${toy.name}`}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Breeds: the whole painting as a tile (no plinth, no pool per card, S3 §1.6), name,
          lifespan muted, the price as the number. The confirm step is the name
          prompt, which keeps its primary Adopt; each card carries ONE
          secondary Adopt that opens it. */}
      <View style={styles.section}>
        <SectionTitle
          title="Adopt a pet"
          right={<Text style={[styles.cardMeta, { color: theme.textMuted }]}>{`${pets.length}/${MAX_PETS_OWNED} pets`}</Text>}
        />
        {atPetCap ? (
          <Text style={[styles.cardMeta, { color: theme.textSecondary }]}>
            You can keep up to {MAX_PETS_OWNED} pets at a time.
          </Text>
        ) : null}
        <View style={styles.grid}>
          {PET_BREEDS.map((b) => (
            <View
              key={b.id}
              testID={`pet-breed-${b.id}`}
              style={[getGlassCard(darkMode, 6), styles.tile, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <PetStage breedId={b.id} size="card" testID={`pet-breed-stage-${b.id}`} />
              <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>{b.name}</Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]} numberOfLines={1}>
                {b.lifespan}y lifespan · illness {(b.illnessChancePerWeek * 100).toFixed(1)}%/wk
              </Text>
              <Text style={[styles.tilePrice, { color: theme.text }]}>{formatMoney(b.price)}</Text>
              <Button
                label="Adopt"
                emphasis={atPetCap ? 'plain' : 'secondary'}
                fullWidth
                style={styles.tileAction}
                // At the cap the tap explains why instead of opening a name
                // prompt `buyPet` would refuse.
                onPress={() =>
                  atPetCap ? flash(`You can keep up to ${MAX_PETS_OWNED} pets at a time.`) : setBuyModal(b.id)
                }
                accessibilityLabel={`Adopt ${b.name}`}
                accessibilityHint={atPetCap ? `You can keep up to ${MAX_PETS_OWNED} pets at a time.` : undefined}
              />
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );

  const renderVet = () => {
    const p = selectedPet;
    const breed = p ? findBreed(p.type) : undefined;
    const stage = p ? lifeStage(p, breed) : '';
    const sick = p?.isSick && p.sickness ? findSickness(p.sickness) : null;
    return (
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      >
        {/* The clinic's stage (Stage 7 wave A): the patient's health as the
            one number, number-only; the patient line and the status chips
            sit under it. Replaces the Recipe B patient-chart card. */}
        {p ? (
          <View style={styles.heroInner}>
            <AppStage
              testID="pet-stage"
              hue={HUE}
              number={{
                value: Math.round(clampPct(p.health ?? 0)),
                label: 'Vet clinic · patient health',
                format: (n) => `${n}%`,
                testID: 'pet-stage-health',
              }}
            />
            <Text style={[styles.heroSub, { color: theme.textSecondary }]}>{p.name} · {breed?.name ?? 'Unknown'} · {stage}</Text>
            <View style={styles.chipWrap}>
              {p.vaccinated ? (
                <Chip label="Vaccinated" tone="success" icon={<Shield size={scale(11)} color={accent.success} />} />
              ) : (
                <Chip label="Unvaccinated" tone="warning" icon={<Shield size={scale(11)} color={accent.warning} />} />
              )}
              {p.isSick ? (
                <Chip label={sick ? `${sick.name} (${sick.severity})` : 'Sick'} tone="danger" icon={<Skull size={scale(11)} color={accent.danger} />} />
              ) : (
                <Chip label="No illness" tone="success" />
              )}
              <Chip label={`Visit ${fmtWeek(p.lastVetVisit)}`} icon={<Stethoscope size={scale(11)} color={theme.textSecondary} />} />
            </View>
          </View>
        ) : (
          <EmptyState
            compact
            icon={<Stethoscope size={scale(22)} color={theme.textSecondary} />}
            observation="The clinic has no patient"
            nudge="Adopt a companion first - vaccinations and treatment are what keep it alive."
            ctaLabel="Browse the shop"
            onCtaPress={() => goTab('shop')}
          />
        )}

        {p ? (
          <View style={styles.section}>
            <SectionTitle title="Clinic services" />
            {VET_SERVICES.map((s) => {
              // Treatment services bill the pet's active sickness's own cost
              // (e.g. a mild cold is cheaper than a severe infection); other
              // services keep the flat price.
              const price = vetServicePrice(s, sick);
              const scaled = price !== s.price;
              return (
              <View
                key={s.id}
                style={[getGlassCard(darkMode, 6), styles.svcCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <View style={styles.svcHead}>
                  <View style={getGlassIconContainer(darkMode, 44)}>
                    <RowGlyph icon={rowGlyph(VET_SERVICE_GLYPH, s.id, ROW_GLYPH_FALLBACK.vetService)} color={theme.textSecondary} size={22} testID={`pet-vet-glyph-${s.id}`} />
                  </View>
                  <View style={styles.headerText}>
                    <Text style={[styles.cardName, { color: theme.text }]}>{s.name}</Text>
                    <Text style={[styles.cardSub, { color: theme.textSecondary }]}>{s.description}</Text>
                  </View>
                  <Pressable
                    style={({ pressed }) => [styles.tileBtn, styles.svcBtn, styles.secondaryBtn, pressed && { opacity: PRESSED_OPACITY }]}
                    onPress={() => handleVet(p.id, s.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Book ${s.name} for ${formatMoney(price)}`}
                  >
                    <Text style={[styles.chipText, { color: theme.text }]}>Book {formatMoney(price)}</Text>
                  </Pressable>
                </View>
                <View style={styles.chipWrap}>
                  {s.healthBonus ? <Chip label={`+${s.healthBonus} health`} tint={HEALTH_C} icon={<HeartPulse size={scale(11)} color={HEALTH_C} />} /> : null}
                  {s.happinessBonus ? <Chip label={`+${s.happinessBonus} happy`} tint={HAPPY_C} icon={<Smile size={scale(11)} color={HAPPY_C} />} /> : null}
                  {s.vaccinates ? <Chip label="Vaccinates" tone="info" icon={<Shield size={scale(11)} color={ENERGY_C} />} /> : null}
                  {s.treatsSickness ? <Chip label="Treats illness" tone="warning" /> : null}
                  {scaled && sick ? <Chip label={`${sick.name} rate`} tone="info" /> : null}
                </View>
              </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
    );
  };

  const renderCompete = () => {
    const p = selectedPet;
    return (
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      >
        {/* The arena's stage (Stage 7 wave A): show wins as the one number,
            number-only; the gating stats sit under it. Replaces the Recipe B
            medallion card. */}
        {p ? (
          <View style={styles.heroInner}>
            <AppStage
              testID="pet-stage"
              hue={HUE}
              number={{
                value: p.competitionWins ?? 0,
                label: `${p.name} · show wins`,
                format: (n) => `${n}`,
                testID: 'pet-stage-wins',
              }}
            />
            <Text style={[styles.heroSub, { color: theme.textSecondary }]}>
              Your pets get one show entry a week between them.
            </Text>
            <StatStrip
              items={[
                { label: 'Happiness', value: p.happiness ?? 0, tint: HAPPY_C },
                { label: 'Health', value: p.health ?? 0, tint: HEALTH_C },
                { label: 'Energy', value: p.energy ?? 0, tint: ENERGY_C },
              ]}
            />
            {enteredThisWeek ? (
              <View style={styles.chipWrap}>
                <Chip label={`${enteredThisWeek.name} competed this week`} tone="warning" />
                <Chip label="Next entry next week" />
              </View>
            ) : null}
          </View>
        ) : (
          <EmptyState
            compact
            icon={<Medal size={scale(22)} color={theme.textSecondary} />}
            observation="You have no competitor"
            nudge="Adopt a companion first - shows pay prize money on top of the bond bonus."
            ctaLabel="Browse the shop"
            onCtaPress={() => goTab('shop')}
          />
        )}

        {p ? (
          <View style={styles.section}>
            <SectionTitle title="Upcoming shows" />
            {PET_COMPETITIONS.map((c) => {
              const evalResult = evaluatePetForCompetition(p, c.id);
              if (!evalResult) return null;
              const winPct = Math.round(evalResult.winProbability * 100);
              const avg = Math.round(evalResult.expectedValue);
              // One entry a week across ALL pets. The button stays tappable
              // when it cannot enter, so the tap reports enterCompetition's own
              // reason (who already competed, which requirement is short)
              // instead of doing nothing.
              const competedThisWeek = !!enteredThisWeek;
              const eligible = evalResult.meetsRequirement && !competedThisWeek;
              return (
                <View
                  key={c.id}
                  style={[getGlassCard(darkMode, 6), styles.compCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <ProgressRing
                    value={winPct}
                    size={56}
                    strokeWidth={6}
                    accentColor={eligible ? accent.brand : accent.warning}
                    trackColor={darkMode ? withAlpha(uiPalette.muted, 0.22) : withAlpha(uiPalette.lightMuted, 0.2)}
                    surfaceColor={theme.surface}
                    borderColor={theme.border}
                    inkColor={theme.text}
                    ambient={false}
                    showPill={false}
                    label={`${c.name} win odds ${winPct}%`}
                  >
                    <Text style={[styles.compRingPct, { color: theme.text }]}>{winPct}%</Text>
                  </ProgressRing>
                  <View style={styles.headerText}>
                    <Text style={[styles.cardName, { color: theme.text }]}>{c.name}</Text>
                    <Text style={[styles.cardSub, { color: theme.textSecondary }]}>
                      Prize {formatMoney(c.prize)} · Entry {formatMoney(c.entryFee)}
                    </Text>
                    {evalResult.meetsRequirement ? (
                      <Text style={[styles.cardMeta, { color: theme.textSecondary }]}>
                        Win {winPct}% · Average {formatMoney(avg)} per entry
                      </Text>
                    ) : null}
                    <Text style={[styles.cardMeta, { color: evalResult.meetsRequirement ? accent.success : accent.warning }]}>
                      {evalResult.meetsRequirement
                        ? `Needs ${requirementLabel(c)} ${c.minValue}+ (has ${evalResult.gatingValue})`
                        : `Needs ${requirementLabel(c)} ${c.minValue}+ · has ${evalResult.gatingValue}`}
                    </Text>
                  </View>
                  <Pressable
                    style={({ pressed }) => [styles.tileBtn, styles.svcBtn, eligible ? styles.secondaryBtn : { backgroundColor: theme.surfaceElevated }, pressed && { opacity: PRESSED_OPACITY }]}
                    onPress={() => handleCompete(p.id, c.id)}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !eligible }}
                    accessibilityLabel={`Enter ${c.name}`}
                  >
                    <Text style={[styles.chipText, { color: eligible ? theme.text : theme.textMuted }]}>
                      {competedThisWeek ? 'Done' : evalResult.meetsRequirement ? 'Enter' : 'Locked'}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {/* One bar for both levels: the title names where you are - the app, or
          the pet whose profile is open - and the arrow pops the profile before
          it leaves the app, which is why the in-body "Roster" button is gone. */}
      <AppHeader
        title={detailPet ? detailPet.name : 'Pets'}
        onBack={detailPet ? () => setDetailPetId(null) : onBack}
        backLabel={detailPet ? 'Back to pets' : 'Back'}
        right={<CashChip value={formatMoney(money)} />}
      />

      <SegmentedControl
        segments={TABS}
        value={activeTab}
        onChange={goTab}
        activeColor={HUE}
        style={styles.tabBar}
      />

      {activeTab === 'pets' && (detailPet ? renderDetail(detailPet) : renderPets())}
      {activeTab === 'shop' && renderShop()}
      {activeTab === 'vet' && renderVet()}
      {activeTab === 'compete' && renderCompete()}

      <BaseModal
        visible={!!buyModal}
        onClose={() => setBuyModal(null)}
        title="Name your new companion"
        variant="center"
        scrollable={false}
        footer={
          <View style={styles.modalActions}>
            <Pressable
              style={({ pressed }) => [styles.chipBase, { backgroundColor: theme.surfaceElevated }, pressed && { opacity: PRESSED_OPACITY }]}
              onPress={() => setBuyModal(null)}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={[styles.chipText, { color: theme.textSecondary }]}>Cancel</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.chipBase, styles.primaryCta, getPlatformShadows(5, 0.3, 2, 8), pressed && { opacity: PRESSED_OPACITY }]}
              onPress={() => buyModal && handleBuy(buyModal, petName.trim())}
              accessibilityRole="button"
              accessibilityLabel="Adopt"
            >
              <Text style={[styles.chipText, { color: uiPalette.white }]}>Adopt</Text>
            </Pressable>
          </View>
        }
      >
        <TextInput accessibilityLabel="Pet name"
          value={petName}
          onChangeText={setPetName}
          placeholder="e.g. Rex"
          placeholderTextColor={theme.textMuted}
          // Unbounded, and the name renders in every pet card and event line
          // afterwards. 20 matches the character-name cap.
          maxLength={20}
          style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
        />
      </BaseModal>

      {/* A big adoption (>= MONEY_OUT_LARGE_SHARE of cash): the new companion
          on its stage, the real cash before / after. Smaller ones get the
          inline welcome line under the stage instead. */}
      {adopted ? (
        <AcquireSheet
          visible={adoptedOpen}
          onDone={() => setAdoptedOpen(false)}
          asset={petArtSource(adopted.breedId) ?? studioNightArt.giftBox.base}
          assetLabel={`${adopted.name} the ${adopted.breedName}`}
          hue={HUE}
          kicker="New companion"
          title="Welcome home"
          accentLine={`${adopted.name} the ${adopted.breedName}`}
          cash={{ before: adopted.before, after: adopted.after }}
          stats={[{ label: 'Lifespan', value: `${adopted.lifespan} yrs` }]}
          testID="pet-adopt-acquire"
        />
      ) : null}
    </View>
  );
}

function StatBar({
  label,
  value,
  color,
  theme,
}: {
  label: string;
  value: number;
  color: string;
  theme: ReturnType<typeof getThemeColors>;
}) {
  return (
    <View style={styles.statBarRow}>
      <Text style={[styles.statBarLabel, { color: theme.textSecondary }]}>{label}</Text>
      <ProgressBar value={clampPct(value) / 100} color={color} label={label} style={styles.statBar} />
      <Text style={[styles.statBarValue, { color: theme.text }]}>{Math.round(clampPct(value))}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex1: { flex: 1 },
  scrollPad: { padding: sp.md, gap: sp.lg },

  // Top bar - no bottom border; the segmented tab strip below anchors the screen.

  // Segmented tab control.
  tabBar: {
    flexDirection: 'row',
    gap: scale(4),
    marginHorizontal: sp.md,
    marginTop: sp.sm,
    marginBottom: sp.sm,
  },

  // The stage block: an AppStage, then its muted line and controls. No card
  // (the Recipe B shell is retired, Stage 7 wave A).
  heroInner: { gap: sp.xs },
  heroSub: { fontSize: fs.sm, marginTop: 2 },

  // The stage caption (above the art).
  stageName: { fontSize: fs['2xl'], fontWeight: '600', marginTop: sp.xs },
  stageSub: { fontSize: fs.sm, marginTop: 2 },


  bondRow: { flexDirection: 'row', alignItems: 'center', gap: scale(3), marginTop: sp.xs },
  bondLabelInline: { fontSize: fs.xs, fontWeight: '600', marginLeft: sp.xs },

  // Care buttons: equal widths (Button owns the colours).
  carePad: { flexDirection: 'row', gap: sp.xs, marginTop: sp.sm },
  careBtn: { flex: 1 },
  profileBtn: { alignSelf: 'flex-start' },
  // The Tamagotchi meters, one row.
  meters: { flexDirection: 'row', gap: sp.md, marginTop: sp.xs },
  welcome: { fontSize: fs.sm },

  // Shop: flat rows (food, toys) in one grouped card; dividers between rows
  // are structural (Hard Rule #7's allowed exception).
  list: { borderRadius: br.xl, borderWidth: 1, paddingHorizontal: sp.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, minHeight: touchTargets.minimum, paddingVertical: sp.sm },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth },
  rowGlyph: { width: scale(28), alignItems: 'center', justifyContent: 'center' },
  rowPrice: { fontSize: fs.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rowActions: { flexDirection: 'row', alignItems: 'center' },
  tileAction: { marginTop: sp.xs },

  // Cards / rows.
  card: { padding: sp.md, borderRadius: br.xl, borderWidth: 1, gap: sp.xs },
  headerText: { flex: 1 },
  cardName: { fontSize: fs.md, fontWeight: '600' },
  cardSub: { fontSize: fs.xs, marginTop: 2 },
  cardMeta: { fontSize: fs.xs, marginTop: 2 },

  statBarRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, marginTop: sp.xs },
  statBarLabel: { fontSize: fs.xs, width: scale(78) },
  statBar: { flex: 1, height: scale(6), borderRadius: br.full, overflow: 'hidden' },
  statBarValue: { fontSize: fs.xs, fontWeight: '600', width: scale(28), textAlign: 'right', fontVariant: ['tabular-nums'] },

  // Info / trait chips.
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: sp.xs, marginTop: sp.xs, justifyContent: 'center' },

  // Key/value rows.

  // Companion-bonus + warning.
  bondCard: { padding: sp.md, borderRadius: br.xl, borderWidth: 1, gap: sp.sm },
  bondRowStats: { flexDirection: 'row', justifyContent: 'space-around' },
  warningBanner: { flexDirection: 'row', alignItems: 'center', gap: sp.xs, padding: sp.sm, borderRadius: br.md, borderWidth: 1 },
  warningText: { fontSize: fs.xs, fontWeight: '600', flex: 1 },

  // Shop tile grid.
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: sp.sm },
  tile: { width: '48%', padding: sp.md, borderRadius: br.xl, borderWidth: 1, gap: sp.xs },
  tilePrice: { fontSize: fs.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
  tileBtn: {
    // 34pt was under the 44pt minimum; these are the Buy / Feed / Adopt taps.
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: sp.sm,
    paddingVertical: sp.xs,
    borderRadius: br.md,
    minHeight: touchTargets.minimum,
  },

  // Vet clinic.
  svcCard: { padding: sp.md, borderRadius: br.xl, borderWidth: 1, gap: sp.sm },
  svcHead: { flexDirection: 'row', alignItems: 'center', gap: sp.md },
  svcBtn: { paddingHorizontal: sp.md, alignSelf: 'center' },

  // Competition arena.
  compCard: { flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: br.xl, borderWidth: 1 },
  compRingPct: { fontSize: fs.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },

  // Chips: base geometry, plus a gold-tinted or solid-gold variant. Every
  // remaining user is an interactive button (Cancel / Adopt), so the base
  // carries the 44pt minimum rather than the old 34.
  chipBase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sp.xs,
    paddingHorizontal: sp.md,
    paddingVertical: sp.sm,
    borderRadius: br.md,
    minHeight: touchTargets.minimum,
    justifyContent: 'center',
  },
  secondaryBtn: { backgroundColor: SECONDARY_FILL, borderWidth: 1, borderColor: SECONDARY_RIM },
  chipText: { fontSize: fs.sm, fontWeight: '600' },
  // One accent: the confirm CTA is the shared flat primary (VIS2-7); gold
  // stays on the app's icons and chips.
  primaryCta: { backgroundColor: actionColors.primary },

  section: { gap: sp.sm },

  // Detail-page in-content back.

  memoryCard: { flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: br.xl, borderWidth: 1, opacity: 0.75 },

  input: { borderWidth: 1, borderRadius: br.md, paddingHorizontal: sp.md, paddingVertical: sp.sm, fontSize: fs.md },
  modalActions: { flexDirection: 'row', gap: sp.sm, justifyContent: 'flex-end' },

  toast: {
    position: 'absolute',
    left: sp.md,
    right: sp.md,
    padding: sp.md,
    borderRadius: br.xl,
    borderWidth: 1,
  },
});
