/**
 * Stage 7 wave D, agent 7D-5: YouVideo (S3 §B5) and Streaming (S3 §B6).
 *
 *   - brand colours per app (YouTube red / Twitch purple) where the branded rule
 *     allows them: the stage pool, the active tab, a selected chip's outline,
 *     and YouVideo's one primary ("Record & upload");
 *   - one primary per screen;
 *   - YouVideo: the Channel tab opens on the channel banner, the Videos tab is
 *     16:9 thumbnail rows, topics are a single-select chip row with a neutral
 *     trending chip, and the upload runs a progress bar on the draft thumbnail
 *     BEFORE the recap (Reduce Motion: at once);
 *   - a viral video is a `MilestoneSheet` (moneyIn only when it paid); any
 *     other recap renders inside `Sheet` with the same handlers;
 *   - Streaming: the channel preview is the stage, the LIVE pill pulses ONCE on
 *     go-live (no Animated.loop), revenue numbers are white, and a 0% setup
 *     ring beside empty bars is one muted line.
 */
import fs from 'fs';
import path from 'path';
import React, { useEffect } from 'react';
import { Animated, ImageBackground, Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { actionColors, colors, creatorBrand } from '@/lib/config/theme';
import { duration } from '@/lib/config/motion';
import AppStage from '@/components/stage/AppStage';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import Sheet from '@/components/ui/Sheet';
import Chip from '@/components/ui/Chip';
import StatStrip from '@/components/ui/StatStrip';
import ProgressRing from '@/components/ui/ProgressRing';
import SegmentedControl from '@/components/ui/SegmentedControl';
import GamingApp from '@/components/computer/GamingApp';
import GamingStreamingApp from '@/components/computer/GamingStreamingApp';
import VideoSummaryModal, { viralMomentCue, type VideoSummary } from '@/components/computer/VideoSummaryModal';
import StreamSummaryModal, { type StreamSummary } from '@/components/computer/StreamSummaryModal';
import ChannelBanner from '@/components/creator/ChannelBanner';
import ImageScrim from '@/components/ui/ImageScrim';
import UploadProgressBar, { UPLOAD_PROGRESS_MS } from '@/components/creator/UploadProgressBar';
import ChannelPreview, { LIVE_PULSE_SCALE, shouldPulseLive } from '@/components/streaming/ChannelPreview';

let mockReduced = false;
jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => mockReduced,
  default: () => mockReduced,
}));

// These screens use many more lucide glyphs than the global mock defines.
jest.mock('lucide-react-native', () => {
  const overrides: Record<string, unknown> = { __esModule: true };
  return new Proxy(overrides, {
    get: (target, prop) => (typeof prop === 'string' && prop in target ? target[prop] : prop),
  });
});

const repoRoot = path.join(__dirname, '..', '..');
const code = (rel: string) =>
  fs.readFileSync(path.join(repoRoot, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/^\s*\/\/.*$/gm, '');

function Seed({ state }: { state: GameState }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(() => state);
  }, [setGameState, state]);
  return null;
}

function mount(state: GameState, ui: React.ReactElement) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      {ui}
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  // A Pressable's style may be a function of its press state: read it at rest.
  if (typeof style === 'function') return flat((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};
const pressable = (root: ReactTestInstance, label: string) =>
  root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label)[0];
const tabs = (root: ReactTestInstance) =>
  root.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function');
const hueOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
/** Every node with an onPress whose own style fills with `color`. */
const filledWith = (root: ReactTestInstance, color: string) =>
  root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      typeof n.props.accessibilityLabel === 'string' &&
      flat(n.props.style).backgroundColor === color,
  );
const uniqueLabels = (nodes: ReactTestInstance[]) => [...new Set(nodes.map((n) => n.props.accessibilityLabel))];

const youVideoState = () => createTestGameState({ stats: { ...createTestGameState().stats, energy: 100 } } as never);

beforeEach(() => {
  mockReduced = false;
});

