/**
 * PetPager - with two or more companions, a horizontal pager of stages, one
 * stage visible, with dots (audit/S3.md §A9).
 *
 * Paging ScrollView; the page that settles becomes the selected pet, and the
 * dots are labelled tabs ("Rex, 1 of 3") so a screen reader can move between
 * companions without a swipe. Only the visible page's plinth drifts: the
 * others pass `idle="none"`, so the pager still costs ONE ambient loop
 * (S3 §1.6, SYSTEM §5.1 rule 6).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { responsiveSpacing as sp, scale } from '@/utils/scaling';
import MotionPressable from '@/components/ui/MotionPressable';
import type { Pet } from '@/contexts/game/types';
import PetStage, { type PetMood, type PetReaction } from './PetStage';

export interface PetPagerProps {
  pets: readonly Pet[];
  selectedId: string;
  onSelect: (petId: string) => void;
  hue: string;
  /** The caption above each stage's art. */
  renderCaption: (pet: Pet) => React.ReactNode;
  /** IM2 W7: which pets are in trouble (dimmed on their stage). */
  moodOf?: (pet: Pet) => PetMood;
  /** IM1-10: a care reaction for one pet; only that pet's stage plays it. */
  reaction?: (PetReaction & { petId: string }) | null;
  onReactionPlayed?: (nonce: number) => void;
}

const DOT = scale(7);

export default function PetPager({ pets, selectedId, onSelect, hue, renderCaption, moodOf, reaction, onReactionPlayed }: PetPagerProps) {
  const { theme } = useTheme();
  const screen = useWindowDimensions();
  const [width, setWidth] = useState(screen.width - sp.md * 2);
  const ref = useRef<ScrollView>(null);
  const index = Math.max(0, pets.findIndex((p) => p.id === selectedId));

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== width) setWidth(w);
  };

  // A dot tap (or a selection made elsewhere) scrolls the pager to the pet.
  useEffect(() => {
    ref.current?.scrollTo?.({ x: index * width, animated: true });
  }, [index, width]);

  const onSettle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const i = Math.max(0, Math.min(pets.length - 1, Math.round(x / Math.max(1, width))));
    if (pets[i] && pets[i].id !== selectedId) onSelect(pets[i].id);
  };

  return (
    <View testID="pet-pager" onLayout={onLayout}>
      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: index * width, y: 0 }}
        onMomentumScrollEnd={onSettle}
        testID="pet-pager-scroll"
      >
        {pets.map((p, i) => (
          <View key={p.id} style={{ width }} testID={`pet-pager-page-${i}`}>
            <PetStage
              breedId={p.type}
              size="hero"
              hue={hue}
              idle={i === index ? 'drift' : 'none'}
              header={renderCaption(p)}
              accessibilityLabel={`${p.name} on the stage`}
              testID="pet-stage"
              interactive
              mood={moodOf?.(p) ?? 'ok'}
              reaction={reaction && reaction.petId === p.id ? reaction : null}
              onReactionPlayed={onReactionPlayed}
            />
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityRole="tablist">
        {pets.map((p, i) => {
          const on = i === index;
          return (
            <MotionPressable
              key={p.id}
              onPress={() => onSelect(p.id)}
              accessibilityRole="tab"
              accessibilityLabel={`${p.name}, ${i + 1} of ${pets.length}`}
              accessibilityState={{ selected: on }}
              style={styles.dotHit}
              testID={`pet-pager-dot-${i}`}
            >
              <View
                style={[
                  styles.dot,
                  { backgroundColor: on ? theme.text : theme.textMuted, opacity: on ? 1 : 0.5 },
                ]}
              />
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  // 44 pt tap area around a 7 pt dot.
  dotHit: { width: scale(28), minHeight: scale(44), alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
});
