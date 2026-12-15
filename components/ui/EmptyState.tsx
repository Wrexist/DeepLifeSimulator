/**
 * EmptyState - the app-wide empty-state primitive.
 *
 * One shared shape for "there is nothing here": an unlit stage, a one-line
 * observation, an optional nudge explaining what the player can do about it,
 * and an optional action. The API mirrors the per-brand EmptyState components
 * in the Pulse/Spark/Hustle mini-apps (observation + nudge + children), which
 * keep their own illustrated identities; this version is for every general
 * surface - tab screens, lists, sections.
 *
 * Immersive 2 IM4-15: the empty state is a STAGE, not an icon in a disc. It
 * shows the screen's own studio-night object, unlit (dim, no glow, no
 * motion): light means state, and here the thing does not exist yet. The
 * object is picked from the copy the caller already passes (a trip shows the
 * suitcase, a channel the ring light, a favour the photo frame), so every
 * caller gets its stage without an edit; `stage` overrides the pick, and an
 * unmatched line stands on the empty plinth. The old `icon` prop is accepted
 * and ignored.
 *
 * Copy guidance: observation states the fact in the player's terms
 * ("You don't have a job yet"), nudge points forward ("Apply to a career
 * below to start earning"). Avoid database-speak ("No items").
 */
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { fontScale, responsiveSpacing, responsiveBorderRadius, scale } from '@/utils/scaling';
import { useTheme } from '@/hooks/useTheme';
import { getGlassCard } from '@/utils/glassmorphismStyles';
import Button from '@/components/ui/Button';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { StudioNightObjectKey } from '@/components/stage/objectCrests';

/** How strong an unlit object reads: present, waiting, clearly not lit. */
export const EMPTY_STAGE_OPACITY = 0.4;

/**
 * Copy word -> object, first match wins. Ordered so the specific beats the
 * general ("underground jobs" before "jobs"). Matched as whole words against
 * the lower-cased observation, then the nudge.
 */
const EMPTY_STAGE_RULES: readonly { art: StudioNightObjectKey; words: readonly string[] }[] = [
  { art: 'duffel', words: ['underground', 'heist', 'crime'] },
  { art: 'workPetCare', words: ['toy', 'toys', 'patient', 'competitor', 'pet', 'pets', 'companion'] },
  { art: 'ringLight', words: ['video', 'videos', 'channel', 'catalog', 'upload', 'creator'] },
  { art: 'headphones', words: ['broadcast', 'broadcasts', 'stream', 'streams', 'music', 'song', 'songs'] },
  { art: 'suitcase', words: ['trip', 'trips', 'passport', 'stamps', 'abroad', 'travel', 'destination'] },
  { art: 'frame', words: ['favor', 'favors', 'favour', 'favours', 'family', 'memories'] },
  { art: 'phone', words: ['contact', 'contacts', 'network', 'mail', 'inbox', 'messages', 'notifications'] },
  { art: 'bookStack', words: ['enrolled', 'course', 'courses', 'class', 'classes', 'lesson'] },
  { art: 'diploma', words: ['degree', 'degrees', 'diploma', 'certificate'] },
  { art: 'crown', words: ['policy', 'policies', 'office', 'campaign', 'milestones', 'records', 'trophies'] },
  { art: 'rentSign', words: ['listing', 'listings', 'tenant', 'tenants', 'rent'] },
  { art: 'keys', words: ['property', 'properties', 'home', 'house', 'houses'] },
  { art: 'carSedan', words: ['vehicle', 'vehicles', 'car', 'cars', 'garage'] },
  { art: 'serverRack', words: ['rig', 'rigs', 'mining', 'miner', 'miners'] },
  { art: 'coinStack', words: ['stock', 'stocks', 'portfolio', 'holdings', 'shares', 'dividends'] },
  { art: 'wallet', words: ['loan', 'loans', 'debt', 'account', 'accounts', 'transactions', 'bills', 'deals', 'offers'] },
  { art: 'idBadge', words: ['shortlist', 'candidate', 'candidates', 'hire', 'roles'] },
  { art: 'deliveryBag', words: ['gig', 'gigs'] },
  { art: 'briefcase', words: ['job', 'jobs', 'position', 'positions', 'career', 'business', 'businesses', 'company', 'sale'] },
  { art: 'laptop', words: ['system', 'data', 'metrics'] },
];

/** The object for an empty stage nobody named: the plinth, waiting for it. */
export const DEFAULT_EMPTY_STAGE: StudioNightObjectKey = 'plinth';

