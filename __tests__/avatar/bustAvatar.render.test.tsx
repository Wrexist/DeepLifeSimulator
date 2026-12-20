/**
 * The avatar as a sculpted bust (components/avatar/BustAvatar.tsx): both
 * modes, the VectorAvatar switch (bust when the shipped set has the key, the
 * drawn face otherwise), CharacterAvatar's `figure`, and the bust on real
 * stages.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import BustAvatar, { BUST_SHADOW, bustFor } from '@/components/avatar/BustAvatar';
import VectorAvatar from '@/components/avatar/VectorAvatar';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { BUST_ART, type BustAsset } from '@/components/avatar/bustArt';
import IntroStage from '@/components/onboarding/IntroStage';
import { bustKeyFor } from '@/lib/avatar/bust';
import { encodeAvatar } from '@/lib/avatar/encode';
import { HAIR_STYLES } from '@/lib/avatar/style';
import { avatarFromSeed } from '@/lib/avatar/random';
import type { AvatarConfig } from '@/lib/avatar/types';

jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: jest.fn(() => false) }));

const base: AvatarConfig = {
  skinTone: 0, hairStyle: 1, hairColor: 0, facialHair: 0, eyeShape: 0, browShape: 0,
  mouthShape: 0, clothing: 0, clothingColor: 0, accessory: 0, headwear: 0,
};
/** Maps to female-young-light-a, which the pilot set ships. */
const shipped: AvatarConfig = { ...base, hairStyle: HAIR_STYLES.findIndex((h) => h.value === 'straight01') };
/** Maps to male-teen-deep-b, which the pilot set does not ship. */
const missing: AvatarConfig = { ...base, skinTone: 9, hairStyle: HAIR_STYLES.findIndex((h) => h.value === 'fro') };

const byTestId = (root: ReactTestInstance, id: string) => root.findAll((n) => n.props?.testID === id && typeof n.type === 'string');
const images = (root: ReactTestInstance) => root.findAll((n) => String(n.type) === 'Image');
const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean)) as Record<string, number | string>;

function render(el: React.ReactElement) {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(el);
  });
  return tree;
}

test('the fixtures map where this test assumes', () => {
  expect(bustKeyFor(shipped, 25, 'female')).toBe('female-young-light-a');
  expect(BUST_ART['female-young-light-a']).toBeDefined();
  expect(BUST_ART[bustKeyFor(missing, 16, 'male')]).toBeUndefined();
});

