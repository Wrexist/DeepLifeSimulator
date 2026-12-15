/**
 * lib/events/eventStage.ts - the pure presentation helpers behind the weekly
 * event and Life Moment sheets (immersive Stage 5, S1 N5 / N6).
 */
import {
  DEFAULT_EVENT_STAGE_ART,
  EVENT_STAGE_ART_KEYS,
  LIFE_MOMENT_FALLBACK_TITLE,
  LIFE_MOMENT_HEADLINES,
  OUTCOME_UNCERTAIN,
  eventChoiceChips,
  eventStageArt,
  eventStageArtMatch,
  lifeMomentStage,
  vitalsTouched,
} from '@/lib/events/eventStage';
import { LIFE_MOMENT_TEMPLATES } from '@/lib/lifeMoments/lifeMomentGenerator';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { EventChoice } from '@/lib/events/engine';
import type { LifeMomentChoice } from '@/lib/lifeMoments/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { eventTemplates, starterEventTemplates } from '@/lib/events/engine';
import { CLIFFHANGERS } from '@/lib/events/cliffhangerEvents';

/**
 * Every authored template, generated against a fresh life (falling back to
 * the template id when a generator needs state the fixture lacks). The sheet
 * reads the GENERATED event, so that is what is resolved.
 */
function everyTemplateArt() {
  const state = createTestGameState();
  return [...eventTemplates, ...starterEventTemplates].map((t) => {
    let generated: ReturnType<typeof t.generate> | null = null;
    try {
      generated = t.generate(state);
    } catch {
      generated = null;
    }
    const match = eventStageArtMatch(generated && generated.id ? generated : { id: t.id, choices: [] });
    return { id: t.id, category: t.category, ...match };
  });
}

describe('eventStageArt - every template (Immersive 2 W1)', () => {
  const rows = everyTemplateArt();

  it('resolves every event template to registered studio-night art', () => {
    expect(rows.length).toBeGreaterThan(300);
    const art = studioNightArt as Record<string, { base?: unknown } | undefined>;
    const unregistered = rows.filter((r) => !art[r.art]?.base).map((r) => `${r.id}:${r.art}`);
    expect(unregistered).toEqual([]);
  });

  it('uses the shipped object vocabulary, not ten objects', () => {
    const used = new Set(rows.map((r) => r.art));
    expect(used.size).toBeGreaterThanOrEqual(25);
  });

  it('keeps the phone under ten percent of templates', () => {
    const phone = rows.filter((r) => r.art === 'phone').length;
    expect(phone / rows.length).toBeLessThan(0.1);
  });

  it('no relationship event falls through to the default phone', () => {
    const fellBack = rows.filter((r) => r.category === 'relationship' && r.source === 'default').map((r) => r.id);
    expect(fellBack).toEqual([]);
  });

  it('almost nothing reaches the default at all', () => {
    const fellBack = rows.filter((r) => r.source === 'default');
    expect(fellBack.length / rows.length).toBeLessThan(0.02);
  });

  it('no loss, crime, scandal or death stands on stage as something celebratory', () => {
    // A crown, a gift, a pram, headphones, dice and a ring light all read as
    // a good week. Every authored event and cliffhanger (setup and
    // resolution) whose id names trouble must show something else.
    const CELEBRATORY = new Set(['crown', 'giftBox', 'stroller', 'headphones', 'dice', 'ringLight', 'coinStack']);
    const TROUBLE = /(^|_)(death|died|dies|funeral|grave|graves|grief|widow|widowed|obituary|passing|scandal|backlash|investigation|probe|corruption|whistleblower|complaint|protest|crime|criminal|police|raid|arrest|arrested|theft|stolen|robbery|burglary|fraud|scam|extortion|kidnap|ransomware|bankrupt|bankruptcy|lawsuit|class_action|layoff|layoffs|fired|termination|crash|recession|accident|injury|lobbyist|bribe|forgotten|hit_piece|short_attack|dip)(_|$)/;
    const state = createTestGameState();
    const cliffhangerIds = CLIFFHANGERS.flatMap((c) => {
      let resolved: string | null = null;
      try {
        resolved = c.resolveEvent(state)?.id ?? null;
      } catch {
        resolved = null;
      }
      return resolved ? [c.id, resolved] : [c.id];
    });
    const ids = [...rows.map((r) => r.id), ...cliffhangerIds];
    const trouble = ids.filter((id) => TROUBLE.test(id));
    // The scan must actually see trouble, or it proves nothing.
    expect(trouble.length).toBeGreaterThan(20);
    const celebrated = trouble
      .map((id) => ({ id, art: rows.find((r) => r.id === id)?.art ?? eventStageArt(ev(id)) }))
      .filter((r) => CELEBRATORY.has(r.art))
      .map((r) => `${r.id}:${r.art}`);
    expect(celebrated).toEqual([]);
  });

  it('an inheritance shows a gift box, not a gem', () => {
    const inheritance = rows.filter((r) => r.id.includes('inheritance'));
    expect(inheritance.length).toBeGreaterThan(0);
    for (const r of inheritance) expect(r.art).toBe('giftBox');
  });
});

