// Products tab: search, filters, sort, pagination, applied-filter summary.
// Ported from legacy `render()`; semantics (token search over a haystack, exact
// site matching, signal "None reported" vs "Not supplied", date range) unchanged.

import { fmt, localDate, norm, s, shortSite } from './format';
import { compareMoaCodes, moaGroups, ref, signalKey, type ReferenceMap } from './product-facts';
import type { Catalog, Product } from './types';

export const PAGE_SIZE = 25;

/**
 * Result orders. Each list column sorts by a key and its reverse (`-desc` / `-asc`);
 * the Sort menu offers all of them. `name` and `updated` are the legacy options.
 */
export const SORTS = {
  name: { label: 'Product name A–Z', column: 'name', reverse: 'name-desc' },
  'name-desc': { label: 'Product name Z–A', column: 'name', reverse: 'name' },
  updated: { label: 'Status date, newest', column: null, reverse: 'updated-asc' },
  'updated-asc': { label: 'Status date, oldest', column: null, reverse: 'updated' },
  registrant: { label: 'Registrant A–Z', column: null, reverse: 'registrant-desc' },
  'registrant-desc': { label: 'Registrant Z–A', column: null, reverse: 'registrant' },
  ingredient: { label: 'Active ingredient A–Z', column: 'ingredient', reverse: 'ingredient-desc' },
  'ingredient-desc': {
    label: 'Active ingredient Z–A',
    column: 'ingredient',
    reverse: 'ingredient',
  },
  purpose: { label: 'Purpose A–Z', column: 'purpose', reverse: 'purpose-desc' },
  'purpose-desc': { label: 'Purpose Z–A', column: 'purpose', reverse: 'purpose' },
  signal: { label: 'Signal word, most severe first', column: 'signal', reverse: 'signal-asc' },
  'signal-asc': { label: 'Signal word, least severe first', column: 'signal', reverse: 'signal' },
} as const;

export type SortKey = keyof typeof SORTS;
export type SortColumn = 'name' | 'ingredient' | 'purpose' | 'signal';

/** The sort a column header applies: its first key, or the reverse if already sorted by it. */
export function columnSort(current: SortKey, column: SortColumn): SortKey {
  if (SORTS[current].column === column) return SORTS[current].reverse;
  return column;
}

/** aria-sort for a list column header. */
export function ariaSort(
  current: SortKey,
  column: SortColumn,
): 'ascending' | 'descending' | 'none' {
  if (SORTS[current].column !== column) return 'none';
  // Severity: "most severe first" reads as descending.
  if (column === 'signal') return current === 'signal' ? 'descending' : 'ascending';
  return current.endsWith('-desc') ? 'descending' : 'ascending';
}

const SIGNAL_RANK: Record<string, number> = {
  DANGER: 0,
  WARNING: 1,
  CAUTION: 2,
  NONE: 3,
  NOT_SUPPLIED: 4,
};

const firstIngredient = (p: Product) =>
  p.ingredients.map((a) => a.name.toLowerCase()).sort()[0] ?? '';
export type RupFilter = '' | 'yes' | 'no' | 'unknown';
export type QualityFilter = '' | 'verified' | 'base-linked' | 'needs-review';

export interface Filters {
  query: string;
  /** An active ingredient (as named in the records or the reference; matched by `norm`). */
  ingredient: string;
  sites: string[];
  purpose: string;
  technology: string;
  manufacturer: string;
  quality: QualityFilter;
  frac: string;
  irac: string;
  /** '' | 'DANGER' | 'WARNING' | 'CAUTION' | 'NONE' | 'NOT_SUPPLIED' */
  signal: string;
  rup: RupFilter;
  /** YYYY-MM-DD or '' */
  start: string;
  end: string;
  sort: SortKey;
}

/** Default end date: the catalog's import cutoff, else today (America/Chicago). */
export function defaultEnd(catalog: Pick<Catalog, 'meta'>, today = localDate()): string {
  return catalog.meta.status_date_end || today;
}

/** Filters after "Clear filters": everything blank except the end date. Sort is kept. */
export function resetFilters(
  current: Pick<Filters, 'sort'>,
  catalog: Pick<Catalog, 'meta'>,
  today = localDate(),
): Filters {
  return {
    query: '',
    ingredient: '',
    sites: [],
    purpose: '',
    technology: '',
    manufacturer: '',
    quality: '',
    frac: '',
    irac: '',
    signal: '',
    rup: '',
    start: '',
    end: defaultEnd(catalog, today),
    sort: current.sort,
  };
}

