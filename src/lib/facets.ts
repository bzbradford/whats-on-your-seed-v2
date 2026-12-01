// List filters with counts per option, shared by Explore (products, `filters.ts`) and the
// Ingredient guide (ingredients, `ingredients.ts`). Framework-free.
//
// A list filter holds chosen values: an item matches it when it has any of them, and must
// match every filter that has some (any-of within, all-of across). An empty list doesn't
// filter. Each tab describes its filters with a `FacetModel`: the field names and each
// item's values for a field.

/** The chosen values of each list filter (a tab's filter state has more fields). */
export type FacetLists<F extends string> = { readonly [K in F]: readonly string[] };

export interface FacetModel<T, F extends string> {
  /** The list filters, in chip order. */
  readonly fields: readonly F[];
  /** The option values an item has for a filter. */
  values(item: T, field: F): readonly string[];
  /**
   * What a value is matched by, when other spellings of it should match too (Explore's
   * ingredients: any spelling of one ingredient). Default: the value itself.
   */
  identity?(field: F, value: string): string;
}

/** Whether an item matches every list filter that has a choice. */
export function matchesFacets<T, F extends string>(
  model: FacetModel<T, F>,
  item: T,
  f: FacetLists<F>,
): boolean {
  return model.fields.every((field) => {
    const wanted = f[field];
    if (!wanted.length) return true;
    const values = model.values(item, field);
    const id = model.identity;
    if (!id) return wanted.some((v) => values.includes(v));
    const ids = new Set(values.map((v) => id(field, v)));
    return wanted.some((v) => ids.has(id(field, v)));
  });
}

export type FacetCounts<F extends string> = Record<F, Map<string, number>>;

/**
 * How many items each option would show: every other filter applied (`matches`, the
 * tab's full test: search and other filters too), this filter's own choice ignored.
 * Filters are any-of lists, so an option's count is what choosing it alone would match.
 */
export function countFacets<T, F extends string, S extends FacetLists<F>>(
  model: FacetModel<T, F>,
  items: readonly T[],
  f: S,
  matches: (item: T, f: S) => boolean,
): FacetCounts<F> {
  const counts = {} as FacetCounts<F>;
  for (const field of model.fields) {
    const others: S = { ...f, [field]: [] };
    const tally = new Map<string, number>();
    for (const item of items) {
      if (!matches(item, others)) continue;
      for (const v of new Set(model.values(item, field))) tally.set(v, (tally.get(v) ?? 0) + 1);
    }
    counts[field] = tally;
  }
  return counts;
}

/** Counts of nothing (an invalid state shows no items). */
export function emptyFacetCounts<F extends string>(fields: readonly F[]): FacetCounts<F> {
  return Object.fromEntries(fields.map((field) => [field, new Map()])) as FacetCounts<F>;
}

/** Every one of `values` is chosen (none given: false). */
export function allChosen(chosen: readonly string[], values: readonly string[]): boolean {
  return values.length > 0 && values.every((v) => chosen.includes(v));
}

/** Values in option order (values that aren't options keep their place at the end). */
export function inOrder(values: readonly string[], order: readonly string[]): string[] {
  const rank = (v: string) => {
    const i = order.indexOf(v);
    return i < 0 ? order.length : i;
  };
  return [...values].sort((a, b) => rank(a) - rank(b));
}

/**
 * A clicked tag: add its value(s) to a filter (kept in option order, `order`) when not
 * all are chosen yet, or remove them when they all are.
 */
export function toggleValues<F extends string, S extends FacetLists<F>>(
  f: S,
  field: F,
  values: readonly string[],
  order: readonly string[] = [],
): S {
  if (!values.length) return f;
  const current = f[field];
  const next = allChosen(current, values)
    ? current.filter((x) => !values.includes(x))
    : inOrder([...new Set([...current, ...values])], order);
  return { ...f, [field]: next };
}

/** After a catalog refresh: drop chosen values the new options no longer offer. */
export function keepValid<F extends string, S extends FacetLists<F>>(
  f: S,
  fields: readonly F[],
  options: FacetLists<F>,
): S {
  const next = { ...f };
  for (const field of fields)
    (next as Record<F, readonly string[]>)[field] = f[field].filter((v) =>
      options[field].includes(v),
    );
  return next;
}

/** Filters with one value of one list filter cleared. */
export function withoutValue<F extends string, S extends FacetLists<F>>(
  f: S,
  field: F,
  value: string,
): S {
  return { ...f, [field]: f[field].filter((x) => x !== value) };
}

/** An applied value as a chip: what it reads, and the filter and value it clears. */
export interface ValueChip<F extends string> {
  label: string;
  key: { field: F; value: string };
}

/** A chip per chosen value, filters in `fields` order (empty labels left out). */
export function valueChips<F extends string>(
  f: FacetLists<F>,
  fields: readonly F[],
  label: (field: F, value: string) => string,
): ValueChip<F>[] {
  return fields.flatMap((field) =>
    f[field]
      .map((value) => ({ label: label(field, value), key: { field, value } }))
      .filter((chip) => chip.label),
  );
}

/** The search box's chip text: `Search: “…”`, or '' when there is no search. */
export function searchChipLabel(query: string): string {
  const q = query.trim();
  return q ? `Search: “${q}”` : '';
}