const ev = (id: string, choices: EventChoice[] = [{ id: 'ok', text: 'OK', effects: {} }], rarity?: string) => ({
  id,
  choices,
  rarity,
});

describe('eventStageArt - the category object on the stage', () => {
  it('every art key names a shipped studio-night asset', () => {
    for (const key of EVENT_STAGE_ART_KEYS) {
      expect(studioNightArt[key]).toBeDefined();
      expect(studioNightArt[key].base).toBeDefined();
    }
  });

  it.each([
    ['surprise_windfall', 'coinStack'],
    ['unexpected_gift', 'giftBox'],
    ['tax_refund', 'coinStack'],
    ['found_wallet', 'coinStack'],
    ['unexpected_bill', 'wallet'],
    ['parking_ticket', 'wallet'],
    ['market_crash', 'wallet'],
    ['card_fraud', 'wallet'],
    ['medical_emergency', 'pillBottle'],
    ['health_scare_symptoms', 'pillBottle'],
    ['flu_shot', 'pillBottle'],
    ['ancestor_graves', 'memorial'],
    ['old_friend_returns', 'phone'],
    ['media_interview', 'phone'],
    ['job_offer', 'briefcase'],
    ['performance_review', 'briefcase'],
    ['company_layoffs', 'briefcase'],
    ['child_school_trouble', 'backpack'],
    ['online_course', 'gradCap'],
    ['child_graduation', 'diploma'],
    ['scholarship_opportunity', 'diploma'],
    ['home_maintenance', 'keys'],
    ['neighbor_conflict', 'keys'],
    ['burglary', 'safe'],
    ['lottery_win', 'dice'],
    ['secret_lucky_777', 'gem'],
    // Immersive 2 W1: the shipped object vocabulary.
    ['distant_relative_inheritance', 'giftBox'],
    ['milestone_birthday_30', 'giftBox'],
    ['pregnancy_scare', 'stroller'],
    ['grandchild_visit', 'stroller'],
    ['family_plan_talk', 'stroller'],
    ['romantic_getaway', 'suitcase'],
    ['travel_missed_flight', 'suitcase'],
    ['gym_invite', 'kettlebell'],
    ['park_run', 'kettlebell'],
    ['music_festival', 'headphones'],
    ['scratch_ticket', 'dice'],
    ['game_night', 'dice'],
    ['retirement_thoughts', 'hourglass'],
    ['near_miss_lightning', 'hourglass'],
    ['family_reunion', 'frame'],
    ['anniversary', 'frame'],
    ['wedding', 'frame'],
    ['meet_in_laws', 'frame'],
    ['landlord_dispute', 'rentSign'],
    ['dental_checkup', 'stethoscope'],
    ['random_job_interview', 'idBadge'],
    ['election_campaign', 'crown'],
    ['fame_award_nomination', 'crown'],
    ['party_meeting', 'crown'],
    ['surprise_party', 'giftBox'],
    ['report_card', 'backpack'],
    ['side_gig', 'deliveryBag'],
    ['fame_talk_show', 'ringLight'],
    ['book_club_invite', 'bookStack'],
    ['lost_pet', 'workPetCare'],
    ['car_breakdown', 'carSedan'],
    ['banking_app_tip', 'cashPhone'],
    ['child_first_allowance', 'coin'],
    ['parent_teen_curfew', 'keyTag'],
    ['friend_distant', 'phone'],
    // Juror fixes (IM2 Stage D): the subject wins, and trouble is never a reward.
    ['pet_contest', 'workPetCare'],
    ['ch_police_visit', 'idBadge'],
    ['ch_police_visit_resolve', 'idBadge'],
    ['parent_grown_child_visit', 'frame'],
    ['political_scandal', 'phone'],
    ['policy_backlash', 'phone'],
    ['public_protest', 'phone'],
    ['corruption_investigation', 'idBadge'],
    ['whistleblower', 'idBadge'],
    ['wealth_regulatory_probe', 'idBadge'],
    ['constituent_complaint', 'keys'],
    ['lobbyist_offer', 'wallet'],
    ['wealth_bankrupt_sports_team', 'wallet'],
    ['wealth_kidnap_threat', 'wallet'],
    ['wealth_ransomware_demand', 'wallet'],
    ['wealth_class_action', 'wallet'],
    ['wealth_hit_piece', 'phone'],
    ['audit_scandal', 'wallet'],
    ['birthday_forgotten', 'phone'],
    // Politics that is not trouble keeps its crown.
    ['policy_proposal', 'crown'],
  ])('%s -> %s', (id, art) => {
    expect(eventStageArt(ev(id))).toBe(art);
  });

  it('falls back to what the choices do when the id names nothing', () => {
    expect(eventStageArt(ev('mystery_x', [{ id: 'a', text: 'a', special: 'add_disease', effects: {} }]))).toBe('pillBottle');
    expect(eventStageArt(ev('mystery_x', [{ id: 'a', text: 'a', effects: { money: 200 } }]))).toBe('coinStack');
    expect(eventStageArt(ev('mystery_x', [{ id: 'a', text: 'a', effects: { money: -200 } }, { id: 'b', text: 'b', effects: {} }]))).toBe('wallet');
    expect(eventStageArt(ev('mystery_x', [{ id: 'a', text: 'a', effects: { stats: { health: -5 } } }]))).toBe('pillBottle');
    expect(eventStageArt(ev('mystery_x', undefined, 'rare'))).toBe('gem');
  });

  it('a rolled outcome does not decide the object (it would be the answer)', () => {
    expect(
      eventStageArt(ev('mystery_x', [{ id: 'a', text: 'a', outcomeHidden: true, effects: { money: 5000 } }])),
    ).toBe(DEFAULT_EVENT_STAGE_ART);
  });

  it('a phrase token matches across words, never inside one', () => {
    expect(eventStageArt(ev('near_miss_partner_suspicion'))).toBe('hourglass');
    // "carpool" is not "car", and "parent" is not "rent".
    expect(eventStageArt(ev('carpool_zzz'))).toBe('phone');
    expect(eventStageArt(ev('parent_zzz'))).toBe('phone');
  });

  it('defaults to the phone, and survives a missing event', () => {
    expect(eventStageArt(ev('zzz'))).toBe('phone');
    expect(eventStageArt(null)).toBe('phone');
  });
});