describe('brand colours: YouTube red and Twitch purple, in the right place', () => {
  it('creatorBrand.video is red and creatorBrand.stream is purple (not reversed)', () => {
    for (const c of [creatorBrand.video.accent, creatorBrand.video.action]) {
      const h = hueOf(c);
      expect(h < 15 || h > 340).toBe(true);
    }
    for (const c of [creatorBrand.stream.accent, creatorBrand.stream.action]) {
      expect(hueOf(c)).toBeGreaterThan(250);
      expect(hueOf(c)).toBeLessThan(290);
    }
  });

  it('YouVideo: red stage pool and red active tab; the upload is the ONE red primary', () => {
    const { root, unmount } = mount(youVideoState(), <GamingApp onBack={() => undefined} />);
    expect(root.findAllByType(AppStage)[0].props.hue).toBe(creatorBrand.video.accent);
    expect(root.findByType(SegmentedControl).props.activeColor).toBe(creatorBrand.video.accent);
    act(() => root.findByProps({ accessibilityLabel: 'Video title' }).props.onChangeText('Speedrun any%'));
    expect(uniqueLabels(filledWith(root, creatorBrand.video.action))).toEqual(['Record and upload']);
    // No other primary fill on the tab.
    expect(filledWith(root, actionColors.primary)).toHaveLength(0);
    unmount();
  });

  it('Streaming: purple stage pool and purple active tab; ONE primary on the dashboard', () => {
    const { root, unmount } = mount(createTestGameState(), <GamingStreamingApp onBack={() => undefined} />);
    expect(root.findAllByType(AppStage)[0].props.hue).toBe(creatorBrand.stream.accent);
    expect(root.findByType(SegmentedControl).props.activeColor).toBe(creatorBrand.stream.accent);
    const primaries = [
      ...filledWith(root, actionColors.primary),
      ...filledWith(root, creatorBrand.stream.action),
      ...filledWith(root, creatorBrand.stream.accent),
    ];
    expect(uniqueLabels(primaries)).toEqual(['Open the Go Live console']);
    unmount();
  });
});

describe('YouVideo: Studio layout', () => {
  it('Channel opens on the banner: key art, the avatar on it, subscribers as the stage number', () => {
    const { root, unmount } = mount(youVideoState(), <GamingApp onBack={() => undefined} />);
    act(() => tabs(root)[1].props.onPress());
    const banner = root.findByType(ChannelBanner);
    expect(banner.props.hue).toBe(creatorBrand.video.accent);
    expect(root.findAll((n) => n.props.testID === 'youvideo-banner-avatar').length).toBeGreaterThan(0);
    const stages = root.findAllByType(AppStage);
    expect(stages).toHaveLength(1);
    expect(banner.findAllByType(AppStage)).toHaveLength(1);
    expect(stages[0].props.number.label).toBe('Subscribers');
    unmount();
  });

  // Acceptance §4: "Subscribers" sat on the key art inside a quadratic scrim
  // that is still light at kicker height, and was unreadable over a bright
  // lamp. The name and the number now sit on the canvas under the art.
  it('Channel banner: no text on the art; the scrim stays on the art for the avatar edge', () => {
    const { root, unmount } = mount(youVideoState(), <GamingApp onBack={() => undefined} />);
    act(() => tabs(root)[1].props.onPress());
    const banner = root.findByType(ChannelBanner);
    const art = banner.findAllByType(ImageBackground)[0];
    expect(art).toBeTruthy();
    expect(art.findAllByType(ImageScrim)).toHaveLength(1);
    expect(art.findAllByType(Text)).toHaveLength(0);
    expect(art.findAllByType(AppStage)).toHaveLength(0);
    const identity = banner.findAll((n) => n.props.testID === 'youvideo-banner-identity')[0];
    expect(identity.findAllByType(AppStage)).toHaveLength(1);
    unmount();
  });

  it('Videos tab is 16:9 thumbnail rows with title, views and age', () => {
    const base = youVideoState();
    const state = {
      ...base,
      weeksLived: 300,
      gamingStreaming: {
        ...base.gamingStreaming!,
        videos: [
          { id: 'v1', title: 'Boss rush', game: 'Boss Fight', views: 1234, earnings: 12, uploadedAt: 297 },
          { id: 'v2', title: 'Lore night', game: 'Lore Deep Dive', views: 50, earnings: 1, uploadedAt: 300 },
        ],
      },
    } as GameState;
    const { root, unmount } = mount(state, <GamingApp onBack={() => undefined} />);
    act(() => tabs(root)[2].props.onPress());
    const list = root.findAll((n) => n.props.testID === 'youvideo-video-list')[0];
    expect(list).toBeTruthy();
    const json = JSON.stringify(list.findAll((n) => (n.type as unknown) === 'Text').map((t) => t.props.children));
    expect(json).toContain('Boss rush');
    expect(json).toContain('1,234');
    expect(json).toContain('3w ago');
    expect(json).toContain('this week');
    const thumb = flat(root.findAll((n) => n.props.testID === 'video-row-v1')[0]
      .findAll((n) => typeof n.props.source !== 'undefined' && n.props.style)[0].props.style);
    expect((thumb.width as number) / (thumb.height as number)).toBeCloseTo(16 / 9, 1);
    unmount();
  });

  it('topics are ONE single-select chip row; the trending chip is neutral with a flame', () => {
    const { root, unmount } = mount(youVideoState(), <GamingApp onBack={() => undefined} />);
    const row = () => root.findAll((n) => n.props.testID === 'youvideo-topics' && n.props.horizontal)[0];
    const chips = () => row().findAllByType(Chip);
    expect(chips()).toHaveLength(6);
    expect(chips().filter((c) => c.props.selected)).toHaveLength(1);
    act(() => chips()[3].props.onPress());
    const selected = chips().filter((c) => c.props.selected);
    expect(selected).toHaveLength(1);
    expect(selected[0]).toBe(chips()[3]);
    expect(selected[0].props.tint).toBe(creatorBrand.video.accent);
    expect(chips().filter((c) => !c.props.selected).every((c) => c.props.tint === undefined)).toBe(true);
    const trending = root.findAllByType(Chip).filter((c) => String(c.props.label).startsWith('Trending: '));
    for (const t of trending) {
      expect(t.props.tone ?? 'neutral').toBe('neutral');
      expect(t.props.tint).toBeUndefined();
    }
    unmount();
  });
});

