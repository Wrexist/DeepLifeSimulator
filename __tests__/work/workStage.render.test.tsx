/**
 * The Work tab as a place (Stage 6, S2 §1 W1-W4 + "Work target").
 *
 *   - the stage shows the held job and its pay, lights ON while employed and
 *     OFF without a job;
 *   - one primary button on the whole screen;
 *   - the employed "Quit your current job to apply" is said once, not per row;
 *   - odd jobs fold away above $50k net worth;
 *   - crime is a place (the Underworld stage) and money is never coloured.
 */
import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { paidWeeklyCareerSalary } from '@/lib/careers/weeklySalary';
import { ladderShare, workLightOn } from '@/lib/config/workArtwork';
import { colors } from '@/lib/config/theme';
import { __resetSectionCollapseForTests } from '@/utils/sectionCollapse';
import Button from '@/components/ui/Button';
import HeroStage from '@/components/stage/HeroStage';
import JobCard from '@/components/work/JobCard';
import TransportCard, { rentPlansWorthShowing } from '@/components/work/TransportCard';
import Work from '@/app/(tabs)/work';

function Seed({ state }: { state: GameState }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(() => state);
  }, [setGameState, state]);
  return null;
}

function mount(state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <Work />
    </>,
  );
  act(() => {});
  const root = r.renderer.root;
  return {
    root,
    json: () => JSON.stringify(r.renderer.toJSON()),
    unmount: r.unmount,
  };
}

const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const byTestID = (root: ReactTestInstance, id: string) =>
  root.findAll((n) => n.props.testID === id)[0];
/** Visible copy only (Text children), not accessibility props. */
const textCount = (root: ReactTestInstance, needle: string) =>
  root.findAll((n) => (n.type as unknown) === 'Text' && [].concat(n.props.children).join('') === needle).length;
const tab = (root: ReactTestInstance, index: number) =>
  press(root.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function')[index]);
const openSection = (root: ReactTestInstance, title: RegExp) =>
  press(root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && title.test(n.props.accessibilityLabel) && typeof n.props.onPress === 'function')[0]);

function employedState(): GameState {
  const base = createTestGameState();
  const job = base.careers.find((c) => c.id === 'software')!;
  return createTestGameState({
    currentJob: job.id,
    careers: base.careers.map((c) =>
      c.id === job.id ? { ...c, accepted: true, applied: false, level: 2, progress: 42 } : { ...c, applied: false, accepted: false },
    ),
  });
}

function unemployedState(overrides: Partial<GameState> = {}): GameState {
  const base = createTestGameState();
  return createTestGameState({
    currentJob: undefined,
    careers: base.careers.map((c) => ({ ...c, applied: false, accepted: false })),
    ...overrides,
  });
}

beforeEach(() => __resetSectionCollapseForTests());

describe('Work stage - the workplace', () => {
  it('employed: the stage shows the job, its weekly pay, and the working lights are ON', () => {
    const state = employedState();
    const { root, json, unmount } = mount(state);
    const out = json();
    const job = state.careers.find((c) => c.id === 'software')!;
    expect(out).toContain('Current Job');
    expect(out).toContain(job.levels[2].name);
    expect(out).toContain('/week');
    const pay = byTestID(root, 'work-stage-pay');
    expect(pay.props.value).toBe(paidWeeklyCareerSalary(state).total);
    expect(pay.props.size).toBe('large');
    const stage = root.findAllByType(HeroStage).find((n) => n.props.testID === 'work-stage')!;
    expect(stage.props.masks.length).toBeGreaterThan(0);
    // Immersive 2 IM2 W7: the lights follow the ladder. The screen is on from
    // the first rung; every part that is on is one the rung allows.
    const share = ladderShare(job.level, job.levels.length);
    for (const p of stage.props.masks as { part: string; active: boolean }[]) {
      expect([p.part, p.active]).toEqual([p.part, workLightOn(p.part, share)]);
    }
    expect(stage.props.masks.find((p: { part: string }) => p.part === 'screen').active).toBe(true);
    // The software job is drawn in the AI office, whose screen lights in blue.
    expect(stage.props.masks.map((p: { part: string }) => p.part)).toContain('screen');
    unmount();
  });

  it('unemployed: the recommended first job, lights OFF, "No job yet" and $0/week', () => {
    const { root, json, unmount } = mount(unemployedState());
    const out = json();
    expect(out).toContain('No job yet');
    expect(out).not.toContain('Current Job');
    expect(byTestID(root, 'work-stage-pay').props.value).toBe(0);
    const stage = root.findAllByType(HeroStage).find((n) => n.props.testID === 'work-stage')!;
    expect(stage.props.masks.every((p: { active: boolean }) => !p.active)).toBe(true);
    unmount();
  });

  it('the tier-1 card: a 64 pt ring, "% toward <next rung>", and Manage as a secondary action', () => {
    const state = employedState();
    const { root, json, unmount } = mount(state);
    const next = state.careers.find((c) => c.id === 'software')!.levels[3].name;
    expect(json()).toContain(`42% toward ${next}`);
    expect(byTestID(root, 'work-lead-card')).toBeTruthy();
    // Secondary (review S3): Manage holds Quit, and on Street / Crime the lead
    // job row is the screen's one primary. Promote stays primary when ready.
    expect(byTestID(root, 'work-manage').props.emphasis).toBe('secondary');
    unmount();
  });
});

