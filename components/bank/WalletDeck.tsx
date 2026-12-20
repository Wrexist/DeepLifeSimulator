/**
 * WalletDeck - the player's accounts as a stack of physical cards (audit S3
 * §A6 "Bank (Apple Wallet)", §B1 Bank Pro: one primitive, two hosts).
 *
 * Layout. The front card is drawn in full at the bottom of the deck; every
 * other card peeks above it as a `PEEK_HEIGHT` strip (name and amount), the
 * way Wallet stacks passes. The deck's height is `(n - 1) * PEEK + card`.
 * Cards are absolutely positioned and the front card renders last, so it is on
 * top and a peeking card only receives touches on its visible strip.
 *
 * Card face, bottom to top:
 *   1. the blank slab (`studioNightArt.card`, a generated style-R render
 *      since the art reset),
 *      drawn through `GlowMask` with its `edge` part lit in white light: the
 *      bevel and the rim highlight. The slab is opaque, so it sits UNDER the
 *      colour rather than over it;
 *   2. a flat muted per-type tint over the slab (no gradient), partly transparent so
 *      the slab's shading reads through it (checking navy-blue, savings teal,
 *      credit graphite, loan slate);
 *   3. the chip, cropped out of the same slab image and drawn on top at full
 *      strength, so the one metal part keeps its own colour instead of being
 *      washed by the tint;
 *   4. text, only on the tinted area: name and role along the top edge (the
 *      part a peeking card shows), the balance as `NumberHero size="large"`
 *      along the bottom. Nothing is drawn over the chip.
 * There is no last-four: no account in the save carries a number, and a made
 * up one would be a fact the game does not hold.
 *
 * Motion. Tapping a peeking card makes it the front card: every card eases to
 * its new slot (translateY) and scale (peeks sit at `PEEK_SCALE`), over
 * `duration.base` on `easing.standard`, native driver. Reduce Motion: the
 * cards jump. The front card's balance counts (`NumberHero countUp`) when it
 * changes, which is the deposit / withdraw feedback.
 *
 * Accessibility. Each card is one button whose label names the account, its
 * role and its amount. The front card is also marked in TEXT (its role word on
 * the face, "Primary" for the cash account) and with `selected`, so position
 * is never the only signal (REFERENCES §2 Wallet).
 *
 * Presentation only: the deck reads accounts, cards and loans and calls the
 * host's `onSelect` / `onOpen`; it moves no money.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { accent, colors, radius, uiPalette, withAlpha } from '@/lib/config/theme';
import { duration, easing, PRESS_SCALE } from '@/lib/config/motion';
import { kicker, textCaps, tier3 } from '@/lib/config/hierarchy';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import NumberHero from '@/components/ui/NumberHero';
// The SVG gradient, never `expo-linear-gradient` (banned: iOS 26 TurboModule abort).
import GlowMask from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { LEGACY_CHECKING_ACCOUNT_ID } from '@/lib/banking/operations';
import { accountTypeLabel } from '@/components/banking/AccountRow';
import type { BankAccount, CreditCard, Loan } from '@/contexts/game/types';

// ---------------------------------------------------------------------------
// The model
// ---------------------------------------------------------------------------

export type WalletCardKind = 'checking' | 'savings' | 'credit' | 'loan';
export type WalletCardSource = 'account' | 'card' | 'loan';

export interface WalletCardModel {
  /** Unique across sources: `<source>:<id>`. */
  key: string;
  source: WalletCardSource;
  /** The domain id (account / credit card / loan id). */
  id: string;
  kind: WalletCardKind;
  name: string;
  /** The role word on the face: "Primary", "Savings", "Credit card", "Auto loan". */
  role: string;
  /** Balance for an account, debt for a card or loan. */
  amount: number;
  /** The kicker over the amount. */
  amountLabel: 'Balance' | 'Owed' | 'Remaining';
}

function loanRole(type: Loan['type']): string {
  switch (type) {
    case 'auto':
      return 'Auto loan';
    case 'mortgage':
      return 'Mortgage';
    case 'business':
      return 'Business loan';
    default:
      return 'Personal loan';
  }
}

/**
 * The deck's cards, derived from what the save already holds: every bank
 * account, every credit card, every loan still owing. Nothing is invented.
 */
export function walletCardsFor(
  accounts: readonly BankAccount[],
  creditCards: readonly CreditCard[] = [],
  loans: readonly Loan[] = [],
): WalletCardModel[] {
  const out: WalletCardModel[] = [];
  for (const a of accounts) {
    out.push({
      key: `account:${a.id}`,
      source: 'account',
      id: a.id,
      kind: a.type === 'checking' ? 'checking' : 'savings',
      name: a.name,
      role: a.id === LEGACY_CHECKING_ACCOUNT_ID ? 'Primary' : accountTypeLabel(a.type),
      amount: a.balance,
      amountLabel: 'Balance',
    });
  }
  for (const c of creditCards) {
    out.push({
      key: `card:${c.id}`,
      source: 'card',
      id: c.id,
      kind: 'credit',
      name: c.name,
      role: 'Credit card',
      amount: c.balance,
      amountLabel: 'Owed',
    });
  }
  for (const l of loans) {
    if (!(l.remaining > 0)) continue;
    const role = loanRole(l.type);
    out.push({
      key: `loan:${l.id}`,
      source: 'loan',
      id: l.id,
      kind: 'loan',
      name: l.name || role,
      role,
      amount: l.remaining,
      amountLabel: 'Remaining',
    });
  }
  return out;
}

