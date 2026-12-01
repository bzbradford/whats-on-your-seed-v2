import { describe, expect, it } from 'vitest';
import { csvCell } from '../../src/lib/csv';
import { norm } from '../../src/lib/format';
import {
  INGREDIENT_CSV_HEADERS,
  INGREDIENT_FILTERS,
  appliedIngredientFilters,
  chemicalGroup,
  clearIngredientChip,
  emptyIngredientFilters,
  filterIngredients,
  findIngredientEntry,
  groupIngredients,
  INGREDIENT_TYPES,
  ingredientAriaSort,
  ingredientColumnSort,
  ingredientCountText,
  ingredientCsv,
  ingredientEntries,
  ingredientFacetCounts,
  ingredientFilterOptions,
  ingredientGuide,
  ingredientNames,
  ingredientOptionLabel,
  ingredientFilterCount,
  ingredientValueLabel,
  ingredientType,
  keepValidIngredientFilters,
  moaGroupName,
  resetIngredientFilters,
  typeBasisText,
  shownProducts,
  toggleIngredientValues,
  type IngredientFilters,
} from '../../src/lib/ingredients';
import { loadIngredientView, saveIngredientView } from '../../src/lib/preferences';
import { compareMoaCodes, ingredientPurposes } from '../../src/lib/product-facts';
import type { Catalog } from '../../src/lib/types';
import { fixtureCatalog } from './fixtures';

const catalog = fixtureCatalog();
const entries = ingredientEntries(catalog);
const f = (over: Partial<IngredientFilters> = {}): IngredientFilters => ({
  ...emptyIngredientFilters(),
  ...over,
});
const run = (over: Partial<IngredientFilters> = {}) => filterIngredients(entries, f(over)).entries;
const SOY = 'Soybeans (seed treatment)';

describe('ingredient guide', () => {
  it('lists every ingredient named in the catalog', () => {
    const names = ingredientNames(catalog);
    expect(names).toEqual([...new Set(names)]);
    expect(ingredientGuide(catalog, '')).toHaveLength(names.length);
    expect(ingredientEntries(catalog)).toBe(entries); // cached per catalog
  });

  it('searches names, groups, purposes and classifications (every word)', () => {
    expect(ingredientGuide(catalog, 'metalaxyl').length).toBeGreaterThan(0);
    expect(ingredientGuide(catalog, 'IRAC 4A').every((e) => e.info.group.includes('4A'))).toBe(
      true,
    );
    expect(ingredientGuide(catalog, 'zzz-none')).toHaveLength(0);
    const sdhi = ingredientGuide(catalog, 'respiration complex II');
    expect(sdhi.length).toBeGreaterThan(0);
    // Synonyms: mefenoxam is metalaxyl-M.
    expect(ingredientGuide(catalog, 'mefenoxam').map((e) => e.info.name)).toContain('Metalaxyl-M');
  });

  it('counts the products listing each ingredient', () => {
    const entry = ingredientGuide(catalog, 'thiamethoxam')[0];
    expect(entry.count).toBe(
      catalog.products.filter((p) =>
        p.ingredients.some((a) => a.name.toLowerCase() === 'thiamethoxam'),
      ).length,
    );
    expect(entry.shown).toBe(entry.count);
    expect(ingredientCountText(1)).toBe('1 ingredient');
    expect(ingredientCountText(2)).toBe('2 ingredients');
  });

  it('marks reviewed and unreviewed ingredients', () => {
    const reviewed = entries.filter((e) => e.reviewed);
    // Every reviewed one in the catalog's products (the reference also lists a few unused).
    expect(reviewed.length).toBeGreaterThan(60);
    expect(reviewed.every((e) => catalog.ingredient_reference[norm(e.key)])).toBe(true);
    const awaiting = entries.find((e) => !e.reviewed)!;
    expect(awaiting.info.classification).toBe('Awaiting review');
  });
});

