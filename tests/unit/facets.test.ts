import { describe, expect, it } from 'vitest';
import {
  allChosen,
  countFacets,
  emptyFacetCounts,
  inOrder,
  keepValid,
  matchesFacets,
  searchChipLabel,
  toggleValues,
  valueChips,
  withoutValue,
  type FacetModel,
} from '../../src/lib/facets';
import { norm } from '../../src/lib/format';

type Fruit = { name: string; colors: string[]; size: string };
type Field = 'colors' | 'size';
type State = { query: string; colors: string[]; size: string[] };

const fruits: Fruit[] = [
  { name: 'apple', colors: ['red', 'green'], size: 'm' },
  { name: 'cherry', colors: ['red'], size: 's' },
  { name: 'lime', colors: ['green'], size: 's' },
  { name: 'melon', colors: ['green', 'yellow'], size: 'l' },
];
const model: FacetModel<Fruit, Field> = {
  fields: ['colors', 'size'],
  values: (f, field) => (field === 'colors' ? f.colors : [f.size]),
};
const state = (over: Partial<State> = {}): State => ({ query: '', colors: [], size: [], ...over });
const names = (s: State) => fruits.filter((f) => matchesFacets(model, f, s)).map((f) => f.name);

describe('matchesFacets', () => {
  it('empty lists do not filter; any of a list, all of the lists', () => {
    expect(names(state())).toEqual(['apple', 'cherry', 'lime', 'melon']);
    expect(names(state({ colors: ['red', 'yellow'] }))).toEqual(['apple', 'cherry', 'melon']);
    expect(names(state({ colors: ['green'], size: ['s'] }))).toEqual(['lime']);
    expect(names(state({ colors: ['blue'] }))).toEqual([]);
  });

  it('an identity lets other spellings of a value match', () => {
    const loose: FacetModel<Fruit, Field> = { ...model, identity: (_field, v) => norm(v) };
    expect(
      fruits.filter((f) => matchesFacets(loose, f, state({ colors: [' RED '] }))),
    ).toHaveLength(2);
    expect(
      fruits.filter((f) => matchesFacets(model, f, state({ colors: [' RED '] }))),
    ).toHaveLength(0);
  });
});

describe('countFacets', () => {
  const matches = (f: Fruit, s: State) => f.name.includes(s.query) && matchesFacets(model, f, s);

  it('counts each option with the other filters applied and its own ignored', () => {
    const counts = countFacets(model, fruits, state({ colors: ['red'] }), matches);
    // Colors ignore their own choice: every fruit counts.
    expect(Object.fromEntries(counts.colors)).toEqual({ red: 2, green: 3, yellow: 1 });
    // Sizes are counted among the red fruits.
    expect(Object.fromEntries(counts.size)).toEqual({ m: 1, s: 1 });
  });

  it('applies the rest of the test (the search) to every count; a value counts once', () => {
    const doubled: FacetModel<Fruit, Field> = {
      ...model,
      values: (f, field) => [...model.values(f, field), ...model.values(f, field)],
    };
    const counts = countFacets(doubled, fruits, state({ query: 'm' }), matches);
    expect(Object.fromEntries(counts.colors)).toEqual({ green: 2, yellow: 1 });
  });

  it('empty counts for an invalid state', () => {
    const empty = emptyFacetCounts<Field>(['colors', 'size']);
    expect(empty.colors.size + empty.size.size).toBe(0);
  });
});

describe('choosing values', () => {
  it('allChosen: every value chosen; none given is false', () => {
    expect(allChosen(['a', 'b'], ['a'])).toBe(true);
    expect(allChosen(['a'], ['a', 'b'])).toBe(false);
    expect(allChosen(['a'], [])).toBe(false);
  });

  it('inOrder: option order, unknown values last in their order', () => {
    expect(inOrder(['z', 'c', 'a', 'y'], ['a', 'b', 'c'])).toEqual(['a', 'c', 'z', 'y']);
  });

  it('toggleValues adds in option order, removes when all are chosen, ignores none', () => {
    const order = ['red', 'green', 'yellow'];
    let s = toggleValues(state({ colors: ['yellow'] }), 'colors', ['red'], order);
    expect(s.colors).toEqual(['red', 'yellow']);
    s = toggleValues(s, 'colors', ['red', 'green'], order);
    expect(s.colors).toEqual(['red', 'green', 'yellow']);
    s = toggleValues(s, 'colors', ['red', 'green'], order);
    expect(s.colors).toEqual(['yellow']);
    expect(toggleValues(s, 'colors', [])).toBe(s);
    expect(s.query).toBe('');
  });

  it('keepValid drops values the options no longer have; other fields untouched', () => {
    const s = keepValid(state({ query: 'q', colors: ['red', 'gone'], size: ['s'] }), ['colors'], {
      colors: ['red'],
    });
    expect(s).toEqual({ query: 'q', colors: ['red'], size: ['s'] });
  });

  it('withoutValue clears one value', () => {
    expect(withoutValue(state({ colors: ['red', 'green'] }), 'colors', 'red').colors).toEqual([
      'green',
    ]);
  });
});

describe('chips', () => {
  it('a chip per value in field order; empty labels left out', () => {
    const chips = valueChips(
      state({ colors: ['red', 'green'], size: ['s'] }),
      ['size', 'colors'],
      (field, value) => (value === 'green' ? '' : `${field}: ${value}`),
    );
    expect(chips).toEqual([
      { label: 'size: s', key: { field: 'size', value: 's' } },
      { label: 'colors: red', key: { field: 'colors', value: 'red' } },
    ]);
  });

  it('the search chip quotes the trimmed search', () => {
    expect(searchChipLabel('  thiram ')).toBe('Search: “thiram”');
    expect(searchChipLabel('   ')).toBe('');
  });
});
