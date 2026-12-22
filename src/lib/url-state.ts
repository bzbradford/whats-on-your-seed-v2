// Shareable URL state: what's on screen <-> the query string, so a pasted
// link reproduces the view. Pure: no window, no runes. `app-state.svelte.ts` decides
// when to read and write (push vs replace, popstate).
//
// Parameters (only non-default values are written; a fresh page has a clean URL):
//
//   tab=matrix              tab: matrix | ingredients | guide | data (products is the default)
//   product=264-929         open product dialog (EPA registration id)
//   ingredient=thiram       open ingredient dialog (ingredient name, slugged)
//
//   Products tab only (other tabs don't carry them, so their links stay short):
//   q=thiram+metalaxyl      search
//
//   The list filters take one value or a comma list (any of them matches; a repeated
//   parameter is accepted too, as are the single-value links written at first):
//   ai=thiram,metalaxyl     active ingredients (reference name, slugged)
//   crop=soybeans,corn      seed-treatment sites (short site name, slugged)
//   purpose=fungicide,insecticide   purposes (a combined EPA purpose in a link from before
//                           2026-12-22, "fungicide-and-nematicide", is read as its parts)
//   technology=microbial    technology (pesticide type)
//   manufacturer=bayer-cropscience-lp,syngenta-crop-protection-llc   registrants
//   quality=verified        verified | base-linked | needs-review
//   frac=3,11  irac=4a      FRAC / IRAC group codes
//   signal=danger,warning   danger | warning | caution | none | not-supplied
//   rup=yes                 yes | no | unknown
//   distributors=hide       leave out distributor products (EPA `DP` records)
//   from=2020-01-01         status date from (no longer in the sidebar; links still work)
//   to=2025-12-31           status date to; omitted when it is the catalog's default end
//                           date (`defaultEnd`); `to=none` means a cleared end date
//   sort=updated            any key of SORTS except the default `name`
//   group=crop              sections (PRODUCT_GROUPS) other than the default `none`
//   view=list               List view (Cards is the default)
//   page=3                  results page (> 1)
//
//   Comparison matrix tab only:
//   compare=264-929,70506-625   compared product ids, in column order
//
//   Ingredient guide tab only (`tab=ingredients`). The same names as Explore's where the
//   meaning matches; parsing is tab-scoped, so a guide link never sets Explore's filters
//   and an Explore link never sets the guide's:
//   q=bacillus              search
//   purpose=fungicide       reviewed purposes (comma lists, as above)
//   frac=3,11  irac=4a      FRAC / IRAC group codes
//   chem=sdhi-fungicides    chemical groups (the reviewed classification, slugged by
//                           its part before ";")
//   type=microbial          ingredient types (INGREDIENT_TYPES)
//   crop=soybeans           crops of the products listing the ingredient
//   review=awaiting         reviewed | awaiting (classification status)
//   sort=products           any key of INGREDIENT_SORTS except the default `name`
//   group=type              sections (INGREDIENT_GROUPS) other than the default `none`
//   view=list               List view (Cards is the default)
//
//   Read only (links from before 2026-12): the guide's old prefixed names `ing-q`,
//   `ing-purpose`, `ing-frac`, `ing-irac`, `ing-chem`, `ing-type`, `ing-crop`,
//   `ing-review`, `ing-sort`, `ing-group`, `ing-view` (they name the guide whatever the
//   tab; a new name wins over its old one) and `ing-tech` (EPA pesticide types, read as
//   the matching ingredient types, EPA_TYPE_TO_INGREDIENT_TYPE; Antimicrobial ->
//   Conventional chemical, when there is no type). The first write after loading
//   replaces them: on `tab=ingredients` with the new names; on any other tab they are
//   dropped (the guide's filters they set are kept, but only its own tab writes them).
//
// Category values are written as slugs ("Fungicide And Nematicide" ->
// fungicide-and-nematicide) when the slug is unique among the options, else verbatim.
// Parsing accepts the exact value, any letter case, or the slug. A verbatim value may
// contain commas ("Albaugh, Llc."): list items are read as the longest run of
// comma-separated pieces that names an option. Values come back in option order. Every
// value is checked against the catalog and the option lists: anything unknown is dropped,
// never thrown. Each tab's list filters are a table (`ListParam`: field, parameter, slug
// text) that `writeLists` / `readLists` go through.
// Parameters this module doesn't own (`embed`, analytics tags, ...) are kept verbatim.