describe('ingredient filters', () => {
  it('filter by purpose, FRAC and IRAC groups (any of a filter, all filters)', () => {
    const fungicides = run({ purpose: ['Fungicide'] });
    expect(fungicides.length).toBeGreaterThan(0);
    expect(fungicides.every((e) => e.purposes.includes('Fungicide'))).toBe(true);
    const frac = run({ frac: ['3', '11'] });
    expect(new Set(frac.map((e) => e.info.frac_code))).toEqual(new Set(['3', '11']));
    expect(run({ frac: ['3'], irac: ['4A'] })).toHaveLength(0);
    const irac = run({ irac: ['4A'] });
    expect(irac.every((e) => e.info.irac_code === '4A')).toBe(true);
  });

  it('filter by chemical group (the reviewed classification)', () => {
    const value = entries.find((e) => e.info.frac_code === '7')!.info.classification;
    expect(chemicalGroup(value)).toBe('SDHI fungicides');
    const sdhi = run({ chemistry: [value] });
    expect(sdhi.every((e) => e.info.frac_code === '7')).toBe(true);
  });

  it('filter by review status', () => {
    const awaiting = run({ review: ['awaiting'] });
    const reviewed = run({ review: ['reviewed'] });
    expect(awaiting.length + reviewed.length).toBe(entries.length);
    expect(awaiting.every((e) => !e.reviewed)).toBe(true);
    expect(run({ review: ['awaiting'], purpose: ['Fungicide'] })).toHaveLength(0);
  });

  it('crops come from the products, and narrow the product counts', () => {
    const soy = run({ sites: [SOY] });
    expect(soy.length).toBeGreaterThan(0);
    for (const e of soy) {
      expect(e.products.some((p) => p.sites.includes(SOY))).toBe(true);
      expect(e.shown).toBe(e.products.filter((p) => p.sites.includes(SOY)).length);
      expect(e.shown).toBeLessThanOrEqual(e.count);
    }
    expect(filterIngredients(entries, f({ sites: [SOY] })).narrowed).toBe(true);
    expect(filterIngredients(entries, f({ frac: ['3'] })).narrowed).toBe(false);
    // The type is the ingredient's: it filters ingredients, not their products.
    expect(filterIngredients(entries, f({ type: ['Microbial'] })).narrowed).toBe(false);
    for (const e of run({ sites: [SOY], type: ['Microbial'] }))
      expect(shownProducts(e, { sites: [SOY] }).every((p) => p.sites.includes(SOY))).toBe(true);
  });

  it('counts ingredients per option with the other filters applied', () => {
    const counts = ingredientFacetCounts(entries, f({ purpose: ['Fungicide'] }));
    // Purpose ignores its own choice.
    expect(counts.purpose.get('Insecticide')).toBe(run({ purpose: ['Insecticide'] }).length);
    // FRAC counts only fungicides.
    expect(counts.frac.get('3')).toBe(run({ purpose: ['Fungicide'], frac: ['3'] }).length);
    expect(counts.irac.size).toBe(0);
    // Each option's count is what choosing it alone would show.
    const all = ingredientFacetCounts(entries, f());
    for (const field of INGREDIENT_FILTERS)
      for (const [value, n] of all[field]) expect(run({ [field]: [value] }).length).toBe(n);
    const withType = ingredientFacetCounts(entries, f({ type: ['Microbial'] }));
    expect(withType.sites.get(SOY)).toBe(run({ type: ['Microbial'], sites: [SOY] }).length);
  });

  it('offers options in display order', () => {
    const o = ingredientFilterOptions(catalog);
    expect(o.purpose.at(-1)).toBe('Unclassified');
    expect([...o.frac]).toEqual([...o.frac].sort(compareMoaCodes));
    expect(o.frac.slice(0, 3)).toEqual(['1', '2', '3']);
    expect(o.review).toEqual(['reviewed', 'awaiting']);
    expect(o.sites.every((s) => catalog.scope.sites.includes(s))).toBe(true);
    expect(ingredientOptionLabel(catalog, 'frac', '3')).toBe('3 · DMI');
    expect(ingredientOptionLabel(catalog, 'sites', SOY)).toBe('Soybeans');
    expect(ingredientOptionLabel(catalog, 'review', 'awaiting')).toBe('Awaiting review');
  });

  it('applied chips, clearing one, toggling tags, reset', () => {
    const filters = f({ query: ' thiram ', frac: ['3'], sites: [SOY], review: ['reviewed'] });
    const chips = appliedIngredientFilters(filters);
    expect(chips.map((c) => c.label)).toEqual([
      'Search: “thiram”',
      'FRAC 3',
      'Crop: Soybeans',
      'Reviewed classification',
    ]);
    expect(clearIngredientChip(filters, chips[0].key).query).toBe('');
    expect(clearIngredientChip(filters, chips[1].key).frac).toEqual([]);
    expect(ingredientValueLabel('chemistry', 'SDHI fungicides; respiration complex II')).toBe(
      'Chemical group: SDHI fungicides',
    );
    const order = ingredientFilterOptions(catalog).frac;
    let t = toggleIngredientValues(f({ frac: ['11'] }), 'frac', ['3'], order);
    expect(t.frac).toEqual(['3', '11']);
    t = toggleIngredientValues(t, 'frac', ['3'], order);
    expect(t.frac).toEqual(['11']);
    expect(resetIngredientFilters(f({ frac: ['3'], sort: 'products', group: 'type' }))).toEqual(
      f({ sort: 'products', group: 'type' }),
    );
    expect(
      keepValidIngredientFilters(f({ frac: ['3', 'ZZ'] }), ingredientFilterOptions(catalog)).frac,
    ).toEqual(['3']);
  });
});

