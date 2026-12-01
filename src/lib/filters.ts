// Products tab: search, filters, sort, pagination, applied-filter summary.
// Ported from legacy `render()`; semantics (token search over a haystack, exact
// site matching, signal "None reported" vs "Not supplied", date range) unchanged.

import { compareText, cropFamily, fmt, localDate, norm, s, shortSite } from './format';
import { shortIngredientName } from './ingredient-names';
import {
  compareMoaCodes,
  moaGroups,
  moaLabel,
  ref,
  signalKey,
  SIGNAL_VALUES,
  type ReferenceMap,
} from './product-facts';
import type { ProductGroupBy } from './product-groups';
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

/** Values of the restricted-use filter (`unknown`: the flag isn't supplied). */
export const RUP_VALUES = ['yes', 'no', 'unknown'] as const;
export type RupFilter = (typeof RUP_VALUES)[number];
/** Values of the ingredient-data filter (`needs-review`: missing or partial ingredients). */
export const QUALITY_VALUES = ['verified', 'base-linked', 'needs-review'] as const;
export type QualityFilter = (typeof QUALITY_VALUES)[number];
/** Signal-word filter values, most severe first (`signalKey`). */
export { SIGNAL_VALUES };

/**
 * The filters that take a list of values: a product matches a filter when it has any of
 * its values, and must match every filter that has values (any-of within, all-of across).
 * An empty list doesn't filter.
 */
export type ListFilter =
  | 'ingredient'
  | 'sites'
  | 'purpose'
  | 'technology'
  | 'manufacturer'
  | 'quality'
  | 'frac'
  | 'irac'
  | 'signal'
  | 'rup';