import type { FacetLists } from './facets';
import {
  categoryOptions,
  defaultEnd,
  filterOptions,
  LIST_FILTERS,
  SORTS,
  type Filters,
  type ListFilter,
} from './filters';
import { shortSite, slug } from './format';
import {
  emptyIngredientFilters,
  EPA_TYPE_TO_INGREDIENT_TYPE,
  INGREDIENT_FILTERS,
  INGREDIENT_SORTS,
  ingredientFilterOptions,
  type IngredientFilter,
  type IngredientFilters,
} from './ingredients';
import { MAX_COMPARE } from './compare';
import { INGREDIENT_GROUPS } from './ingredient-groups';
import { findIngredient, ingredientIdentities } from './ingredient-identity';
import { chemicalGroup } from './product-facts';
import { PRODUCT_GROUPS } from './product-groups';
import type { ProductView } from './preferences';
import type { Catalog, IngredientTypeName } from './types';

/** The five tabs, in order. */
export const VIEWS = ['products', 'matrix', 'ingredients', 'guide', 'data'] as const;
export type View = (typeof VIEWS)[number];
/** The tabs' names (the tab bar, the print header). */
export const VIEW_LABELS: Record<View, string> = {
  products: 'Explore products',
  matrix: 'Comparison matrix',
  ingredients: 'Ingredient guide',
  guide: 'Treatment guide',
  data: 'Sources & updates',
};
export type DialogContent =
  { kind: 'product'; id: string } | { kind: 'ingredient'; name: string } | null;

/** Everything a link reproduces. */
export interface UrlState {
  tab: View;
  filters: Filters;
  page: number;
  productView: ProductView;
  dialog: DialogContent;
  compare: readonly string[];
  /** The Ingredient guide's search, filters, order and view (written on its tab only). */
  ingredients?: IngredientUrlState;
}

export interface IngredientUrlState {
  filters: IngredientFilters;
  view: ProductView;
}

/** Ingredient-guide state described by a URL (complete: absent values are defaults). */
export interface ParsedIngredients {
  filters: IngredientFilters;
  /** Only when the URL names it, so a clean URL keeps the viewer's saved preference. */
  view?: ProductView;
}

/** Products-tab state described by a URL (complete: absent values are defaults). */
export interface ParsedProducts {
  filters: Filters;
  page: number;
  /** Only when the URL names it, so a clean URL keeps the viewer's saved preference. */
  productView?: ProductView;
}

export interface ParsedUrl {
  tab: View;
  dialog: DialogContent;
  /**
   * Present when the URL describes the products tab (it is the tab, or a products
   * parameter is given). Absent: another tab's link, which leaves the filters alone.
   */
  products?: ParsedProducts;
  /** Present only with a valid `compare=`; absent leaves the selection alone. */
  compare?: string[];
  /**
   * Present when the URL describes the Ingredient guide (it is the tab, or an `ing-`
   * parameter is given). Absent leaves the guide's filters alone.
   */
  ingredients?: ParsedIngredients;
}

/**
 * A list filter's URL parameter, and the text its options are slugged from (`label`;
 * default the value itself). Each tab writes its lists in its filters' order.
 */
interface ListParam<F extends string> {
  field: F;
  param: string;
  label?: (option: string) => string;
}

/** One `ListParam` per field: the parameter is the field's name unless renamed. */
function listParams<F extends string>(
  fields: readonly F[],
  names: Partial<Record<F, string>>,
  labels: Partial<Record<F, (option: string) => string>>,
): readonly ListParam<F>[] {
  return fields.map((field) => ({ field, param: names[field] ?? field, label: labels[field] }));
}

/** Explore's list filters: `ai`, crops by their short site name, the rest by field name. */
const PRODUCT_LISTS = listParams(
  LIST_FILTERS,
  { ingredient: 'ai', sites: 'crop' },
  { sites: shortSite },
);

/**
 * The Ingredient guide's list filters, Explore's names where the meaning matches. A
 * chemical group is also read from its full classification text (`chemicalGroup`).
 */
const INGREDIENT_LISTS = listParams(
  INGREDIENT_FILTERS,
  { chemistry: 'chem', sites: 'crop' },
  { sites: shortSite, chemistry: chemicalGroup },
);

/** Parameters that describe the products tab. */
const PRODUCTS_PARAMS = [
  'q',
  ...PRODUCT_LISTS.map((l) => l.param),
  'distributors',
  'from',
  'to',
  'sort',
  'group',
  'view',
  'page',
];

