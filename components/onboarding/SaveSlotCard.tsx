/**
 * One save slot as a PLACE (S1 O3).
 *
 *   filled     a thumb of that life's home, then the name, "Age 30 · Week 12"
 *              and the cash on hand as a number token
 *   empty      the same room a filled slot shows, unlit and at 40% opacity,
 *              and "New life": a place nobody lives in yet. No "Empty" pill:
 *              empty is shown, not labelled. (It used to be the bare plinth,
 *              which read as a missing image: owner screenshots 2026-12-20.)
 *   recovery   the warning card (DepthCard `state="warning"`) with the words,
 *              so the unreadable slot can never read as empty
 *
 * Selected = `DepthCard selected` (e2 + the accent tint border).
 *
 * The thumb would show the save's own home tier, but the slot summary
 * (`utils/saveSlotMeta.ts`) stores only name, age, money, weeks and the death
 * flag, so it cannot be derived without decoding the save; every filled slot
 * shows the starter room until the summary carries a scene. The summary has
 * no face either (no encoded avatar, no sex), so no avatar is drawn: a face
 * derived from the name alone would be a different person from the one the
 * player built.
 *
 * Presentation only: every handler comes from the screen, unchanged.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import DepthCard from '@/components/ui/DepthCard';
import Skeleton from '@/components/anim/Skeleton';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { accent, colors } from '@/lib/config/theme';
import { kicker, numberStyles, tier2, tier3, tier4 } from '@/lib/config/hierarchy';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { formatMoney } from '@/utils/moneyFormatting';
import { saveSlotStatusText } from '@/utils/saveSlotMeta';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { responsiveSpacing, scale } from '@/utils/scaling';
import type { SaveSlotData } from '@/src/features/onboarding/saveSlotHelpers';
import { PRESSED_OPACITY } from '@/lib/config/motion';

const THEME = colors.dark;

/** The empty slot's unlit room (S1 O3: "at 40% opacity"). */
export const EMPTY_ROOM_OPACITY = 0.4;
/** Thumb width: the 4:3 scene at the `thumb` stage height. */
const THUMB_WIDTH = Math.round((STAGE_HEIGHT.thumb * 4) / 3);

/** A slot card: the summary plus whether its life has ended (PLAY-7). */
export type SlotCardData = SaveSlotData & { isDead?: boolean };

/** Slot stats come from raw persisted JSON, so clamp for display. */
const safeStatNumber = (n: unknown): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 0;

export type SlotCardKind = 'filled' | 'empty' | 'recovery';

export interface SlotCardModel {
  kind: SlotCardKind;
  title: string;
  /** "Age 30 · Week 12" (filled), the explanation (recovery), or "Start a new life here". */
  line: string;
  /** "Died at 45" on an ended life, else null. Never "Playable" or "Empty". */
  status: string | null;
  /** Cash on hand for a filled slot (the summary's `money`), else null. */
  cash: number | null;
  accessibilityLabel: string;
}

/** What a slot card says. Pure, so the copy is testable without rendering. */
export function slotCardModel(slot: SlotCardData, selected: boolean): SlotCardModel {
  const needsRecovery = !!slot.error;
  const fullName = `${slot.userProfile?.firstName || ''} ${slot.userProfile?.lastName || ''}`.trim();
  const a11yName = slot.hasData ? fullName || 'Unnamed Character' : needsRecovery ? 'needs recovery' : 'empty';
  const accessibilityLabel = `Save slot ${slot.id}, ${a11yName}${selected ? ', selected' : ''}`;
  if (slot.hasData) {
    const age = Math.floor(safeStatNumber(slot.date?.age));
    // Weeks PLAYED in this life (CLAUDE.md §4.2): the raw counter is seeded
    // from the starting age.
    const weeks = weeksSinceLifeStart(safeStatNumber(slot.weeksLived), slot.lifeStartWeek);
    return {
      kind: 'filled',
      title: fullName || 'Unnamed Character',
      line: `Age ${age} · Week ${weeks}`,
      status: slot.isDead ? saveSlotStatusText({ ...slot, age: slot.date?.age }) : null,
      cash: safeStatNumber(slot.stats?.money),
      accessibilityLabel,
    };
  }
  if (needsRecovery) {
    return {
      kind: 'recovery',
      title: saveSlotStatusText(slot),
      line: 'Unreadable save - try Restore, or delete to reuse this slot',
      status: null,
      cash: null,
      accessibilityLabel,
    };
  }
  return {
    kind: 'empty',
    title: 'New life',
    line: 'Start a new life here',
    status: null,
    cash: null,
    accessibilityLabel,
  };
}

export interface SaveSlotCardProps {
  slot: SlotCardData;
  selected: boolean;
  busy: boolean;
  /** The cloud copy's week into its life, when it is ahead of this slot. */
  cloudOffer?: number;
  onSelect: () => void;
  onRestore: () => void;
  onRestoreCloud: () => void;
  onDelete: () => void;
}