describe('BustAvatar', () => {
  const bust = BUST_ART['female-young-light-a'] as BustAsset;

  it('figure: the whole image fills the box, with the contact shadow under the base and no clip', () => {
    const tree = render(<BustAvatar bust={bust} size={120} mode="figure" />);
    const box = byTestId(tree.root, 'bust-avatar-figure')[0];
    expect(flat(box.props.style)).toMatchObject({ width: 120, height: 120 });
    expect(flat(box.props.style).overflow).toBeUndefined();
    const [img] = images(tree.root);
    expect(img.props.source).toBe(bust.source);
    expect(flat(img.props.style)).toMatchObject({ width: 120, height: 120 });
    const ellipse = tree.root.findAll((n) => String(n.type) === 'Ellipse')[0];
    expect(ellipse.props.rx).toBeCloseTo(BUST_SHADOW.rx * 120);
    act(() => tree.unmount());
  });

  it('disc: the head circle fills the disc, centred, clipped to a circle', () => {
    const tree = render(<BustAvatar bust={bust} size={46} mode="disc" />);
    const disc = byTestId(tree.root, 'bust-avatar-disc')[0];
    expect(flat(disc.props.style)).toMatchObject({ width: 46, height: 46, borderRadius: 23, overflow: 'hidden' });
    const s = flat(images(tree.root)[0].props.style);
    const drawn = 46 / (2 * bust.head.r);
    expect(s.width).toBeCloseTo(drawn);
    // The head centre lands on the disc centre.
    expect((s.left as number) + bust.head.cx * drawn).toBeCloseTo(23);
    expect((s.top as number) + bust.head.cy * drawn).toBeCloseTo(23);
    expect(tree.root.findAll((n) => String(n.type) === 'Ellipse')).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('disc: a rounded square when not circular, and no backdrop when asked', () => {
    const tree = render(<BustAvatar bust={bust} size={50} mode="disc" circular={false} backdrop={false} />);
    expect(flat(byTestId(tree.root, 'bust-avatar-disc')[0].props.style)).toMatchObject({ borderRadius: 10, backgroundColor: 'transparent' });
    act(() => tree.unmount());
  });
});

describe('VectorAvatar picks the bust', () => {
  it('a shipped key renders the bust (disc by default, figure on request), with no drawn face', () => {
    const disc = render(<VectorAvatar config={shipped} sex="female" age={25} size={46} />);
    expect(byTestId(disc.root, 'bust-avatar-disc')).toHaveLength(1);
    expect(disc.root.findAll((n) => String(n.type) === 'SvgXml')).toHaveLength(0);
    const fig = render(<VectorAvatar config={shipped} sex="female" age={25} size={120} figure alive />);
    expect(byTestId(fig.root, 'bust-avatar-figure')).toHaveLength(1);
    act(() => { disc.unmount(); fig.unmount(); });
  });

  it('a key the set lacks falls back to the drawn face, and so does `drawn`', () => {
    const fallback = render(<VectorAvatar config={missing} sex="male" age={16} size={46} figure />);
    expect(fallback.root.findAll((n) => String(n.type) === 'SvgXml')).toHaveLength(1);
    expect(byTestId(fallback.root, 'bust-avatar-figure')).toHaveLength(0);
    const drawn = render(<VectorAvatar config={shipped} sex="female" age={25} size={58} drawn />);
    expect(drawn.root.findAll((n) => String(n.type) === 'SvgXml')).toHaveLength(1);
    act(() => { fallback.unmount(); drawn.unmount(); });
  });

  it('ages: the same face moves to another bust as the age crosses a band', () => {
    expect(bustKeyFor(shipped, 25, 'female')).toBe('female-young-light-a');
    expect(bustKeyFor(shipped, 40, 'female')).toBe('female-adult-light-a');
    expect(bustFor(shipped, 25, 'female')).toBe(BUST_ART['female-young-light-a']);
    expect(bustFor(shipped, 40, 'female')).toBe(BUST_ART['female-adult-light-a']);
  });

  it('CharacterAvatar passes `figure` through for a stored config', () => {
    const tree = render(<CharacterAvatar source={{ avatar: encodeAvatar(shipped), sex: 'female' }} age={25} size={120} figure />);
    expect(byTestId(tree.root, 'bust-avatar-figure')).toHaveLength(1);
    act(() => tree.unmount());
  });
});

describe('the stages stand the avatar on the plinth', () => {
  it('IntroStage: both family members are figures', () => {
    const tree = render(<IntroStage chapter={2} />);
    // The avatar each `intro-family-*` slot holds (VectorAvatar is memoised,
    // so it is read off the slot rather than found by type).
    const avatars = tree.root
      .findAll((n) => typeof n.type === 'string' && /^intro-family-/.test(n.props?.testID ?? ''))
      .map((slot) => slot.children[0] as ReactTestInstance);
    expect(avatars).toHaveLength(2);
    avatars.forEach((a) => expect(a.props.figure).toBe(true));
    // Whatever the seeded faces map to, each is a bust figure or the drawn fallback.
    const configs = [avatarFromSeed('intro-parent', 'female'), avatarFromSeed('intro-heir', 'male')];
    const expectedFigures = [[configs[0], 52, 'female'], [configs[1], 22, 'male']].filter(([c, age, sex]) =>
      bustFor(c as AvatarConfig, age as number, sex as 'male' | 'female'),
    ).length;
    expect(byTestId(tree.root, 'bust-avatar-figure')).toHaveLength(expectedFigures);
    act(() => tree.unmount());
  });

  it('every plinth stage passes `figure` to its avatars', () => {
    const root = path.join(__dirname, '..', '..');
    const stages = [
      'components/profile/ProfileHall.tsx', 'components/home/HomeStage.tsx', 'components/family/FamilyStage.tsx',
      'components/heir/HeirPicker.tsx', 'components/LifeMomentModal.tsx', 'components/moments/BirthMilestone.tsx',
      'components/moments/FamilyStepMoment.tsx', 'components/share/ShareCardFrame.tsx', 'components/death/DeathHero.tsx',
      'components/onboarding/IntroStage.tsx', 'components/onboarding/MindsetStage.tsx', 'app/(onboarding)/Customize.tsx',
      'components/WeddingPopup.tsx', 'components/contacts/ClosestStage.tsx',
    ];
    for (const file of stages) {
      const src = fs.readFileSync(path.join(root, file), 'utf8');
      const tags = [...src.matchAll(/<(CharacterAvatar|VectorAvatar)\b[\s\S]*?\/>/g)].map((m) => m[0]);
      expect({ file, tags: tags.length > 0 }).toEqual({ file, tags: true });
      tags.forEach((t) => expect({ file, figure: /\bfigure\b/.test(t) }).toEqual({ file, figure: true }));
    }
  });
});