describe('vitalsTouched - which HUD rings a choice lights', () => {
  it('reads non-zero health / happiness / energy from an event choice, in HUD order', () => {
    const choice: EventChoice = {
      id: 'c',
      text: 'c',
      effects: { stats: { energy: -3, happiness: 5, health: 0, reputation: 4 }, money: 100 },
    };
    expect(vitalsTouched(choice)).toEqual(['happiness', 'energy']);
  });

  it('reads a Life Moment quickEffect', () => {
    const choice: LifeMomentChoice = {
      id: 'm',
      text: 'm',
      quickEffect: [
        { stat: 'health', amount: -2, label: '-2 Health' },
        { stat: 'money', amount: -50, label: '-$50' },
        { stat: 'happiness', amount: 0, label: '0' },
      ],
    };
    expect(vitalsTouched(choice)).toEqual(['health']);
  });

  it('a rolled outcome and an empty choice touch nothing', () => {
    expect(vitalsTouched({ id: 'g', text: 'g', outcomeHidden: true, effects: { stats: { happiness: 10 } } })).toEqual([]);
    expect(vitalsTouched({ id: 'e', text: 'e', effects: {} })).toEqual([]);
    expect(vitalsTouched(null)).toEqual([]);
  });
});

describe('eventChoiceChips - the inline chips', () => {
  it('lists money, stats, relationship, karma and special effects', () => {
    const chips = eventChoiceChips(
      {
        id: 'walk',
        text: 'Walk out',
        special: 'fire_from_job',
        effects: {
          money: -20,
          relationship: -8,
          karma: { dimension: 'loyalty', amount: -5, reason: 'x' },
          stats: { energy: 4 },
        },
      },
      { netWorth: 0, stats: { happiness: 50 } },
    );
    expect(chips.map((c) => c.text)).toEqual(['-$20', 'Energy +4', 'Relationship -8', 'Karma (loyalty) -5', 'You lose your job']);
    expect(chips.map((c) => c.tone)).toEqual(['negative', 'positive', 'negative', 'negative', 'negative']);
  });

  it('a rolled outcome shows one uncertain chip and no numbers', () => {
    const chips = eventChoiceChips({ id: 'g', text: 'g', outcomeHidden: true, effects: { money: 50000 } }, { netWorth: 0 });
    expect(chips).toEqual([{ key: 'uncertain', text: OUTCOME_UNCERTAIN, tone: 'uncertain' }]);
  });
});