describe('ingredient sorting', () => {
  const names = (rows: { short: string }[]) => rows.map((e) => e.short);

  it('by the name shown either way, ignoring case', () => {
    const az = names(run());
    expect(az).toEqual([...az].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    expect(names(run({ sort: 'name-desc' }))).toEqual([...az].reverse());
  });

  it('by product count (shown), ties by name', () => {
    const rows = run({ sort: 'products' });
    for (let i = 1; i < rows.length; i++)
      expect(rows[i - 1].shown).toBeGreaterThanOrEqual(rows[i].shown);
    const asc = run({ sort: 'products-asc' });
    expect(asc[0].shown).toBeLessThanOrEqual(asc.at(-1)!.shown);
  });

  it('by group: FRAC in code order, then IRAC, unassigned last either way', () => {
    const rows = run({ sort: 'group' });
    const codes = rows.filter((e) => e.info.frac_code).map((e) => e.info.frac_code!);
    expect(codes).toEqual([...codes].sort(compareMoaCodes));
    const firstIrac = rows.findIndex((e) => e.info.irac_code);
    expect(rows.slice(firstIrac).some((e) => e.info.frac_code)).toBe(false);
    expect(rows.at(-1)!.reviewed).toBe(false);
    const desc = run({ sort: 'group-desc' });
    expect(desc[0].info.irac_code).toBeTruthy();
    expect(desc.at(-1)!.reviewed).toBe(false);
  });

  it('by purpose and chemistry: unreviewed last either way', () => {
    for (const sort of ['purpose', 'purpose-desc', 'chemistry', 'chemistry-desc'] as const) {
      const rows = run({ sort });
      expect(rows[0].reviewed).toBe(true);
      expect(rows.at(-1)!.reviewed).toBe(false);
    }
  });

  it('List column headers toggle a key and its reverse, with aria-sort', () => {
    expect(ingredientColumnSort('name', 'name')).toBe('name-desc');
    expect(ingredientColumnSort('name', 'products')).toBe('products');
    expect(ingredientColumnSort('products', 'products')).toBe('products-asc');
    expect(ingredientAriaSort('products', 'products')).toBe('descending');
    expect(ingredientAriaSort('products-asc', 'products')).toBe('ascending');
    expect(ingredientAriaSort('group-desc', 'group')).toBe('descending');
    expect(ingredientAriaSort('name', 'group')).toBe('none');
  });
});

describe('ingredient CSV', () => {
  it('one row per shown ingredient, injection-safe cells', () => {
    const rows = run({ frac: ['3'] });
    const text = ingredientCsv(rows);
    const lines = text.replace(/^\uFEFF/, '').split('\r\n');
    expect(lines).toHaveLength(rows.length + 1);
    expect(lines[0]).toBe(INGREDIENT_CSV_HEADERS.map(csvCell).join(','));
    expect(lines[1]).toContain(csvCell(rows[0].info.name));
    // A formula-looking value is neutralised.
    const evil = { ...rows[0], info: { ...rows[0].info, name: '=HYPERLINK("x")' } };
    expect(ingredientCsv([evil])).toContain(`"'=HYPERLINK(""x"")"`);
    const awaiting = run({ review: ['awaiting'] }).slice(0, 1);
    expect(ingredientCsv(awaiting)).toContain('"Not reviewed"');
    // Short and full names, purposes and the ingredient type.
    const trait = run({ query: 'PV-ZMBK07' });
    const csv = ingredientCsv(trait);
    expect(csv).toContain('"Bt Cry1Ab (PV-ZMBK07)"');
    expect(csv).toContain(csvCell(trait[0].key));
    expect(csv).toContain('"Plant-incorporated protectant"');
    expect(ingredientCsv(run({ query: 'fluopyram' }))).toContain('"Fungicide; Nematicide"');
  });
});

describe('ingredient purposes and types', () => {
  it('purposes: a list, or the old joined string split and capitalised', () => {
    expect(ingredientPurposes({ purpose: 'Fungicide / nematicide' })).toEqual([
      'Fungicide',
      'Nematicide',
    ]);
    expect(
      ingredientPurposes({
        purpose: 'Fungicide / Nematicide',
        purposes: ['Fungicide', 'Nematicide'],
      }),
    ).toEqual(['Fungicide', 'Nematicide']);
    expect(ingredientPurposes({ purpose: 'Unclassified' })).toEqual(['Unclassified']);
    // The fixture's fluopyram is a fungicide and a nematicide: both filters find it.
    const fluopyram = findIngredientEntry(entries, 'fluopyram')!;
    expect(fluopyram.purposes).toEqual(['Fungicide', 'Nematicide']);
    expect(run({ purpose: ['Nematicide'] }).map((e) => e.key)).toContain(fluopyram.key);
    expect(run({ purpose: ['Fungicide'] }).map((e) => e.key)).toContain(fluopyram.key);
    expect(ingredientFilterOptions(catalog).purpose).not.toContain('Fungicide / nematicide');
  });

  it('types: the published entry, else inferred from Section 3 products', () => {
    const cry1ab = entries.find((e) =>
      /Cry1Ab protein and the genetic material \(PV-ZMBK07/.test(e.key),
    )!;
    // Its distributor records say Biochemical; its Section 3 records say PIP.
    expect(cry1ab.type).toBe('Plant-incorporated protectant');
    expect(cry1ab.typeBasis).toMatch(/Inferred/);
    expect(cry1ab.traits).toEqual(['Cry1Ab']);
    expect(findIngredientEntry(entries, 'Bacillus firmus strain I-1582')!.type).toBe('Microbial');
    const published: Catalog = {
      ...catalog,
      ingredient_types: {
        [norm('Fludioxonil')]: { type: 'Biochemical', basis: 'Reviewed: test' },
      },
    };
    const products = catalog.products.filter((p) =>
      p.ingredients.some((a) => a.name === 'Fludioxonil'),
    );
    expect(ingredientType(published, 'FLUDIOXONIL', products)).toEqual({
      type: 'Biochemical',
      basis: 'Reviewed: test',
    });
    expect(ingredientType(catalog, 'Fludioxonil', products).type).toBe('Conventional chemical');
    expect(typeBasisText('Reviewed: a reason')).toBe('A reason');
    expect(ingredientFilterOptions(catalog).type).toEqual(INGREDIENT_TYPES);
    expect(run({ type: ['Microbial'] }).every((e) => e.type === 'Microbial')).toBe(true);
  });

  it('counts the filters in use (not values, not the search) for the Filters button', () => {
    const f = emptyIngredientFilters();
    expect(ingredientFilterCount(f)).toBe(0);
    expect(ingredientFilterCount({ ...f, query: 'x', frac: ['3', '11'] })).toBe(1);
    expect(ingredientFilterCount({ ...f, frac: ['3'], sites: [SOY], review: ['awaiting'] })).toBe(
      3,
    );
  });

  it('MOA tag names drop a trailing "fungicides" / "insecticides"', () => {
    expect(moaGroupName('SDHI fungicides; respiration complex II')).toBe('SDHI');
    expect(moaGroupName('Neonicotinoids; nicotinic acetylcholine receptors')).toBe(
      'Neonicotinoids',
    );
    expect(moaGroupName('Phosphonates')).toBe('Phosphonates');
  });
});

describe('ingredient grouping', () => {
  const rows = run({ sort: 'products' });
  const total = (groups: { items: unknown[] }[]) => groups.reduce((n, g) => n + g.items.length, 0);

  it('none: one unlabelled section in the sorted order', () => {
    const [only, ...rest] = groupIngredients(rows, 'none');
    expect(rest).toHaveLength(0);
    expect(only.label).toBe('');
    expect(only.items).toEqual(rows);
  });

  it('purpose: A–Z, Unclassified last; several purposes list an ingredient in each', () => {
    const groups = groupIngredients(rows, 'purpose');
    const labels = groups.map((g) => g.label);
    expect(labels.at(-1)).toBe('Unclassified');
    expect(labels).toContain('Nematicide');
    const multi = rows.filter((r) => r.purposes.length > 1).length;
    expect(multi).toBeGreaterThan(0);
    expect(total(groups)).toBe(rows.length + multi);
    // The sort applies within each section.
    for (const g of groups)
      for (let i = 1; i < g.items.length; i++)
        expect(g.items[i - 1].shown).toBeGreaterThanOrEqual(g.items[i].shown);
    expect(groups.every((g) => g.count === g.items.length)).toBe(true);
  });

  it('type: in type order; the List sub-groups traits by protein, the Cards do not', () => {
    expect(groupIngredients(rows, 'type').every((g) => !g.subsections)).toBe(true);
    const groups = groupIngredients(rows, 'type', { traits: true });
    expect(groups.map((g) => g.label)).toEqual(INGREDIENT_TYPES);
    expect(total(groups)).toBe(rows.length);
    const pip = groups.at(-1)!;
    expect(pip.subsections!.length).toBeGreaterThan(5);
    expect(total(pip.subsections!)).toBe(pip.items.length);
    expect(pip.subsections!.map((g) => g.label)).toContain('Cry1F');
    expect(pip.subsections!.find((g) => g.label === 'Cry1F')!.items.length).toBeGreaterThan(1);
    expect(groups[0].subsections).toBeUndefined();
    expect(new Set(groups.map((g) => g.id)).size).toBe(groups.length);
  });

  it('MOA group: FRAC then IRAC in code order, then none and awaiting review', () => {
    const groups = groupIngredients(rows, 'moa', { reference: catalog.ingredient_reference });
    const labels = groups.map((g) => g.label);
    expect(labels[0]).toBe('FRAC 1 · MBC');
    // Without the reference, the ingredient's own classification names the group.
    expect(groupIngredients(rows, 'moa').map((g) => g.label)).toEqual(labels);
    expect(labels).toContain('FRAC 7 · SDHI');
    const firstIrac = labels.findIndex((l) => l.startsWith('IRAC'));
    expect(labels.slice(firstIrac).some((l) => l.startsWith('FRAC'))).toBe(false);
    expect(labels.at(-1)).toBe('Not classified (awaiting review)');
    expect(total(groups)).toBe(rows.length);
  });

  it('chemical group: A–Z, awaiting review last', () => {
    const groups = groupIngredients(rows, 'chemistry');
    const labels = groups.map((g) => g.label);
    expect(labels.at(-1)).toBe('Awaiting review');
    const named = labels.slice(0, -1);
    expect(named).toEqual([...named].sort((a, b) => a.localeCompare(b, 'en')));
    expect(total(groups)).toBe(rows.length);
  });
});

describe('ingredient view preference', () => {
  it('remembers Cards / List separately; storage failures fall back', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    } as unknown as Storage;
    expect(loadIngredientView(storage)).toBe('cards');
    saveIngredientView('list', storage);
    expect(loadIngredientView(storage)).toBe('list');
    expect(store.has('cpn-seed-view')).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    expect(loadIngredientView(broken)).toBe('cards');
    expect(() => saveIngredientView('list', broken)).not.toThrow();
  });
});
