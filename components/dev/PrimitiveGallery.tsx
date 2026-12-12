/**
 * PrimitiveGallery - the storybook-style dev screen (immersive Stage 4 item 3).
 *
 * Every Stage 2 and Stage 4 primitive in every state, on one scrollable,
 * labelled page, for screenshots at 393 and 375 pt wide: Button, DepthCard,
 * NumberHero, SceneHeader, Sheet, Glow, GlowMask, HeroStage, AppStage +
 * AppScaffold, MilestoneSheet, AcquireSheet, and a cue panel.
 *
 * DEV ONLY. It is reached from Game Dev Tools > System > "Primitive Gallery"
 * and from nowhere else: `DevToolsModal` is itself loaded only behind
 * `DEV_TOOLS_ENABLED` in `SettingsModal` (a conditional `require`, so Metro
 * drops the whole graph from a release build). There is no route in `app/`.
 * `primitiveGalleryEnabled()` repeats the same condition here, so the gallery
 * renders nothing even if a future import slipped past that gate;
 * `__tests__/tooling/primitiveGalleryDevOnly.test.ts` pins both.
 *
 * Sample art is only what S4A already ships (`studioNightArt`: the room and
 * its four masks, the laptop and its screen mask). Sample numbers are made up
 * for the page; nothing here reads or writes game state, and the cue panel
 * only fires haptics and sounds.
 */
import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { accent, colors, radius, type ElevationLevel } from '@/lib/config/theme';
import { cues, duration, type CueEvent } from '@/lib/config/motion';
import { kicker as kickerStyle, textCaps, textStyles, tier3, tier4 } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';
import type { CueOptions } from '@/utils/cue';
import { useCue } from '@/hooks/useCue';
import Sheet, { type SheetLevel, type SheetSurface, type SheetVariant } from '@/components/ui/Sheet';
import Button, { type ButtonEmphasis, type ButtonSize } from '@/components/ui/Button';
import DepthCard from '@/components/ui/DepthCard';
import NumberHero, { type NumberHeroSize } from '@/components/ui/NumberHero';
import SceneHeader from '@/components/ui/SceneHeader';
import Glow, { type GlowIntensity, type GlowShape } from '@/components/stage/Glow';
import GlowMask, { type GlowMaskPart } from '@/components/stage/GlowMask';
import HeroStage from '@/components/stage/HeroStage';
import AppStage from '@/components/stage/AppStage';
import AppScaffold from '@/components/stage/AppScaffold';
import MilestoneSheet, { type MilestoneTone } from '@/components/stage/MilestoneSheet';
import AcquireSheet from '@/components/stage/AcquireSheet';
import { studioNightArt, type StudioNightRoomPart } from '@/components/stage/studioNightArt';

/**
 * The same condition as `SettingsModal`'s `DEV_TOOLS_ENABLED`: a dev build, or
 * an internal build that opted in with an EXACT "true".
 */
export function primitiveGalleryEnabled(
  dev: boolean = __DEV__,
  flag: string | undefined = process.env.EXPO_PUBLIC_ENABLE_DEVTOOLS,
): boolean {
  return dev || flag === 'true';
}

/** The page's sections, in order. The render test walks this list. */
export const GALLERY_SECTIONS = [
  { id: 'button', title: 'Button' },
  { id: 'depthcard', title: 'DepthCard' },
  { id: 'numberhero', title: 'NumberHero' },
  { id: 'sceneheader', title: 'SceneHeader' },
  { id: 'sheet', title: 'Sheet' },
  { id: 'glow', title: 'Glow' },
  { id: 'glowmask', title: 'GlowMask' },
  { id: 'herostage', title: 'HeroStage' },
  { id: 'appstage', title: 'AppStage + AppScaffold' },
  { id: 'milestone', title: 'MilestoneSheet' },
  { id: 'acquire', title: 'AcquireSheet' },
  { id: 'cues', title: 'Cue panel' },
] as const;

export type GallerySectionId = (typeof GALLERY_SECTIONS)[number]['id'];