/** The Ingredient guide's own parameters (only read on `tab=ingredients`). */
const INGREDIENT_PARAMS = ['q', ...INGREDIENT_LISTS.map((l) => l.param), 'sort', 'group', 'view'];

/** The guide's names before they were shared with Explore ("ing-frac"); read only. */
const OLD_INGREDIENT_PARAMS = [...INGREDIENT_PARAMS.map((k) => 'ing-' + k), 'ing-tech'];

/** Every parameter this module reads or writes (any other is kept verbatim). */
const OWNED_PARAMS = new Set([
  'tab',
  'product',
  'ingredient',
  ...PRODUCTS_PARAMS,
  'compare',
  ...INGREDIENT_PARAMS,
  ...OLD_INGREDIENT_PARAMS,
]);

const NO_END = 'none';

/** Write each list filter's chosen options (in option order) as its parameter. */
function writeLists<F extends string>(
  add: (key: string, value: string) => void,
  lists: readonly ListParam<F>[],
  chosen: FacetLists<F>,
  options: FacetLists<F>,
): void {
  for (const { field, param, label } of lists) {
    const opts = options[field];
    add(
      param,
      opts
        .filter((o) => chosen[field].includes(o))
        .map((o) => writeOption(o, opts, label))
        .join(','),
    );
  }
}

/** Read each list filter from its parameter's comma-separated pieces (`piecesOf`). */
function readLists<F extends string>(
  lists: readonly ListParam<F>[],
  options: FacetLists<F>,
  piecesOf: (param: string) => string[],
): Record<F, string[]> {
  const out = {} as Record<F, string[]>;
  for (const { field, param, label } of lists)
    out[field] = readList(piecesOf(param), options[field], label);
  return out;
}

/**
 * The options a comma list names, in option order. Each item is the longest run of
 * pieces that names an option, so verbatim values with commas survive.
 */
function readList(
  pieces: string[],
  options: readonly string[],
  label?: (o: string) => string,
): string[] {
  const found = new Set<string>();
  for (let i = 0; i < pieces.length;) {
    let matched = 0;
    for (let j = pieces.length; j > i && !matched; j--) {
      const option = readOption(pieces.slice(i, j).join(',').trim(), options, label);
      if (option !== undefined) {
        found.add(option);
        matched = j - i;
      }
    }
    i += matched || 1;
  }
  return options.filter((o) => found.has(o));
}

/** The URL form of an option: its slug if no other option shares it, else the value. */
function writeOption(value: string, options: readonly string[], label = (o: string) => o): string {
  const s = slug(label(value));
  return s && options.filter((o) => slug(label(o)) === s).length === 1 ? s : value;
}

/** The option a URL value names (exact, any case, or a unique slug), else undefined. */
function readOption(
  raw: string | null | undefined,
  options: readonly string[],
  label = (o: string) => o,
): string | undefined {
  if (!raw) return undefined;
  if (options.includes(raw)) return raw;
  // An option's full text where options are named by part of it (a chemical group's
  // classification, as guide links named them before 2026-12).
  if (options.includes(label(raw))) return label(raw);
  const lower = raw.toLowerCase();
  const byCase = options.filter((o) => o.toLowerCase() === lower);
  if (byCase.length === 1) return byCase[0];
  const s = slug(raw);
  const bySlug = options.filter((o) => slug(label(o)) === s || slug(o) === s);
  return s && bySlug.length === 1 ? bySlug[0] : undefined;
}

/** Explore's option lists, which its parameters are written and read against. */
const productOptions = (catalog: Catalog) => filterOptions(categoryOptions(catalog));

/** Display names of the catalog's ingredients (`ingredient=` values). */
const dialogNames = (catalog: Catalog) => ingredientIdentities(catalog).map((i) => i.display);

/**
 * A `purpose` value as option names: a combined EPA purpose, verbatim or slugged
 * ("fungicide-fungistat"), was an option until 2026-12-22 and stands for its parts. Any
 * other value is itself.
 */
function purposePieces(raw: string, options: readonly string[]): string[] {
  if (readOption(raw.trim(), options)) return [raw];
  const parts = slug(raw)
    .split(/-and-|-/)
    .map((part) => readOption(part, options));
  return parts.every((part) => part !== undefined) ? parts : [raw];
}

/** The key a URL value names (`readOption`), typed. */
function oneOf<K extends string>(raw: string, keys: readonly K[]): K | undefined {
  return readOption(raw, keys) as K | undefined;
}

