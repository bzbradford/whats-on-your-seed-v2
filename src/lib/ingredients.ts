// Ingredient guide: every ingredient named in the catalog with its reviewed
// classification and the products listing it; search, filters (with counts), sorting,
// the applied-filter chips and the CSV export of the guide tab (PLAN 4e). Framework-free.
//
// Three kinds of facts, kept apart in the wording:
//   - from the reviewed classification (`ingredient_reference`): purposes, FRAC / IRAC
//     group, chemical group / mode of action, and whether it has been reviewed at all;
//   - the ingredient's type (`ingredient_types`, pipeline/ingredient_types.py): what kind
//     of ingredient the name is, whatever products list it;
//   - from the EPA product records listing the ingredient: crops (EPA sites) and the
//     products' EPA pesticide types (CSV only).
// Ingredients show by their short name (`shortIngredientName`); the full EPA name stays
// the key and is searched.

import { DATA_USE_NOTICE, toCsv } from './csv';
import { matchesQuery } from './filters';
import { count, localDate, norm, s, shortSite } from './format';
import { shortIngredientName, traitProteins } from './ingredient-names';
import { compareMoaCodes, ingredientPurposes, productsWithIngredient, ref } from './product-facts';
import type { Catalog, IngredientReference, IngredientTypeName, Product } from './types';

export interface IngredientEntry {
  /** Ingredient name as written in product records (unique key). */
  key: string;
  info: IngredientReference;
  /** The short display name ("Bt Cry1F (PHI8999)"; most names are already short). */
  short: string;
  /** Reviewed purposes, one or more ("Fungicide", "Nematicide"); "Unclassified" if none. */
  purposes: string[];
  /** The ingredient's type, independent of the products listing it. */
  type: IngredientTypeName;
  /** Why it has that type ("Rule: …", "Reviewed: …"; how it was inferred, for old catalogs). */
  typeBasis: string;
  /** Plant-incorporated protectants: the trait proteins (or RNA) it names. */
  traits: string[];
  /** Has a reviewed classification (an `ingredient_reference` entry). */
  reviewed: boolean;
  /** Catalog products listing it. */
  products: Product[];
  count: number;
  /** EPA sites of those products, in catalog scope order. */
  sites: string[];
  /** EPA pesticide types (technology) of those products, A–Z (CSV only). */
  technologies: string[];
}

/** Ingredient types, in the order the filter, groups and tags list them. */
export const INGREDIENT_TYPES: readonly IngredientTypeName[] = [
  'Conventional chemical',
  'Biochemical',
  'Microbial',
  'Plant-incorporated protectant',
];

/** EPA product pesticide types → ingredient types (old `ing-tech` links; old catalogs). */
export const EPA_TYPE_TO_INGREDIENT_TYPE: Record<string, IngredientTypeName> = {
  'Conventional Chemical': 'Conventional chemical',
  Antimicrobial: 'Conventional chemical',
  Biochemical: 'Biochemical',
  Microbial: 'Microbial',
  'Plant-Incorp. Protectant': 'Plant-incorporated protectant',
};

/**
 * An ingredient's type: the published `ingredient_types` entry, or (catalogs from before
 * 2026-11-30) the type most of its Section 3 products have (distributor records only when
 * there are none: EPA's typing of those is unreliable), ties in `INGREDIENT_TYPES` order.
 */
export function ingredientType(
  catalog: Catalog,
  name: string,
  products: readonly Product[],
): { type: IngredientTypeName; basis: string } {
  const published = catalog.ingredient_types?.[norm(name)];
  if (published && INGREDIENT_TYPES.includes(published.type)) return published;
  const sec3 = products.filter((p) => p.record_type !== 'DP');
  const votes = new Map<IngredientTypeName, number>();
  for (const p of sec3.length ? sec3 : products) {
    const t = EPA_TYPE_TO_INGREDIENT_TYPE[p.pesticide_type];
    if (t) votes.set(t, (votes.get(t) ?? 0) + 1);
  }
  const best = [...INGREDIENT_TYPES].sort((a, b) => (votes.get(b) ?? 0) - (votes.get(a) ?? 0))[0];
  return {
    type: votes.size ? best : 'Conventional chemical',
    basis: 'Inferred from the EPA types of its products',
  };
}