export function emptyFilters(): Filters {
  return resetFilters({ sort: 'name' }, { meta: {} as Catalog['meta'] }, '');
}

/** Start after end is invalid (both must be set). */
export function invalidDateRange(f: Pick<Filters, 'start' | 'end'>): boolean {
  return !!(f.start && f.end && f.start > f.end);
}

export const DATE_ERROR = 'Start date must be on or before the end date.';

const haystacks = new WeakMap<Product, string>();

/** Lowercased text searched by the product search box. */
export function haystack(reference: ReferenceMap, p: Product): string {
  let hay = haystacks.get(p);
  if (hay === undefined) {
    hay = [
      p.name,
      p.name_raw || '',
      p.registration_number,
      p.registrant,
      p.registrant_raw || '',
      p.alternate_names_raw || '',
      ...(p.aliases || []),
      ...p.ingredients.flatMap((a) => [a.name, ...(ref(reference, a).synonyms || [])]),
      ...p.ingredients.map((a) => ref(reference, a).group),
    ]
      .join(' ')
      .toLowerCase();
    haystacks.set(p, hay);
  }
  return hay;
}

/** Every whitespace-separated term of the (normalised) query must appear in the haystack. */
export function matchesQuery(hay: string, query: string): boolean {
  const q = norm(query);
  return !q || q.split(/\s+/).every((t) => hay.includes(t));
}

export function matchesFilters(catalog: Catalog, p: Product, f: Filters): boolean {
  const reference = catalog.ingredient_reference || {};
  const { frac, irac, signal, rup, sites, purpose, technology, manufacturer, start, end } = f;
  const q = f.quality;
  const ingredient = f.ingredient ? norm(f.ingredient) : '';
  return (
    (!ingredient || p.ingredients.some((a) => norm(a.name) === ingredient)) &&
    (!frac || moaGroups(reference, p, 'frac').includes(frac)) &&
    (!irac || moaGroups(reference, p, 'irac').includes(irac)) &&
    (!signal || signalKey(p) === signal) &&
    (!rup ||
      (rup === 'yes'
        ? p.safety?.restricted_use === true
        : rup === 'no'
          ? p.safety?.restricted_use === false
          : p.safety?.restricted_use == null)) &&
    matchesQuery(haystack(reference, p), f.query) &&
    (!sites.length || sites.some((site) => p.sites.includes(site))) &&
    (!purpose || p.purposes.includes(purpose)) &&
    (!technology || p.pesticide_type === technology) &&
    (!manufacturer || p.registrant === manufacturer) &&
    // "Missing ingredients or percentages" matches only records with gaps (missing or
    // partial). Base-linked distributor records have complete ingredients from their base
    // registration and their own option; legacy included them here (PLAN.md 3c).
    (!q ||
      (q === 'verified'
        ? p.ingredient_quality === 'verified'
        : q === 'base-linked'
          ? p.ingredient_quality === 'base-linked'
          : p.ingredient_quality === 'missing' || p.ingredient_quality === 'partial')) &&
    (!start || !!(p.status_date && p.status_date >= start)) &&
    (!end || !!(p.status_date && p.status_date <= end))
  );
}

export function sortProducts(products: Product[], sort: SortKey): Product[] {
  const byName = (a: Product, b: Product) => a.name.localeCompare(b.name);
  /** Compare by a text key; empty values always last; ties by name. */
  const byText = (key: (p: Product) => string, dir: 1 | -1) => (a: Product, b: Product) => {
    const x = key(a);
    const y = key(b);
    if (!x !== !y) return x ? -1 : 1;
    return dir * x.localeCompare(y) || byName(a, b);
  };
  const signal = (dir: 1 | -1) => (a: Product, b: Product) =>
    dir * (SIGNAL_RANK[signalKey(a)] - SIGNAL_RANK[signalKey(b)]) || byName(a, b);
  const compare: Record<SortKey, (a: Product, b: Product) => number> = {
    name: byName,
    'name-desc': (a, b) => byName(b, a),
    // Legacy order: newest status date first; no tie-break (stable).
    updated: (a, b) => (b.status_date || '').localeCompare(a.status_date || ''),
    'updated-asc': byText((p) => p.status_date, 1),
    registrant: byText((p) => p.registrant, 1),
    'registrant-desc': byText((p) => p.registrant, -1),
    ingredient: byText(firstIngredient, 1),
    'ingredient-desc': byText(firstIngredient, -1),
    purpose: byText((p) => p.purposes.join(', '), 1),
    'purpose-desc': byText((p) => p.purposes.join(', '), -1),
    signal: signal(1),
    'signal-asc': signal(-1),
  };
  return products.sort(compare[sort] ?? byName);
}