describe('lifeMomentStage - title, object and person', () => {
  it('every authored moment has exactly one headline', () => {
    for (const template of LIFE_MOMENT_TEMPLATES) {
      const hits = LIFE_MOMENT_HEADLINES.filter((h) => template.situation.startsWith(h.match));
      expect({ situation: template.situation, hits: hits.length }).toEqual({ situation: template.situation, hits: 1 });
    }
  });

  it('titles a known moment with its own noun', () => {
    const stage = lifeMomentStage({
      situation: 'An old friend messages out of the blue: "Been too long. Coffee this week?"',
      category: 'social',
    });
    expect(stage).toEqual({ title: 'An old friend writes', titled: true, art: 'phone', person: null });
  });

  it('falls back to "Life Moment" and the category object for an unknown moment', () => {
    const stage = lifeMomentStage({ situation: 'Something new.', category: 'health' });
    expect(stage).toEqual({ title: LIFE_MOMENT_FALLBACK_TITLE, titled: false, art: 'pillBottle', person: null });
  });

  it("puts the partner the life holds on the stage, by name", () => {
    const base = createTestGameState();
    const state = {
      ...base,
      relationships: [
        { ...(base.relationships?.[0] ?? {}), id: 'f1', name: 'Pat', type: 'friend', gender: 'male', age: 30 },
        { ...(base.relationships?.[0] ?? {}), id: 'p1', name: 'Alex', type: 'partner', gender: 'female', age: 29 },
      ] as typeof base.relationships,
    };
    const stage = lifeMomentStage(
      { situation: 'Your partner asks you to back up a small white lie to their family tonight.', category: 'social' },
      state,
    );
    expect(stage.title).toBe('Alex asks a favour');
    expect(stage.person).toEqual({ id: 'p1', name: 'Alex', gender: 'female', age: 29, role: 'partner' });
  });

  it('a spouse outranks a partner; nobody held means no person and the plain noun', () => {
    const base = createTestGameState();
    const rel = (id: string, name: string, type: string) => ({ ...(base.relationships?.[0] ?? {}), id, name, type, gender: 'male', age: 40 });
    const both = { ...base, relationships: [rel('p', 'Pat', 'partner'), rel('s', 'Sam', 'spouse')] as typeof base.relationships };
    const situation = 'Your partner asks you to back up a small white lie to their family tonight.';
    expect(lifeMomentStage({ situation, category: 'social' }, both).person?.name).toBe('Sam');
    const none = { ...base, relationships: [] };
    const stage = lifeMomentStage({ situation, category: 'social' }, none);
    expect(stage.person).toBeNull();
    expect(stage.title).toBe('A favour for your partner');
  });

  it("puts a school-age child on the stage for the recital", () => {
    const base = createTestGameState();
    const kid = (id: string, name: string, age: number) => ({ ...(base.relationships?.[0] ?? {}), id, name, age, type: 'child', gender: 'female' });
    const state = {
      ...base,
      family: { ...base.family, children: [kid('k0', 'Baby', 1), kid('k1', 'Mia', 8)] } as typeof base.family,
    };
    const stage = lifeMomentStage(
      { situation: 'Your kid is nervous about a school recital. You have a deadline tonight.', category: 'social' },
      state,
    );
    expect(stage.title).toBe("Mia's recital");
    expect(stage.person?.id).toBe('k1');
    expect(stage.person?.role).toBe('child');
  });
});
