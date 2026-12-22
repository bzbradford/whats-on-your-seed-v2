import { describe, expect, it } from 'vitest';
import {
  capitalize,
  numberWord,
  scopeSitesText,
  count,
  cropFamilies,
  fmt,
  localDate,
  norm,
  searchText,
  safeUrl,
  shortSite,
  slug,
  aToZ,
  compareBase,
  compareText,
} from '../../src/lib/format';

describe('counts in prose', () => {
  it('searchText: norm, with typographic apostrophes, quotes and hyphens as plain ones', () => {
    expect(searchText('  Monsanto’s  YieldGard ')).toBe("monsanto's yieldgard");
    expect(searchText('Metalaxyl‑M 100–1508 −')).toBe('metalaxyl-m 100-1508 -');
    expect(searchText('“Bt”')).toBe('"bt"');
    expect(norm('Monsanto’s')).toBe('monsanto’s');
  });

  it('spells small counts and states the scope size', () => {
    expect(numberWord(4)).toBe('four');
    expect(numberWord(12)).toBe('12');
    expect(capitalize(numberWord(4))).toBe('Four');
    expect(scopeSitesText(14)).toBe('14 seed-treatment sites');
    expect(scopeSitesText(0)).toBe('Seed-treatment sites');
  });
});

describe('format helpers', () => {
  it('norm trims, collapses whitespace and lowercases', () => {
    expect(norm('  Metalaxyl-M \n  Seed ')).toBe('metalaxyl-m seed');
    expect(norm(null)).toBe('');
  });

  it('fmt uses only the calendar date, so UTC timestamps never shift a day', () => {
    expect(fmt('2026-09-21')).toBe('Sep 21, 2026');
    expect(fmt('2026-11-25T23:59:00-08:00')).toBe('Nov 25, 2026');
    expect(fmt(null)).toBe('Not supplied');
    expect(fmt('')).toBe('Not supplied');
  });

  it('localDate is the America/Chicago calendar date', () => {
    expect(localDate(new Date('2026-11-26T03:00:00Z'))).toBe('2026-11-25');
    expect(localDate(new Date('2026-11-26T07:00:00Z'))).toBe('2026-11-26');
  });

  it('count pluralises, including irregular plurals', () => {
    expect(count(1, 'product')).toBe('1 product');
    expect(count(0, 'product')).toBe('0 products');
    expect(count(2, 'match', 'matches')).toBe('2 matches');
    expect(count(1880, 'record')).toBe('1,880 records');
  });

  it('cropFamilies groups site variants for compact displays', () => {
    expect(
      cropFamilies([
        'Barley (seed treatment)',
        'Corn (field) (seed treatment)',
        'Corn (seed treatment)',
        'Cotton (acid delinted) (seed treatment)',
        'Cotton Seed (Fuzzy) (seed treatment)',
        'Soybeans, Edible (Seed and Pod Vegetable) (seed treatment)',
        'Small grains (seed treatment)',
      ]),
    ).toEqual(['Barley', 'Corn', 'Cotton', 'Soybeans', 'Small grains']);
  });

  it('shortSite drops the seed-treatment suffix', () => {
    expect(shortSite('Corn (field) (seed treatment)')).toBe('Corn (field)');
  });

  it('safeUrl only allows https', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('#');
    expect(safeUrl('http://example.com/')).toBe('#');
    expect(safeUrl(undefined)).toBe('#');
    expect(safeUrl('https://www3.epa.gov/x.pdf')).toBe('https://www3.epa.gov/x.pdf');
  });
});

describe('slug', () => {
  it.each([
    ['Corn (field)', 'corn-field'],
    ['Soybeans, Edible (Seed and Pod Vegetable)', 'soybeans-edible-seed-and-pod-vegetable'],
    ['Syngenta Crop Protection, Llc', 'syngenta-crop-protection-llc'],
    ['NOT_SUPPLIED', 'not-supplied'],
    ['FRAC 3 · DMI', 'frac-3-dmi'],
    ['Café', 'cafe'],
    ['  --  ', ''],
  ])('%j -> %j', (value, expected) => expect(slug(value)).toBe(expected));
});

describe('text order', () => {
  it('compareText reads digits by value; compareBase character by character', () => {
    expect(['Product 10', 'Product 2'].sort(compareText)).toEqual(['Product 2', 'Product 10']);
    expect(['Product 2', 'Product 10'].sort(compareBase)).toEqual(['Product 10', 'Product 2']);
  });

  it('aToZ: distinct values, A–Z ignoring case', () => {
    expect(aToZ(['b', 'AMVAC', 'Aceto', 'b'])).toEqual(['Aceto', 'AMVAC', 'b']);
  });
});