export interface FilterResult {
  invalidDates: boolean;
  products: Product[];
}

/** Filter and sort the catalog. An invalid date range yields no products. */
export function filterProducts(catalog: Catalog, f: Filters): FilterResult {
  if (invalidDateRange(f)) return { invalidDates: true, products: [] };
  const products = catalog.products.filter((p) => matchesFilters(catalog, p, f));
  return { invalidDates: false, products: sortProducts(products, f.sort) };
}

export function countText(result: FilterResult): string {
  if (result.invalidDates) return 'Check your dates';
  const n = result.products.length;
  return `${n} product${s(n)}`;
}

export function siteSummary(sites: string[]): string {
  return sites.length
    ? `${sites.length} site${s(sites.length)} selected`
    : 'All 14 seed-treatment sites';
}

export const QUALITY_LABELS: Record<Exclude<QualityFilter, ''>, string> = {
  verified: 'EPA row · complete percentages',
  'base-linked': 'Related base formulation',
  'needs-review': 'Missing ingredients or percentages',
};

/** Option labels of the restricted-use filter, reused by its chip. */
export const RUP_LABELS: Record<Exclude<RupFilter, ''>, string> = {
  yes: 'Yes',
  no: 'No',
  unknown: 'Not supplied',
};

/** Which filter a chip clears: a field, one site, or the date range. */
export type ChipKey =
  | {
      field:
        | 'query'
        | 'ingredient'
        | 'purpose'
        | 'technology'
        | 'manufacturer'
        | 'frac'
        | 'irac'
        | 'signal'
        | 'rup'
        | 'quality';
    }
  | { site: string }
  | { dates: true };

export interface AppliedChip {
  label: string;
  key: ChipKey;
}

/**
 * Applied-filter summary, in display order: search, sites, then the select filters,
 * then the date range (only when it differs from the default: blank start, end at the
 * import cutoff `defaultEndDate`).
 */
export function appliedFilters(f: Filters, defaultEndDate = ''): AppliedChip[] {
  const chips: AppliedChip[] = [];
  const add = (label: string, key: ChipKey) => label && chips.push({ label, key });
  const q = f.query.trim();
  if (q) add(`Search: “${q}”`, { field: 'query' });
  if (f.ingredient) add('Ingredient: ' + f.ingredient, { field: 'ingredient' });
  for (const site of f.sites) add(shortSite(site), { site });
  add(f.purpose, { field: 'purpose' });
  add(f.technology, { field: 'technology' });
  add(f.manufacturer, { field: 'manufacturer' });
  if (f.frac) add('FRAC ' + f.frac, { field: 'frac' });
  if (f.irac) add('IRAC ' + f.irac, { field: 'irac' });
  if (f.signal)
    add(
      'Signal: ' +
        (f.signal === 'NONE'
          ? 'None reported'
          : f.signal === 'NOT_SUPPLIED'
            ? 'Not supplied'
            : f.signal),
      { field: 'signal' },
    );
  if (f.rup) add('Restricted-use flag: ' + RUP_LABELS[f.rup], { field: 'rup' });
  if (f.quality) add(QUALITY_LABELS[f.quality], { field: 'quality' });
  const endChanged = f.end !== defaultEndDate;
  if (f.start || endChanged) {
    const label =
      f.start && f.end
        ? `Status date: ${fmt(f.start)} – ${fmt(f.end)}`
        : f.start
          ? `Status date: from ${fmt(f.start)}`
          : f.end
            ? `Status date: to ${fmt(f.end)}`
            : 'Status date: no end date';
    add(label, { dates: true });
  }
  return chips;
}

/** Filters with one chip's filter cleared (dates go back to their defaults). */
export function clearChip(f: Filters, key: ChipKey, defaultEndDate: string): Filters {
  if ('site' in key) return { ...f, sites: f.sites.filter((x) => x !== key.site) };
  if ('dates' in key) return { ...f, start: '', end: defaultEndDate };
  return { ...f, [key.field]: '' };
}

export interface PageInfo {
  page: number;
  pages: number;
  start: number;
  end: number;
  label: string;
}

