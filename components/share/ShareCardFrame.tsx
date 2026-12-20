/**
 * The share card: one template, two states (immersive Stage 8, S2 M4).
 *
 *   memorial  the obituary the death screen shares (ObituaryShareCard)
 *   living    the "share my life" card on Profile (ShareLifeCard)
 *
 * Top ~56%: the player's avatar on the plinth in front of their home scene
 * (`resolveHomeScene`, the same studio-night bake Home shows). The memorial
 * state is the scene at night: dimmed, windows dark, only a candle lit where
 * the scene has one; with no home it is the memorial stone. The living state
 * has the household lights on. Light comes from the baked masks
 * (`GlowMask`), never from a drawn glow or gradient.
 *
 * Bottom: the name, a lifeline ("1998 - 2058" when a birth year can be
 * derived, else the age), net worth as a plain number, three facts as
 * label-left / value-right rows, and a brand footer with the link. The link is
 * printed because Android's image share carries no message text.
 *
 * The sizes are FIXED pixels rather than `scale()` / `fontScale()`: the
 * memorial card is an export at a fixed 4:5 aspect (the shape Instagram, X and
 * Discord previews crop least), captured at CARD_EXPORT_WIDTH whatever the
 * device, so a phone and a tablet share the same image and the sharer's text
 * size cannot reflow it.
 */
import React, { forwardRef, useContext, useRef, useSyncExternalStore } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import {
  Briefcase,
  Building2,
  Crown,
  Flower2,
  GraduationCap,
  Heart,
  Users,
  Wallet,
} from 'lucide-react-native';
import { accent, colors } from '@/lib/config/theme';
import { GameStoreContext, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { HOME_SCENE_PARTS, resolveHomeScene, type HomeSceneId } from '@/lib/home/homeScene';
import { studioNightArt } from '@/components/stage/studioNightArt';
import GlowMask, { type GlowMaskPart } from '@/components/stage/GlowMask';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';

export const CARD_WIDTH = 360;
export const CARD_HEIGHT = 450;
export const CARD_EXPORT_WIDTH = 1080;
/** The stage's share of the card (S2 M4: "top ~58%"), leaving the facts room to breathe. */
export const STAGE_HEIGHT = 252;

export const LINK_LABEL = 'wrexist.github.io/DeepLifeSimulator/get';

export type ShareCardMode = 'memorial' | 'living';

export type ShareFactIcon = 'career' | 'study' | 'family' | 'children' | 'property' | 'company' | 'legacy' | 'cause' | 'money';

export interface ShareFactRow {
  icon: ShareFactIcon;
  label: string;
  value: string;
}

/** Who stands on the plinth. Null = nobody to draw (no game store), the stage shows the scene alone. */
export interface ShareFigure {
  profile: unknown;
  seed: string;
  sex?: string;
  age: number;
}

export interface ShareCardView {
  mode: ShareCardMode;
  name: string;
  /** "1998 - 2058", "Died at 20", "Age 20 · born 2006". */
  lifeline: string;
  /** Already formatted. */
  netWorth: string;
  facts: readonly ShareFactRow[];
  /** The home scene, or null for no home (memorial stone / starter room). */
  sceneId: HomeSceneId | null;
  figure: ShareFigure | null;
}

/**
 * Fixed point sizes for a fixed-size export (see the header). Kept to the type
 * ladder steps so the card reads like the rest of the app.
 */
const TYPE = {
  name: 24,
  lifeline: 13,
  label: 13,
  money: 20,
  fact: 13,
  brand: 12,
  link: 11,
} as const;

const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20 } as const;
const CARD_RADIUS = 24;
const ICON_SIZE = 14;

/** Stage geometry: the plinth's top face sits ~45% down its bake and its base ends ~70% (as HomeStage). */
const AVATAR_SIZE = 96;
const PLINTH_SIZE = 136;
const PLINTH_FACE = 0.45;
const PLINTH_BASE = 0.7;
const PLINTH_TOP = AVATAR_SIZE - PLINTH_SIZE * PLINTH_FACE;
/** The scene is drawn smaller than the stage and to the right, so the figure stands in front of it. */
const SCENE_WIDTH = 296;
const SCENE_HEIGHT = 222;
/** At night the home is dimmed; only its candle is lit (the art carries the light, not an overlay). */
export const NIGHT_SCENE_OPACITY = 0.55;

const ICONS: Record<ShareFactIcon, typeof Briefcase> = {
  career: Briefcase,
  study: GraduationCap,
  family: Heart,
  children: Users,
  property: Building2,
  company: Building2,
  legacy: Crown,
  cause: Flower2,
  money: Wallet,
};

// ---------------------------------------------------------------------------
// Pure helpers (exported for tests)
// ---------------------------------------------------------------------------

