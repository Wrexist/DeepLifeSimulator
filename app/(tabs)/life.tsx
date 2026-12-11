import { responsiveSpacing as layoutSpace, responsivePadding, scale } from '@/utils/scaling';
import { uiPalette, accent } from '@/lib/config/theme';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Activity, Heart, ShoppingCart, Users } from 'lucide-react-native';
import ErrorBoundary from '@/components/ErrorBoundary';
import SegmentedControl from '@/components/ui/SegmentedControl';
import Freeze from '@/components/ui/Freeze';
import ScreenHeader from '@/components/ui/ScreenHeader';

import { HealthScreenContent } from './health';
import { MarketScreenContent } from './market';
import FamilyTab from '@/components/FamilyTab';

/**
 * Life - the merged personal tab: Health · Market · Family, three peers.
 *
 * Health and Market were folded into one tab behind a segmented sub-menu;
 * Health is the default, so a player's vitals stay a single tap away.
 *
 * Family is the third segment (immersive Stage 6, S2 L0: "Family becomes a
 * real place"). History, because it explains the shape: Family once sat in
 * this control as a pill that OPENED A MODAL and left the selection unchanged
 * - an affordance lie the UI overhaul audit called out (navigation problem
 * #3: "a fake segment"). It moved to a header chip that opened a full-screen
 * modal. The lie was the modal, not the segment: this segment renders
 * `FamilyTab embedded` INLINE, becomes selected, keeps its scroll, and is
 * mounted, hidden and frozen exactly like its two peers. So a tap on it does
 * what every segment does, and there is no launcher pretending to be a tab.
 * FamilyTab is still the only surface that manages children and the heir
 * (`haveChild` has no other reachable caller), and it is now one tap away
 * instead of behind a chip. Inline, the root AlertHost presents its dialogs,
 * so the nested host the modal needed is gone with it.
 *
 * A segment mounts on its first visit and then stays mounted but hidden and
 * FROZEN (matching the layout's freezeOnBlur philosophy): it keeps its scroll
 * and sub-tab, and only the visible segment re-renders with game state.
 *
 * There is no Stats segment any more (TAB-3, owner decision 2026-10-22).
 * Achievements, prestige and legacy live on the Profile tab, the one door and
 * the one name for that screen; a gated copy here, beside an ungated tab-bar
 * button, read as a broken lock. No segment here is gated: health decays from
 * week 1, food lives in Market, and the family is a life's core.
 */
type LifeSegment = 'health' | 'shop' | 'family';

const SEGMENT_KEYS: readonly LifeSegment[] = ['health', 'shop', 'family'];

function isLifeSegment(key: string): key is LifeSegment {
  return (SEGMENT_KEYS as readonly string[]).includes(key);
}


function LifeScreen() {
  const [segment, setSegment] = useState<LifeSegment>('health');
  // Mount-on-first-visit: an unopened segment costs nothing.
  const [visitedSegments, setVisitedSegments] = useState<Set<LifeSegment>>(
    () => new Set<LifeSegment>(['health'])
  );
  const router = useRouter();

  // Deep-link support: `/(tabs)/life?segment=shop` lands on a specific segment,
  // so CTAs elsewhere ("buy a computer in the Market") can point straight at
  // the Market instead of dead-ending on this shell's default segment.
  //
  // Consume-once: the params stick to the route entry for its whole life, so
  // without the ref this effect would re-fire on unrelated re-runs and yank a player who had manually switched
  // segments back to the deep-linked one. Senders include a `ts` nonce so a
  // REPEATED tap of the same CTA still lands.
  const params = useLocalSearchParams<{ segment?: string; ts?: string }>();
  const consumedDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    const target = params.segment;
    if (!target) return;
    const key = `${target}|${params.ts ?? ''}`;
    if (consumedDeepLinkRef.current === key) return;
    consumedDeepLinkRef.current = key;
    if (isLifeSegment(target)) {
      setSegment(target);
      setVisitedSegments((prev) => (prev.has(target) ? prev : new Set(prev).add(target)));
    } else if (target === 'stats') {
      // TAB-3: the Stats segment moved to the Profile tab. A link written
      // before that (an old goal row, a notification) still lands there.
      router.navigate('/(tabs)/progression');
    }
  }, [params.segment, params.ts, router]);

  return (
    <ErrorBoundary>
      <View style={styles.container}>
        {/* This shell owns the title: its children suppress their own
            headers when embedded, which used to leave the tab with a bare
            segmented control floating over unlabelled content. */}
        <ScreenHeader
          style={styles.header}
          title="Your Life"
          // VIS-8: muted, not pink. The pink satellite accent is retired
          // (blueprint §13); the header icon is decoration, not a signal.
          icon={<Activity size={scale(18)} color={accent.muted} />}
        />
        <View style={styles.controlWrap}>
          <SegmentedControl<LifeSegment>
            value={segment}
            onChange={(next) => {
              setSegment(next);
              setVisitedSegments((prev) =>
                prev.has(next) ? prev : new Set(prev).add(next)
              );
            }}
            segments={[
              { key: 'health', label: 'Health', icon: Heart },
              { key: 'shop', label: 'Market', icon: ShoppingCart },
              { key: 'family', label: 'Family', icon: Users },
            ]}
          />
        </View>
        {/* Each segment is mounted ONCE, on first visit, then kept alive but
            hidden. Switching used to unmount the outgoing screen, so Market
            lost its sub-tab and filters every time the player looked at
            Health. `display: none` keeps the tree
            alive without painting or laying it out, and a segment the player
            has never opened is never mounted at all.
            PERF-3: a hidden segment is also FROZEN. Each one subscribes to the
            whole game state, so `display: none` alone still re-rendered the
            invisible ones on every tap. Freeze keeps their
            state and skips their renders until they are shown again. */}
        <View style={styles.body}>
          {SEGMENT_KEYS
            .filter((key) => visitedSegments.has(key))
            .map((key) => (
              <View
                key={key}
                style={segment === key ? styles.segmentActive : styles.segmentHidden}
                // Hidden segments must be invisible to screen readers too,
                // otherwise VoiceOver walks every screen's content.
                accessibilityElementsHidden={segment !== key}
                importantForAccessibility={segment === key ? 'auto' : 'no-hide-descendants'}
                pointerEvents={segment === key ? 'auto' : 'none'}
              >
                <Freeze freeze={segment !== key}>
                  {key === 'health' ? (
                    <HealthScreenContent embedded />
                  ) : key === 'shop' ? (
                    <MarketScreenContent embedded />
                  ) : (
                    <FamilyTab embedded />
                  )}
                </Freeze>
              </View>
            ))}
        </View>
      </View>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: layoutSpace.sm,
  },
  container: {
    flex: 1,
    backgroundColor: uiPalette.navy,
  },
  controlWrap: {
    paddingHorizontal: responsivePadding.horizontal,
    paddingTop: layoutSpace.xs,
    paddingBottom: layoutSpace.xs,
  },
  body: {
    flex: 1,
  },
  segmentActive: {
    flex: 1,
  },
  segmentHidden: {
    display: 'none',
  },
});

export default React.memo(LifeScreen);