describe('Work list - one primary, shrinks with the life', () => {
  it('unemployed: exactly one primary button, the lead row', () => {
    const { root, unmount } = mount(unemployedState());
    openSection(root, /^Switch careers/);
    const primaries = root.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
    expect(primaries).toHaveLength(1);
    unmount();
  });

  it('employed: no primary competes (Manage is secondary, every Apply is gated); no "Quit your current job" wall', () => {
    const { root, unmount } = mount(employedState());
    openSection(root, /^Switch careers/);
    // Said once as the list's note; each disabled Apply keeps it as its a11y hint.
    expect(textCount(root, 'Quit your current job to apply.')).toBe(1);
    expect(byTestID(root, 'work-block-note')).toBeTruthy();
    const primaries = root.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
    expect(primaries.map((b) => b.props.testID)).toEqual([]);
    // Every row's Apply is still gated.
    const applies = root.findAllByType(JobCard).map((c) => c.findByType(Button));
    expect(applies.length).toBeGreaterThan(0);
    for (const b of applies) expect(b.props.disabled).toBe(true);
    unmount();
  });

  it('"Your next step" holds at most three rows; the rest is one disclosure with its count', () => {
    const { root, json, unmount } = mount(unemployedState());
    const out = json();
    expect(out).toContain('Your next step');
    const m = /Switch careers \((\d+)\)/.exec(out);
    expect(m).not.toBeNull();
    // Collapsed: only the next-step rows are mounted.
    expect(root.findAllByType(JobCard).length).toBeLessThanOrEqual(3);
    openSection(root, /^Switch careers/);
    expect(root.findAllByType(JobCard).length).toBeLessThanOrEqual(3 + Number(m![1]));
    expect(root.findAllByType(JobCard).length).toBeGreaterThan(3);
    unmount();
  });
});

describe('Street Hustle', () => {
  it('odd jobs stay on the board for a broke life', () => {
    const { root, json, unmount } = mount(unemployedState());
    tab(root, 1);
    const out = json();
    expect(out).toContain('Beg for Money');
    expect(out).not.toContain('Odd jobs');
    expect(byTestID(root, 'street-week-pips')).toBeTruthy();
    unmount();
  });

  it('odd jobs fold into one disclosure above $50k net worth', () => {
    const base = createTestGameState();
    const { root, json, unmount } = mount(unemployedState({ stats: { ...base.stats, money: 200_000 } }));
    tab(root, 1);
    const out = json();
    expect(out).toContain('Odd jobs');
    expect(out).not.toContain('Beg for Money');
    openSection(root, /^Odd jobs/);
    expect(json()).toContain('Beg for Money');
    unmount();
  });

  it('a car owner is not offered a scooter pass', () => {
    const base = createTestGameState();
    const bikeOwner = createTestGameState({
      items: base.items.map((i) => (i.id === 'bike' ? { ...i, owned: true } : i)),
    });
    const ids = rentPlansWorthShowing(bikeOwner).map((p) => p.id);
    expect(ids).not.toContain('scooter_rental_basic');
    expect(rentPlansWorthShowing(createTestGameState()).length).toBeGreaterThan(0);
    const carOwner = createTestGameState({
      vehicles: [{ id: 'car1', type: 'car', owned: true } as unknown as NonNullable<GameState['vehicles']>[number]],
    });
    expect(rentPlansWorthShowing(carOwner)).toEqual([]);
    const r = renderWithProviders(<TransportCard gameState={carOwner} onRent={() => undefined} onEndRental={() => undefined} />);
    expect(r.json).not.toContain('Rent');
    r.unmount();
  });
});

