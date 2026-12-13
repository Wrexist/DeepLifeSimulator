/**
 * OfferCenterModal - the weekly rotating offer, shown somewhere the player
 * chose to go.
 *
 * WHY A CENTER AND NOT A POPUP. The design constraint from the brief, and the
 * one that keeps this out of dark-pattern territory, is that the player comes
 * to the offer rather than the offer interrupting the player. Nothing in this
 * feature pops up, nothing badges the home screen, and dismissing it does
 * nothing except close it. Showing LAST / THIS / NEXT is the other half: a
 * rotation you can see ahead of is a schedule, not a scarcity tactic.
 *
 * PRICING - READ `lib/offers/pricing.ts` BEFORE CHANGING ANYTHING HERE.
 * Every price on this screen comes from the store SDK. This component never
 * computes a discounted price and never renders `regularPriceUSD` on its own.
 * A discount badge appears only when `resolveOfferPrice` proved one against the
 * live price. When the owner has not scheduled a temporary price change in App
 * Store Connect, the correct and expected rendering is a featured offer at its
 * ordinary price with no badge at all.
 *
 * LOOK (immersive Stage 9, S2 G4): the offer's studio-night object on a still
 * stage inside the one lifted card (DepthCard e2), the price in number type,
 * one primary button; the rotation as rows with "This week" as the selected
 * row. No amber kicker, border or fill. It stays a sheet nested in the store
 * sheet: pushing it as a page inside the store would need navigation the
 * store does not have.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Check, Clock, Gift, X } from 'lucide-react-native';
import { iapService } from '@/services/IAPService';
import { track } from '@/lib/analytics';
import { hitSlopToMinTarget } from '@/utils/touchTargets';
import {
  formatRotationCountdown,
  msUntilRotation,
  offerWindow,
  resolveOfferPrice,
} from '@/lib/offers';
import type { OfferDefinition, ResolvedOfferPrice } from '@/lib/offers';
import { offerBenefits } from '@/lib/offers/benefits';
import { isNonConsumableOwned } from '@/lib/offers/ownership';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { storeArtFor } from '@/components/store/storeArt';
import StoreObjectThumb from '@/components/store/StoreObjectThumb';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import { colors, glassOpaque, radius, scrim } from '@/lib/config/theme';
import { kicker as kickerStyle, numberStyles, textCaps, tier1Title, tier2, tier3, tier4 } from '@/lib/config/hierarchy';
import { scale, responsiveSpacing } from '@/utils/scaling';
import { gameAlert } from '@/utils/gameAlert';
import AlertHost from '@/components/ui/AlertHost';
import { PRESSED_OPACITY } from '@/lib/config/motion';
import { isPurchaseCancel, offerDisplayBlurb, offerDisplayName, purchaseReceiptBody } from '@/components/store/storeCopy';

interface OfferCenterModalProps {
  visible: boolean;
  onClose: () => void;
}

function OfferCenterModal({ visible, onClose }: OfferCenterModalProps) {
  const [iapState, setIapState] = useState(() => iapService.getState());
  const [purchasingId, setPurchasingId] = useState<string | null>(null);

  useEffect(() => {
    setIapState(iapService.getState());
    return iapService.addListener((s) => setIapState(s));
  }, []);

  /**
   * `now` is sampled when the modal OPENS and then ticks once a minute.
   *
   * Not read during render: a schedule derived from `Date.now()` inline would
   * make the render impure, and the countdown would only update when something
   * unrelated re-rendered the tree. A minute is the right granularity for a
   * "3d 14h" label - a per-second timer on a shop window is pressure for its
   * own sake, and it would wake the JS thread 60× more often for no visible
   * difference.
   */
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!visible) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, [visible]);

  const window = useMemo(() => offerWindow(now), [now]);
  const countdown = useMemo(() => formatRotationCountdown(msUntilRotation(now)), [now]);

  const productsById = useMemo(() => {
    const map = new Map<string, unknown>();
    for (const p of iapState.products as { productId?: string }[]) {
      if (p && p.productId) map.set(p.productId, p);
    }
    return map;
  }, [iapState.products]);

  const priceFor = (offer: OfferDefinition): ResolvedOfferPrice =>
    resolveOfferPrice(offer, (productsById.get(offer.productId) ?? null) as never);

  const featured = window.current.offer;
  const featuredPrice = priceFor(featured);
  // Same flags the gem shop's cards read: an owner sees "Owned", never "Buy"
  // (re-buying a non-consumable takes money for nothing). MON-8.
  const featuredOwned = useGameSelector((s) => isNonConsumableOwned(s, featured.productId));

  /**
   * The live USD amount, or null.
   *
   * Passed into `offerBenefits` so a scheduled App Store Connect discount makes
   * the gems-per-dollar line BETTER - the one case where that number should
   * move, and it moves because the store genuinely charges less. Same currency
   * rule as the discount badge: outside USD we cannot compare, so we pass null
   * and the ratio falls back to the config price rather than mixing currencies.
   */
  const featuredLiveUSD = useMemo(() => {
    const p = productsById.get(featured.productId) as
      | { priceAmount?: number; price?: number; currency?: string; currencyCode?: string; priceCurrencyCode?: string }
      | undefined;
    if (!p) return null;
    const amount = typeof p.priceAmount === 'number' ? p.priceAmount
      : typeof p.price === 'number' ? p.price : NaN;
    const cur = (p.currency ?? p.currencyCode ?? p.priceCurrencyCode ?? '').toUpperCase();
    return Number.isFinite(amount) && amount > 0 && cur === 'USD' ? amount : null;
  }, [productsById, featured.productId]);

  const benefits = useMemo(
    () => offerBenefits(featured.productId, featuredLiveUSD),
    [featured.productId, featuredLiveUSD],
  );
  const art = storeArtFor(featured.productId);

  useEffect(() => {
    if (!visible) return;
    track('offer_center_opened', { offerId: featured.id, weekIndex: window.current.weekIndex });
    track('offer_shown', {
      offerId: featured.id,
      productId: featured.productId,
      purchasable: featuredPrice.purchasable,
      // The discriminator that makes the rotation measurable: a week with a
      // scheduled App Store Connect price change against one without.
      discounted: featuredPrice.discountPercent !== null,
      discountPercent: featuredPrice.discountPercent,
    });
    // Once per open, keyed on the offer - not on price, which can arrive late
    // when the catalog finishes loading and would otherwise double-report.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, featured.id]);

  const buy = async (offer: OfferDefinition, price: ResolvedOfferPrice) => {
    if (featuredOwned) return;
    // Refuse before touching iapService when this SKU did not load. The gem
    // shop takes the same stance for the same reason: a buy button next to a
    // price we could not confirm is worse than no button.
    if (!price.purchasable) {
      gameAlert('Unavailable', 'This offer could not be loaded from the App Store right now.');
      return;
    }
    track('offer_cta_tapped', {
      offerId: offer.id,
      productId: offer.productId,
      discounted: price.discountPercent !== null,
    });
    setPurchasingId(offer.productId);
    try {
      const result = await iapService.purchaseProduct(offer.productId);
      // OSM-8: the gem shop's handling. A success says what arrived; a cancel
      // is the player's own "no" and stays quiet; only a real failure alerts.
      if (result.success) {
        gameAlert('Purchase complete', purchaseReceiptBody(offer.productId));
      } else if (!isPurchaseCancel(result)) {
        gameAlert('Purchase failed', result.message || 'Unable to complete purchase. Please try again.');
      }
    } finally {
      setPurchasingId(null);
    }
  };

  const ctaLabel = featuredOwned
    ? 'Owned'
    : purchasingId === featured.productId
      ? 'Processing…'
      : featuredPrice.purchasable
        ? 'Buy'
        : 'Unavailable';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={styles.headerCopy}>
              <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.kicker}>Offer center</Text>
              <Text style={styles.heading} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
                This week&apos;s offer
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: PRESSED_OPACITY }]}
              // The circle is drawn at 34pt; the slop brings the target to 44.
              hitSlop={hitSlopToMinTarget(scale(34))}
              accessibilityRole="button"
              accessibilityLabel="Close offers"
            >
              <X size={scale(18)} color={colors.dark.textSecondary} />
            </Pressable>
          </View>

          {/* `flexShrink: 1` is load-bearing: the sheet is sized by `maxHeight`
              alone, so without it the scroller keeps its content height and the
              sheet overflows past the bottom of the screen instead of scrolling.
              `__tests__/render/modalListsShrink.test.ts` enforces this. */}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
          >
            {/* ── This week: the one lifted card ── */}
            <DepthCard level="e2" padding="md" style={styles.featuredCard} testID="offer-featured">
              {/* The offer's own object, from the shared store art map. Falls
                  back to nothing rather than to a generic icon - a wrong
                  picture is worse than none. */}
              {art ? (
                art.count === 1 ? (
                  <HeroStage
                    source={studioNightArt[art.key].base}
                    size="card"
                    glow="none"
                    idle="none"
                    scrimEdges={false}
                    testID="offer-featured-stage"
                  />
                ) : (
                  <View style={styles.pileStage} testID="offer-featured-stage">
                    <StoreObjectThumb art={art} size={STAGE_HEIGHT.card} />
                  </View>
                )
              ) : null}
              <View style={styles.featuredCopy}>
                <Text style={styles.featuredName} maxFontSizeMultiplier={textCaps.body}>{offerDisplayName(featured)}</Text>
                <Text style={styles.featuredBlurb} maxFontSizeMultiplier={textCaps.body}>{offerDisplayBlurb(featured)}</Text>
              </View>

              {/* What you actually get. Sourced from PRODUCT_DISPLAY_META, whose
                  contents are the same list `applyProductBenefitsToState`
                  grants - so every line here is a promise the purchase code
                  keeps, not copy that can drift away from it. */}
              {benefits.bullets.length > 0 && (
                <View style={styles.benefits}>
                  {benefits.bullets.map((line) => (
                    <View key={line} style={styles.benefitRow}>
                      <Check size={scale(13)} color={colors.dark.textSecondary} />
                      <Text style={styles.benefitText} maxFontSizeMultiplier={textCaps.body}>{line}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* A real ratio between two real prices, checkable against the
                  gem ladder on the next tab. Omitted when it cannot be computed
                  truthfully. Never a fabricated "worth $X". */}
              {benefits.valueLine && (
                <Text style={styles.valueLine} maxFontSizeMultiplier={textCaps.body}>{benefits.valueLine}</Text>
              )}

              {/* The price line is omitted entirely when the SKU did not load.
                  It used to read "Unavailable" here AND on the button below it,
                  which said the same thing twice and made the card look broken
                  rather than simply offline. The button carries that state. */}
              <View style={styles.footerRow}>
                {featuredOwned ? <View /> : featuredPrice.purchasable ? (
                  <View style={styles.priceCol}>
                    {/* Only ever rendered ALONGSIDE a proven discount - the two
                        are emitted together or not at all. */}
                    {featuredPrice.discountPercent !== null && (
                      <Text style={styles.saveText} maxFontSizeMultiplier={textCaps.kicker}>
                        Save {featuredPrice.discountPercent}%
                      </Text>
                    )}
                    <View style={styles.priceRow}>
                      {featuredPrice.strikethroughPrice && (
                        <Text style={styles.strikethrough}>{featuredPrice.strikethroughPrice}</Text>
                      )}
                      <Text style={styles.price} maxFontSizeMultiplier={textCaps.number}>{featuredPrice.displayPrice}</Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.unavailableNote} maxFontSizeMultiplier={textCaps.body}>
                    Not available from the App Store right now.
                  </Text>
                )}
                <Button
                  label={ctaLabel}
                  onPress={() => buy(featured, featuredPrice)}
                  disabled={featuredOwned || !featuredPrice.purchasable || purchasingId === featured.productId}
                  accessibilityLabel={
                    featuredOwned
                      ? `${offerDisplayName(featured)}, already owned`
                      : featuredPrice.purchasable
                        ? `Buy ${offerDisplayName(featured)} for ${featuredPrice.displayPrice}`
                        : `${offerDisplayName(featured)}, unavailable`
                  }
                  testID="offer-featured-buy"
                />
              </View>

              <View style={styles.countdownRow}>
                <Clock size={scale(12)} color={colors.dark.textMuted} />
                <Text style={styles.countdownText} maxFontSizeMultiplier={textCaps.body}>Next rotation in {countdown}</Text>
              </View>
            </DepthCard>

            {/* ── The rotation, so it reads as a schedule rather than a surprise ── */}
            <Text style={styles.sectionLabel} maxFontSizeMultiplier={textCaps.kicker}>Rotation</Text>

            <DepthCard level="e1" inList padding="compact">
              <View style={styles.historyRow}>
                <Text style={styles.historyWhen}>Last week</Text>
                <Text style={styles.historyName}>{offerDisplayName(window.previous.offer)}</Text>
              </View>
            </DepthCard>
            <DepthCard selected inList padding="compact" testID="offer-rotation-current">
              <View style={styles.historyRow} accessibilityState={{ selected: true }}>
                <Text style={styles.historyWhenCurrent}>This week</Text>
                <Text style={styles.historyNameCurrent}>{offerDisplayName(featured)}</Text>
              </View>
            </DepthCard>
            <DepthCard level="e1" inList padding="compact">
              <View style={styles.historyRow}>
                <Text style={styles.historyWhen}>Next week</Text>
                <Text style={styles.historyName}>{offerDisplayName(window.next.offer)}</Text>
              </View>
            </DepthCard>

            <View style={styles.footNote}>
              <Gift size={scale(13)} color={colors.dark.textMuted} />
              <Text style={styles.footNoteText}>
                Offers rotate every week. Prices are set by the App Store and shown in your own
                currency - nothing here expires early or changes for you personally.
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>

      {/* NESTED alert host: this sheet is itself presented (nested inside the
          gem shop's Modal), so the alerts it raises via gameAlert must present
          from THIS Modal's view controller - a host outside it is silently
          refused the presentation on iOS. */}
      <AlertHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: scrim.modal, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '88%',
    backgroundColor: glassOpaque.sheet,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    // The e3 border on all four sides, like the Sheet primitive.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.dark.border,
    paddingBottom: responsiveSpacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.md,
    paddingBottom: responsiveSpacing.sm,
    gap: responsiveSpacing.compact,
  },
  headerCopy: { flex: 1 },
  kicker: { ...kickerStyle, color: colors.dark.textSecondary },
  heading: { ...tier1Title, color: colors.dark.text, marginTop: scale(2) },
  closeBtn: {
    width: scale(34),
    height: scale(34),
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dark.surfaceInset,
  },
  scroll: { flexShrink: 1 },
  body: { paddingHorizontal: responsiveSpacing.md, paddingBottom: responsiveSpacing.compact, gap: responsiveSpacing.sm },
  featuredCard: { gap: responsiveSpacing.compact },
  pileStage: { height: STAGE_HEIGHT.card, alignItems: 'center', justifyContent: 'center' },
  featuredCopy: { gap: responsiveSpacing.xs },
  featuredName: { ...tier2, color: colors.dark.text },
  featuredBlurb: { ...tier4, color: colors.dark.textSecondary },
  benefits: { gap: responsiveSpacing.xs },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  benefitText: { ...tier3, flex: 1, color: colors.dark.textSecondary },
  valueLine: { ...tier4, color: colors.dark.textMuted, fontVariant: ['tabular-nums'] },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.compact,
  },
  priceCol: { flexShrink: 1, gap: scale(2) },
  saveText: { ...kickerStyle, color: colors.dark.textSecondary },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: responsiveSpacing.sm },
  strikethrough: {
    ...tier4,
    color: colors.dark.textMuted,
    textDecorationLine: 'line-through',
  },
  price: { ...numberStyles.medium, color: colors.dark.text },
  unavailableNote: { ...tier4, flexShrink: 1, color: colors.dark.textSecondary },
  countdownRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  countdownText: { ...tier4, color: colors.dark.textMuted },
  sectionLabel: {
    ...kickerStyle,
    color: colors.dark.textSecondary,
    marginTop: responsiveSpacing.sm,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.compact,
  },
  historyWhen: { ...tier4, color: colors.dark.textMuted },
  historyWhenCurrent: { ...tier4, color: colors.dark.text },
  historyName: { ...tier3, flexShrink: 1, textAlign: 'right', color: colors.dark.textSecondary },
  historyNameCurrent: { ...tier2, flexShrink: 1, textAlign: 'right', color: colors.dark.text },
  footNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: responsiveSpacing.sm,
    marginTop: responsiveSpacing.sm,
    paddingHorizontal: scale(2),
  },
  footNoteText: { ...tier4, flex: 1, color: colors.dark.textMuted },
});

export default React.memo(OfferCenterModal);