/** The card in front: the requested key if it still exists, else the Primary account, else the first. */
export function resolveFrontKey(cards: readonly WalletCardModel[], requested: string | null | undefined): string | null {
  if (requested && cards.some((c) => c.key === requested)) return requested;
  return (cards.find((c) => c.role === 'Primary') ?? cards[0])?.key ?? null;
}

/** Screen-reader label for one card. */
export function walletCardLabel(card: WalletCardModel, front: boolean): string {
  return `${card.name}, ${card.role}, ${card.amountLabel.toLowerCase()} ${formatMoney(card.amount)}${front ? ', in front' : ''}`;
}

// ---------------------------------------------------------------------------
// Geometry and faces
// ---------------------------------------------------------------------------

/** The visible strip of a peeking card. */
export const PEEK_HEIGHT = scale(44);
/** Scale of a card that is not in front: the stack reads as depth. */
export const PEEK_SCALE = 0.96;

/**
 * Where the card sits on the 512 x 512 slab canvas, and where its chip is.
 * Measured on the art reset's straight-on render (2026-12-20): the card is
 * the alpha >= 128 box, the chip the gold contacts' box plus one pixel of its
 * dark rim (the bake was 51/125/410x260, chip 98/216/57x45). The face is
 * cropped to the card rectangle, so the slab's rounded box fills the view
 * edge to edge.
 */
const SLAB = { canvas: 512, left: 57, top: 138, width: 399, height: 236 } as const;
const CHIP = { left: 97, top: 211, width: 58, height: 50 } as const;
export const CARD_ASPECT = SLAB.height / SLAB.width;

/** Art-palette teal (ASSETS §3, the studio-night set), muted for a card face. */
const ART_TEAL = '#346862';

/**
 * Per-type face colours, all muted (saturation well under the art bible's
 * 0.55), drawn over the slab at partial alpha. None is a semantic colour:
 * savings is teal, not success green.
 */
const FACE: Record<WalletCardKind, readonly [string, string]> = {
  checking: [withAlpha(accent.fill, 0.6), withAlpha(colors.dark.background, 0.82)],
  savings: [withAlpha(ART_TEAL, 0.86), withAlpha(colors.dark.background, 0.82)],
  credit: [withAlpha(colors.palette.dark500, 0.82), withAlpha(uiPalette.ink, 0.9)],
  loan: [withAlpha(colors.palette.dark700, 0.9), withAlpha(colors.dark.background, 0.86)],
};

/** Ink on the face: the number and name white, the kicker a quieter white. */
const INK = colors.dark.text;
const INK_MUTED = withAlpha(colors.dark.text, 0.72);

interface CardFaceProps {
  card: WalletCardModel;
  width: number;
  height: number;
  front: boolean;
  testID?: string;
}