/** Clamp the page to the available range and describe it. */
export function pageInfo(total: number, requested: number): PageInfo {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requested, pages);
  const start = (page - 1) * PAGE_SIZE;
  const end = Math.min(page * PAGE_SIZE, total);
  return {
    page,
    pages,
    start,
    end,
    label: `${start + 1}–${end} of ${total} · Page ${page} of ${pages}`,
  };
}

export interface CategoryOptions {
  purpose: string[];
  technology: string[];
  frac: string[];
  irac: string[];
  manufacturer: string[];
}

/**
 * Filter options derived from the catalog: names A–Z ignoring case, FRAC / IRAC codes in
 * group order (`compareMoaCodes`).
 */
export function categoryOptions(catalog: Catalog): CategoryOptions {
  const reference = catalog.ingredient_reference || {};
  // Case-insensitive: cleaned names keep acronyms ("AMVAC" files under A, not before "Aceto").
  const uniq = (values: string[]) =>
    [...new Set(values)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  return {
    purpose: uniq(catalog.products.flatMap((p) => p.purposes)),
    technology: uniq(catalog.products.map((p) => p.pesticide_type).filter(Boolean)),
    frac: [...new Set(catalog.products.flatMap((p) => moaGroups(reference, p, 'frac')))].sort(
      compareMoaCodes,
    ),
    irac: [...new Set(catalog.products.flatMap((p) => moaGroups(reference, p, 'irac')))].sort(
      compareMoaCodes,
    ),
    manufacturer: uniq(catalog.products.map((p) => p.registrant)),
  };
}

/**
 * After the catalog is replaced, drop select values that no longer exist (the
 * legacy select lost them when its options were rebuilt).
 */
export function keepValidSelections(f: Filters, options: CategoryOptions): Filters {
  const keep = (value: string, list: string[]) => (list.includes(value) ? value : '');
  return {
    ...f,
    purpose: keep(f.purpose, options.purpose),
    technology: keep(f.technology, options.technology),
    frac: keep(f.frac, options.frac),
    irac: keep(f.irac, options.irac),
    manufacturer: keep(f.manufacturer, options.manufacturer),
  };
}

/** The filters that offer a choice list, and so get a count per option. */
export type Facet =
  | 'sites'
  | 'purpose'
  | 'technology'
  | 'manufacturer'
  | 'quality'
  | 'frac'
  | 'irac'
  | 'signal'
  | 'rup';

export type FacetCounts = Record<Facet, Map<string, number>>;

/** Each product's values for a facet (the option values it would match). */
function facetValues(reference: ReferenceMap, p: Product, facet: Facet): string[] {
  switch (facet) {
    case 'sites':
      return p.sites;
    case 'purpose':
      return p.purposes;
    case 'technology':
      return p.pesticide_type ? [p.pesticide_type] : [];
    case 'manufacturer':
      return [p.registrant];
    case 'frac':
    case 'irac':
      return moaGroups(reference, p, facet);
    case 'signal':
      return [signalKey(p)];
    case 'rup': {
      const r = p.safety?.restricted_use;
      return [r === true ? 'yes' : r === false ? 'no' : 'unknown'];
    }
    case 'quality': {
      const iq = p.ingredient_quality;
      return iq === 'verified' || iq === 'base-linked'
        ? [iq]
        : iq === 'missing' || iq === 'partial'
          ? ['needs-review']
          : [];
    }
  }
}

const FACETS: Facet[] = [
  'sites',
  'purpose',
  'technology',
  'manufacturer',
  'quality',
  'frac',
  'irac',
  'signal',
  'rup',
];

/**
 * How many products each option would show: every other filter applied, this facet's
 * own choice ignored (so picking a different option, or adding a site, is predictable).
 * Sites are an any-of list, so a site's count is what adding it alone would match.
 */
export function facetCounts(catalog: Catalog, f: Filters): FacetCounts {
  const reference = catalog.ingredient_reference || {};
  const counts = {} as FacetCounts;
  if (invalidDateRange(f)) {
    for (const facet of FACETS) counts[facet] = new Map();
    return counts;
  }
  for (const facet of FACETS) {
    const others: Filters = { ...f, [facet]: facet === 'sites' ? [] : '' };
    const tally = new Map<string, number>();
    for (const p of catalog.products) {
      if (!matchesFilters(catalog, p, others)) continue;
      for (const v of new Set(facetValues(reference, p, facet)))
        tally.set(v, (tally.get(v) ?? 0) + 1);
    }
    counts[facet] = tally;
  }
  return counts;
}