describe('YouVideo: the upload moment', () => {
  afterEach(() => {
    (Animated.timing as jest.Mock).mockImplementation(() => ({
      start: jest.fn((cb) => cb && cb({ finished: true })),
      stop: jest.fn(),
    }));
  });

  it('a progress bar runs along the draft thumbnail for duration.celebrate, THEN the recap opens', () => {
    expect(UPLOAD_PROGRESS_MS).toBe(duration.celebrate);
    const held: ((r: { finished: boolean }) => void)[] = [];
    (Animated.timing as jest.Mock).mockImplementation((_v: unknown, config: { duration?: number }) => ({
      start: jest.fn((cb?: (r: { finished: boolean }) => void) => {
        if (config.duration === UPLOAD_PROGRESS_MS && cb) held.push(cb);
        else cb?.({ finished: true });
      }),
      stop: jest.fn(),
    }));
    const { root, unmount } = mount(youVideoState(), <GamingApp onBack={() => undefined} />);
    act(() => root.findByProps({ accessibilityLabel: 'Video title' }).props.onChangeText('Speedrun any%'));
    act(() => pressable(root, 'Record and upload').props.onPress());

    // The upload ran; the bar is on the thumbnail; the recap waits.
    expect(root.findAllByType(UploadProgressBar)).toHaveLength(1);
    expect(root.findByType(VideoSummaryModal).props.summary).toBeNull();
    expect(pressable(root, 'Record and upload').props.disabled).toBe(true);
    expect(JSON.stringify(root.findAll((n) => (n.type as unknown) === 'Text').map((t) => t.props.children))).toContain('Uploading');

    act(() => held[0]({ finished: true }));
    expect(root.findAllByType(UploadProgressBar)).toHaveLength(0);
    const summary = root.findByType(VideoSummaryModal).props.summary as VideoSummary;
    expect(summary).not.toBeNull();
    expect(summary.title).toBe('Speedrun any%');
    unmount();
  });

  it('Reduce Motion: no bar, the recap opens at once', () => {
    mockReduced = true;
    const { root, unmount } = mount(youVideoState(), <GamingApp onBack={() => undefined} />);
    act(() => root.findByProps({ accessibilityLabel: 'Video title' }).props.onChangeText('Quick one'));
    act(() => pressable(root, 'Record and upload').props.onPress());
    act(() => {});
    expect(root.findAll((n) => n.props.testID === 'upload-progress')).toHaveLength(0);
    expect(root.findByType(VideoSummaryModal).props.summary).not.toBeNull();
    unmount();
  });
});

const video: VideoSummary = {
  title: 'Speedrun any%',
  topic: 'Speedrun',
  art: 1 as never,
  views: 48_000,
  newSubs: 900,
  earnings: 420,
  viral: false,
  priorBestViews: 100,
  levelBefore: 2,
  levelAfter: 2,
  trending: false,
};