function CardFace({ card, width, height, front, testID }: CardFaceProps) {
  const unit = width / SLAB.width;
  const frame = SLAB.canvas * unit;
  const slabStyle = { position: 'absolute' as const, width: frame, height: frame, left: -SLAB.left * unit, top: -SLAB.top * unit };
  const [tint] = FACE[card.kind];
  return (
    <View testID={testID} style={[styles.face, { width, height }]}>
      <GlowMask
        base={studioNightArt.card.base}
        parts={[{ part: 'edge', source: studioNightArt.card.masks.edge, active: true, hue: INK, intensity: 0.35 }]}
        transition="instant"
        style={slabStyle}
        testID={testID ? `${testID}-slab` : undefined}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} pointerEvents="none" />
      {/* The chip, cropped from the slab and drawn above the colour. */}
      <View
        pointerEvents="none"
        style={[
          styles.chipCrop,
          {
            left: (CHIP.left - SLAB.left) * unit,
            top: (CHIP.top - SLAB.top) * unit,
            width: CHIP.width * unit,
            height: CHIP.height * unit,
          },
        ]}
      >
        <Image
          source={studioNightArt.card.base}
          resizeMode="contain"
          fadeDuration={0}
          style={{ position: 'absolute', width: frame, height: frame, left: -CHIP.left * unit, top: -CHIP.top * unit }}
        />
      </View>

      {/* Top strip: what a peeking card shows. */}
      <View style={[styles.strip, { height: PEEK_HEIGHT }]}>
        <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={textCaps.chrome}>
          {card.name}
        </Text>
        {front ? (
          <Text style={styles.role} numberOfLines={1} maxFontSizeMultiplier={textCaps.kicker} testID={testID ? `${testID}-role` : undefined}>
            {card.role}
          </Text>
        ) : (
          <Text style={styles.peekAmount} numberOfLines={1} maxFontSizeMultiplier={textCaps.chrome}>
            {card.amountLabel === 'Balance' ? formatMoney(card.amount) : `${formatMoney(card.amount)} ${card.amountLabel.toLowerCase()}`}
          </Text>
        )}
      </View>

      {/* Bottom: the balance, clear of the chip. */}
      {front ? (
        <View style={styles.bottom} pointerEvents="none">
          <NumberHero
            value={card.amount}
            size="large"
            label={card.amountLabel}
            countUp
            tint={INK}
            accessibilityLabel={`${card.amountLabel} ${formatMoney(card.amount)}`}
            testID={testID ? `${testID}-amount` : undefined}
          />
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// The deck
// ---------------------------------------------------------------------------

export interface WalletDeckProps {
  cards: readonly WalletCardModel[];
  /** The front card's key (controlled). Unknown or null = the Primary account. */
  frontKey: string | null;
  /** A peeking card was tapped: make it the front card. */
  onSelect: (key: string) => void;
  /** The front card was tapped (open its detail). Optional. */
  onOpen?: (card: WalletCardModel) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface Motion {
  y: Animated.Value;
  s: Animated.Value;
}

export default function WalletDeck({ cards, frontKey, onSelect, onOpen, style, testID = 'wallet-deck' }: WalletDeckProps) {
  const reduced = useReducedMotion();
  const screen = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== measured) setMeasured(w);
  };
  const width = measured ?? Math.max(0, screen.width - responsiveSpacing.md * 2);
  const height = width * CARD_ASPECT;

  const front = resolveFrontKey(cards, frontKey);
  /** Draw order: every other card in list order, then the front card. Slot = index. */
  const order = useMemo(() => {
    const rest = cards.filter((c) => c.key !== front);
    const f = cards.find((c) => c.key === front);
    return f ? [...rest, f] : rest;
  }, [cards, front]);

  const motion = useRef(new Map<string, Motion>()).current;
  const motionFor = (key: string, slot: number, isFront: boolean): Motion => {
    let m = motion.get(key);
    if (!m) {
      m = { y: new Animated.Value(slot * PEEK_HEIGHT), s: new Animated.Value(isFront ? 1 : PEEK_SCALE) };
      motion.set(key, m);
    }
    return m;
  };

  useEffect(() => {
    const anims: Animated.CompositeAnimation[] = [];
    order.forEach((card, slot) => {
      const m = motion.get(card.key);
      if (!m) return;
      const y = slot * PEEK_HEIGHT;
      const s = card.key === front ? 1 : PEEK_SCALE;
      if (reduced) {
        m.y.setValue(y);
        m.s.setValue(s);
        return;
      }
      const config = { duration: duration.base, easing: easing.standard, useNativeDriver: true };
      anims.push(Animated.timing(m.y, { toValue: y, ...config }), Animated.timing(m.s, { toValue: s, ...config }));
    });
    if (anims.length === 0) return undefined;
    const all = Animated.parallel(anims);
    all.start();
    return () => all.stop();
    // `motion` is a stable ref; `order` already folds in `front`.
  }, [order, front, reduced, motion]);

  if (cards.length === 0) return null;
  const deckHeight = (cards.length - 1) * PEEK_HEIGHT + height;

  return (
    <View testID={testID} style={[{ height: deckHeight }, style]} onLayout={onLayout}>
      {order.map((card, slot) => {
        const isFront = card.key === front;
        const m = motionFor(card.key, slot, isFront);
        const cardID = `${testID}-card-${card.key}`;
        const press = isFront ? (onOpen ? () => onOpen(card) : undefined) : () => onSelect(card.key);
        return (
          <Animated.View
            key={card.key}
            style={[styles.slot, { width, height, transform: [{ translateY: m.y }, { scale: m.s }] }]}
          >
            <Pressable
              testID={cardID}
              onPress={press}
              disabled={!press}
              accessibilityRole="button"
              accessibilityLabel={walletCardLabel(card, isFront)}
              accessibilityHint={isFront ? (onOpen ? 'Opens the account details' : undefined) : 'Brings this card to the front'}
              accessibilityState={{ selected: isFront }}
              // A lit card in the hand: it gives slightly under the thumb
              // rather than dimming, which would show the cards behind it.
              style={({ pressed }) => [pressed && { transform: [{ scale: PRESS_SCALE }] }]}
            >
              <CardFace card={card} width={width} height={height} front={isFront} testID={`${cardID}-face`} />
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', top: 0, left: 0 },
  face: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.dark.surface },
  chipCrop: { position: 'absolute', overflow: 'hidden' },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
  },
  name: { ...tier3, fontWeight: '600', color: INK, flex: 1 },
  role: { ...kicker, color: INK_MUTED },
  peekAmount: { ...tier3, fontWeight: '600', color: INK, fontVariant: ['tabular-nums'] },
  bottom: {
    position: 'absolute',
    left: responsiveSpacing.md,
    right: responsiveSpacing.md,
    bottom: responsiveSpacing.md,
  },
});
