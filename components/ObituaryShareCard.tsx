/**
 * The picture of a finished life that the death screen shares.
 *
 * It is never shown to the player: DeathPopup renders it off-screen and
 * `shareViewAsImage` (utils/shareImage.ts) captures it as a PNG. That is why
 * the sizes are FIXED pixels rather than `scale()`: the card is an export at a
 * fixed 4:5 aspect (the shape Instagram, X and Discord previews crop to
 * least), captured at CARD_EXPORT_WIDTH whatever the device, so a phone and a
 * tablet share the same image.
 *
 * The template is the shared share card (`components/share/ShareCardFrame`) in
 * its memorial state: the player at their final age on the plinth in front of
 * their home at night, candle lit (the memorial stone when there was no home).
 * The words come from `card`; the face, the home and the birth year are read
 * from the save, which still holds the finished life while the death screen
 * is up. Outside a GameProvider the card still renders, stone and words only.
 *
 * The link is printed on the card because Android's image share carries no
 * message text - the picture is all the reader gets.
 */
import React, { forwardRef } from 'react';
import type { View } from 'react-native';
import type { ObituaryCard } from '@/lib/legacy/obituaryGenerator';
import type { GameState } from '@/contexts/game/types';
import type { HomeSceneId } from '@/lib/home/homeScene';
import { logger } from '@/utils/logger';
import ShareCardFrame, {
  memorialLifeline,
  obituaryFactRow,
  shareFigureOf,
  shareSceneOf,
  useOptionalGameView,
  type ShareCardView,
  type ShareFactRow,
} from '@/components/share/ShareCardFrame';

export { CARD_WIDTH, CARD_HEIGHT, CARD_EXPORT_WIDTH } from '@/components/share/ShareCardFrame';

interface Props {
  card: ObituaryCard;
}

/** Flat, so the optional store read compares it field by field. */
interface MemorialSave {
  profile: unknown;
  seed: string;
  sex: string | undefined;
  age: number;
  year: number | undefined;
  sceneId: HomeSceneId | null;
}

/** The home this life ended in, or null (the memorial stone) when it cannot resolve - as DeathPopup does. */
function memorialSceneOf(state: GameState): HomeSceneId | null {
  try {
    return shareSceneOf(state);
  } catch (err) {
    logger.warn('[ObituaryShareCard] home scene unavailable, showing the memorial', { error: String(err) });
    return null;
  }
}

export function selectMemorial(state: GameState): MemorialSave {
  const figure = shareFigureOf(state);
  return {
    profile: figure.profile,
    seed: figure.seed,
    sex: figure.sex,
    age: figure.age,
    year: state?.date?.year,
    sceneId: memorialSceneOf(state),
  };
}

/** Three rows: up to two facts, then the cause, so the cause is always on the card. */
export function obituaryRows(card: ObituaryCard): ShareFactRow[] {
  const facts = card.facts.slice(0, 2).map(obituaryFactRow);
  const cause = card.cause ? card.cause.charAt(0).toUpperCase() + card.cause.slice(1) : '';
  return cause ? [...facts, { icon: 'cause', label: 'Cause of death', value: cause }] : facts;
}

const ObituaryShareCard = forwardRef<View, Props>(({ card }, ref) => {
  const save = useOptionalGameView(selectMemorial);
  const lifeline = memorialLifeline(card.age, save?.year, save?.age);
  const view: ShareCardView = {
    mode: 'memorial',
    name: card.name,
    lifeline: card.generation > 1 ? `${lifeline} · Generation ${card.generation}` : lifeline,
    netWorth: card.netWorth,
    facts: obituaryRows(card),
    sceneId: save?.sceneId ?? null,
    figure: save ? { profile: save.profile, seed: save.seed || card.name, sex: save.sex, age: card.age } : null,
  };
  return <ShareCardFrame ref={ref} view={view} testID="obituary-share-card" />;
});

ObituaryShareCard.displayName = 'ObituaryShareCard';

export default ObituaryShareCard;
