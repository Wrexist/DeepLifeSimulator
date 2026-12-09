import fs from 'fs';
import path from 'path';

/**
 * SOC-5 (jury D3): genetics is not wired - nothing writes
 * `ChildInfo.geneticTraits` and nothing rolls a genetic trait into
 * `activeTraits` - so both "Genetic Traits" panels were always empty, and the
 * death screen computed an HeirGenerator preview it never rendered. The panels
 * are hidden and the dead call removed until genetics ships as a feature; the
 * lib code stays.
 */
const read = (rel: string): string =>
  fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
/** Source with comments removed - a note about the panel must not count as the panel. */
const code = (rel: string): string =>
  read(rel)
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('SOC-5 - the unwired genetics UI is hidden', () => {
  it('FamilyTab renders no Genetic Traits panel', () => {
    const src = code('components/FamilyTab.tsx');
    expect(src).not.toMatch(/Genetic Traits/);
    expect(src).not.toMatch(/geneticTraits/);
  });

  it('LegacyOverviewTab renders no Genetic Traits section', () => {
    const src = code('components/LegacyOverviewTab.tsx');
    expect(src).not.toMatch(/Genetic Traits/);
    expect(src).not.toMatch(/getTraitById/);
  });

  it('DeathPopup no longer runs the discarded HeirGenerator preview', () => {
    const src = code('components/DeathPopup.tsx');
    expect(src).not.toMatch(/HeirGenerator/);
    expect(src).not.toMatch(/heirGeneration/);
  });

  it('the genetics library is kept for a later, deliberate wiring', () => {
    expect(fs.existsSync(path.join(__dirname, '..', '..', 'lib/legacy/genetics.ts'))).toBe(true);
    expect(fs.existsSync(path.join(__dirname, '..', '..', 'lib/legacy/heirGeneration.ts'))).toBe(true);
  });
});
