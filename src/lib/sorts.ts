// Sort orders and sortable List column headers, shared by Explore (`filters.ts` SORTS)
// and the Ingredient guide (`ingredients.ts` INGREDIENT_SORTS). Framework-free.
//
// Each order names the List column that shows it (null: menu only) and its reverse, so
// a column header toggles between a key and its reverse; `descending` marks the orders
// that read as descending for `aria-sort` ("Z–A", "most severe first", "most products
// first").

import { compareText } from './format';

export interface SortDef<K extends string, C extends string> {
  label: string;
  column: C | null;
  reverse: K;
  descending?: true;
}

export type SortTable<K extends string, C extends string> = { readonly [Key in K]: SortDef<K, C> };

/** The sort a column header applies: its first key, or the reverse if already sorted by it. */
export function columnSort<K extends string, C extends K>(
  sorts: SortTable<K, C>,
  current: K,
  column: C,
): K {
  return sorts[current].column === column ? sorts[current].reverse : column;
}

/** aria-sort of a List column header. */
export function ariaSort<K extends string, C extends string>(
  sorts: SortTable<K, C>,
  current: K,
  column: C,
): 'ascending' | 'descending' | 'none' {
  const sort = sorts[current];
  if (sort.column !== column) return 'none';
  return sort.descending ? 'descending' : 'ascending';
}

/** The Sort menu's options, in table order. */
export function sortOptions<K extends string>(sorts: { readonly [Key in K]: { label: string } }): {
  value: K;
  label: string;
}[] {
  return (Object.keys(sorts) as K[]).map((value) => ({ value, label: sorts[value].label }));
}

/**
 * Compare by a text key, empty values last whichever the direction, ties by `tie`.
 * `compare` is the text order (default `compareText`).
 */
export function byTextKey<T>(
  key: (item: T) => string,
  dir: 1 | -1,
  tie: (a: T, b: T) => number,
  compare: (a: string, b: string) => number = compareText,
): (a: T, b: T) => number {
  return (a, b) => {
    const x = key(a);
    const y = key(b);
    if (!x !== !y) return x ? -1 : 1;
    return dir * compare(x, y) || tie(a, b);
  };
}

/** A column header's sort mark: ▲ ascending, ▼ descending, ↕ sortable but not sorted. */
export function sortMark(dir: 'ascending' | 'descending' | 'none'): '▲' | '▼' | '↕' {
  return dir === 'ascending' ? '▲' : dir === 'descending' ? '▼' : '↕';
}