const EMPHASES: readonly ButtonEmphasis[] = ['primary', 'secondary', 'plain', 'destructive'];
const SIZES: readonly ButtonSize[] = ['md', 'lg'];
const LEVELS: readonly ElevationLevel[] = ['e0', 'e1', 'e2', 'e3', 'e4', 'inset'];
const NUMBER_SIZES: readonly NumberHeroSize[] = ['hero', 'large', 'medium'];
const SHEET_VARIANTS: readonly SheetVariant[] = ['bottom', 'center', 'fullscreen'];
const SHEET_LEVELS: readonly SheetLevel[] = ['e3', 'e4'];
const SHEET_SURFACES: readonly SheetSurface[] = ['theme', 'dark'];
const GLOW_INTENSITIES: readonly GlowIntensity[] = ['ambient', 'quiet', 'active', 'critical'];
const GLOW_SHAPES: readonly GlowShape[] = ['radial', 'ring'];
const ROOM_PARTS: readonly StudioNightRoomPart[] = ['window', 'screen', 'lamp', 'candle'];
const CUE_EVENTS = Object.keys(cues) as CueEvent[];

/** Sample money for the moment sheets (made up for the page). */
const SAMPLE = { pay: 1450, raise: 2000, cash: 18_400, price: 2_400, netWorth: 120_000 } as const;
const GLOW_TILE = scale(92);
const GLOW_SIZE = scale(80);

/** Threshold inputs that let every money cue actually play from the panel. */
function cueOptionsFor(event: CueEvent, key: string): CueOptions {
  if (event === 'moneyIn') return { amount: SAMPLE.raise, netWorth: SAMPLE.netWorth, initiated: 'player', key };
  if (event === 'moneyOut') return { amount: SAMPLE.price, cash: SAMPLE.cash, key };
  return { key };
}

function roomMasks(on: Record<StudioNightRoomPart, boolean>): GlowMaskPart[] {
  return ROOM_PARTS.map((part) => ({ part, source: studioNightArt.room.masks[part], active: on[part] }));
}

// ---------------------------------------------------------------------------
// Layout helpers
// ---------------------------------------------------------------------------