export const LIST_FILTERS: readonly ListFilter[] = [
  'ingredient',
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

export interface Filters {
  query: string;
  /** Active ingredients, by display name (`ingredientDisplay`; matched by `norm`). */
  ingredient: string[];
  /** EPA seed-treatment sites, in catalog order. */
  sites: string[];
  purpose: string[];
  technology: string[];
  manufacturer: string[];
  quality: QualityFilter[];
  /** FRAC / IRAC group codes. */
  frac: string[];
  irac: string[];
  /** `SIGNAL_VALUES` */
  signal: string[];
  rup: RupFilter[];
  /** Leave out distributor products (EPA supplemental distributor registrations, `DP`). */
  hideDistributors: boolean;
  /** YYYY-MM-DD or '' */
  start: string;
  end: string;
  sort: SortKey;
  /** Sections of the results (`PRODUCT_GROUPS`); not a filter (Reset keeps it). */
  group: ProductGroupBy;
}

/** Default end date: the catalog's import cutoff, else today (America/Chicago). */
export function defaultEnd(catalog: Pick<Catalog, 'meta'>, today = localDate()): string {
  return catalog.meta.status_date_end || today;
}

/**
 * Filters after "Clear filters": everything blank except the end date. The sort and the
 * grouping are kept.
 */
export function resetFilters(
  current: Pick<Filters, 'sort'> & Partial<Pick<Filters, 'group'>>,
  catalog: Pick<Catalog, 'meta'>,
  today = localDate(),
): Filters {
  return {
    query: '',
    ingredient: [],
    hideDistributors: false,
    sites: [],
    purpose: [],
    technology: [],
    manufacturer: [],
    quality: [],
    frac: [],
    irac: [],
    signal: [],
    rup: [],
    start: '',
    end: defaultEnd(catalog, today),
    sort: current.sort,
    group: current.group ?? 'none',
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
      ...p.ingredients.flatMap((a) => [
        a.name,
        shortIngredientName(a.name),
        ...(ref(reference, a).synonyms || []),
      ]),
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
  const { start, end } = f;
  // Ingredients match on the identity the options and counts use, the display name
  // (`ingredientDisplay`), ignoring case and spacing, so spellings of one ingredient merge.
  const ingredients = new Set(f.ingredient.map((name) => norm(name)));
  return (
    (!ingredients.size ||
      p.ingredients.some((a) => ingredients.has(norm(ingredientDisplay(reference, a.name))))) &&
    (!f.hideDistributors || p.record_type !== 'DP') &&
    matchesQuery(haystack(reference, p), f.query) &&
    LIST_FILTERS.every((field) => {
      const wanted: readonly string[] = f[field];
      // Ingredients match by normalised display name (above).
      if (!wanted.length || field === 'ingredient') return true;
      const values = facetValues(reference, p, field);
      return wanted.some((v) => values.includes(v));
    }) &&
    (!start || !!(p.status_date && p.status_date >= start)) &&
    (!end || !!(p.status_date && p.status_date <= end))
  );
}

export function sortProducts(products: Product[], sort: SortKey): Product[] {
  const byName = (a: Product, b: Product) => compareText(a.name, b.name);
  /** Compare by a text key; empty values always last; ties by name. */
  const byText = (key: (p: Product) => string, dir: 1 | -1) => (a: Product, b: Product) => {
    const x = key(a);
    const y = key(b);
    if (!x !== !y) return x ? -1 : 1;
    return dir * compareText(x, y) || byName(a, b);
  };
  const signal = (dir: 1 | -1) => (a: Product, b: Product) =>
    dir * (SIGNAL_RANK[signalKey(a)] - SIGNAL_RANK[signalKey(b)]) || byName(a, b);
  const compare: Record<SortKey, (a: Product, b: Product) => number> = {
    name: byName,
    'name-desc': (a, b) => byName(b, a),
    // Legacy order: newest status date first; no tie-break (stable).
    updated: (a, b) => compareText(b.status_date || '', a.status_date || ''),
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

/**
 * What a closed multi-select shows: the "All …" label when nothing is chosen, the
 * choices when they fit (one, or two short ones), else "N selected".
 */
export function selectionSummary(labels: readonly string[], allLabel: string, room = 26): string {
  if (!labels.length) return allLabel;
  if (labels.length === 1) return labels[0];
  const joined = labels.join(', ');
  return labels.length === 2 && joined.length <= room ? joined : `${labels.length} selected`;
}

export const QUALITY_LABELS: Record<QualityFilter, string> = {
  verified: 'EPA row · complete percentages',
  'base-linked': 'Related base formulation',
  'needs-review': 'Missing ingredients or percentages',
};

/** Option labels of the restricted-use filter, reused by its chip. */
export const RUP_LABELS: Record<RupFilter, string> = {
  yes: 'Yes',
  no: 'No',
  unknown: 'Not supplied',
};

/** Option labels of the signal-word filter. */
export const SIGNAL_LABELS: Record<string, string> = {
  DANGER: 'DANGER',
  WARNING: 'WARNING',
  CAUTION: 'CAUTION',
  NONE: 'None reported by EPA',
  NOT_SUPPLIED: 'Not supplied / needs review',
};

/**
 * How a value reads in its filter's option list ("None reported by EPA"; FRAC / IRAC
 * codes with their group names from the reviewed reference, "4A · Neonicotinoids").
 */
export function optionLabel(
  field: ListFilter,
  value: string,
  reference: ReferenceMap = {},
): string {
  if (field === 'frac' || field === 'irac') return moaLabel(reference, field, value);
  if (field === 'signal') return SIGNAL_LABELS[value] ?? value;
  if (field === 'rup') return RUP_LABELS[value as RupFilter] ?? value;
  if (field === 'quality') return QUALITY_LABELS[value as QualityFilter] ?? value;
  if (field === 'ingredient') return shortIngredientName(value);
  return value;
}

/** How an applied value reads in the chip row ("FRAC 4", "Signal: DANGER", "Corn"). */
export function valueLabel(field: ListFilter, value: string): string {
  switch (field) {
    case 'sites':
      return shortSite(value);
    case 'frac':
      return 'FRAC ' + value;
    case 'irac':
      return 'IRAC ' + value;
    case 'ingredient':
      return 'Ingredient: ' + shortIngredientName(value);
    case 'signal':
      return (
        'Signal: ' +
        (value === 'NONE' ? 'None reported' : value === 'NOT_SUPPLIED' ? 'Not supplied' : value)
      );
    case 'rup':
      return 'Restricted-use flag: ' + (RUP_LABELS[value as RupFilter] ?? value);
    case 'quality':
      return QUALITY_LABELS[value as QualityFilter] ?? value;
    default:
      return value;
  }
}

/** Which filter a chip clears: the search, one value, the distributor toggle, or the dates. */
export type ChipKey =
  | { field: 'query' }
  | { field: ListFilter; value: string }
  | { distributors: true }
  | { dates: true };

export interface AppliedChip {
  label: string;
  key: ChipKey;
}

/** Chip order of the list filters (the sidebar's order, crops first). */
const CHIP_ORDER: readonly ListFilter[] = [
  'ingredient',
  'sites',
  'purpose',
  'technology',
  'manufacturer',
  'frac',
  'irac',
  'signal',
  'rup',
  'quality',
];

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
  for (const field of CHIP_ORDER)
    for (const value of f[field]) add(valueLabel(field, value), { field, value });
  if (f.hideDistributors) add('Distributor products hidden', { distributors: true });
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

/** Filters with one chip's filter or value cleared (dates go back to their defaults). */
export function clearChip(f: Filters, key: ChipKey, defaultEndDate: string): Filters {
  if ('dates' in key) return { ...f, start: '', end: defaultEndDate };
  if ('distributors' in key) return { ...f, hideDistributors: false };
  if ('value' in key) return { ...f, [key.field]: f[key.field].filter((x) => x !== key.value) };
  return { ...f, [key.field]: '' };
}

/**
 * Filters with a clicked tag's value(s) added to a list filter (when not all are chosen
 * yet) or removed (when they all are); a crop-family tag stands for all of its sites.
 * The list keeps the option order (`order`) for values that are options.
 */
export function toggleFilterValues(
  f: Filters,
  field: ListFilter,
  values: readonly string[],
  order: readonly string[] = [],
): Filters {
  const current: readonly string[] = f[field];
  if (!values.length) return f;
  const next = allChosen(current, values)
    ? current.filter((x) => !values.includes(x))
    : inOrder([...new Set([...current, ...values])], order);
  return { ...f, [field]: next };
}

/** Every one of `values` is chosen (none given: false). */
export function allChosen(chosen: readonly string[], values: readonly string[]): boolean {
  return values.length > 0 && values.every((v) => chosen.includes(v));
}

/** The catalog's sites in a crop family ("Corn": Corn, Corn (field), Corn (pop) …). */
export function familySites(sites: readonly string[], family: string): string[] {
  return sites.filter((site) => cropFamily(site) === family);
}

/** Values in option order (values that aren't options keep their place at the end). */
export function inOrder(values: readonly string[], order: readonly string[]): string[] {
  const rank = (v: string) => {
    const i = order.indexOf(v);
    return i < 0 ? order.length : i;
  };
  return [...values].sort((a, b) => rank(a) - rank(b));
}

export interface PageInfo {
  page: number;
  pages: number;
  start: number;
  end: number;
  label: string;
}

/**
 * Clamp the page to the available range and describe it. `unit` names what is counted
 * when it isn't products ("listings": a grouped list with products under several groups).
 */
export function pageInfo(total: number, requested: number, unit = ''): PageInfo {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requested, pages);
  const start = (page - 1) * PAGE_SIZE;
  const end = Math.min(page * PAGE_SIZE, total);
  return {
    page,
    pages,
    start,
    end,
    label: `${start + 1}–${end} of ${total.toLocaleString()}${unit ? ' ' + unit : ''} · Page ${page} of ${pages}`,
  };
}

export interface CategoryOptions {
  ingredient: string[];
  sites: string[];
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
    // By the short name the list shows ("Bt Cry1F (PHI8999)"), then the full name.
    ingredient: [
      ...new Set(
        catalog.products.flatMap((p) =>
          p.ingredients.map((a) => ingredientDisplay(reference, a.name)),
        ),
      ),
    ]
      .map((name) => ({ name, short: shortIngredientName(name) }))
      .sort(
        (a, b) =>
          a.short.localeCompare(b.short, 'en', { sensitivity: 'base' }) ||
          a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
      )
      .map((x) => x.name),
    sites: [...(catalog.scope?.sites ?? [])],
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

/** The choices of each list filter, in display order. */
export function filterOptions(options: CategoryOptions): Record<ListFilter, readonly string[]> {
  return { ...options, quality: QUALITY_VALUES, signal: SIGNAL_VALUES, rup: RUP_VALUES };
}

/**
 * After the catalog is replaced, drop chosen values that no longer exist (the legacy
 * select lost them when its options were rebuilt).
 */
export function keepValidSelections(f: Filters, options: CategoryOptions): Filters {
  const keep = (values: string[], list: readonly string[]) =>
    values.filter((v) => list.includes(v));
  return {
    ...f,
    ingredient: keep(f.ingredient, options.ingredient),
    sites: keep(f.sites, options.sites),
    purpose: keep(f.purpose, options.purpose),
    technology: keep(f.technology, options.technology),
    frac: keep(f.frac, options.frac),
    irac: keep(f.irac, options.irac),
    manufacturer: keep(f.manufacturer, options.manufacturer),
  };
}

/**
 * An ingredient's name in the filter: the reviewed reference name when there is one,
 * else the name as written in the records (so spellings of one ingredient merge).
 */
export function ingredientDisplay(reference: ReferenceMap, name: string): string {
  return reference[norm(name)]?.name || name;
}

/** Distributor products the other filters leave in (the "Hide distributor products" count). */
export function distributorCount(catalog: Catalog, f: Filters): number {
  if (invalidDateRange(f)) return 0;
  const shown: Filters = { ...f, hideDistributors: false };
  return catalog.products.filter((p) => p.record_type === 'DP' && matchesFilters(catalog, p, shown))
    .length;
}

/** The filters that offer a choice list, and so get a count per option. */
export type Facet = ListFilter;

export type FacetCounts = Record<Facet, Map<string, number>>;

/**
 * Each product's values for a list filter (the option values it matches). "Missing
 * ingredients or percentages" (`needs-review`) covers only records with gaps (missing or
 * partial); base-linked distributor records have their own option (PLAN.md 3c).
 */
function facetValues(reference: ReferenceMap, p: Product, facet: Facet): string[] {
  switch (facet) {
    case 'ingredient':
      return p.ingredients.map((a) => ingredientDisplay(reference, a.name));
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

/**
 * How many products each option would show: every other filter applied, this facet's
 * own choice ignored. Filters are any-of lists, so an option's count is what choosing
 * it alone would match (and what adding it adds at most).
 */
export function facetCounts(catalog: Catalog, f: Filters): FacetCounts {
  const reference = catalog.ingredient_reference || {};
  const counts = {} as FacetCounts;
  if (invalidDateRange(f)) {
    for (const facet of LIST_FILTERS) counts[facet] = new Map();
    return counts;
  }
  for (const facet of LIST_FILTERS) {
    const others: Filters = { ...f, [facet]: [] };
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
