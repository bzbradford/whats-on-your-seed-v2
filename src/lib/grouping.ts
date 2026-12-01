// Group by (PLAN 4i): dividing a filtered, sorted list into headed sections, shared by
// Explore (products) and the Ingredient guide (ingredients). Framework-free.
//
// Rules, the same on both tabs:
//   - sections keep the rows' order, so the chosen sort applies within each section;
//   - a row with several values (a two-purpose ingredient, a product for several crops)
//     is listed under each of them; `listedRows` says how many rows that makes;
//   - sections come in a fixed order: by `rank` (0 for real values; "none" / "not
//     classified" buckets get higher ranks, so they come last), then by `sort` (FRAC /
//     IRAC codes in group order, `compareMoaCodes`; names A–Z).
// Explore pages through the listed rows (`pageSections`), repeating a section's heading
// at the top of a page as "(continued)".

import { compareBase, slug } from './format';
import { moaName, type ReferenceMap, type Scheme } from './product-facts';

/** One value a row is grouped under. */
export interface GroupKey {
  /** Unique within the grouping (also the element id's suffix, slugged). */
  key: string;
  label: string;
  /** 0 for real values; higher ranks ("none", "awaiting review") come after them. */
  rank: number;
  /** What sections of one rank are ordered by (default: the label, A–Z). */
  sort?: string;
}

export interface Section<T> {
  /**
   * Stable id for elements and keys: `<prefix>-<slugged key>` (`x` for a key with no
   * letters or digits), numbered from `-2` when keys differing only in punctuation share it.
   */
  id: string;
  key: string;
  label: string;
  /** Rows listed in the section (all of them, whichever page shows them). */
  count: number;
  items: T[];
  /** Sub-sections of the section (the guide's List view: trait proteins). */
  subsections?: Section<T>[];
}

/**
 * Divide rows into sections by the keys each row has (none: the row is left out; give
 * it a "none" key to keep it). `compare` orders the `sort` values within a rank.
 */
export function groupRows<T>(
  rows: readonly T[],
  keysOf: (row: T) => GroupKey[],
  prefix: string,
  compare: (a: string, b: string) => number = compareBase,
): Section<T>[] {
  const sections = new Map<string, { key: GroupKey; items: T[] }>();
  const ids = new Set<string>();
  for (const row of rows) {
    const seen = new Set<string>();
    for (const key of keysOf(row)) {
      if (seen.has(key.key)) continue;
      seen.add(key.key);
      let section = sections.get(key.key);
      if (!section) sections.set(key.key, (section = { key, items: [] }));
      section.items.push(row);
    }
  }
  return [...sections.values()]
    .sort(
      (a, b) =>
        a.key.rank - b.key.rank ||
        compare(a.key.sort ?? a.key.label, b.key.sort ?? b.key.label) ||
        compareBase(a.key.label, b.key.label),
    )
    .map(({ key, items }) => ({
      id: uniqueId(`${prefix}-${slug(key.key) || 'x'}`),
      key: key.key,
      label: key.label,
      count: items.length,
      items,
    }));

  function uniqueId(id: string): string {
    let unique = id;
    for (let n = 2; ids.has(unique); n++) unique = `${id}-${n}`;
    ids.add(unique);
    return unique;
  }
}

/** Rows listed across the sections (a row under two sections counts twice). */
export function listedRows(sections: readonly Section<unknown>[]): number {
  return sections.reduce((n, s) => n + s.count, 0);
}

/**
 * The key of a FRAC or IRAC group: "FRAC 3 · DMI" (the shared `moaLabel` wording), FRAC
 * before IRAC; group with `compare = compareMoaCodes` for codes in group order.
 * `fallbackName` names a group the reference doesn't.
 */
export function moaGroupKey(
  reference: ReferenceMap,
  scheme: Scheme,
  code: string,
  fallbackName = '',
): GroupKey {
  const name = moaName(reference, scheme, code) || fallbackName;
  const label = `${scheme.toUpperCase()} ${code}${name ? ' · ' + name : ''}`;
  return { key: `${scheme}-${code}`, label, rank: scheme === 'frac' ? 0 : 1, sort: code };
}

/** Rows without a FRAC or IRAC group (after the groups). */
export const NO_MOA_KEY: GroupKey = { key: 'none', label: 'No FRAC or IRAC group', rank: 2 };

/** A section as one page shows it: its heading repeats as "(continued)" on later pages. */
export interface PageSection<T> {
  section: Section<T>;
  /** Index of the section in the whole grouping. */
  index: number;
  items: T[];
  /** The section started on an earlier page. */
  continued: boolean;
}

/**
 * The part of the grouped list a page shows: the listed rows (in section order) are
 * paged `pageSize` at a time, so a page may end in one section and the next page start
 * in the middle of it (its heading then repeats as "(continued)").
 */
export function pageSections<T>(
  sections: readonly Section<T>[],
  page: number,
  pageSize: number,
): PageSection<T>[] {
  const start = (page - 1) * pageSize;
  const end = start + pageSize;
  const out: PageSection<T>[] = [];
  let offset = 0;
  sections.forEach((section, index) => {
    const from = Math.max(start - offset, 0);
    const to = Math.min(end - offset, section.count);
    if (from < to)
      out.push({ section, index, items: section.items.slice(from, to), continued: from > 0 });
    offset += section.count;
  });
  return out;
}

/** The page on which a section starts. */
export function sectionPage(
  sections: readonly Section<unknown>[],
  index: number,
  pageSize: number,
): number {
  const before = sections.slice(0, index).reduce((n, s) => n + s.count, 0);
  return Math.floor(before / pageSize) + 1;
}
