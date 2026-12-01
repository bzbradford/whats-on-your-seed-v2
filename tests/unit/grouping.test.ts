import { describe, expect, it } from 'vitest';
import {
  groupRows,
  listedRows,
  moaGroupKey,
  NO_MOA_KEY,
  pageSections,
  sectionPage,
} from '../../src/lib/grouping';
import { slug } from '../../src/lib/format';
import { compareMoaCodes } from '../../src/lib/product-facts';
import { fixtureCatalog } from './fixtures';

const reference = fixtureCatalog().ingredient_reference;

type Row = { name: string; tags: string[] };
const rows: Row[] = [
  { name: 'a', tags: ['x', 'y'] },
  { name: 'b', tags: ['y'] },
  { name: 'c', tags: [] },
  { name: 'd', tags: ['x', 'x'] },
];
const byTag = (r: Row) =>
  r.tags.length
    ? r.tags.map((t) => ({ key: t, label: t.toUpperCase(), rank: 0 }))
    : [{ key: 'none', label: 'None', rank: 1 }];

describe('groupRows', () => {
  it('keeps row order in sections, lists a row under each of its keys (once each)', () => {
    const sections = groupRows(rows, byTag, 'tag');
    expect(sections.map((s) => [s.id, s.label, s.items.map((r) => r.name)])).toEqual([
      ['tag-x', 'X', ['a', 'd']],
      ['tag-y', 'Y', ['a', 'b']],
      ['tag-none', 'None', ['c']],
    ]);
    expect(sections.map((s) => s.count)).toEqual([2, 2, 1]);
    expect(listedRows(sections)).toBe(5);
  });

  it('orders by rank, then by `sort` with the given comparison', () => {
    const codes = ['11', '3', 'M01', '1'];
    const sections = groupRows(
      codes,
      (c) => [{ key: c, label: 'Group ' + c, rank: 0, sort: c }],
      'g',
      compareMoaCodes,
    );
    expect(sections.map((s) => s.key)).toEqual(['1', '3', '11', 'M01']);
    expect(slug('FRAC 3 · DMI')).toBe('frac-3-dmi');
  });

  it('ids are unique: keys differing only in punctuation are numbered; no letters reads x', () => {
    const sections = groupRows(['a.b', 'a-b', '…'], (k) => [{ key: k, label: k, rank: 0 }], 'g');
    expect(sections.map((s) => s.id).sort()).toEqual(['g-a-b', 'g-a-b-2', 'g-x']);
  });

  it('MOA keys: FRAC then IRAC, the shared label, "none" after them', () => {
    expect(moaGroupKey(reference, 'irac', '4A')).toEqual({
      key: 'irac-4A',
      label: 'IRAC 4A · Neonicotinoids',
      rank: 1,
      sort: '4A',
    });
    expect(moaGroupKey(reference, 'frac', '99', 'Made up').label).toBe('FRAC 99 · Made up');
    expect(moaGroupKey({}, 'frac', '99').label).toBe('FRAC 99');
    expect(NO_MOA_KEY.rank).toBe(2);
  });
});

describe('paging a grouped list', () => {
  const sections = groupRows(
    Array.from({ length: 12 }, (_, i) => i),
    (i) => [{ key: i < 7 ? 'a' : 'b', label: i < 7 ? 'A' : 'B', rank: 0 }],
    's',
  );

  it('pages the listed rows; a section split by a page repeats as continued', () => {
    const page = (n: number) =>
      pageSections(sections, n, 5).map((p) => [p.section.key, p.items, p.continued, p.index]);
    expect(page(1)).toEqual([['a', [0, 1, 2, 3, 4], false, 0]]);
    expect(page(2)).toEqual([
      ['a', [5, 6], true, 0],
      ['b', [7, 8, 9], false, 1],
    ]);
    expect(page(3)).toEqual([['b', [10, 11], true, 1]]);
    expect(page(4)).toEqual([]);
  });

  it('finds the page a section starts on', () => {
    expect(sectionPage(sections, 0, 5)).toBe(1);
    expect(sectionPage(sections, 1, 5)).toBe(2);
    expect(sectionPage(sections, 1, 7)).toBe(2);
    expect(sectionPage(sections, 1, 25)).toBe(1);
  });
});
