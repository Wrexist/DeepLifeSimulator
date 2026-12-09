/**
 * UX-4: `t()` returns the KEY when a translation is missing, so a typo or an
 * unadded key ships as raw text ("game.noPerks" under "No Active Perks").
 * Every literal `t('…')` key in app/ and components/ must resolve in en.ts.
 */
import fs from 'fs';
import path from 'path';
import en from '@/utils/locales/en';

const ROOT = path.join(__dirname, '../..');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
      walk(full, out);
    } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function resolve(key: string): unknown {
  let value: unknown = en;
  for (const part of key.split('.')) {
    if (value && typeof value === 'object' && part in value) {
      value = (value as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return value;
}

describe('translation keys', () => {
  it('every literal t() key in app/ and components/ resolves to a string in en.ts', () => {
    const files = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'components'))];
    const missing: string[] = [];
    let seen = 0;
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      for (const match of src.matchAll(/\bt\(\s*['"]([a-zA-Z][\w]*(?:\.[\w]+)+)['"]\s*[,)]/g)) {
        seen++;
        if (typeof resolve(match[1]) !== 'string') {
          missing.push(`${path.relative(ROOT, file)}: ${match[1]}`);
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(missing).toEqual([]);
  });

  it('game.noPerks has real copy', () => {
    expect(typeof resolve('game.noPerks')).toBe('string');
  });
});