export function ingredientNames(catalog: Catalog): string[] {
  return [...new Set(catalog.products.flatMap((p) => p.ingredients.map((a) => a.name)))].sort();
}

const entryCache = new WeakMap<Catalog, IngredientEntry[]>();

/** Every ingredient of the catalog with its classification and products (cached per catalog). */
export function ingredientEntries(catalog: Catalog): IngredientEntry[] {
  let entries = entryCache.get(catalog);
  if (entries) return entries;
  const reference = catalog.ingredient_reference || {};
  const scope = catalog.scope?.sites ?? [];
  const rank = (site: string) => {
    const i = scope.indexOf(site);
    return i < 0 ? scope.length : i;
  };
  entries = ingredientNames(catalog).map((key) => {
    const products = productsWithIngredient(catalog.products, key);
    const info = ref(reference, { name: key });
    const type = ingredientType(catalog, key, products);
    return {
      key,
      info,
      short: shortIngredientName(info.name),
      purposes: ingredientPurposes(info),
      type: type.type,
      typeBasis: type.basis,
      traits: type.type === 'Plant-incorporated protectant' ? traitProteins(key) : [],
      reviewed: !!reference[norm(key)],
      products,
      count: products.length,
      sites: [...new Set(products.flatMap((p) => p.sites))].sort(
        (a, b) => rank(a) - rank(b) || a.localeCompare(b),
      ),
      technologies: aToZ(products.map((p) => p.pesticide_type).filter(Boolean)),
    };
  });
  entryCache.set(catalog, entries);
  return entries;
}

/** The guide entry of an ingredient, by its EPA or reviewed name (any case or spacing). */
export function findIngredientEntry(
  entries: readonly IngredientEntry[],
  name: string,
): IngredientEntry | undefined {
  const n = norm(name);
  return entries.find((e) => norm(e.key) === n) ?? entries.find((e) => norm(e.info.name) === n);
}