function capitalize(text: string): string {
  return text.length > 0 ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/**
 * One obituary fact (`lib/legacy/obituaryGenerator`, free text) as a row. The
 * generator writes a small fixed set of shapes; anything else is the job
 * title, which it always pushes first.
 */
export function obituaryFactRow(fact: string): ShareFactRow {
  const text = fact.trim();
  let m = /^married to (.+)$/i.exec(text);
  if (m) return { icon: 'family', label: 'Married to', value: m[1] };
  m = /^(\d+) (?:child|children)$/i.exec(text);
  if (m) return { icon: 'children', label: 'Children', value: m[1] };
  m = /^(.+) graduate$/i.exec(text);
  if (m) return { icon: 'study', label: 'Studied', value: m[1] };
  m = /^owned (\d+) properties$/i.exec(text);
  if (m) return { icon: 'property', label: 'Properties', value: m[1] };
  m = /^founded (\d+) compan(?:y|ies)$/i.exec(text);
  if (m) return { icon: 'company', label: 'Companies', value: m[1] };
  m = /^(\d+)x prestige$/i.exec(text);
  if (m) return { icon: 'legacy', label: 'Prestige', value: m[1] };
  m = /^heir to a family that prestiged (.+)$/i.exec(text);
  if (m) return { icon: 'legacy', label: 'Family prestige', value: capitalize(m[1]) };
  return { icon: 'career', label: 'Career', value: capitalize(text) };
}

/** A calendar year only when the save carries a believable one. */
function birthYearOf(year: unknown, age: unknown): number | null {
  if (typeof year !== 'number' || !Number.isFinite(year) || year < 1000) return null;
  if (typeof age !== 'number' || !Number.isFinite(age) || age < 0) return null;
  return Math.round(year) - Math.floor(age);
}

/** "1998 - 2058" when the birth year can be derived, else "Died at 60". */
export function memorialLifeline(age: number, year?: unknown, stateAge?: unknown): string {
  const born = birthYearOf(year, stateAge ?? age);
  if (born !== null && typeof year === 'number') return `${born} - ${Math.round(year)}`;
  return `Died at ${age}`;
}

/** "Age 27 · born 1998" when the birth year can be derived, else "Age 27". */
export function livingLifeline(age: number, year?: unknown): string {
  const born = birthYearOf(year, age);
  return born !== null ? `Age ${age} · born ${born}` : `Age ${age}`;
}

/** The plinth figure, read from the save. */
export function shareFigureOf(state: GameState): ShareFigure {
  const profile = state?.userProfile;
  const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || profile?.name || '';
  return {
    profile,
    seed: name,
    sex: profile?.sex || profile?.gender,
    age: Math.floor(state?.date?.age ?? 18),
  };
}

/** The home scene, or null when the life has none (resolveHomeScene's street scene). */
export function shareSceneOf(state: GameState): HomeSceneId | null {
  const scene = resolveHomeScene(state);
  return scene.sceneId === 'city' ? null : scene.sceneId;
}

interface StageArt {
  base: ImageSourcePropType;
  parts: GlowMaskPart[];
  /** The memorial stone is an object, not a room: drawn smaller beside the figure. */
  object: boolean;
  dimmed: boolean;
}

/**
 * Which bake the stage draws, and which of its masks are lit.
 *   memorial: the home at night with only its candle lit; no home -> the memorial stone, candle lit.
 *   living:   the home with its window and lamp (or candle) lit; no home -> the starter room.
 */
export function shareStageArt(mode: ShareCardMode, sceneId: HomeSceneId | null): StageArt {
  const hue = accent.warning;
  if (mode === 'memorial') {
    if (!sceneId) {
      const art = studioNightArt.memorial;
      return {
        base: art.base,
        parts: [{ part: 'candle', source: art.masks.candle, active: true, hue }],
        object: true,
        dimmed: false,
      };
    }
    const masks = studioNightArt[sceneId].masks as Record<string, ImageSourcePropType>;
    const parts: GlowMaskPart[] = masks.candle
      ? [{ part: 'candle', source: masks.candle, active: true, hue }]
      : [];
    return { base: studioNightArt[sceneId].base, parts, object: false, dimmed: true };
  }
  const id: HomeSceneId = sceneId ?? 'room';
  const masks = studioNightArt[id].masks as Record<string, ImageSourcePropType>;
  const scenePart = HOME_SCENE_PARTS[id];
  const parts: GlowMaskPart[] = [];
  for (const region of ['window', 'lamp'] as const) {
    const part = scenePart[region];
    if (part && masks[part]) parts.push({ part, source: masks[part], active: true, hue });
  }
  return { base: studioNightArt[id].base, parts, object: false, dimmed: false };
}

// ---------------------------------------------------------------------------
// Optional store read (the obituary card has only its `card` prop)
// ---------------------------------------------------------------------------

const NO_STORE_SUBSCRIBE = () => () => {};

/**
 * A narrow, optional read of the save: the selected view only changes when
 * its fields do (shallow), and with no GameProvider above it returns null
 * instead of throwing, so the card still renders (stone, no figure).
 */
export function useOptionalGameView<T extends object>(select: (state: GameState) => T): T | null {
  const store = useContext(GameStoreContext);
  const cache = useRef<{ state: GameState | null; view: T | null }>({ state: null, view: null });
  const read = (): T | null => {
    if (!store) return null;
    const state = store.getSnapshot();
    if (cache.current.state === state) return cache.current.view;
    const next = select(state);
    const view = cache.current.view && shallowEqual(cache.current.view, next) ? cache.current.view : next;
    cache.current = { state, view };
    return view;
  };
  return useSyncExternalStore(store?.subscribe ?? NO_STORE_SUBSCRIBE, read, read);
}

// ---------------------------------------------------------------------------
// The frame
// ---------------------------------------------------------------------------

function ShareStage({ view }: { view: ShareCardView }) {
  const art = shareStageArt(view.mode, view.sceneId);
  const figure = view.figure;
  return (
    <View style={styles.stage} testID="share-card-stage">
      <GlowMask
        base={art.base}
        parts={art.parts}
        transition="instant"
        style={[art.object ? styles.object : styles.scene, art.dimmed ? styles.night : null]}
        testID="share-card-scene"
      />
      <View style={styles.plinth} testID="share-card-plinth">
        <Image
          source={studioNightArt.plinth.base}
          style={styles.plinthArt}
          resizeMode="contain"
          fadeDuration={0}
          accessible={false}
        />
        {figure ? (
          <View style={styles.avatar} testID="share-card-avatar">
            <CharacterAvatar
              source={figure.profile as React.ComponentProps<typeof CharacterAvatar>['source']}
              seed={figure.seed}
              sex={figure.sex}
              age={figure.age}
              size={AVATAR_SIZE}
              figure
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function FactRow({ row }: { row: ShareFactRow }) {
  const Icon = ICONS[row.icon];
  return (
    <View style={styles.factRow}>
      <Icon size={ICON_SIZE} color={accent.muted} />
      <Text style={styles.factLabel} numberOfLines={1}>{row.label}</Text>
      <Text style={styles.factValue} numberOfLines={1}>{row.value}</Text>
    </View>
  );
}

const ShareCardFrame = forwardRef<View, { view: ShareCardView; testID?: string }>(({ view, testID }, ref) => (
  <View ref={ref} collapsable={false} style={styles.card} testID={testID}>
    <ShareStage view={view} />
    <View style={styles.body}>
      <View>
        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {view.name}
        </Text>
        <Text style={styles.lifeline} numberOfLines={1}>{view.lifeline}</Text>
      </View>
      <View style={styles.worthRow}>
        <Text style={styles.worthLabel}>Net worth</Text>
        <Text style={styles.worthValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {view.netWorth}
        </Text>
      </View>
      <View style={styles.facts}>
        {view.facts.slice(0, 3).map((row) => (
          <FactRow key={`${row.label}-${row.value}`} row={row} />
        ))}
      </View>
      <View style={styles.footer}>
        <Text style={styles.brand}>DeepLife Simulator</Text>
        <Text style={styles.link} numberOfLines={1}>{LINK_LABEL}</Text>
      </View>
    </View>
  </View>
));

ShareCardFrame.displayName = 'ShareCardFrame';

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    backgroundColor: colors.dark.background,
    borderRadius: CARD_RADIUS,
    overflow: 'hidden',
  },
  stage: { width: CARD_WIDTH, height: STAGE_HEIGHT },
  scene: {
    position: 'absolute',
    right: 0,
    top: SPACE.sm,
    width: SCENE_WIDTH,
    height: SCENE_HEIGHT,
  },
  object: {
    position: 'absolute',
    right: SPACE.xl,
    top: SPACE.xl,
    width: SCENE_HEIGHT - SPACE.xl,
    height: SCENE_HEIGHT - SPACE.xl,
  },
  night: { opacity: NIGHT_SCENE_OPACITY },
  plinth: {
    position: 'absolute',
    left: SPACE.md,
    bottom: 0,
    width: PLINTH_SIZE,
    height: PLINTH_TOP + PLINTH_SIZE * PLINTH_BASE,
    alignItems: 'center',
  },
  plinthArt: { position: 'absolute', left: 0, top: PLINTH_TOP, width: PLINTH_SIZE, height: PLINTH_SIZE },
  avatar: { position: 'absolute', top: 0 },
  body: {
    flex: 1,
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.lg,
    justifyContent: 'space-between',
  },
  name: { color: colors.dark.text, fontSize: TYPE.name, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3 },
  lifeline: { color: colors.dark.textMuted, fontSize: TYPE.lifeline, lineHeight: 17 },
  worthRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACE.md },
  worthLabel: { color: colors.dark.textSecondary, fontSize: TYPE.label },
  worthValue: {
    flexShrink: 1,
    color: colors.dark.text,
    fontSize: TYPE.money,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  facts: { gap: SPACE.xs },
  factRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  factLabel: { color: colors.dark.textSecondary, fontSize: TYPE.fact },
  factValue: { flex: 1, color: colors.dark.text, fontSize: TYPE.fact, textAlign: 'right' },
  footer: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACE.sm },
  brand: { color: colors.dark.text, fontSize: TYPE.brand, fontWeight: '600' },
  link: { flexShrink: 1, color: colors.dark.textMuted, fontSize: TYPE.link },
});

export default ShareCardFrame;