function Thumb({ kind }: { kind: SlotCardKind }) {
  if (kind === 'empty') {
    return (
      <View style={styles.thumb} testID="slot-empty-thumb">
        <Image
          source={studioNightArt.room.base}
          resizeMode="contain"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          style={[styles.emptyRoom, { opacity: EMPTY_ROOM_OPACITY }]}
        />
      </View>
    );
  }
  if (kind === 'recovery') return null;
  return (
    <View style={styles.thumb}>
      <HeroStage
        testID="slot-thumb"
        size="thumb"
        source={studioNightArt.room.base}
        glow="none"
        idle="none"
        scrimEdges={false}
      />
    </View>
  );
}

export default function SaveSlotCard({
  slot,
  selected,
  busy,
  cloudOffer,
  onSelect,
  onRestore,
  onRestoreCloud,
  onDelete,
}: SaveSlotCardProps) {
  const model = slotCardModel(slot, selected);
  const hasActions = slot.hasData || model.kind === 'recovery' || cloudOffer !== undefined;

  return (
    <DepthCard
      testID={`save-slot-${slot.id}`}
      onPress={onSelect}
      selected={selected}
      state={model.kind === 'recovery' ? 'warning' : undefined}
      accessibilityLabel={model.accessibilityLabel}
    >
      <View style={styles.row}>
        <Thumb kind={model.kind} />
        <View style={styles.copy}>
          <Text style={styles.kicker}>Slot {slot.id}</Text>
          <Text style={[styles.title, model.kind === 'recovery' && { color: accent.warning }]} numberOfLines={1}>
            {model.title}
          </Text>
          <Text style={styles.line} numberOfLines={2}>
            {model.line}
          </Text>
          {model.status ? <Text style={styles.status}>{model.status}</Text> : null}
        </View>
        {model.cash !== null ? (
          <View style={styles.cash}>
            <Text style={styles.cashLabel}>Cash</Text>
            <Text testID={`save-slot-${slot.id}-cash`} style={styles.cashValue} numberOfLines={1}>
              {formatMoney(model.cash)}
            </Text>
          </View>
        ) : null}
      </View>

      {cloudOffer !== undefined ? (
        <Text style={styles.cloudOffer}>{`Cloud backup available - week ${Math.floor(cloudOffer)}`}</Text>
      ) : null}

      {hasActions ? (
        <View style={styles.actions}>
          {cloudOffer !== undefined ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Restore slot ${slot.id} from its cloud backup`}
              onPress={onRestoreCloud}
              disabled={busy}
              style={({ pressed }) => [styles.action, styles.actionFirst, pressed && { opacity: PRESSED_OPACITY }]}
            >
              <Text style={styles.actionText}>Restore cloud</Text>
            </Pressable>
          ) : null}
          {slot.hasData || model.kind === 'recovery' ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Restore slot ${slot.id} from an earlier point`}
                onPress={onRestore}
                style={({ pressed }) => [styles.action, pressed && { opacity: PRESSED_OPACITY }]}
              >
                <Text style={styles.actionText}>Restore</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Delete slot ${slot.id}`}
                onPress={onDelete}
                style={({ pressed }) => [styles.action, pressed && { opacity: PRESSED_OPACITY }]}
              >
                <Text style={[styles.actionText, { color: accent.dangerText }]}>Delete slot</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}
    </DepthCard>
  );
}

/** The slot-shaped placeholder while the summaries load. */
export function SaveSlotPlaceholder() {
  return (
    <DepthCard accessibilityLabel="Loading save slots">
      <View style={styles.row}>
        <View style={styles.thumb} />
        <View style={styles.copy}>
          <Skeleton height={scale(14)} radius={6} style={{ width: '30%' }} />
          <Skeleton height={scale(18)} radius={6} style={{ width: '60%' }} />
        </View>
      </View>
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.compact,
  },
  thumb: {
    width: THUMB_WIDTH,
    height: STAGE_HEIGHT.thumb,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyRoom: {
    width: THUMB_WIDTH,
    height: STAGE_HEIGHT.thumb,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: scale(2),
  },
  kicker: {
    ...kicker,
    color: THEME.textMuted,
  },
  title: {
    ...tier2,
    color: THEME.text,
  },
  line: {
    ...tier4,
    color: THEME.textSecondary,
  },
  status: {
    ...tier4,
    color: THEME.textMuted,
  },
  cash: {
    alignItems: 'flex-end',
  },
  cashLabel: {
    ...tier4,
    color: THEME.textMuted,
  },
  cashValue: {
    ...numberStyles.medium,
    color: THEME.text,
  },
  cloudOffer: {
    ...tier4,
    color: THEME.textSecondary,
    marginTop: responsiveSpacing.sm,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: responsiveSpacing.xs,
    gap: responsiveSpacing.md,
  },
  action: {
    minHeight: MIN_TARGET,
    justifyContent: 'center',
    paddingHorizontal: responsiveSpacing.xs,
  },
  actionFirst: {
    marginRight: 'auto',
  },
  actionText: {
    ...tier3,
    fontWeight: '600',
    color: THEME.textSecondary,
  },
});