const keysOf = <K extends string>(table: { readonly [Key in K]: unknown }) =>
  Object.keys(table) as K[];

const PRODUCT_VIEWS: readonly ProductView[] = ['cards', 'list'];

/** A real calendar date in YYYY-MM-DD form. */
function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function list(params: URLSearchParams, key: string): string[] {
  return params
    .getAll(key)
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean);
}

/** A parameter's comma-separated pieces, untrimmed (a value may hold ", "). */
function pieces(params: URLSearchParams, key: string): string[] {
  return params.getAll(key).flatMap((v) => v.split(','));
}

/** Query-string encoding that keeps commas, slashes, colons and spaces (+) readable. */
function encode(value: string): string {
  return encodeURIComponent(value)
    .replace(/%20/g, '+')
    .replace(/%2C/gi, ',')
    .replace(/%2F/gi, '/')
    .replace(/%3A/gi, ':');
}

/** Our parameters for a state, in a stable order ('' when everything is default). */
export function serializeState(state: UrlState, catalog: Catalog): string {
  const pairs: [string, string][] = [];
  const add = (key: string, value: string | false | undefined | null) => {
    if (value) pairs.push([key, value]);
  };
  if (state.tab !== 'products') add('tab', state.tab);
  if (state.tab === 'products') {
    const f = state.filters;
    add('q', f.query.trim());
    writeLists(add, PRODUCT_LISTS, f, productOptions(catalog));
    if (f.hideDistributors) add('distributors', 'hide');
    add('from', f.start);
    if (f.end !== defaultEnd(catalog)) add('to', f.end || NO_END);
    if (f.sort !== 'name') add('sort', f.sort);
    if (f.group !== 'none') add('group', f.group);
    if (state.productView !== 'cards') add('view', state.productView);
    if (state.page > 1) add('page', String(state.page));
  }
  if (state.tab === 'matrix') add('compare', state.compare.join(','));
  if (state.tab === 'ingredients' && state.ingredients) {
    const { filters: f, view } = state.ingredients;
    add('q', f.query.trim());
    writeLists(add, INGREDIENT_LISTS, f, ingredientFilterOptions(catalog));
    if (f.sort !== 'name') add('sort', f.sort);
    if (f.group !== 'none') add('group', f.group);
    if (view !== 'cards') add('view', view);
  }
  if (state.dialog?.kind === 'product') add('product', state.dialog.id);
  if (state.dialog?.kind === 'ingredient') {
    // Written by display name; the dialog may hold either name (`ingredient-identity.ts`).
    const ingredient = findIngredient(catalog, state.dialog.name);
    if (ingredient) add('ingredient', writeOption(ingredient.display, dialogNames(catalog)));
  }
  return pairs.map(([k, v]) => `${k}=${encode(v)}`).join('&');
}

/**
 * A link's filters (`described`) with what the viewer changed before they could be
 * applied: every field of `current` that no longer has its `untouched` value.
 */
export function keepEdits<T extends object>(described: T, current: T, untouched: T): T {
  const kept = { ...described };
  for (const field of Object.keys(described) as (keyof T)[])
    if (JSON.stringify(current[field]) !== JSON.stringify(untouched[field]))
      kept[field] = current[field];
  return kept;
}

