import { describe, expect, it } from 'vitest';
import { SORTS } from '../../src/lib/filters';
import { compareBase } from '../../src/lib/format';
import { INGREDIENT_SORTS } from '../../src/lib/ingredients';
import {
  ariaSort,
  byTextKey,
  columnSort,
  sortMark,
  sortOptions,
  type SortTable,
} from '../../src/lib/sorts';

type Key = 'size' | 'size-desc' | 'weight' | 'weight-asc' | 'added';
type Column = 'size' | 'weight';
const TABLE: SortTable<Key, Column> = {
  size: { label: 'Smallest first', column: 'size', reverse: 'size-desc' },
  'size-desc': { label: 'Largest first', column: 'size', reverse: 'size', descending: true },
  weight: { label: 'Heaviest first', column: 'weight', reverse: 'weight-asc', descending: true },
  'weight-asc': { label: 'Lightest first', column: 'weight', reverse: 'weight' },
  added: { label: 'Newest', column: null, reverse: 'added' },
};

describe('sort tables', () => {
  it('a column header applies its key, then toggles to the reverse and back', () => {
    expect(columnSort(TABLE, 'added', 'size')).toBe('size');
    expect(columnSort(TABLE, 'size', 'size')).toBe('size-desc');
    expect(columnSort(TABLE, 'size-desc', 'size')).toBe('size');
    expect(columnSort(TABLE, 'size', 'weight')).toBe('weight');
    expect(columnSort(TABLE, 'weight', 'weight')).toBe('weight-asc');
  });

  it('aria-sort follows `descending`; other columns read none', () => {
    expect(ariaSort(TABLE, 'size', 'size')).toBe('ascending');
    expect(ariaSort(TABLE, 'size-desc', 'size')).toBe('descending');
    expect(ariaSort(TABLE, 'weight', 'weight')).toBe('descending');
    expect(ariaSort(TABLE, 'weight-asc', 'weight')).toBe('ascending');
    expect(ariaSort(TABLE, 'added', 'size')).toBe('none');
  });

  it('the sort mark shows the direction, ↕ for a column not sorted by', () => {
    expect(sortMark(ariaSort(TABLE, 'size', 'size'))).toBe('▲');
    expect(sortMark(ariaSort(TABLE, 'weight', 'weight'))).toBe('▼');
    expect(sortMark(ariaSort(TABLE, 'size', 'weight'))).toBe('↕');
  });

  it('the Sort menu lists every order in table order', () => {
    expect(sortOptions(TABLE).map((o) => o.value)).toEqual(Object.keys(TABLE));
    expect(sortOptions(TABLE)[1]).toEqual({ value: 'size-desc', label: 'Largest first' });
  });

  it.each([
    ['Explore', SORTS],
    ['Ingredient guide', INGREDIENT_SORTS],
  ] as const)('%s: reverses pair up; column keys are their own first order', (_name, sorts) => {
    const table = sorts as SortTable<string, string>;
    for (const [key, sort] of Object.entries(table)) {
      expect(table[sort.reverse].reverse, key).toBe(key);
      expect(table[sort.reverse].column, key).toBe(sort.column);
      if (sort.column) expect(table[sort.column], key).toBeDefined();
      // Exactly one of a column's two orders reads as descending.
      if (sort.column) expect(!!sort.descending, key).toBe(!table[sort.reverse].descending);
    }
  });
});

describe('byTextKey', () => {
  type Row = { name: string; group: string };
  const rows: Row[] = [
    { name: 'b', group: 'Beta' },
    { name: 'a', group: '' },
    { name: 'c', group: 'alpha' },
    { name: 'd', group: 'Beta' },
  ];
  const byName = (x: Row, y: Row) => compareBase(x.name, y.name);

  it('empty values last in both directions; ties by the tie-break', () => {
    const up = [...rows].sort(byTextKey((r) => r.group, 1, byName));
    expect(up.map((r) => r.name)).toEqual(['c', 'b', 'd', 'a']);
    const down = [...rows].sort(byTextKey((r) => r.group, -1, byName));
    expect(down.map((r) => r.name)).toEqual(['b', 'd', 'c', 'a']);
  });

  it('takes the text order to use', () => {
    const items = [
      { name: 'x', group: 'Item 10' },
      { name: 'y', group: 'Item 2' },
    ];
    const tie = () => 0;
    expect([...items].sort(byTextKey((r) => r.group, 1, tie)).map((r) => r.name)).toEqual([
      'y',
      'x',
    ]);
    expect(
      [...items].sort(byTextKey((r) => r.group, 1, tie, compareBase)).map((r) => r.name),
    ).toEqual(['x', 'y']);
  });
});
