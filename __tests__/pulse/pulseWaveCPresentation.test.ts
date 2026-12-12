/**
 * Stage 7 wave C (S3 §A4): Pulse's pure presentation helpers.
 *
 *  - one people style: initials-disc URLs count as no photo; the face seed is
 *    deterministic and matches the stories rail for a known person;
 *  - media: deterministic by post id, about one post in four, never on a post
 *    that has its own photo or on a live post, always registered art;
 *  - the viral moment: new-viral posts only, quiet on first look, paid only
 *    when the earnings counter moved.
 */
import {
  PULSE_MEDIA_ART,
  detectPulseViralMoment,
  hashPulseId,
  isGeneratedInitialsUri,
  pulseAuthorPhoto,
  pulseAuthorSeed,
  pulseMediaSource,
  pulsePostMedia,
  snapshotPulseViral,
} from '@/components/mobile/Pulse/utils/pulsePresentation';
import { studioNightArt } from '@/components/stage/studioNightArt';

describe('one people style', () => {
  it('treats ui-avatars URLs (the coloured initials discs) as no photo', () => {
    const disc = 'https://ui-avatars.com/api/?name=Quinn%20Moss&background=random&size=200';
    expect(isGeneratedInitialsUri(disc)).toBe(true);
    expect(pulseAuthorPhoto(disc)).toBeUndefined();
    expect(pulseAuthorPhoto('https://example.com/me.jpg')).toBe('https://example.com/me.jpg');
    expect(pulseAuthorPhoto(undefined)).toBeUndefined();
    expect(pulseAuthorPhoto('')).toBeUndefined();
  });

  it('seeds a known person from their relationship id (as the stories rail does)', () => {
    expect(pulseAuthorSeed({ authorId: 'rel-42', authorHandle: '@samlee' })).toBe('rel-42');
  });

  it('seeds a trending stranger from the handle, ignoring the weekly counter in their id', () => {
    const a = pulseAuthorSeed({ authorId: 'random-quinn_m-17', authorHandle: '@Quinn_M' });
    const b = pulseAuthorSeed({ authorId: 'random-quinn_m-93', authorHandle: 'quinn_m' });
    expect(a).toBe('quinn_m');
    expect(b).toBe(a);
  });

  it('is deterministic for the same author and never empty', () => {
    const author = { authorId: 'random-x-1', authorHandle: '@x' };
    expect(pulseAuthorSeed(author)).toBe(pulseAuthorSeed({ ...author }));
    expect(pulseAuthorSeed({})).toBe('pulse-anon');
  });
});

describe('media helper', () => {
  const ids = Array.from({ length: 4000 }, (_, i) => `pp-${i}-${(i * 7919) % 1000}`);

  it('is deterministic by post id', () => {
    for (const id of ids.slice(0, 200)) {
      expect(pulsePostMedia({ id })).toBe(pulsePostMedia({ id, contentType: 'text' }));
    }
    expect(hashPulseId('abc')).toBe(hashPulseId('abc'));
  });

  it('gives about one post in four a picture', () => {
    const withMedia = ids.filter((id) => pulsePostMedia({ id }) !== null).length;
    const share = withMedia / ids.length;
    expect(share).toBeGreaterThan(0.21);
    expect(share).toBeLessThan(0.29);
  });

  it('spreads across the curated list', () => {
    const seen = new Set(ids.map((id) => pulsePostMedia({ id })).filter(Boolean));
    expect(seen.size).toBe(PULSE_MEDIA_ART.length);
  });

  it('never covers a post that has its own photo, or a live post', () => {
    const picked = ids.filter((id) => pulsePostMedia({ id }) !== null).slice(0, 50);
    for (const id of picked) {
      expect(pulsePostMedia({ id, photo: 'file://me.jpg' })).toBeNull();
      expect(pulsePostMedia({ id, contentType: 'live' })).toBeNull();
    }
  });

  it('only uses registered studio-night art', () => {
    for (const key of PULSE_MEDIA_ART) {
      expect(studioNightArt[key]).toBeDefined();
      expect(pulseMediaSource(key)).toBe(studioNightArt[key].base);
    }
  });
});

describe('the viral moment', () => {
  const quiet = [{ id: 'a', isViral: false }, { id: 'b', isViral: true }];

  const WEEK = 30;

  it('is quiet on the first look (no previous snapshot)', () => {
    expect(detectPulseViralMoment(null, quiet, 100, WEEK)).toBeNull();
  });

  it('is quiet when nothing new went viral', () => {
    const prev = snapshotPulseViral(quiet, 100);
    expect(detectPulseViralMoment(prev, quiet, 100, WEEK)).toBeNull();
  });

  it('catches a newly composed viral post and what it paid', () => {
    const prev = snapshotPulseViral(quiet, 100);
    const next = [{ id: 'c', isViral: true, gameWeek: WEEK }, ...quiet];
    expect(detectPulseViralMoment(prev, next, 340, WEEK)).toEqual({ postId: 'c', paid: 240 });
  });

  it('catches a boost that tipped a post viral, with no money (boost pays none)', () => {
    const prev = snapshotPulseViral(quiet, 100);
    const next = [{ id: 'a', isViral: true, gameWeek: 3 }, quiet[1]];
    expect(detectPulseViralMoment(prev, next, 100, WEEK)).toEqual({ postId: 'a', paid: 0 });
  });

  it('is quiet when old viral posts arrive at once (a save loaded)', () => {
    const prev = snapshotPulseViral([], 0);
    const loaded = [{ id: 'x', isViral: true, gameWeek: 12 }];
    expect(detectPulseViralMoment(prev, loaded, 900, WEEK)).toBeNull();
  });
});