/** Read a query string against the catalog. Unknown or invalid values are dropped. */
export function parseState(search: string, catalog: Catalog): ParsedUrl {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    params = new URLSearchParams();
  }
  const get = (key: string) => params.get(key)?.trim() || '';
  const tab = oneOf(get('tab'), VIEWS) ?? 'products';
  const products = catalog.products ?? [];
  const ids = new Set(products.map((p) => p.id));

  let dialog: DialogContent = null;
  const productId = get('product');
  const display = readOption(get('ingredient'), dialogNames(catalog));
  // The dialog names the ingredient as the records do, not by its display name.
  const ingredient = display && findIngredient(catalog, display)?.name;
  if (productId && ids.has(productId)) dialog = { kind: 'product', id: productId };
  else if (ingredient) dialog = { kind: 'ingredient', name: ingredient };

  const parsed: ParsedUrl = { tab, dialog };

  // Tab-scoped: Explore's parameters describe Explore on any tab but the guide's, whose
  // links use the same names for its own filters.
  if (tab === 'products' || (tab !== 'ingredients' && PRODUCTS_PARAMS.some((k) => params.has(k)))) {
    // Option order (sites: catalog order), as the lists show them.
    const options = productOptions(catalog);
    const lists = readLists(PRODUCT_LISTS, options, (param) =>
      param === 'purpose'
        ? pieces(params, param).flatMap((raw) => purposePieces(raw, options.purpose))
        : pieces(params, param),
    ) as Pick<Filters, ListFilter>;
    const from = get('from');
    const to = get('to');
    const filters: Filters = {
      query: params.get('q')?.slice(0, 200) ?? '',
      ...lists,
      hideDistributors: get('distributors').toLowerCase() === 'hide',
      start: isDate(from) ? from : '',
      end: isDate(to) ? to : to.toLowerCase() === NO_END ? '' : defaultEnd(catalog),
      sort: oneOf(get('sort'), keysOf(SORTS)) ?? 'name',
      group: oneOf(get('group'), keysOf(PRODUCT_GROUPS)) ?? 'none',
    };
    const page = /^\d{1,5}$/.test(get('page')) ? Math.max(1, Number(get('page'))) : 1;
    const view = oneOf(get('view'), PRODUCT_VIEWS);
    parsed.products = { filters, page, ...(view ? { productView: view } : {}) };
  }

  const oldGuideLink = OLD_INGREDIENT_PARAMS.some((k) => params.has(k));
  if (tab === 'ingredients' || oldGuideLink) {
    // On the guide's tab, its shared names; an old `ing-` name where the new one is absent.
    const name = (key: string) =>
      tab === 'ingredients' && params.has(key) ? key : params.has('ing-' + key) ? 'ing-' + key : '';
    const value = (key: string) => (name(key) ? params.get(name(key))?.trim() || '' : '');
    const listOf = (key: string) => (name(key) ? pieces(params, name(key)) : []);
    const options = ingredientFilterOptions(catalog);
    const filters: IngredientFilters = {
      ...emptyIngredientFilters(),
      query: name('q') ? (params.get(name('q'))?.slice(0, 200) ?? '') : '',
      ...(readLists(INGREDIENT_LISTS, options, listOf) as Pick<
        IngredientFilters,
        IngredientFilter
      >),
    };
    if (!filters.type.length && params.has('ing-tech')) {
      const old = readList(pieces(params, 'ing-tech'), Object.keys(EPA_TYPE_TO_INGREDIENT_TYPE));
      const types = new Set(old.map((t) => EPA_TYPE_TO_INGREDIENT_TYPE[t]));
      filters.type = options.type.filter((t) => types.has(t as IngredientTypeName));
    }
    filters.sort = oneOf(value('sort'), keysOf(INGREDIENT_SORTS)) ?? 'name';
    filters.group = oneOf(value('group'), keysOf(INGREDIENT_GROUPS)) ?? 'none';
    const view = oneOf(value('view'), PRODUCT_VIEWS);
    parsed.ingredients = { filters, ...(view ? { view } : {}) };
  }

  if (params.has('compare')) {
    const wanted = [...new Set(list(params, 'compare'))].filter((id) => ids.has(id));
    if (wanted.length) parsed.compare = wanted.slice(0, MAX_COMPARE);
  }
  return parsed;
}

/** The parameters of a query string this module doesn't own, verbatim (e.g. `embed`). */
function foreignParts(search: string): string[] {
  return search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => {
      if (!part) return false;
      let key = part.split('=')[0];
      try {
        key = decodeURIComponent(key.replace(/\+/g, ' '));
      } catch {
        // Keep a malformed foreign part as it is.
      }
      return !OWNED_PARAMS.has(key);
    });
}

/** `?…` for a state: the foreign parameters first (unchanged), then ours. '' when empty. */
export function withState(currentSearch: string, ours: string): string {
  const parts = [...foreignParts(currentSearch), ...(ours ? [ours] : [])];
  return parts.length ? '?' + parts.join('&') : '';
}

/**
 * Our parameters of a query string, in the order they appear there (not reordered). Compared
 * with `serializeState`'s output, so a link with the same state in another order also
 * counts as different and is rewritten.
 */
export function ownedQuery(search: string): string {
  const foreign = new Set(foreignParts(search));
  return search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => part && !foreign.has(part))
    .join('&');
}

/** True when two serialized states differ only in a search text (debounced writes). */
export function onlySearchDiffers(a: string, b: string): boolean {
  if (a === b) return false;
  const strip = (q: string) =>
    q
      .split('&')
      .filter((part) => part && !part.startsWith('q='))
      .join('&');
  return strip(a) === strip(b);
}