describe('WLP-1: the delivery lock reads the reducer\'s transport rule', () => {
  const deliveryCard = (root: ReactTestInstance) =>
    root.findAllByType(JobCard).find((n) => n.props.testID === 'street-job-delivery');
  const noBike = (overrides: Partial<GameState> = {}) => {
    const base = createTestGameState();
    return unemployedState({
      items: base.items.map((i) => (i.id === 'bike' ? { ...i, owned: false } : i)),
      stats: { ...base.stats, energy: 100 },
      weeklyStreetJobs: {},
      ...overrides,
    });
  };

  it('a scooter renter with no bike is not locked out of delivery', () => {
    const state = noBike({
      vehicles: [{ id: 'scooter_rental_basic', name: 'City Scooter Pass', type: 'scooter', owned: true } as unknown as NonNullable<GameState['vehicles']>[number]],
    });
    const { root, unmount } = mount(state);
    tab(root, 1);
    const card = deliveryCard(root)!;
    expect(card).toBeTruthy();
    expect(card.props.locked).toBe(false);
    expect(String(card.props.lockReason ?? '')).not.toMatch(/Bike/);
    unmount();
  });

  it('no transport at all: delivery stays locked on the bike', () => {
    const { root, unmount } = mount(noBike({ vehicles: [] }));
    tab(root, 1);
    const card = deliveryCard(root)!;
    expect(card.props.locked).toBe(true);
    expect(card.props.lockReason).toMatch(/Bike/);
    unmount();
  });
});

describe('WLP-3 / WLP-8 / WLP-10: the Crime segment', () => {
  const wanted = () => unemployedState({ criminalXp: 40, wantedLevel: 2, criminalLevel: 1 });

  it('the criminal record (wanted level, arrest odds) is on Crime, not on legal Street Hustle', () => {
    const { root, json, unmount } = mount(wanted());
    tab(root, 1);
    expect(json()).not.toContain('chance of being caught');
    tab(root, 2);
    const out = json();
    expect(out).toContain('chance of being caught');
    expect(out).toContain('wanted 2');
    unmount();
  });

  it('the pickpocket job is not named "Street Hustle" on the Crime list', () => {
    const { root, unmount } = mount(unemployedState());
    tab(root, 2);
    const card = root.findAllByType(JobCard).find((n) => n.props.testID === 'crime-job-pickpocket_basic');
    expect(card?.props.title).toBe('Pickpocket');
    unmount();
  });

  it('the Crime Jobs fold counts only jobs that can be taken now', () => {
    const state = unemployedState();
    const { root, unmount } = mount(state);
    tab(root, 2);
    const total = (state.streetJobs || []).filter((j) => j.illegal).length;
    const open = root.findAllByType(JobCard).filter((n) => String(n.props.testID).startsWith('crime-job-') && !n.props.locked).length;
    const fold = root.findAll((n) => typeof n.props.summary === 'string' && / available · /.test(n.props.summary))[0];
    expect(fold.props.summary.startsWith(`${open} available`)).toBe(true);
    expect(open).toBeLessThan(total);
    unmount();
  });
});

describe('Crime - the Underworld', () => {
  it('has a stage header, three skill rings in a row, and white payouts', () => {
    const { root, json, unmount } = mount(unemployedState());
    tab(root, 2);
    const out = json();
    expect(out).toContain('Underworld');
    const stage = root.findAllByType(HeroStage).find((n) => n.props.testID === 'work-underworld')!;
    expect(stage).toBeTruthy();
    expect(stage.props.masks.every((p: { active: boolean }) => !p.active)).toBe(true);
    expect(root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('crime-skill-') && typeof n.type !== 'string').length).toBeGreaterThanOrEqual(3);
    const rows = root.findAllByType(JobCard);
    expect(rows.length).toBeGreaterThan(0);
    expect(out).toMatch(/\d+% risk/);
    unmount();
  });
});

