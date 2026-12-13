/**
 * The UI ratchet's shape and its current verdict.
 *
 * Every metric needs a ceiling and a goal, the ceiling can never sit below the
 * goal, and the tree as it stands must pass. The last check is the same
 * measurement `npm run ui:ratchet` makes, so a commit that adds to a count
 * fails here too, not only in preflight.
 */
import { METRICS, countIn, countUnpausedLoopFiles, measure } from '../check-ui-ratchet';

type Metric = { max: number; goal: number; pattern?: RegExp; count?: (src: string) => number };
const metrics = METRICS as Record<string, Metric>;

const IMMERSIVE_KEYS = [
  'hexLiterals',
  'rgbaLiterals',
  'alphaSuffixHacks',
  'rawModals',
  'rawTouchables',
  'rawShadowColor',
  'rawElevation',
  'durationLiterals',
  'halfStepFontScale',
  'rawBorderRadius',
  'unpausedLoops',
  'jsDrivenAnimations',
  'heavyLiteralWeights',
];

describe('ui ratchet metrics', () => {
  it('carries the original three and the immersive §6.2 set', () => {
    for (const key of ['gradientElements', 'rawFontSizes', 'heavyWeights', ...IMMERSIVE_KEYS]) {
      expect(metrics[key]).toBeDefined();
    }
  });

  it.each(Object.keys(metrics))('%s has a ceiling, a goal and a counter, ceiling >= goal', (key) => {
    const m = metrics[key];
    expect(Number.isInteger(m.max)).toBe(true);
    expect(Number.isInteger(m.goal)).toBe(true);
    expect(m.goal).toBeGreaterThanOrEqual(0);
    expect(m.max).toBeGreaterThanOrEqual(m.goal);
    expect(Boolean(m.pattern) || typeof m.count === 'function').toBe(true);
    if (m.pattern) expect(m.pattern.flags).toContain('g');
  });

  it('the current tree is at or below every ceiling', () => {
    const counts = measure() as Record<string, number>;
    const over = Object.keys(metrics)
      .filter((k) => counts[k] > metrics[k].max)
      .map((k) => `${k}: ${counts[k]} > ${metrics[k].max}`);
    expect(over).toEqual([]);
  });
});

describe('pattern spot checks', () => {
  const n = (key: string, src: string) => countIn(metrics[key], src);

  it('counts what each pattern is meant to count', () => {
    expect(n('hexLiterals', "color: '#FFF', bg: '#10223580'")).toBe(2);
    expect(n('rgbaLiterals', "a: 'rgba(0,0,0,0.5)', b: 'rgb(1,2,3)'")).toBe(2);
    expect(n('alphaSuffixHacks', "c + '33'; `${colors.accent}1A`")).toBe(2);
    expect(n('rawModals', '<Modal visible><ModalHeader/></Modal>')).toBe(1);
    expect(n('rawTouchables', '<TouchableOpacity onPress={f}><TouchableOpacityX/>')).toBe(1);
    expect(n('rawElevation', 'elevation: 4, elevation: e.level')).toBe(1);
    expect(n('durationLiterals', 'duration: 300, duration: duration.fast')).toBe(1);
    expect(n('halfStepFontScale', 'fontScale(13.5), fontScale(14)')).toBe(1);
    expect(n('rawBorderRadius', 'borderRadius: 12, borderRadius: radius.card')).toBe(1);
    expect(n('jsDrivenAnimations', 'useNativeDriver: false, useNativeDriver: true')).toBe(1);
    expect(n('heavyLiteralWeights', "fontWeight: '800', fontWeight: '900', fontWeight: '700'")).toBe(2);
    expect(n('tinyFontSizes', 'fontSize: fontScale(10), fontSize: fontScale(12), fontSize: fontScale(9.5), fontSize: fontScale(11)')).toBe(2);
  });
});

describe('unpausedLoops', () => {
  it('flags a loop with no gate and no exemption', () => {
    expect(countUnpausedLoopFiles('Animated.loop(Animated.timing(v, cfg)).start();')).toBe(1);
  });

  it('accepts a loop gated in its own effect', () => {
    const src = [
      'const ambient = useAmbientActive();',
      'useEffect(() => { if (!ambient) return; Animated.loop(x).start(); }, [ambient]);',
    ].join('\n');
    expect(countUnpausedLoopFiles(src)).toBe(0);
  });

  it('flags a file that imports the hook but leaves a second loop ungated (Codex, #291)', () => {
    const src = [
      "import { useAmbientActive } from '@/hooks/useAmbientActive';",
      'const ambient = useAmbientActive();',
      'useEffect(() => { if (!ambient) return; Animated.loop(x).start(); }, [ambient]);',
      'useEffect(() => { Animated.loop(y).start(); }, []);',
    ].join('\n');
    expect(countUnpausedLoopFiles(src)).toBe(1);
  });

  it('accepts a loop marked ambient-exempt just above it', () => {
    const src = '// ambient-exempt: busy spinner\nconst l = Animated.loop(x);';
    expect(countUnpausedLoopFiles(src)).toBe(0);
  });

  it('ignores a loop mentioned only in a comment', () => {
    expect(countUnpausedLoopFiles('// we used Animated.loop( here once')).toBe(0);
  });
});
