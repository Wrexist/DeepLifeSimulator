/**
 * An announcement body over Discord's 4,096-character embed limit is cut, not
 * refused.
 *
 * `renderAnnouncement` used to throw on an oversize body. The activity watcher
 * (`scripts/notify-github-hype.mjs`) builds its body from merged PR notes it
 * does not author, so one long PR (an 8,344-character body, workflow run
 * 48502991499) failed the scheduled "Discord release + activity watchers" job
 * on `main` every half hour. The body is now cut on a line or word boundary,
 * closed with an ellipsis and a link to the full text.
 */
type CopyModule = typeof import('../../discord/copy.mjs');
let copy: CopyModule;

beforeAll(async () => {
  copy = await import('../../discord/copy.mjs');
});

const LIMIT = 4096;
const length = (text: string) => [...text].length;

/** A bullet-list body like the watcher's, exactly `target` code points long. */
function bulletBody(target: number): string {
  const lines = ['A little peek at the next chapter of your DeepLife story…', ''];
  let n = 0;
  while (length(lines.join('\n')) < target) {
    n += 1;
    lines.push(`• Change number ${n} makes heirs, jobs and the market feel a little more alive.`);
  }
  let body = lines.join('\n');
  body = [...body].slice(0, target).join('');
  return body;
}

describe('renderAnnouncement with an oversize body', () => {
  it('fits an 8,344-character body under the limit instead of throwing', () => {
    const body = bulletBody(8344);
    expect(length(body)).toBe(8344);

    const payload = copy.renderAnnouncement({ title: 'What is new', body, moreUrl: 'https://example.com/pr/286' });
    const description = payload.embeds[0].description;

    expect(length(description)).toBeLessThanOrEqual(LIMIT);
    expect(description).toMatch(/…\n\n\[Read the rest\]\(https:\/\/example\.com\/pr\/286\)$/);
    // The kept text is an untouched prefix of the original, ending on a whole line.
    const kept = description.slice(0, description.indexOf('…\n\n[Read the rest]'));
    expect(body.startsWith(kept)).toBe(true);
    expect(body[kept.length]).toBe('\n');
  });

  it('links the public What\'s New page when no link is given', () => {
    const payload = copy.renderAnnouncement({ title: 'What is new', body: bulletBody(8344) });
    expect(payload.embeds[0].description).toContain(`(${copy.LINKS.whatsNew})`);
    expect(length(payload.embeds[0].description)).toBeLessThanOrEqual(LIMIT);
  });

  it('cuts on a word boundary when there is no usable line break', () => {
    const body = 'word '.repeat(2000).trim();
    const description = copy.renderAnnouncement({ title: 't', body }).embeds[0].description;
    const kept = description.slice(0, description.indexOf('…'));
    expect(length(description)).toBeLessThanOrEqual(LIMIT);
    expect(kept.endsWith('word')).toBe(true);
    expect(body[kept.length]).toBe(' ');
  });

  it('counts code points, so emoji near the limit cannot push it over', () => {
    const body = '🎉 '.repeat(3000).trim();
    const description = copy.renderAnnouncement({ title: 't', body }).embeds[0].description;
    expect(length(description)).toBeLessThanOrEqual(LIMIT);
  });

  it('leaves a body that already fits untouched', () => {
    const body = bulletBody(LIMIT);
    expect(copy.renderAnnouncement({ title: 't', body }).embeds[0].description).toBe(body.trim());
  });

  it('still refuses an empty or over-long title', () => {
    expect(() => copy.renderAnnouncement({ title: '', body: 'x' })).toThrow(/needs a title/);
    expect(() => copy.renderAnnouncement({ title: 'x'.repeat(300), body: 'x' })).toThrow(/Discord allows 256/);
  });
});