const stream: StreamSummary = {
  game: 'Just Chatting',
  art: 1 as never,
  seconds: 95,
  viewers: 1234,
  newFollowers: 40,
  newSubs: 6,
  donations: 120,
  earnings: 860,
  hypeTrain: false,
  autoStopped: false,
  newBest: false,
  levelBefore: 2,
  levelAfter: 2,
};

describe('recaps: a viral video is a MilestoneSheet, every other recap a Sheet', () => {
  const renderModal = (ui: React.ReactElement) => {
    const r = renderWithProviders(ui);
    act(() => {});
    return r;
  };

  it('a viral upload opens the MilestoneSheet; moneyIn only when it paid', () => {
    const onClose = jest.fn();
    const onAgain = jest.fn();
    const r = renderModal(<VideoSummaryModal summary={{ ...video, viral: true }} onClose={onClose} onRecordAgain={onAgain} />);
    const sheet = r.renderer.root.findByType(MilestoneSheet);
    expect(sheet.props.interrupt).toBe(false);
    expect(sheet.props.cue).toBe('moneyIn');
    expect(sheet.props.hue).toBe(creatorBrand.video.accent);
    expect(sheet.props.number).toMatchObject({ value: 48_000, from: 0 });
    expect(sheet.props.secondary.label).toBe('Record another');
    act(() => sheet.props.onClose());
    act(() => sheet.props.secondary.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAgain).toHaveBeenCalledTimes(1);
    r.unmount();
    expect(viralMomentCue({ earnings: 0 })).toBe('levelUp');
    expect(viralMomentCue({ earnings: 1 })).toBe('moneyIn');
  });

  it('a non-viral upload stays the recap, now inside Sheet, with the same handlers', () => {
    const onClose = jest.fn();
    const onAgain = jest.fn();
    const r = renderModal(<VideoSummaryModal summary={video} onClose={onClose} onRecordAgain={onAgain} />);
    expect(r.renderer.root.findAllByType(MilestoneSheet)).toHaveLength(0);
    const sheet = r.renderer.root.findByType(Sheet);
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.onClose).toBe(onClose);
    act(() => pressable(r.renderer.root, 'Done').props.onPress());
    act(() => pressable(r.renderer.root, 'Record another').props.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAgain).toHaveBeenCalledTimes(1);
    r.unmount();
  });

  it('the stream recap is a Sheet: peak viewers count up, Done / Go live again keep their handlers', () => {
    const onClose = jest.fn();
    const onGoAgain = jest.fn();
    const r = renderModal(<StreamSummaryModal summary={stream} onClose={onClose} onGoAgain={onGoAgain} />);
    expect(r.renderer.root.findByType(Sheet).props.onClose).toBe(onClose);
    const hero = r.renderer.root.findAll((n) => n.props.testID === 'creator-recap-hero' && n.props.countUp)[0];
    expect(hero.props).toMatchObject({ value: 1234, from: 0, label: 'Peak viewers' });
    act(() => pressable(r.renderer.root, 'Done').props.onPress());
    act(() => pressable(r.renderer.root, 'Go live again').props.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onGoAgain).toHaveBeenCalledTimes(1);
    r.unmount();
  });

  it('recap numbers are white: no green money box, no tinted stat', () => {
    const r = renderModal(<StreamSummaryModal summary={stream} onClose={() => undefined} />);
    const earned = r.renderer.root.findAll((n) => n.props.prefix === '+$')[0];
    expect(flat(earned.props.style).color).toBe(colors.dark.text);
    r.unmount();
    for (const rel of ['components/computer/StreamSummaryModal.tsx', 'components/computer/VideoSummaryModal.tsx']) {
      expect(code(rel)).not.toMatch(/tint: (?:accent|uiPalette|'#)/);
    }
    expect(code('components/computer/CreatorRecapModal.tsx')).not.toMatch(/accent\.(success|gold)/);
  });
});

describe('Streaming: the channel preview is the stage', () => {
  it('the dashboard preview sits on the stage, OFFLINE, with white revenue numbers', () => {
    const { root, unmount } = mount(createTestGameState(), <GamingStreamingApp onBack={() => undefined} />);
    const stage = root.findAllByType(AppStage)[0];
    const preview = stage.findAllByType(ChannelPreview)[0];
    expect(preview.props.live).toBe(false);
    expect(root.findAll((n) => n.props.testID === 'streaming-dashboard-preview-pill')[0].props.accessibilityLabel).toBe('offline');
    const items = root.findAllByType(StatStrip).flatMap((n) => n.props.items as { label: string; tint?: string }[]);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.tint === undefined)).toBe(true);
    unmount();
  });

  it('a 0% setup shows one muted line instead of an empty ring and two empty bars', () => {
    const { root, unmount } = mount(createTestGameState(), <GamingStreamingApp onBack={() => undefined} />);
    expect(root.findAllByType(ProgressRing)).toHaveLength(0);
    expect(root.findAll((n) => n.props.testID === 'streaming-health-empty').length).toBeGreaterThan(0);
    unmount();
  });

  it('going live pulses the LIVE pill ONCE and breathes once; staying live does not replay it', () => {
    expect(shouldPulseLive(false, true, false)).toBe(true);
    expect(shouldPulseLive(true, true, false)).toBe(false);
    expect(shouldPulseLive(false, true, true)).toBe(false);
    const parallel = Animated.parallel as jest.Mock;
    const timing = Animated.timing as jest.Mock;
    const props = { art: 1 as never, title: 'Just Chatting', hue: creatorBrand.stream.accent };
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => { tree = TestRenderer.create(<ChannelPreview {...props} live={false} />); });
    parallel.mockClear();
    timing.mockClear();
    act(() => tree.update(<ChannelPreview {...props} live viewers={10} />));
    expect(parallel).toHaveBeenCalledTimes(1);
    const scales = timing.mock.calls.map(([, cfg]) => cfg.toValue);
    expect(scales).toEqual([LIVE_PULSE_SCALE, 1, 1, 0]);
    const pill = tree.root.findAll((n) => n.props.testID === 'stream-preview-pill')[0];
    expect(pill.props.accessibilityLabel).toBe('Live now');
    act(() => tree.update(<ChannelPreview {...props} live viewers={25} />));
    expect(parallel).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('Go live on the Go Live tab flips the SAME preview to LIVE (one pulse), then Stop restores OFFLINE', () => {
    jest.useFakeTimers();
    try {
      const state = createTestGameState({ stats: { ...createTestGameState().stats, energy: 90 } } as never);
      const { root, unmount } = mount(state, <GamingStreamingApp onBack={() => undefined} />);
      act(() => root.findByType(SegmentedControl).props.onChange('live'));
      const before = root.findAll((n) => n.props.testID === 'streaming-live-preview' && n.type === ChannelPreview)[0];
      expect(before.props.live).toBe(false);
      const parallel = Animated.parallel as jest.Mock;
      parallel.mockClear();
      act(() => pressable(root, 'Go live').props.onPress());
      const after = root.findAll((n) => n.props.testID === 'streaming-live-preview' && n.type === ChannelPreview)[0];
      expect(after.props.live).toBe(true);
      expect(after).toBe(before); // the same mounted instance, so the moment plays in place
      expect(parallel).toHaveBeenCalledTimes(1);
      act(() => pressable(root, 'Stop stream').props.onPress());
      expect(root.findAll((n) => n.props.testID === 'streaming-live-preview' && n.type === ChannelPreview)[0].props.live).toBe(false);
      unmount();
    } finally {
      jest.runOnlyPendingTimers();
      jest.useRealTimers();
    }
  });

  it('Reduce Motion: no pulse, the live state still applies', () => {
    mockReduced = true;
    const parallel = Animated.parallel as jest.Mock;
    const props = { art: 1 as never, title: 'Just Chatting', hue: creatorBrand.stream.accent };
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => { tree = TestRenderer.create(<ChannelPreview {...props} live={false} />); });
    parallel.mockClear();
    act(() => tree.update(<ChannelPreview {...props} live viewers={10} />));
    expect(parallel).not.toHaveBeenCalled();
    expect(tree.root.findAll((n) => n.props.testID === 'stream-preview-viewers' && n.props.countUp).length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it('no Animated.loop anywhere in the two apps or their new parts', () => {
    for (const rel of [
      'components/streaming/ChannelPreview.tsx',
      'components/creator/UploadProgressBar.tsx',
      'components/creator/ChannelBanner.tsx',
      'components/computer/GamingStreamingApp.tsx',
      'components/computer/GamingApp.tsx',
      'components/computer/CreatorRecapModal.tsx',
    ]) {
      expect(code(rel)).not.toMatch(/Animated\.loop/);
    }
  });
});