/** The unlit object an empty state stands on, read from its copy. */
export function emptyStageArt(observation: string, nudge?: string): StudioNightObjectKey {
  for (const text of [observation, nudge ?? '']) {
    const words = new Set(text.toLowerCase().split(/[^a-z]+/).filter(Boolean));
    for (const rule of EMPTY_STAGE_RULES) {
      if (rule.words.some((w) => words.has(w))) return rule.art;
    }
  }
  return DEFAULT_EMPTY_STAGE;
}

interface EmptyStateProps {
  /** @deprecated Ignored: the empty state shows its unlit stage instead. */
  icon?: React.ReactNode;
  /** One line stating what's (not) here, in the player's terms. */
  observation: string;
  /** One line pointing forward: why it matters / what to do. */
  nudge?: string;
  /** Built-in CTA button. Rendered only when both label and handler are set. */
  ctaLabel?: string;
  onCtaPress?: () => void;
  /** Or bring your own CTA element instead. */
  children?: React.ReactNode;
  /** Compact variant for inside cards/sections (tighter padding, smaller stage). */
  compact?: boolean;
  /** The object on the stage; default read from the copy. `'none'` draws no stage. */
  stage?: StudioNightObjectKey | 'none';
  testID?: string;
}

export default function EmptyState({
  observation,
  nudge,
  ctaLabel,
  onCtaPress,
  children,
  compact = false,
  stage,
  testID,
}: EmptyStateProps) {
  const { theme } = useTheme();
  const art = stage ?? emptyStageArt(observation, nudge);
  const side = scale(compact ? 56 : 96);

  return (
    <View style={[styles.container, compact && styles.containerCompact]} testID={testID}>
      {art !== 'none' ? (
        <View style={styles.stage} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Image
            source={studioNightArt[art].base}
            style={{ width: side, height: side, opacity: EMPTY_STAGE_OPACITY }}
            resizeMode="contain"
            resizeMethod="resize"
            fadeDuration={0}
            accessible={false}
            testID={testID ? `${testID}-stage` : 'empty-state-stage'}
          />
        </View>
      ) : null}
      <Text style={[styles.observation, { color: theme.text }]}>{observation}</Text>
      {nudge ? <Text style={[styles.nudge, { color: theme.textSecondary }]}>{nudge}</Text> : null}
      {ctaLabel && onCtaPress ? (
        <Button
          label={ctaLabel}
          onPress={onCtaPress}
          emphasis="secondary"
          style={styles.cta}
          testID={testID ? `${testID}-action` : undefined}
        />
      ) : null}
      {children ? <View style={styles.ctaWrap}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.lg,
    paddingVertical: responsiveSpacing.xl,
  },
  containerCompact: {
    paddingVertical: responsiveSpacing.md,
  },
  // The object keeps its place in the middle of the band; the text does not.
  stage: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: responsiveSpacing.sm,
  },
  observation: {
    fontSize: fontScale(16),
    fontWeight: '400',
    textAlign: 'left',
  },
  nudge: {
    fontSize: fontScale(14),
    textAlign: 'left',
    marginTop: responsiveSpacing.xs,
    lineHeight: fontScale(20),
  },
  cta: {
    marginTop: responsiveSpacing.md,
  },
  ctaWrap: {
    marginTop: responsiveSpacing.md,
  },
});

/**
 * EmptyCard - the compact "nothing here yet" card used inside the phone and
 * desktop mini-apps.
 *
 * Seven byte-identical copies of this ten-line component were defined locally
 * in PoliticalApp, RealEstateApp, VehicleApp, BitcoinMiningApp, StocksApp,
 * EducationApp and BankApp. Same glass card, same muted text, same reasoning
 * (an empty section keeps the rhythm of a populated one instead of floating as
 * bare text between elevated rows) - so it lives here once.
 *
 * The prop shape is unchanged from those copies, deliberately: every call site
 * already passes `theme` and `darkMode`, so adopting this is an import swap
 * with no call-site edits and nothing to get wrong.
 */
export function EmptyCard({
  theme,
  darkMode,
  children,
}: {
  theme: { surface: string; border: string; textMuted: string };
  darkMode: boolean;
  children: React.ReactNode;
}) {
  return (
    <View
      style={[
        getGlassCard(darkMode, 6),
        emptyCardStyles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <Text style={[emptyCardStyles.text, { color: theme.textMuted }]}>{children}</Text>
    </View>
  );
}

const emptyCardStyles = StyleSheet.create({
  card: {
    padding: responsiveSpacing.lg,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  text: {
    fontSize: fontScale(14),
    textAlign: 'left',
    lineHeight: fontScale(20),
  },
});
