/**
 * Stage 7 wave C, Education (audit/S3.md §A7, §1.3, §1.6). Presentation only:
 * enrolment still goes through the unchanged `enrollInProgram`, asserted on
 * state.
 *
 *   - a catalogue course card IS the button: no per-row Enroll; the tap opens
 *     the detail sheet (`EnrollModal`), whose ONE primary enrols through the
 *     same handler with the same gating;
 *   - covers: the subject prop on the slate plinth, no pool per row, through
 *     a pure subject -> art mapping;
 *   - Enrolled: the course card plus a ProgressRing with weeks left as the
 *     number;
 *   - Earned: a diploma wall, each diploma's seal lit, the name under the art;
 *   - a big enrolment opens AcquireSheet with the real cash before / after; a
 *     small one, a loan and a free one do not.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { Education, GameState } from '@/contexts/game/types';
import { accent } from '@/lib/config/theme';
import { appStageHue } from '@/lib/config/appIdentity';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { EDUCATION_PROGRAMS } from '@/lib/education/programs';
import HeroStage from '@/components/stage/HeroStage';
import GlowMask from '@/components/stage/GlowMask';
import AcquireSheet from '@/components/stage/AcquireSheet';
import Button from '@/components/ui/Button';
import ProgressRing from '@/components/ui/ProgressRing';
import { studioNightArt } from '@/components/stage/studioNightArt';
import EnrollModal from '@/components/education/EnrollModal';
import CourseCover, { credentialLitPart, educationCoverArt } from '@/components/education/CourseCover';
import EducationApp, {
  courseMetaLine,
  courseWeeks,
  courseProviderLine,
  enrollGetsSheet,
  resolveEnrollCharge,
} from '@/components/mobile/EducationApp';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));

const HUE = appStageHue('education');
const settleHandoff = () => act(async () => { await new Promise((r) => setTimeout(r, MODAL_HANDOFF_MS + 70)); });

let getState: () => GameState;
function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => {
    set(() => state);
  }, [set, state]);
  return null;
}

function mount(state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <EducationApp onBack={() => {}} />
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

const withMoney = (money: number, educations: Education[] = []) =>
  createTestGameState({ educations, stats: { ...createTestGameState().stats, money } });

const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const byTestID = (root: ReactTestInstance, id: string) => root.findAll((n) => n.props.testID === id);
const tab = (root: ReactTestInstance, label: RegExp) =>
  press(
    root.findAll(
      (n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function' && label.test(String(n.props.accessibilityLabel)),
    )[0],
  );
const isText = (n: ReactTestInstance): boolean => (n.type as unknown) === 'Text';
const textOf = (node: ReactTestInstance): string =>
  node.findAll((n) => isText(n))
    .map((n) => n.props.children)
    .flat(Infinity)
    .filter((c) => typeof c === 'string' || typeof c === 'number')
    .join('');
const card = (root: ReactTestInstance, id: string) =>
  root.findAll((n) => n.props.testID === `education-course-${id}` && typeof n.props.onPress === 'function')[0];
const sheetOpen = (root: ReactTestInstance) => root.findAllByType(EnrollModal)[0]?.props.visible === true;
const confirmButton = (root: ReactTestInstance) => root.findAllByType(Button).filter((b) => b.props.testID === 'enroll-confirm');

const program = (id: string) => EDUCATION_PROGRAMS.find((p) => p.id === id)!;
const enrolled = (id: string, over: Partial<Education> = {}): Education => {
  const p = program(id);
  return { id, name: p.name, description: p.description, cost: p.cost, duration: p.duration, weeksRemaining: 30, completed: false, ...over };
};
const earned = (id: string, gpa?: number): Education => {
  const p = program(id);
  return { id, name: p.name, description: p.description, cost: p.cost, duration: p.duration, completed: true, ...(gpa != null ? { gpa } : {}) };
};

describe('subject -> cover art (pure)', () => {
  it('maps every catalogue programme to a shipped registry object, each one different (IM4-10)', () => {
    const arts = EDUCATION_PROGRAMS.map((p) => educationCoverArt(p.id));
    for (const art of arts) expect(studioNightArt[art].base).toBeTruthy();
    expect(new Set(arts).size).toBe(arts.length);
  });

  it('each credential is its own object; an unknown id the desk', () => {
    expect(educationCoverArt('computer_science')).toBe('laptop');
    expect(educationCoverArt('business_degree')).toBe('briefcase');
    expect(educationCoverArt('mba')).toBe('card');
    expect(educationCoverArt('masters_degree')).toBe('diploma');
    expect(educationCoverArt('phd')).toBe('gradCap');
    expect(educationCoverArt('high_school')).toBe('backpack');
    expect(educationCoverArt('police_academy')).toBe('idBadge');
    expect(educationCoverArt('medical_school')).toBe('stethoscope');
    expect(educationCoverArt('basket_weaving')).toBe('desk');
  });

  it("a lit part is a mask the object really ships", () => {
    for (const p of EDUCATION_PROGRAMS) {
      const art = educationCoverArt(p.id);
      const lit = credentialLitPart(art);
      if (!lit) continue;
      const masks: Record<string, unknown> = studioNightArt[art].masks;
      expect(masks[lit.part]).toBeTruthy();
    }
    expect(credentialLitPart('diploma')).toEqual({ part: 'seal', hue: accent.brand });
    expect(credentialLitPart('gradCap')).toBeNull();
  });

  it('courseWeeks: weeks done of weeks total, from duration and weeksRemaining', () => {
    expect(courseWeeks({ duration: 104, weeksRemaining: 26 })).toEqual({ done: 78, total: 104 });
    expect(courseWeeks({ duration: 30, weeksRemaining: undefined })).toEqual({ done: 0, total: 30 });
    expect(courseWeeks({ duration: 30, weeksRemaining: -4 })).toEqual({ done: 30, total: 30 });
    expect(courseWeeks({ duration: 30, weeksRemaining: 99 })).toEqual({ done: 0, total: 30 });
  });

  it('provider and meta lines come from the catalogue row', () => {
    expect(courseProviderLine('police_academy')).toBe('Certificates & Academies · Certificate');
    expect(courseProviderLine('nope')).toBe('');
    expect(courseMetaLine(12_000, 30)).toBe('$12K · 30 weeks');
    expect(courseMetaLine(0, 104)).toBe('Free · 104 weeks');
  });
});

describe('the catalogue: the card is the button', () => {
  it('a card has a plinth cover with no pool, a meta line, and no Enroll button', () => {
    const { root, unmount } = mount(withMoney(100_000));
    const cs = card(root, 'computer_science');
    expect(cs).toBeTruthy();
    const cover = cs.findAllByType(HeroStage)[0];
    expect(cover.props.source).toBe(studioNightArt.plinth.base);
    expect(cover.props.size).toBe('card');
    expect(cover.props.glow).toBe('none');
    expect(cover.props.hue).toBe(HUE);
    expect(byTestID(cs, 'education-course-computer_science-cover-prop')[0].props.source)
      .toBe(studioNightArt.laptop.base);
    expect(textOf(cs)).toContain('$72K · 104 weeks');
    // No per-row Enroll: nothing pressable inside the card, and no "Enroll" label anywhere on the list.
    expect(cs.findAll((n) => n.props.accessibilityRole === 'button' && n.props.accessibilityLabel !== cs.props.accessibilityLabel)).toHaveLength(0);
    expect(root.findAll((n) => isText(n) && /^(\+ )?Enroll$/.test(String(n.props.children)))).toHaveLength(0);
    expect(sheetOpen(root)).toBe(false);
    unmount();
  });

  it('tapping the card opens the detail sheet whose one primary enrols through enrollInProgram', () => {
    const { root, unmount } = mount(withMoney(100_000));
    press(card(root, 'police_academy'));
    expect(sheetOpen(root)).toBe(true);
    expect(byTestID(root, 'enroll-cover').length).toBeGreaterThan(0);
    const primaries = root.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
    expect(primaries).toHaveLength(1);
    expect(primaries[0].props.testID).toBe('enroll-confirm');
    press(confirmButton(root)[0]);
    const s = getState();
    expect(s.educations?.some((e) => e.id === 'police_academy' && !e.completed)).toBe(true);
    expect(s.stats.money).toBe(100_000 - 12_000);
    unmount();
  });

  it('keeps the gating: the primary is disabled when cash cannot pay, and nothing is charged', () => {
    const { root, unmount } = mount(withMoney(5_000));
    press(card(root, 'police_academy'));
    const confirm = confirmButton(root)[0];
    expect(confirm.props.disabled).toBe(true);
    press(confirm);
    expect(getState().educations ?? []).toHaveLength(0);
    expect(getState().stats.money).toBe(5_000);
    unmount();
  });
});

describe('the purchase moment', () => {
  it('a big cash enrolment opens AcquireSheet with the real before / after, after the handoff', async () => {
    const { root, unmount } = mount(withMoney(100_000));
    press(card(root, 'police_academy'));
    press(confirmButton(root)[0]);
    await settleHandoff();
    const sheet = root.findAllByType(AcquireSheet)[0];
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.title).toBe('Enrolled');
    expect(sheet.props.asset).toBe(studioNightArt.gradCap.base);
    expect(sheet.props.cash).toEqual({ before: 100_000, after: getState().stats.money });
    expect(sheet.props.cash.after).toBe(88_000);
    unmount();
  });

  it('a small charge and a free programme get no sheet (a loan charges no cash: see below)', async () => {
    // $12k of $1M is 1.2%: below the 5% rule.
    const big = mount(withMoney(1_000_000));
    press(card(big.root, 'police_academy'));
    press(confirmButton(big.root)[0]);
    await settleHandoff();
    expect(big.root.findAllByType(AcquireSheet)).toHaveLength(0);
    expect(getState().stats.money).toBe(988_000);
    big.unmount();

    const free = mount(withMoney(1_000));
    press(card(free.root, 'high_school'));
    press(confirmButton(free.root)[0]);
    await settleHandoff();
    expect(free.root.findAllByType(AcquireSheet)).toHaveLength(0);
    expect(getState().educations?.some((e) => e.id === 'high_school')).toBe(true);
    free.unmount();
  });

  it('resolveEnrollCharge mirrors the action: loan charges no cash, a short cash buy is not ok', () => {
    const s = withMoney(100_000);
    const t = program('police_academy');
    expect(resolveEnrollCharge(s, t, 'cash')).toMatchObject({ ok: true, charged: 12_000, cashBefore: 100_000, cashAfter: 88_000 });
    expect(resolveEnrollCharge(s, t, 'loan')).toMatchObject({ ok: true, charged: 0 });
    expect(resolveEnrollCharge(withMoney(5_000), t, 'cash')).toMatchObject({ ok: false, charged: 0 });
    // A banked tuition credit lowers what is really charged.
    const waived = createTestGameState({ stats: { ...createTestGameState().stats, money: 100_000 }, tuitionWaiverUSD: 10_000 });
    const r = resolveEnrollCharge(waived, t, 'cash');
    expect(r.waiverSpentUSD).toBeGreaterThan(0);
    expect(r.charged).toBe(12_000 - r.aidUSD);
    expect(enrollGetsSheet(12_000, 100_000)).toBe(true);
    expect(enrollGetsSheet(12_000, 1_000_000)).toBe(false);
    expect(enrollGetsSheet(0, 100)).toBe(false);
  });
});

describe('Enrolled: the course card plus a ring of weeks done of weeks total', () => {
  it('shows the cover, a ProgressRing whose number is the weeks done of the total, and the weeks left', () => {
    const { root, unmount } = mount(withMoney(1_000, [enrolled('computer_science', { weeksRemaining: 26 })]));
    tab(root, /Enrolled/);
    const cardNode = byTestID(root, 'education-enrolled-computer_science')[0];
    expect(cardNode).toBeTruthy();
    expect(cardNode.findAllByType(HeroStage)[0].props.glow).toBe('none');
    const ring = cardNode.findAllByType(ProgressRing)[0];
    expect(ring.props.showPill).toBe(false);
    expect(ring.props.value).toBeCloseTo((1 - 26 / 104) * 100);
    const ringText = textOf(byTestID(cardNode, 'education-enrolled-computer_science-weeks')[0]);
    expect(ringText).toContain('78');
    expect(ringText).toContain('of 104 wks');
    expect(ring.props.label).toContain('78 of 104 weeks done, 26 weeks left');
    expect(textOf(byTestID(cardNode, 'education-enrolled-computer_science-left')[0])).toBe('26 weeks left');
    unmount();
  });
});

describe('Earned: the credential shelf (IM4-10)', () => {
  it('each credential is its own object with its part lit; a maskless object stands plain', () => {
    const { root, unmount } = mount(withMoney(1_000, [earned('high_school', 3.6), earned('masters_degree', 3.1), earned('computer_science')]));
    tab(root, /Earned/);
    const wall = byTestID(root, 'education-diploma-wall')[0];
    const tile = (id: string) =>
      wall.findAll((n) => n.props.testID === `education-diploma-${id}` && typeof n.props.onPress === 'function')[0];
    const ms = tile('masters_degree').findAllByType(GlowMask)[0];
    expect(ms.props.base).toBe(studioNightArt.diploma.base);
    expect(ms.props.parts).toEqual([expect.objectContaining({ part: 'seal', active: true, hue: accent.brand })]);
    const cs = tile('computer_science').findAllByType(GlowMask)[0];
    expect(cs.props.base).toBe(studioNightArt.laptop.base);
    expect(cs.props.parts).toEqual([expect.objectContaining({ part: 'screen', active: true })]);
    // The backpack has no mask: earned, it stands at full strength with no glow part.
    const hs = tile('high_school');
    expect(hs.findAllByType(GlowMask)).toHaveLength(0);
    expect(byTestID(hs, 'education-diploma-high_school-cover-prop')[0].props.source).toBe(studioNightArt.backpack.base);
    unmount();
  });

  it('the cover sits on its plinth with no pool, the name under the art', () => {
    const { root, unmount } = mount(withMoney(1_000, [earned('high_school', 3.6), earned('business_degree', 3.1), earned('mba')]));
    tab(root, /Earned/);
    const wall = byTestID(root, 'education-diploma-wall')[0];
    expect(wall).toBeTruthy();
    for (const id of ['high_school', 'business_degree', 'mba']) {
      const tile = wall.findAll((n) => n.props.testID === `education-diploma-${id}` && typeof n.props.onPress === 'function')[0];
      expect(tile).toBeTruthy();
      // No pool per tile, and the name is a sibling AFTER the cover, not in its overlay.
      const cover = tile.findAllByType(CourseCover)[0];
      expect(cover.findAllByType(HeroStage)[0].props.glow).toBe('none');
      expect(textOf(cover)).toBe('');
      expect(textOf(tile)).toContain(program(id).name);
    }
    unmount();
  });
});
