/**
 * Immersive 2 W6 and IM4-15: objects instead of emoji, and empty states as
 * unlit stages. Every crest, row glyph and empty stage resolves to shipped
 * art or a plain icon, never an emoji.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { Image, Text } from 'react-native';
import { studioNightArt } from '@/components/stage/studioNightArt';
import ObjectCrest, { UNLIT_CREST_OPACITY } from '@/components/stage/ObjectCrest';
import {
  AMBITION_OBJECT,
  CHALLENGE_OBJECT,
  DEFAULT_LIVE_EVENT_OBJECT,
  LIVE_OBJECTIVE_OBJECT,
  ambitionObject,
  challengeObject,
  liveEventObject,
} from '@/components/stage/objectCrests';
import {
  ELDER_ACTIVITY_GLYPH,
  LUXURY_COLLECTION_GLYPH,
  LUXURY_COLLECTION_TIER,
  PET_FOOD_GLYPH,
  PET_TOY_GLYPH,
  RowGlyph,
  VET_SERVICE_GLYPH,
} from '@/components/ui/rowGlyphs';
import EmptyState, { DEFAULT_EMPTY_STAGE, EMPTY_STAGE_OPACITY, emptyStageArt } from '@/components/ui/EmptyState';
import Button from '@/components/ui/Button';
import Glow from '@/components/stage/Glow';
import { LIFE_AMBITIONS } from '@/lib/ambitions';
import { WEEKLY_CHALLENGES } from '@/lib/challenges/weeklyChallenges';
import { LOCAL_EVENTS } from '@/lib/liveops/catalogue';
import { PET_FOODS, PET_TOYS, VET_SERVICES } from '@/lib/pets/catalog';
import { ELDER_ACTIVITIES } from '@/lib/retirement/elderActivities';
import { LUXURY_COLLECTIONS } from '@/lib/luxury/collections';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

const ROOT = path.resolve(__dirname, '..', '..');
const art = studioNightArt as Record<string, { base?: unknown } | undefined>;
const PICTOGRAPH = /\p{Extended_Pictographic}/u;

function flatStyle(style: unknown): Record<string, unknown> {
  return [style].flat(Infinity).reduce<Record<string, unknown>>((a, s) => ({ ...a, ...(s as object) }), {});
}

describe('crest objects (W6)', () => {
  it('every ambition has its own registered object', () => {
    for (const a of LIFE_AMBITIONS) {
      expect(`${a.id}:${AMBITION_OBJECT[a.id] ?? 'missing'}`).not.toMatch(/missing$/);
      expect(art[ambitionObject(a.id)]?.base).toBeDefined();
    }
    expect(new Set(LIFE_AMBITIONS.map((a) => ambitionObject(a.id))).size).toBe(LIFE_AMBITIONS.length);
  });

  it('every weekly challenge has its own registered object', () => {
    for (const c of WEEKLY_CHALLENGES) {
      expect(`${c.id}:${CHALLENGE_OBJECT[c.id] ?? 'missing'}`).not.toMatch(/missing$/);
      expect(art[challengeObject(c.id)]?.base).toBeDefined();
    }
    expect(art[challengeObject('wc_unknown')]?.base).toBeDefined();
  });

  it('every live event resolves to a registered object from its objectives, ignoring emoji', () => {
    for (const [, key] of LIVE_OBJECTIVE_OBJECT) expect(art[key]?.base).toBeDefined();
    for (const e of LOCAL_EVENTS) expect(art[liveEventObject(e)]?.base).toBeDefined();
    // The specific ask beats the time-played one, whatever the order.
    expect(liveEventObject({ objectives: [{ objectiveId: 'weeks_this_life' }, { objectiveId: 'properties_owned' }] })).toBe('keys');
    // A remote definition's emoji changes nothing; unknown ids fall back.
    const remote = { emoji: '\u{1F389}', objectives: [{ objectiveId: 'made_up' }] };
    expect(liveEventObject(remote)).toBe(DEFAULT_LIVE_EVENT_OBJECT);
    expect(liveEventObject(null)).toBe(DEFAULT_LIVE_EVENT_OBJECT);
  });

  it('ObjectCrest draws the bake, hidden from assistive tech, dim when unlit', () => {
    const lit = renderWithProviders(<ObjectCrest art="crown" testID="c" />);
    const img = lit.renderer.root.findByType(Image);
    expect(img.props.source).toBe(studioNightArt.crown.base);
    expect(img.props.accessible).toBe(false);
    expect(flatStyle(img.props.style).opacity).toBe(1);
    lit.unmount();
    const unlit = renderWithProviders(<ObjectCrest art="crown" lit={false} />);
    expect(flatStyle(unlit.renderer.root.findByType(Image).props.style).opacity).toBe(UNLIT_CREST_OPACITY);
    unlit.unmount();
  });
});

describe('row glyphs (W6)', () => {
  it.each([
    ['pet foods', PET_FOODS, PET_FOOD_GLYPH],
    ['pet toys', PET_TOYS, PET_TOY_GLYPH],
    ['vet services', VET_SERVICES, VET_SERVICE_GLYPH],
    ['elder activities', ELDER_ACTIVITIES, ELDER_ACTIVITY_GLYPH],
    ['luxury collections', LUXURY_COLLECTIONS, LUXURY_COLLECTION_GLYPH],
  ] as const)('every one of the %s has a lucide glyph', (_name, rows, map) => {
    for (const r of rows as readonly { id: string }[]) {
      expect(`${r.id}:${map[r.id] ? 'glyph' : 'missing'}`).toBe(`${r.id}:glyph`);
    }
  });

  it('the medal tiers are spelled as words', () => {
    expect(Object.values(LUXURY_COLLECTION_TIER)).toEqual(['Bronze', 'Silver', 'Gold']);
  });

  it('RowGlyph renders an icon, never text', () => {
    const view = renderWithProviders(<RowGlyph icon={PET_FOOD_GLYPH.basic} color="#999999" testID="g" />);
    expect(view.renderer.root.findAllByType(Text)).toHaveLength(0);
    view.unmount();
  });

  it('the W6 surfaces no longer render an emoji field', () => {
    const files = [
      'components/mobile/PetApp.tsx',
      'components/AmbitionCard.tsx',
      'components/AmbitionPickerCard.tsx',
      'components/WeeklyChallengeCard.tsx',
      'components/LiveEventsCard.tsx',
      'components/ElderCard.tsx',
      'components/computer/LuxuryApp.tsx',
      'components/prestige/DynastyBoard.tsx',
    ];
    const offenders: string[] = [];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      if (/\.emoji\b/.test(code)) offenders.push(`${rel}: reads .emoji`);
      if (PICTOGRAPH.test(code)) offenders.push(`${rel}: has a pictograph`);
    }
    expect(offenders).toEqual([]);
  });
});

describe('EmptyState as an unlit stage (IM4-15)', () => {
  it.each([
    ['You are not on a trip.', undefined, 'suitcase'],
    ['Your passport has no stamps.', undefined, 'suitcase'],
    ['You have no businesses abroad.', undefined, 'suitcase'],
    ['Your channel has no videos yet.', undefined, 'ringLight'],
    ['No broadcasts yet.', undefined, 'headphones'],
    ['No open favors', undefined, 'frame'],
    ['No network contacts yet', undefined, 'phone'],
    ['No underground jobs available right now', undefined, 'duffel'],
    ['No open positions right now', undefined, 'briefcase'],
    ['No gigs on the board this week', undefined, 'deliveryBag'],
    ['Nobody is on the shortlist.', undefined, 'idBadge'],
    ['You own every listing.', undefined, 'rentSign'],
    ['Nothing has happened to your properties yet.', undefined, 'keys'],
    ['The clinic has no patient', undefined, 'workPetCare'],
    ['Nothing here.', 'Enrol in a course to start.', 'bookStack'],
    ['Something brand new.', undefined, DEFAULT_EMPTY_STAGE],
  ])('"%s" (nudge: %s) stands on %s', (observation, nudge, expected) => {
    const key = emptyStageArt(observation, nudge);
    expect(key).toBe(expected);
    expect(art[key]?.base).toBeDefined();
  });

  it('draws the object dim with no glow, the copy, and one quiet action; the icon is ignored', () => {
    const onPress = jest.fn();
    const view = renderWithProviders(
      <EmptyState
        icon={<Text>ICON</Text>}
        observation="You are not on a trip."
        nudge="Book a destination."
        ctaLabel="Browse"
        onCtaPress={onPress}
        testID="es"
      />,
    );
    const root = view.renderer.root;
    const stage = root.findAll((n) => n.props.testID === 'es-stage' && n.props.source)[0];
    expect(stage.props.source).toBe(studioNightArt.suitcase.base);
    expect(flatStyle(stage.props.style).opacity).toBe(EMPTY_STAGE_OPACITY);
    expect(root.findAllByType(Glow)).toHaveLength(0);
    expect(root.findAllByType(Text).some((t) => t.props.children === 'ICON')).toBe(false);
    const buttons = root.findAllByType(Button);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.emphasis).toBe('secondary');
    buttons[0].props.onPress();
    expect(onPress).toHaveBeenCalled();
    view.unmount();
  });

  it('honours an explicit stage, and none', () => {
    const named = renderWithProviders(<EmptyState observation="Anything" stage="hourglass" testID="n" />);
    expect(named.renderer.root.findAll((n) => n.props.testID === 'n-stage' && n.props.source)[0].props.source).toBe(
      studioNightArt.hourglass.base,
    );
    named.unmount();
    const none = renderWithProviders(<EmptyState observation="Anything" stage="none" />);
    expect(none.renderer.root.findAllByType(Image)).toHaveLength(0);
    none.unmount();
  });
});
