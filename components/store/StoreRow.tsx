/**
 * StoreRow - one product as a list row (immersive Stage 9, S2 G1).
 *
 *   [56 pt object]  Kicker                         $4.99
 *                   Title                          [Buy]
 *                   one or two lines
 *
 * One card fill for every product (DepthCard e1, in a list): the purple and
 * amber tier washes and the tinted icon rims are gone. A value word ("Best
 * value", "Most popular", "Permanent") is a sentence-case kicker in
 * `textSecondary`, never a coloured pill. The price is white, in UI number
 * type, on the right; the action under it is ONE `secondary` Button. An owned
 * product shows its status word instead of a button.
 *
 * A gem upgrade the player cannot afford yet shows a muted `shortfall` line
 * ("Need 3,825 more") where the button would be, never a wide disabled
 * button: that button crushed the name and description into "Money Multipl…"
 * and "regenerate s 50%" (Stage 10, P1-5). The text column is `flex: 1` with
 * `minWidth: 0`, and titles wrap to two lines rather than truncating.
 *
 * Presentation only: the caller passes the label, the handler and whether the
 * button is inert, exactly as it decided them before. This component never
 * decides whether something can be bought.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, Gem } from 'lucide-react-native';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import { colors, financeColors } from '@/lib/config/theme';
import { kicker as kickerStyle, numberStyles, textCaps, tier2, tier4 } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import StoreObjectThumb, { STORE_THUMB_SIZE } from './StoreObjectThumb';
import type { StoreArt } from './storeArt';

export interface StoreRowAction {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export interface StoreRowProps {
  art: StoreArt;
  /** Sentence-case value word(s) above the title ("Best value"). */
  kicker?: string;
  title: string;
  /** Replaces the title text with a custom node (the gem count in number type). */
  titleNode?: React.ReactNode;
  description?: string;
  /** What a bundle grants, one line each. */
  features?: string[];
  /** A truthful ratio or saving ("≈ 300 gems / $1", "DeepLife+ 20% off"). */
  valueLine?: string;
  /** Pre-formatted price. Omitted: no price column text. */
  priceLabel?: string;
  /** `gems` prefixes the gem glyph (a gem-spend upgrade). */
  priceKind?: 'money' | 'gems';
  /** Shown instead of the button: "Owned", "Ready", "Used". */
  status?: string;
  /** The ONE secondary action. Omitted: no button (store offline). */
  action?: StoreRowAction;
  /** Muted line shown INSTEAD of the action, e.g. "Need 3,825 more". */
  shortfall?: string;
  /** Spoken summary of the row (name, price). */
  accessibilityLabel?: string;
  testID?: string;
}

export default function StoreRow({
  art,
  kicker,
  title,
  titleNode,
  description,
  features,
  valueLine,
  priceLabel,
  priceKind = 'money',
  status,
  action,
  shortfall,
  accessibilityLabel,
  testID,
}: StoreRowProps) {
  return (
    <DepthCard level="e1" inList padding="compact" style={styles.card} testID={testID}>
      <View style={styles.row}>
        <StoreObjectThumb art={art} dimmed={!!status} testID={testID ? `${testID}-art` : undefined} />
        <View
          style={styles.middle}
          accessible
          accessibilityRole="text"
          accessibilityLabel={accessibilityLabel ?? [kicker, title, priceLabel].filter(Boolean).join(', ')}
        >
          {kicker ? (
            <Text style={styles.kicker} maxFontSizeMultiplier={textCaps.kicker} numberOfLines={1}>
              {kicker}
            </Text>
          ) : null}
          {titleNode ?? (
            <Text style={styles.title} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
              {title}
            </Text>
          )}
          {description ? (
            <Text style={styles.line} numberOfLines={3} maxFontSizeMultiplier={textCaps.body}>
              {description}
            </Text>
          ) : null}
          {features && features.length > 0
            ? features.map((f) => (
                <Text key={f} style={styles.line} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
                  {f}
                </Text>
              ))
            : null}
          {valueLine ? (
            <Text style={styles.valueLine} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
              {valueLine}
            </Text>
          ) : null}
        </View>
        <View style={styles.trailing}>
          {priceLabel ? (
            <View style={styles.priceRow}>
              {priceKind === 'gems' ? <Gem size={scale(13)} color={financeColors.premium} /> : null}
              <Text style={[styles.price, status ? styles.priceOwned : null]} numberOfLines={1} maxFontSizeMultiplier={textCaps.number}>
                {priceLabel}
              </Text>
            </View>
          ) : null}
          {status ? (
            <View style={styles.statusRow}>
              <Check size={scale(14)} color={colors.dark.textSecondary} />
              <Text style={styles.status} maxFontSizeMultiplier={textCaps.body}>
                {status}
              </Text>
            </View>
          ) : shortfall ? (
            <Text
              style={styles.shortfall}
              numberOfLines={2}
              maxFontSizeMultiplier={textCaps.body}
              testID={testID ? `${testID}-shortfall` : undefined}
            >
              {shortfall}
            </Text>
          ) : action ? (
            <Button
              label={action.label}
              onPress={action.onPress}
              emphasis="secondary"
              disabled={action.disabled}
              accessibilityLabel={action.accessibilityLabel}
              testID={testID ? `${testID}-action` : undefined}
            />
          ) : null}
        </View>
      </View>
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: responsiveSpacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.compact,
    minHeight: STORE_THUMB_SIZE,
  },
  middle: { flex: 1, minWidth: 0, gap: responsiveSpacing.xs, justifyContent: 'center' },
  kicker: { ...kickerStyle, color: colors.dark.textSecondary },
  title: { ...tier2, color: colors.dark.text, flexShrink: 1 },
  line: { ...tier4, color: colors.dark.textSecondary },
  valueLine: { ...tier4, color: colors.dark.textMuted, fontVariant: ['tabular-nums'] },
  // Capped so the text column always keeps most of the row.
  trailing: { alignItems: 'flex-end', gap: responsiveSpacing.xs, flexShrink: 0, maxWidth: '42%' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  // Money is white everywhere; tabular so a column of prices aligns.
  price: { ...tier2, color: colors.dark.text, fontVariant: ['tabular-nums'] },
  priceOwned: { color: colors.dark.textMuted },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs, minHeight: MIN_TARGET },
  status: { ...tier4, color: colors.dark.textSecondary },
  shortfall: { ...tier4, color: colors.dark.textMuted, textAlign: 'right', fontVariant: ['tabular-nums'] },
});

/** The gem count as the row's title: "1,000" in UI number type, then the unit. */
export function GemCountTitle({ gems }: { gems: number }) {
  return (
    <View style={countStyles.row}>
      <Text style={countStyles.count} numberOfLines={1} maxFontSizeMultiplier={textCaps.number}>
        {gems.toLocaleString('en-US')}
      </Text>
      <Text style={countStyles.unit} maxFontSizeMultiplier={textCaps.body}>
        gems
      </Text>
    </View>
  );
}

// The count is the row's number hero and must never truncate: beside a wide
// status ("Price unavailable") it shrank to "50,0...". It holds its width, and
// the unit wraps under it instead when the column is tight.
const countStyles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: responsiveSpacing.xs },
  count: { ...numberStyles.medium, color: colors.dark.text, flexShrink: 0 },
  unit: { ...tier4, color: colors.dark.textSecondary },
});