/** A type basis as read in the dialog: without its "Rule:" / "Reviewed:" prefix. */
export function typeBasisText(basis: string): string {
  const text = basis.replace(/^(?:Rule|Reviewed):\s*/, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The guide narrowed by a search text only, A–Z. */
export function ingredientGuide(catalog: Catalog, query: string): IngredientRow[] {
  return filterIngredients(ingredientEntries(catalog), { ...emptyIngredientFilters(), query })
    .entries;
}

export function ingredientCountText(n: number): string {
  return `${n} ingredient${s(n)}`;
}

// ---- filters ----------------------------------------------------------------

/** Values of the classification-status filter. */
export const REVIEW_VALUES = ['reviewed', 'awaiting'] as const;
export type ReviewValue = (typeof REVIEW_VALUES)[number];
export const REVIEW_LABELS: Record<ReviewValue, string> = {
  reviewed: 'Reviewed classification',
  awaiting: 'Awaiting review',
};

/** The guide's list filters (any of a filter's values matches; every filter must match). */
export const INGREDIENT_FILTERS = [
  'purpose',
  'frac',
  'irac',
  'chemistry',
  'type',
  'sites',
  'review',
] as const;
export type IngredientFilter = (typeof INGREDIENT_FILTERS)[number];

/**
 * Orders of the guide. Each List column sorts by a key and its reverse; the Sort menu
 * offers them all. Entries without a value (no group, awaiting review) always come last.
 */
export const INGREDIENT_SORTS = {
  name: { label: 'Ingredient A–Z', column: 'name', reverse: 'name-desc' },
  'name-desc': { label: 'Ingredient Z–A', column: 'name', reverse: 'name' },
  products: { label: 'Most products first', column: 'products', reverse: 'products-asc' },
  'products-asc': { label: 'Fewest products first', column: 'products', reverse: 'products' },
  purpose: { label: 'Purpose A–Z', column: 'purpose', reverse: 'purpose-desc' },
  'purpose-desc': { label: 'Purpose Z–A', column: 'purpose', reverse: 'purpose' },
  type: { label: 'Type, in order', column: 'type', reverse: 'type-desc' },
  'type-desc': { label: 'Type, reversed', column: 'type', reverse: 'type' },
  group: { label: 'FRAC / IRAC group, in order', column: 'group', reverse: 'group-desc' },
  'group-desc': { label: 'FRAC / IRAC group, reversed', column: 'group', reverse: 'group' },
  chemistry: { label: 'Chemical group A–Z', column: 'chemistry', reverse: 'chemistry-desc' },
  'chemistry-desc': { label: 'Chemical group Z–A', column: 'chemistry', reverse: 'chemistry' },
} as const;
export type IngredientSortKey = keyof typeof INGREDIENT_SORTS;
export type IngredientSortColumn = 'name' | 'products' | 'purpose' | 'type' | 'group' | 'chemistry';

export interface IngredientFilters {
  query: string;
  /** Reviewed purposes ("Fungicide", "Unclassified" …). */
  purpose: string[];
  /** FRAC / IRAC group codes. */
  frac: string[];
  irac: string[];
  /** Reviewed classification text ("SDHI fungicides; respiration complex II"). */
  chemistry: string[];
  /** Ingredient types (`INGREDIENT_TYPES`). */
  type: string[];
  /** EPA sites of the products listing the ingredient. */
  sites: string[];
  review: ReviewValue[];
  sort: IngredientSortKey;
  /** Sections of the guide (`INGREDIENT_GROUPS`); not a filter. */
  group: IngredientGroupBy;
}

export function emptyIngredientFilters(): IngredientFilters {
  return {
    query: '',
    purpose: [],
    frac: [],
    irac: [],
    chemistry: [],
    type: [],
    sites: [],
    review: [],
    sort: 'name',
    group: 'none',
  };
}

/** Filters after Reset: everything cleared; the order and grouping are kept (as on Explore). */
export function resetIngredientFilters(
  f: Pick<IngredientFilters, 'sort' | 'group'>,
): IngredientFilters {
  return { ...emptyIngredientFilters(), sort: f.sort, group: f.group };
}

/** The chemical group of a classification: the part before "; " ("SDHI fungicides"). */
export function chemicalGroup(classification: string): string {
  return classification.split(';')[0].trim();
}

/**
 * The name of an ingredient's FRAC / IRAC group for its tag: the chemical group without
 * a trailing "fungicides" / "insecticides" ("SDHI fungicides; …" → "SDHI").
 */
export function moaGroupName(classification: string): string {
  const group = chemicalGroup(classification);
  return group.replace(/\s+(?:fungicides|insecticides)$/i, '') || group;
}

/** An entry's FRAC or IRAC code, as a filter field and value, or null. */
export function moaCode(
  e: Pick<IngredientEntry, 'info'>,
): { field: 'frac' | 'irac'; scheme: 'FRAC' | 'IRAC'; value: string } | null {
  if (e.info.frac_code) return { field: 'frac', scheme: 'FRAC', value: e.info.frac_code };
  if (e.info.irac_code) return { field: 'irac', scheme: 'IRAC', value: e.info.irac_code };
  return null;
}

/** An entry's values for a filter. Crops come from its products; the rest from the ingredient. */
export function ingredientFacetValues(e: IngredientEntry, field: IngredientFilter): string[] {
  switch (field) {
    case 'purpose':
      return e.purposes;
    case 'frac':
      return e.info.frac_code ? [e.info.frac_code] : [];
    case 'irac':
      return e.info.irac_code ? [e.info.irac_code] : [];
    case 'chemistry':
      return e.reviewed ? [e.info.classification] : [];
    case 'sites':
      return e.sites;
    case 'type':
      return [e.type];
    case 'review':
      return [e.reviewed ? 'reviewed' : 'awaiting'];
  }
}

const haystacks = new WeakMap<IngredientEntry, string>();

/**
 * What the search box looks in: the EPA name, the reviewed and short names, synonyms,
 * group, purposes, type and classification.
 */
function haystack(e: IngredientEntry): string {
  let hay = haystacks.get(e);
  if (hay === undefined) {
    const i = e.info;
    hay = norm(
      [
        e.key,
        i.name,
        e.short,
        ...(i.synonyms || []),
        i.group,
        ...e.purposes,
        e.type,
        e.reviewed ? i.classification : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    haystacks.set(e, hay);
  }
  return hay;
}

/** Whether an entry matches the search and every filter. */
export function matchesIngredient(e: IngredientEntry, f: IngredientFilters): boolean {
  if (!matchesQuery(haystack(e), f.query)) return false;
  return INGREDIENT_FILTERS.every((field) => {
    const wanted: readonly string[] = f[field];
    if (!wanted.length) return true;
    const values = ingredientFacetValues(e, field);
    return wanted.some((v) => values.includes(v));
  });
}

/**
 * The products of an entry that the crop filter keeps: the guide's product count, and
 * what "show these products" opens in Explore.
 */
export function shownProducts(e: IngredientEntry, f: Pick<IngredientFilters, 'sites'>): Product[] {
  if (!f.sites.length) return e.products;
  return e.products.filter((p) => p.sites.some((site) => f.sites.includes(site)));
}

export interface IngredientRow extends IngredientEntry {
  /** Products shown for it given the crop filter (`shownProducts`). */
  shown: number;
}

export interface IngredientResult {
  entries: IngredientRow[];
  /** Product counts are narrowed by the crop filter. */
  narrowed: boolean;
}

/** Filter and sort the guide. */
export function filterIngredients(
  entries: readonly IngredientEntry[],
  f: IngredientFilters,
): IngredientResult {
  const rows = entries
    .filter((e) => matchesIngredient(e, f))
    .map((e) => ({ ...e, shown: shownProducts(e, f).length }));
  return {
    entries: sortIngredients(rows, f.sort),
    narrowed: f.sites.length > 0,
  };
}

/** Order of resistance groups: FRAC before IRAC, codes in group order. */
function compareGroups(a: IngredientEntry, b: IngredientEntry): number | null {
  const x = moaCode(a);
  const y = moaCode(b);
  if (!x || !y) return null;
  return x.field.localeCompare(y.field) || compareMoaCodes(x.value, y.value);
}

/** By the name shown (short), then the full name. */
const byName = (a: IngredientEntry, b: IngredientEntry) =>
  a.short.localeCompare(b.short, 'en', { sensitivity: 'base' }) ||
  a.info.name.localeCompare(b.info.name, 'en', { sensitivity: 'base' }) ||
  a.key.localeCompare(b.key);

export function sortIngredients<T extends IngredientEntry & { shown?: number }>(
  rows: T[],
  sort: IngredientSortKey,
): T[] {
  /** By a text key, empty values last whichever the direction; ties by name. */
  const byText = (key: (e: T) => string, dir: 1 | -1) => (a: T, b: T) => {
    const x = key(a);
    const y = key(b);
    if (!x !== !y) return x ? -1 : 1;
    return dir * x.localeCompare(y, 'en', { sensitivity: 'base' }) || byName(a, b);
  };
  const products = (dir: 1 | -1) => (a: T, b: T) =>
    dir * ((a.shown ?? a.count) - (b.shown ?? b.count)) || byName(a, b);
  const group = (dir: 1 | -1) => (a: T, b: T) => {
    const order = compareGroups(a, b);
    if (order === null) return moaCode(a) ? -1 : moaCode(b) ? 1 : byName(a, b);
    return dir * order || byName(a, b);
  };
  const purpose = (e: T) => (e.reviewed ? e.purposes.join(' / ') : '');
  const typeOrder = (dir: 1 | -1) => (a: T, b: T) =>
    dir * (INGREDIENT_TYPES.indexOf(a.type) - INGREDIENT_TYPES.indexOf(b.type)) || byName(a, b);
  const chemistry = (e: T) => (e.reviewed ? e.info.classification : '');
  const compare: Record<IngredientSortKey, (a: T, b: T) => number> = {
    name: byName,
    'name-desc': (a, b) => byName(b, a),
    products: products(-1),
    'products-asc': products(1),
    purpose: byText(purpose, 1),
    'purpose-desc': byText(purpose, -1),
    type: typeOrder(1),
    'type-desc': typeOrder(-1),
    group: group(1),
    'group-desc': group(-1),
    chemistry: byText(chemistry, 1),
    'chemistry-desc': byText(chemistry, -1),
  };
  return rows.sort(compare[sort] ?? byName);
}

/** The sort a List column header applies: its first key, or the reverse if already sorted by it. */
export function ingredientColumnSort(
  current: IngredientSortKey,
  column: IngredientSortColumn,
): IngredientSortKey {
  if (INGREDIENT_SORTS[current].column === column) return INGREDIENT_SORTS[current].reverse;
  return column;
}

/** aria-sort of a List column header. "Most products first" reads as descending. */
export function ingredientAriaSort(
  current: IngredientSortKey,
  column: IngredientSortColumn,
): 'ascending' | 'descending' | 'none' {
  if (INGREDIENT_SORTS[current].column !== column) return 'none';
  if (column === 'products') return current === 'products' ? 'descending' : 'ascending';
  return current.endsWith('-desc') ? 'descending' : 'ascending';
}

// ---- grouping ----------------------------------------------------------------

/** How the guide can be divided into headed sections. */
export const INGREDIENT_GROUPS = {
  none: 'None',
  purpose: 'Purpose',
  type: 'Type',
  moa: 'MOA group',
  chemistry: 'Chemical group',
} as const;
export type IngredientGroupBy = keyof typeof INGREDIENT_GROUPS;

export interface IngredientGroup<T extends IngredientEntry = IngredientRow> {
  /** Stable id (for element ids and keys): `<group by>-<slug>`. */
  id: string;
  label: string;
  rows: T[];
  /** Plant-incorporated protectants by trait protein (Type grouping only). */
  subgroups?: IngredientGroup<T>[];
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'x';

/**
 * Divide the (filtered, sorted) rows into sections; each keeps the rows' order, so the
 * sort applies within sections. Sections come in a fixed order: purposes A–Z and
 * "Unclassified" last; types in `INGREDIENT_TYPES` order; FRAC then IRAC groups in code
 * order, then those without a group; chemical groups A–Z, "Awaiting review" last. An
 * ingredient with several purposes is listed under each. Plant-incorporated protectants
 * are sub-grouped by trait protein. `none` gives one section without a label.
 */
export function groupIngredients<T extends IngredientEntry>(
  rows: readonly T[],
  by: IngredientGroupBy,
): IngredientGroup<T>[] {
  if (by === 'none') return [{ id: 'all', label: '', rows: [...rows] }];
  const sections = new Map<string, { label: string; order: (string | number)[]; rows: T[] }>();
  const add = (key: string, label: string, order: (string | number)[], row: T) => {
    let section = sections.get(key);
    if (!section) sections.set(key, (section = { label, order, rows: [] }));
    section.rows.push(row);
  };
  for (const row of rows) {
    if (by === 'purpose') {
      for (const p of row.purposes) add(p, p, [p === 'Unclassified' ? 1 : 0, p.toLowerCase()], row);
    } else if (by === 'type') {
      add(row.type, row.type, [INGREDIENT_TYPES.indexOf(row.type)], row);
    } else if (by === 'moa') {
      const code = moaCode(row);
      if (code)
        add(
          `${code.scheme} ${code.value}`,
          `${code.scheme} ${code.value} · ${moaGroupName(row.info.classification)}`,
          [code.field === 'frac' ? 0 : 1, code.value],
          row,
        );
      else if (row.reviewed) add('none', 'No FRAC or IRAC group', [2, ''], row);
      else add('awaiting', 'Not classified (awaiting review)', [3, ''], row);
    } else {
      if (row.reviewed) {
        const group = chemicalGroup(row.info.classification);
        add(group, group, [0, group.toLowerCase()], row);
      } else add('awaiting', 'Awaiting review', [1, ''], row);
    }
  }
  const compareOrder = (a: (string | number)[], b: (string | number)[]) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const x = a[i] ?? '';
      const y = b[i] ?? '';
      const c =
        typeof x === 'number' && typeof y === 'number'
          ? x - y
          : by === 'moa' && i === 1
            ? compareMoaCodes(String(x), String(y))
            : String(x).localeCompare(String(y), 'en');
      if (c) return c;
    }
    return 0;
  };
  return [...sections]
    .sort(([, a], [, b]) => compareOrder(a.order, b.order))
    .map(([key, section]) => ({
      id: `${by}-${slug(key)}`,
      label: section.label,
      rows: section.rows,
      ...(by === 'type' &&
        key === 'Plant-incorporated protectant' && {
          subgroups: traitGroups(section.rows, `${by}-${slug(key)}`),
        }),
    }));
}

/** Trait sub-sections: one per protein combination ("Cry1F", "Cry34Ab1/Cry35Ab1"), A–Z. */
function traitGroups<T extends IngredientEntry>(rows: readonly T[], parent: string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = row.traits.join('/') || 'Other';
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups]
    .sort(([a], [b]) =>
      a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b, 'en', { numeric: true }),
    )
    .map(([key, list]) => ({ id: `${parent}-${slug(key)}`, label: key, rows: list }));
}

// ---- options, counts, chips -------------------------------------------------

export type IngredientOptions = Record<IngredientFilter, readonly string[]>;

function aToZ(values: Iterable<string>): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

/** Each filter's choices, in display order ("Unclassified" last; codes in group order). */
export function ingredientFilterOptions(catalog: Catalog): IngredientOptions {
  const entries = ingredientEntries(catalog);
  const all = (field: IngredientFilter) => entries.flatMap((e) => ingredientFacetValues(e, field));
  const purposes = aToZ(all('purpose'));
  const present = new Set(all('sites'));
  const scope = catalog.scope?.sites ?? [];
  return {
    purpose: [
      ...purposes.filter((p) => p !== 'Unclassified'),
      ...purposes.filter((p) => p === 'Unclassified'),
    ],
    frac: [...new Set(all('frac'))].sort(compareMoaCodes),
    irac: [...new Set(all('irac'))].sort(compareMoaCodes),
    chemistry: aToZ(all('chemistry')),
    type: INGREDIENT_TYPES.filter((t) => entries.some((e) => e.type === t)),
    // Scope order, as Explore lists them; sites none of the products has are left out.
    sites: [
      ...scope.filter((x) => present.has(x)),
      ...aToZ([...present].filter((x) => !scope.includes(x))),
    ],
    review: REVIEW_VALUES,
  };
}

/**
 * How an option reads in its list: FRAC / IRAC codes with their chemical groups
 * ("3 · DMI fungicides"), crops by their short site name, review states in words.
 */
export function ingredientOptionLabel(
  catalog: Catalog,
  field: IngredientFilter,
  value: string,
): string {
  if (field === 'review') return REVIEW_LABELS[value as ReviewValue] ?? value;
  if (field === 'sites') return shortSite(value);
  if (field === 'frac' || field === 'irac') {
    const groups = aToZ(
      ingredientEntries(catalog)
        .filter((e) => e.info[`${field}_code`] === value)
        .map((e) => chemicalGroup(e.info.classification)),
    );
    return groups.length ? `${value} · ${groups.join(' / ')}` : value;
  }
  return value;
}

/** How an applied value reads in the chip row ("FRAC 3", "Chemical group: SDHI fungicides"). */
export function ingredientValueLabel(field: IngredientFilter, value: string): string {
  switch (field) {
    case 'frac':
      return 'FRAC ' + value;
    case 'irac':
      return 'IRAC ' + value;
    case 'chemistry':
      return 'Chemical group: ' + chemicalGroup(value);
    case 'sites':
      return 'Crop: ' + shortSite(value);
    case 'type':
      return 'Type: ' + value;
    case 'review':
      return REVIEW_LABELS[value as ReviewValue] ?? value;
    default:
      return value;
  }
}

export type IngredientFacetCounts = Record<IngredientFilter, Map<string, number>>;

/** Ingredients per option: the search and the other filters applied, this one's own ignored. */
export function ingredientFacetCounts(
  entries: readonly IngredientEntry[],
  f: IngredientFilters,
): IngredientFacetCounts {
  const counts = {} as IngredientFacetCounts;
  for (const field of INGREDIENT_FILTERS) {
    const others: IngredientFilters = { ...f, [field]: [] };
    const tally = new Map<string, number>();
    for (const e of entries) {
      if (!matchesIngredient(e, others)) continue;
      for (const v of new Set(ingredientFacetValues(e, field)))
        tally.set(v, (tally.get(v) ?? 0) + 1);
    }
    counts[field] = tally;
  }
  return counts;
}

export type IngredientChipKey = { field: 'query' } | { field: IngredientFilter; value: string };

export interface IngredientChip {
  label: string;
  key: IngredientChipKey;
}

/** Applied-filter chips: the search, then each value in the filter bar's order. */
export function appliedIngredientFilters(f: IngredientFilters): IngredientChip[] {
  const chips: IngredientChip[] = [];
  const q = f.query.trim();
  if (q) chips.push({ label: `Search: “${q}”`, key: { field: 'query' } });
  for (const field of INGREDIENT_FILTERS)
    for (const value of f[field])
      chips.push({ label: ingredientValueLabel(field, value), key: { field, value } });
  return chips;
}

/** Filters with one chip's search or value cleared. */
export function clearIngredientChip(
  f: IngredientFilters,
  key: IngredientChipKey,
): IngredientFilters {
  if (key.field === 'query') return { ...f, query: '' };
  const { field, value } = key;
  return { ...f, [field]: (f[field] as string[]).filter((x) => x !== value) };
}

/** Every one of `values` is chosen in a filter (none given: false). */
export function ingredientValuesChosen(
  f: IngredientFilters,
  field: IngredientFilter,
  values: readonly string[],
): boolean {
  const chosen: readonly string[] = f[field];
  return values.length > 0 && values.every((v) => chosen.includes(v));
}

/**
 * A clicked tag: add its value(s) to a filter (kept in option order), or remove them
 * when they are all chosen already.
 */
export function toggleIngredientValues(
  f: IngredientFilters,
  field: IngredientFilter,
  values: readonly string[],
  order: readonly string[] = [],
): IngredientFilters {
  if (!values.length) return f;
  const current: readonly string[] = f[field];
  const rank = (v: string) => {
    const i = order.indexOf(v);
    return i < 0 ? order.length : i;
  };
  const next = ingredientValuesChosen(f, field, values)
    ? current.filter((x) => !values.includes(x))
    : [...new Set([...current, ...values])].sort((a, b) => rank(a) - rank(b));
  return { ...f, [field]: next };
}

/** After a catalog refresh: drop chosen values the new catalog no longer offers. */
export function keepValidIngredientFilters(
  f: IngredientFilters,
  options: IngredientOptions,
): IngredientFilters {
  const next = { ...f };
  for (const field of INGREDIENT_FILTERS)
    (next[field] as string[]) = (f[field] as string[]).filter((v) => options[field].includes(v));
  return next;
}

// ---- export -----------------------------------------------------------------

export const INGREDIENT_CSV_HEADERS = [
  'Ingredient',
  'Short name',
  'Name in EPA product records',
  'Purpose',
  'Ingredient type',
  'Ingredient type basis',
  'Mode-of-action group',
  'FRAC fungicide group',
  'IRAC insecticide group',
  'Chemical group / mode of action',
  'Classification status',
  'Classification reference version',
  'Classification reviewed',
  'Classification source URL',
  'Catalog products listing it',
  'Products for the chosen crops',
  'Crops (EPA sites of those products)',
  'Technology (EPA types of those products)',
  'Explanation',
  'Data-use notice',
];

/** The guide as shown (filtered and sorted), one row per ingredient; injection-safe cells. */
export function ingredientCsv(rows: readonly IngredientRow[]): string {
  const out: unknown[][] = [INGREDIENT_CSV_HEADERS];
  for (const e of rows) {
    const i = e.info;
    out.push([
      i.name,
      e.short,
      e.key,
      e.purposes.join('; '),
      e.type,
      e.typeBasis,
      i.group,
      i.frac_code || (e.reviewed ? 'None' : 'Not reviewed'),
      i.irac_code || (e.reviewed ? 'None' : 'Not reviewed'),
      e.reviewed ? i.classification : 'Awaiting review',
      REVIEW_LABELS[e.reviewed ? 'reviewed' : 'awaiting'],
      i.source_version,
      i.reviewed_on,
      i.source_url,
      e.count,
      e.shown,
      e.sites.map(shortSite).join('; '),
      e.technologies.join('; '),
      i.explanation,
      DATA_USE_NOTICE,
    ]);
  }
  return toCsv(out);
}

export function ingredientExportFileName(today = localDate()): string {
  return 'CPN-ingredient-guide-' + today + '.csv';
}

export function ingredientExportToast(n: number): string {
  return `${count(n, 'ingredient')} exported with classification and source fields.`;
}