describe('art reset phase 4: Work header, Crime copy', () => {
  it('the sub-tabs are pinned on an opaque band, so nothing is cut off under "Work"', () => {
    const { root, unmount } = mount(unemployedState());
    const scroll = root.findAll((n) => n.props.stickyHeaderIndices !== undefined)[0];
    expect(scroll.props.stickyHeaderIndices).toEqual([1]);
    const bands = root.findAll((n) => n.props.testID === 'work-tabs-band');
    const band = bands[bands.length - 1];
    const flat = ([] as object[]).concat(band.props.style).reduce<Record<string, unknown>>((a, b) => ({ ...a, ...b }), {});
    const fill = flat.backgroundColor as string;
    expect(fill).toMatch(/^#[0-9A-F]{6}$/i);
    // The band holds the segmented control and is the ScrollView's second child.
    expect(band.findAll((n) => n.props.accessibilityRole === 'tab').length).toBe(3);
    unmount();
  });

  it('"Criminal level N" is said once: the stage names it, the XP card is the climb', () => {
    const state = unemployedState({ criminalXp: 20, criminalLevel: 1 });
    const { root, json, unmount } = mount(state);
    tab(root, 2);
    const texts = root
      .findAll((n) => (n.type as unknown) === 'Text')
      .map((n) => [].concat(n.props.children).join(''));
    expect(texts.filter((t) => /^Criminal level/.test(t))).toEqual(['Criminal level 1']);
    expect(texts).toContain('Progress to level 2');
    expect(texts).toContain('20/100 XP · 8 more illegal jobs');
    unmount();
  });

  it('the crime jobs fold title is sentence case', () => {
    const { root, unmount } = mount(unemployedState());
    tab(root, 2);
    const titles = root.findAll((n) => typeof n.props.title === 'string' && /rime jobs/i.test(n.props.title)).map((n) => n.props.title as string);
    expect(titles.length).toBeGreaterThan(0);
    for (const t of titles) expect(t).toMatch(/^Crime jobs, level \d+$/);
    unmount();
  });
});

describe('gate lines keep the requirement (acceptance §4: "Master\'s Degree and …")', () => {
  it('a gate line may take three lines; a plain line keeps two', () => {
    const r = renderWithProviders(
      <>
        <JobCard title="Analyst" description="" metadata={[]} accent="career" reward="$2,406/wk" buttonText="Apply" locked lockReason="x" line="Education: Master's Degree and Bachelor's Degree" lineTone="gate" testID="g" />
        <JobCard title="Clerk" description="" metadata={[]} accent="career" reward="$110/wk" buttonText="Apply" line="Tops out $500/wk" testID="p" />
      </>,
    );
    const lineOf = (id: string) => r.renderer.root.findAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
    expect(lineOf('g-line').props.numberOfLines).toBe(3);
    expect(lineOf('p-line').props.numberOfLines).toBe(2);
    r.unmount();
  });

  it('career rows do not spend the line on a "Requires -" prefix the lock glyph already says', () => {
    const { root, unmount } = mount(employedState());
    const lines = root.findAllByType(JobCard).map((c) => c.props.line as string | undefined);
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) expect(l ?? '').not.toMatch(/^Requires - /);
    unmount();
  });
});

describe('money is never coloured', () => {
  function payColours(root: ReactTestInstance): string[] {
    return root.findAllByType(JobCard).map((card) => {
      const reward = card.props.reward as string;
      const text = card.findAll((n) => (n.type as unknown) === 'Text' && n.props.children === reward)[0];
      return StyleSheet.flatten(text.props.style).color as string;
    });
  }

  it('career, street and crime pay all render in the text colour', () => {
    const { root, unmount } = mount(unemployedState());
    const colours = payColours(root);
    tab(root, 1);
    colours.push(...payColours(root));
    tab(root, 2);
    colours.push(...payColours(root));
    expect(colours.length).toBeGreaterThan(3);
    for (const c of colours) expect(c).toBe(colors.dark.text);
    unmount();
  });
});