function Section({ index, id, title, note, children }: {
  index: number;
  id: GallerySectionId;
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section} testID={`gallery-section-${id}`}>
      <Text style={styles.sectionKicker} maxFontSizeMultiplier={textCaps.kicker}>
        {String(index + 1).padStart(2, '0')}
      </Text>
      <Text style={styles.sectionTitle} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
        {title}
      </Text>
      {note ? (
        <Text style={styles.note} maxFontSizeMultiplier={textCaps.chrome}>
          {note}
        </Text>
      ) : null}
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function Label({ children }: { children: string }) {
  return (
    <Text style={styles.label} maxFontSizeMultiplier={textCaps.chrome}>
      {children}
    </Text>
  );
}

function Specimen({ label, children, grow }: { label: string; children: React.ReactNode; grow?: boolean }) {
  return (
    <View style={grow ? styles.specimenGrow : styles.specimen}>
      {children}
      <Label>{label}</Label>
    </View>
  );
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

/** The page body, without the Sheet (rendered directly by the render test). */
export function PrimitiveGalleryContent() {
  const fire = useCue();
  const cueCount = useRef(0);
  const [lastCue, setLastCue] = useState<string | null>(null);
  const [counted, setCounted] = useState(false);
  const [sheet, setSheet] = useState<{ variant: SheetVariant; level: SheetLevel; surface: SheetSurface } | null>(null);
  const [roomOn, setRoomOn] = useState<Record<StudioNightRoomPart, boolean>>({
    window: true,
    screen: true,
    lamp: false,
    candle: false,
  });
  const [milestone, setMilestone] = useState<{ tone: MilestoneTone; motes: boolean } | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [acquire, setAcquire] = useState(false);
  const [selectedCard, setSelectedCard] = useState(false);

  const masks = useMemo(() => roomMasks(roomOn), [roomOn]);
  // A screen is a light source with its own colour. Without `hue` the part
  // takes the scene's hue, so the gold celebrate tone painted the screen gold.
  const laptopLit: GlowMaskPart[] = [
    { part: 'screen', source: studioNightArt.laptop.masks.screen, active: true, hue: accent.brand },
  ];

  const fireCue = (event: CueEvent) => {
    cueCount.current += 1;
    const motion = fire(event, cueOptionsFor(event, `gallery:${cueCount.current}`));
    const spec = cues[event];
    const feel = [spec.haptic && `haptic ${spec.haptic}`, spec.sound && `sound ${spec.sound}`].filter(Boolean).join(', ');
    setLastCue(`${event}: ${motion.duration} ms, ${feel || 'silent'}`);
  };

  return (
    <View style={styles.page} testID="primitive-gallery">
      {/* 01 Button */}
      <Section index={0} {...GALLERY_SECTIONS[0]} note="Every emphasis at md and lg, then loading and disabled.">
        {SIZES.map((size) => (
          <View key={size} style={styles.stack}>
            <Label>{`size ${size}`}</Label>
            <View style={styles.row}>
              {EMPHASES.map((emphasis) => (
                <Button key={emphasis} label={emphasis} emphasis={emphasis} size={size} cue={null} onPress={() => undefined} />
              ))}
            </View>
          </View>
        ))}
        <View style={styles.stack}>
          <Label>loading / disabled</Label>
          <View style={styles.row}>
            <Button label="Loading" loading onPress={() => undefined} />
            <Button label="Loading" emphasis="secondary" loading onPress={() => undefined} />
            <Button label="Disabled" disabled onPress={() => undefined} />
            <Button label="Disabled" emphasis="secondary" disabled onPress={() => undefined} />
          </View>
        </View>
        <Specimen label="fullWidth, lg" grow>
          <Button label="Full width primary" size="lg" fullWidth cue={null} onPress={() => undefined} />
        </Specimen>
      </Section>

      {/* 02 DepthCard */}
      <Section index={1} {...GALLERY_SECTIONS[1]} note="e0-e4 and inset, then selected (tap it), glow and the three states.">
        <View style={styles.grid}>
          {LEVELS.map((level) => (
            <View key={level} style={styles.cell}>
              <DepthCard level={level}>
                <Text style={styles.cardText}>{level}</Text>
              </DepthCard>
            </View>
          ))}
        </View>
        <View style={styles.grid}>
          <View style={styles.cell}>
            <DepthCard selected={selectedCard} onPress={() => setSelectedCard((v) => !v)} accessibilityLabel="Selected sample card">
              <Text style={styles.cardText}>{selectedCard ? 'selected' : 'tap to select'}</Text>
            </DepthCard>
          </View>
          <View style={styles.cell}>
            <DepthCard level="e2" glow={accent.brand}>
              <Text style={styles.cardText}>glow</Text>
            </DepthCard>
          </View>
          <View style={styles.cell}>
            <DepthCard state="success">
              <Text style={styles.cardText}>success</Text>
            </DepthCard>
          </View>
          <View style={styles.cell}>
            <DepthCard state="warning">
              <Text style={styles.cardText}>warning</Text>
            </DepthCard>
          </View>
          <View style={styles.cell}>
            <DepthCard state="danger">
              <Text style={styles.cardText}>danger</Text>
            </DepthCard>
          </View>
          <View style={styles.cell}>
            <DepthCard disabled onPress={() => undefined} accessibilityLabel="Disabled sample card">
              <Text style={styles.cardText}>disabled</Text>
            </DepthCard>
          </View>
        </View>
      </Section>

      {/* 03 NumberHero */}
      <Section index={2} {...GALLERY_SECTIONS[2]} note="hero, large, medium; deltas up, down and zero; the count-up.">
        {NUMBER_SIZES.map((size) => (
          <Specimen key={size} label={`size ${size}`}>
            <NumberHero size={size} value={1_482_300} label="Net worth" />
          </Specimen>
        ))}
        <Specimen label="delta +, -, 0">
          <View style={styles.stack}>
            <NumberHero size="large" value={SAMPLE.cash} delta={{ value: 340, caption: 'next week' }} />
            <NumberHero size="large" value={SAMPLE.cash} delta={{ value: -120, caption: 'next week' }} />
            <NumberHero size="large" value={SAMPLE.cash} delta={{ value: 0, caption: 'next week' }} />
          </View>
        </Specimen>
        <Specimen label="count-up: reveal (400 ms) and celebrate (700 ms)">
          <View style={styles.stack}>
            <NumberHero size="large" value={counted ? SAMPLE.raise : SAMPLE.pay} countUp label="REVEAL" />
            <NumberHero
              size="large"
              value={counted ? SAMPLE.raise : SAMPLE.pay}
              countUp
              countDuration={duration.celebrate}
              label="Celebrate"
            />
            <Button label="Replay the count" emphasis="secondary" onPress={() => setCounted((v) => !v)} testID="gallery-count" />
          </View>
        </Specimen>
      </Section>

      {/* 04 SceneHeader */}
      <Section index={3} {...GALLERY_SECTIONS[3]}>
        <Specimen label="title only">
          <SceneHeader title="Bank" />
        </Specimen>
        <Specimen label="kicker, subtitle, action">
          <SceneHeader
            kicker="Finance"
            title="Bank"
            subtitle="Two accounts, one card"
            action={{ label: 'See all', onPress: () => undefined }}
          />
        </Specimen>
        <Specimen label="right slot">
          <SceneHeader title="Market" subtitle="Week 3" right={<NumberHero size="medium" value={SAMPLE.cash} />} />
        </Specimen>
      </Section>

      {/* 05 Sheet */}
      <Section index={4} {...GALLERY_SECTIONS[4]} note="Open each variant at each level, on the theme or the dark surface.">
        {SHEET_SURFACES.map((surface) => (
          <View key={surface} style={styles.stack}>
            <Label>{`surface ${surface}`}</Label>
            <View style={styles.row}>
              {SHEET_VARIANTS.flatMap((variant) =>
                SHEET_LEVELS.map((level) => (
                  <Button
                    key={`${variant}-${level}`}
                    label={`${variant} ${level}`}
                    emphasis="secondary"
                    onPress={() => setSheet({ variant, level, surface })}
                    testID={`gallery-sheet-${surface}-${variant}-${level}`}
                  />
                )),
              )}
            </View>
          </View>
        ))}
      </Section>

      {/* 06 Glow */}
      <Section index={5} {...GALLERY_SECTIONS[5]} note="Every intensity in both shapes, then the ambient breath (gated on useAmbientActive).">
        {GLOW_SHAPES.map((shape) => (
          <View key={shape} style={styles.grid}>
            {GLOW_INTENSITIES.map((intensity) => (
              <View key={intensity} style={styles.glowCell}>
                <View style={styles.glowTile}>
                  <Glow size={GLOW_SIZE} shape={shape} intensity={intensity} />
                </View>
                <Label>{`${shape} ${intensity}`}</Label>
              </View>
            ))}
          </View>
        ))}
        <View style={styles.grid}>
          <View style={styles.glowCell}>
            <View style={styles.glowTile}>
              <Glow size={GLOW_SIZE} intensity="ambient" animated="breath" />
            </View>
            <Label>radial ambient, breath</Label>
          </View>
          <View style={styles.glowCell}>
            <View style={styles.glowTile}>
              <Glow size={GLOW_SIZE} hue={accent.gold} intensity="active" />
            </View>
            <Label>gold hue, active</Label>
          </View>
        </View>
      </Section>

      {/* 07 GlowMask */}
      <Section index={6} {...GALLERY_SECTIONS[6]} note="The room bake. Toggle each region; the reveal plays on change.">
        <GlowMask base={studioNightArt.room.base} parts={masks} style={styles.roomFrame} testID="gallery-glowmask" />
        <View style={styles.row}>
          {ROOM_PARTS.map((part) => (
            <Button
              key={part}
              label={`${part} ${roomOn[part] ? 'on' : 'off'}`}
              emphasis={roomOn[part] ? 'primary' : 'secondary'}
              cue="select"
              onPress={() => setRoomOn((prev) => ({ ...prev, [part]: !prev[part] }))}
              testID={`gallery-room-${part}`}
            />
          ))}
        </View>
      </Section>

      {/* 08 HeroStage */}
      <Section index={7} {...GALLERY_SECTIONS[7]} note="hero (room, masks, header slot, drift), card (laptop, active ring), thumb.">
        <Specimen label="size hero, masks, header" grow>
          <HeroStage
            source={studioNightArt.room.base}
            masks={masks}
            size="hero"
            header={<NumberHero size="hero" value={1_482_300} label="Net worth" />}
          />
        </Specimen>
        <Specimen label="size card, active" grow>
          <HeroStage source={studioNightArt.laptop.base} masks={laptopLit} size="card" active />
        </Specimen>
        <Specimen label="size thumb, glow none, no scrims" grow>
          <HeroStage source={studioNightArt.laptop.base} size="thumb" glow="none" scrimEdges={false} />
        </Specimen>
      </Section>

      {/* 09 AppStage + AppScaffold */}
      <Section index={8} {...GALLERY_SECTIONS[8]} note="AppStage with an object, then number-only with drawn children; then a scaffold in a frame.">
        <Specimen label="AppStage, object + number" grow>
          <AppStage
            source={studioNightArt.laptop.base}
            masks={laptopLit}
            number={{ value: SAMPLE.cash, label: 'BALANCE', delta: { value: 340, caption: 'this week' } }}
          />
        </Specimen>
        <Specimen label="AppStage, number only + children" grow>
          <AppStage number={{ value: 6_250, label: 'Savings' }}>
            <DepthCard level="e2">
              <Text style={styles.cardText}>Drawn content (the Bank deck)</Text>
            </DepthCard>
          </AppStage>
        </Specimen>
        <Specimen label="AppScaffold (scrolls inside the frame)" grow>
          <View style={styles.scaffoldFrame}>
            <AppScaffold
              title="Laptop"
              kicker="APPS"
              subtitle="Studio-night sample"
              topBar={
                <View style={styles.topBar}>
                  <Button label="< Apps" emphasis="plain" onPress={() => undefined} />
                </View>
              }
              headerRight={<Button label="Help" emphasis="plain" onPress={() => undefined} />}
              stage={{ source: studioNightArt.laptop.base, masks: laptopLit, number: { value: SAMPLE.cash, label: 'BALANCE' } }}
            >
              {[1, 2, 3].map((n) => (
                <DepthCard key={n} level="e1">
                  <Text style={styles.cardText}>{`Body row ${n}`}</Text>
                </DepthCard>
              ))}
            </AppScaffold>
          </View>
        </Specimen>
      </Section>

      {/* 10 MilestoneSheet */}
      <Section index={9} {...GALLERY_SECTIONS[9]} note="Player-started (no queue claim). The count is 700 ms; celebrate lands at 1100 ms.">
        <View style={styles.row}>
          <Button
            label="Celebrate"
            emphasis="secondary"
            onPress={() => setMilestone({ tone: 'celebrate', motes: false })}
            testID="gallery-milestone-celebrate"
          />
          <Button
            label="Celebrate + motes"
            emphasis="secondary"
            onPress={() => setMilestone({ tone: 'celebrate', motes: true })}
            testID="gallery-milestone-motes"
          />
          <Button
            label="Solemn"
            emphasis="secondary"
            onPress={() => setMilestone({ tone: 'solemn', motes: false })}
            testID="gallery-milestone-solemn"
          />
          <Button
            label="Decision"
            emphasis="secondary"
            onPress={() => {
              setChoice(null);
              setMilestone({ tone: 'decision', motes: false });
            }}
            testID="gallery-milestone-decision"
          />
        </View>
      </Section>

      {/* 11 AcquireSheet */}
      <Section index={10} {...GALLERY_SECTIONS[10]} note="The laptop: enters, its screen lights, purchase cue, cash counts down.">
        <Button label="Buy the laptop" emphasis="secondary" onPress={() => setAcquire(true)} testID="gallery-acquire" />
      </Section>

      {/* 12 Cue panel */}
      <Section index={11} {...GALLERY_SECTIONS[11]} note="Each button fires its row of the cue map (haptic and sound follow the settings).">
        <View style={styles.row}>
          {CUE_EVENTS.map((event) => (
            <Button
              key={event}
              label={event}
              emphasis="secondary"
              cue={null}
              onPress={() => fireCue(event)}
              testID={`gallery-cue-${event}`}
            />
          ))}
        </View>
        <Text style={styles.note} accessibilityLiveRegion="polite" testID="gallery-last-cue">
          {lastCue ?? 'No cue fired yet.'}
        </Text>
      </Section>

      {/* Overlays opened from the sections above. */}
      <Sheet
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        variant={sheet?.variant ?? 'bottom'}
        level={sheet?.level ?? 'e3'}
        surface={sheet?.surface ?? 'theme'}
        title={sheet ? `${sheet.variant} sheet, ${sheet.level}` : undefined}
        subtitle={sheet ? `surface ${sheet.surface}` : undefined}
        footer={<Button label="Close" fullWidth onPress={() => setSheet(null)} />}
        testID="gallery-sheet"
      >
        <Text style={styles.sheetText}>Sample body. Swipe down, tap the scrim or use Close.</Text>
      </Sheet>

      {milestone ? (
        <MilestoneSheet
          id={`gallery-${milestone.tone}`}
          visible
          interrupt={false}
          tone={milestone.tone}
          onClose={() => setMilestone(null)}
          asset={milestone.tone === 'celebrate' ? studioNightArt.laptop.base : studioNightArt.room.base}
          masks={milestone.tone === 'celebrate' ? laptopLit : roomMasks({ window: true, screen: true, lamp: true, candle: true })}
          kicker={milestone.tone === 'celebrate' ? 'PROMOTED' : milestone.tone === 'solemn' ? 'IN MEMORY' : 'CHOOSE AN HEIR'}
          title={milestone.tone === 'celebrate' ? 'Senior Developer' : milestone.tone === 'solemn' ? 'Ada Lindqvist' : 'Who carries on?'}
          accentLine={milestone.tone === 'solemn' ? '1961 to 2043, at home' : undefined}
          number={
            milestone.tone === 'celebrate'
              ? { value: SAMPLE.raise, from: SAMPLE.pay, label: 'NEW WEEKLY PAY', ticks: true }
              : milestone.tone === 'solemn'
                ? { value: 1_482_300, label: 'Net worth' }
                : undefined
          }
          stats={
            milestone.tone === 'decision'
              ? undefined
              : milestone.tone === 'solemn'
                ? [
                    { label: 'Age', value: '82' },
                    { label: 'Children', value: '3' },
                    { label: 'Generation', value: '2' },
                  ]
                : [
                    { label: 'Level', value: '4/6' },
                    { label: 'Raise', value: '+38%' },
                    { label: 'Weeks', value: '26' },
                  ]
          }
          motes={milestone.motes}
          choices={[
            { id: 'maya', label: 'Maya', detail: 'Age 24, teacher' },
            { id: 'leo', label: 'Leo', detail: 'Age 19, student' },
          ]}
          selectedId={choice}
          onSelect={setChoice}
          commitCue="confirm"
          testID="gallery-milestone"
        />
      ) : null}

      <AcquireSheet
        visible={acquire}
        onDone={() => setAcquire(false)}
        asset={studioNightArt.laptop.base}
        masks={laptopLit}
        kicker="New laptop"
        title="It's yours"
        accentLine="Studio-night sample"
        cash={{ before: SAMPLE.cash, after: SAMPLE.cash - SAMPLE.price }}
        stats={[
          { label: 'Price', value: '$2,400' },
          { label: 'Upkeep', value: '$0/wk' },
          { label: 'Value', value: '$1,900' },
        ]}
        testID="gallery-acquire-sheet"
      />
    </View>
  );
}

export interface PrimitiveGalleryProps {
  visible: boolean;
  onClose: () => void;
}

/** The dev screen: the page in a full-screen dark Sheet. Nothing renders outside a dev build. */
export default function PrimitiveGallery({ visible, onClose }: PrimitiveGalleryProps) {
  if (!primitiveGalleryEnabled()) return null;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="fullscreen"
      surface="dark"
      title="Primitive Gallery"
      subtitle="Stage 2 and Stage 4 primitives, every state"
      testID="primitive-gallery-sheet"
    >
      {visible ? <PrimitiveGalleryContent /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  page: { gap: responsiveSpacing.xl, paddingBottom: responsiveSpacing['3xl'] },
  section: { gap: responsiveSpacing.xs },
  sectionKicker: { ...kickerStyle, color: accent.brandText },
  sectionTitle: { ...textStyles.h2, color: colors.dark.text },
  note: { ...tier3, color: colors.dark.textSecondary },
  sectionBody: { gap: responsiveSpacing.md, marginTop: responsiveSpacing.sm },
  label: { ...tier4, color: colors.dark.textMuted, marginTop: responsiveSpacing.xs },
  stack: { gap: responsiveSpacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.sm, alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.sm },
  cell: { width: '31%', minWidth: scale(96), flexGrow: 1 },
  specimen: { alignSelf: 'flex-start' },
  specimenGrow: { alignSelf: 'stretch' },
  cardText: { ...tier3, color: colors.dark.text },
  glowCell: { width: GLOW_TILE, alignItems: 'center' },
  glowTile: {
    width: GLOW_TILE,
    height: GLOW_TILE,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.dark.border,
  },
  roomFrame: { width: '100%', aspectRatio: 4 / 3 },
  scaffoldFrame: {
    height: scale(520),
    overflow: 'hidden',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.dark.border,
  },
  topBar: { paddingHorizontal: responsiveSpacing.sm },
  sheetText: { ...tier3, color: colors.dark.textSecondary },
});
