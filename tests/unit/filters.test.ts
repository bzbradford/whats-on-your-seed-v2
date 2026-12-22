import { describe, expect, it } from 'vitest';
import {
  PAGE_SIZE,
  appliedFilters,
  clearChip,
  categoryOptions,
  countProducts,
  countText,
  distributorCount,
  facetCounts,
  filterProducts,
  haystack,
  matchesQuery,
  invalidDateRange,
  keepValidSelections,
  pageInfo,
  productFilterCount,
  resetFilters,
  selectionSummary,
  familySites,
  valueLabel,
  optionLabel,
  type Filters,
} from '../../src/lib/filters';
import { allChosen, toggleValues } from '../../src/lib/facets';
import { compareText, norm } from '../../src/lib/format';
import { signalKey } from '../../src/lib/product-facts';
import type { Product } from '../../src/lib/types';
import { FIXTURE_TODAY, fixtureCatalog } from './fixtures';

const catalog = fixtureCatalog();
const all = catalog.products;
const base = (): Filters => ({
  ...resetFilters({ sort: 'name' }, catalog, FIXTURE_TODAY),
  end: '',
});
const run = (patch: Partial<Filters>) => filterProducts(catalog, { ...base(), ...patch }).products;
/** Lists either purpose, alone or in a combined one ("Fungicide/Fungistat"). */
const fungicideOrInsecticide = (p: Product) =>
  p.purposes.some((x) => /^(Fungicide|Insecticide)\b/.test(x));
const count = (test: (p: Product) => boolean) => all.filter(test).length;
const refCode = (name: string, scheme: 'frac_code' | 'irac_code') =>
  catalog.ingredient_reference[norm(name)]?.[scheme];

describe('filterProducts (ported from legacy logic_test)', () => {
  it('countProducts counts what filterProducts shows, without sorting', () => {
    for (const patch of [
      {},
      { purpose: ['Fungicide'] },
      { start: '2030-01-01', end: '2020-01-01' },
    ])
      expect(countProducts(catalog, { ...base(), ...patch })).toBe(run(patch).length);
  });

  it('shows every product with no filters', () => {
    expect(run({})).toHaveLength(all.length);
  });

  it('finds a product by its id / registration number', () => {
    const sample = all.find((p) => p.ingredients.length)!;
    expect(run({ query: sample.id }).some((p) => p.id === sample.id)).toBe(true);
    expect(run({ query: '100-1508' }).map((p) => p.id)).toEqual(['100-1508']);
  });

  it('searches ingredients and their synonyms (mefenoxam = metalaxyl-M)', () => {
    expect(run({ query: 'mefenoxam' })).toHaveLength(
      count(
        (p) =>
          p.ingredients.some((a) => a.pc_code === '113502') ||
          [p.name, p.registrant, p.alternate_names_raw || '']
            .join(' ')
            .toLowerCase()
            .includes('mefenoxam'),
      ),
    );
  });

  it("matches EPA's spelling as well as the cleaned display names", () => {
    const p = all.find((x) => x.registrant === 'Valent U.S.A. LLC') ?? all[0];
    const cleaned: Product = {
      ...p,
      name: 'Cleaned Display Name',
      name_raw: 'Epa Raw Spelling Xq',
      registrant: 'BASF Example, LLC',
      registrant_raw: 'Basf Example, Llc.',
    };
    const search = (query: string) =>
      filterProducts({ ...catalog, products: [cleaned] }, { ...base(), query }).products;
    for (const query of [
      'raw spelling xq',
      'cleaned display',
      'example, llc.',
      'basf example, llc',
    ])
      expect(search(query), query).toHaveLength(1);
  });

  it('requires every search term', () => {
    const both = run({ query: 'fludioxonil thiamethoxam' });
    expect(both.length).toBeGreaterThan(0);
    expect(both.length).toBeLessThan(run({ query: 'fludioxonil' }).length);
    expect(run({ query: 'no-such-product-xyz' })).toHaveLength(0);
  });

  it('matches crop sites exactly, without expanding groups', () => {
    expect(run({ sites: ['Barley (seed treatment)'] })).toHaveLength(299);
    expect(run({ sites: ['Barley (seed treatment)'] })).toHaveLength(
      count((p) => p.sites.includes('Barley (seed treatment)')),
    );
    expect(run({ sites: ['Barley (seed treatment)', 'Wheat (seed treatment)'] })).toHaveLength(
      count(
        (p) =>
          p.sites.includes('Barley (seed treatment)') || p.sites.includes('Wheat (seed treatment)'),
      ),
    );
  });

  it('matches any of the values within a filter and every filter across them', () => {
    const fungi = run({ purpose: ['Fungicide'] }).length;
    const insect = run({ purpose: ['Insecticide'] }).length;
    const either = count(fungicideOrInsecticide);
    expect(run({ purpose: ['Fungicide', 'Insecticide'] })).toHaveLength(either);
    expect(either).toBeGreaterThan(Math.max(fungi, insect));
    expect(run({ signal: ['DANGER', 'WARNING'] })).toHaveLength(
      count((p) => signalKey(p) === 'DANGER' || signalKey(p) === 'WARNING'),
    );
    expect(run({ purpose: ['Fungicide', 'Insecticide'], rup: ['yes'] })).toHaveLength(
      count((p) => fungicideOrInsecticide(p) && p.safety?.restricted_use === true),
    );
  });

  it('search takes typographic apostrophes and hyphens as the plain ones', () => {
    const plain = run({ query: "monsanto's" });
    expect(plain.length).toBeGreaterThan(0);
    expect(run({ query: 'Monsanto’s' })).toEqual(plain);
    expect(run({ query: '100–1508' }).map((p) => p.id)).toEqual(
      run({ query: '100-1508' }).map((p) => p.id),
    );
    // The other way round: a typographic name found by plain typing.
    const p = { ...all[0], name: 'Grower’s Seed‑Guard' };
    const hay = haystack(catalog.ingredient_reference, p);
    expect(matchesQuery(hay, "grower's seed-guard")).toBe(true);
  });

  it('a combined EPA purpose counts as each of its parts', () => {
    const listed = (...names: string[]) =>
      catalog.products.filter((p) => p.purposes.some((x) => names.includes(x)));
    const ids = (ps: Product[]) => ps.map((p) => p.id).sort();
    const fungicides = run({ purpose: ['Fungicide'] });
    expect(ids(fungicides)).toEqual(
      ids(listed('Fungicide', 'Fungicide/Fungistat', 'Fungicide And Nematicide')),
    );
    // More than the products EPA lists as plain "Fungicide" / "Nematicide".
    expect(fungicides).toHaveLength(listed('Fungicide').length + 26);
    expect(ids(run({ purpose: ['Nematicide'] }))).toEqual(
      ids(listed('Nematicide', 'Fungicide And Nematicide')),
    );
    expect(run({ purpose: ['Insecticide'] })).toHaveLength(listed('Insecticide').length);
    // The options are the parts; a category that isn't two purposes stays whole.
    const { purpose } = categoryOptions(catalog);
    expect(purpose).toEqual(expect.arrayContaining(['Fungicide', 'Fungistat', 'Bacteriostat']));
    expect(purpose).toContain('Nonviable Microbial/Transgenic Plant');
    expect(purpose.filter((x) => / and /i.test(x) || /cide\//i.test(x))).toEqual([]);
  });

  it('filters by technology, purpose and manufacturer', () => {
    expect(run({ technology: ['Plant-Incorp. Protectant'] })).toHaveLength(85);
    expect(run({ purpose: ['Herbicide'] })).toHaveLength(
      count((p) => p.purposes.includes('Herbicide')),
    );
    const registrant = all[0].registrant;
    expect(run({ manufacturer: [registrant] })).toHaveLength(
      count((p) => p.registrant === registrant),
    );
  });

  it.each([
    ['verified', (p: Product) => p.ingredient_quality === 'verified'],
    ['base-linked', (p: Product) => p.ingredient_quality === 'base-linked'],
    [
      'needs-review',
      (p: Product) => p.ingredient_quality === 'missing' || p.ingredient_quality === 'partial',
    ],
  ] as const)('filters ingredient data quality %s', (quality, test) => {
    expect(run({ quality: [quality] })).toHaveLength(count(test));
  });

  it('has 185 base-linked distributor records in the fixture', () => {
    expect(run({ quality: ['base-linked'] })).toHaveLength(185);
  });

  it('lists options alphabetically regardless of case', () => {
    const c = fixtureCatalog();
    c.products = c.products.slice(0, 2);
    c.products[0].registrant = 'AMVAC Chemical Corporation';
    c.products[1].registrant = 'Aceto Life Sciences';
    expect(categoryOptions(c).manufacturer).toEqual([
      'Aceto Life Sciences',
      'AMVAC Chemical Corporation',
    ]);
  });

  it('lists FRAC and IRAC codes in group order, not as text', () => {
    const { frac, irac } = categoryOptions(catalog);
    expect(frac.indexOf('2')).toBeLessThan(frac.indexOf('11'));
    expect(frac.indexOf('48')).toBeLessThan(frac.indexOf('M01'));
    expect(frac.slice(0, 3)).toEqual(['1', '2', '3']);
    expect(irac.indexOf('4A')).toBeLessThan(irac.indexOf('28'));
  });

  it('filters to one active ingredient, by name in any case', () => {
    const withThiram = (p: Product) => p.ingredients.some((a) => a.name.toLowerCase() === 'thiram');
    expect(run({ ingredient: ['THIRAM'] })).toHaveLength(count(withThiram));
    expect(count(withThiram)).toBeGreaterThan(0);
    expect(run({ ingredient: ['not an ingredient'] })).toHaveLength(0);
  });

  it('several ingredients match any of them', () => {
    const has = (n: string) => (p: Product) =>
      p.ingredients.some((a) => a.name.toLowerCase() === n);
    expect(run({ ingredient: ['Thiram', 'Metalaxyl'] })).toHaveLength(
      count((p) => has('thiram')(p) || has('metalaxyl')(p)),
    );
  });

  it('hides distributor products on request, and counts them', () => {
    const dp = count((p) => p.record_type === 'DP');
    expect(dp).toBeGreaterThan(0);
    expect(run({ hideDistributors: true })).toHaveLength(catalog.products.length - dp);
    expect(distributorCount(catalog, base())).toBe(dp);
    expect(distributorCount(catalog, { ...base(), hideDistributors: true })).toBe(dp);
    const chips = appliedFilters({ ...base(), hideDistributors: true }, base().end);
    expect(chips.map((c) => c.label)).toEqual(['Distributor products hidden']);
    expect(clearChip({ ...base(), hideDistributors: true }, chips[0].key, base().end)).toEqual(
      base(),
    );
  });

  it('counts the filters in use (not values, not the search) for the Filters button', () => {
    const f = base();
    expect(productFilterCount(f, f.end)).toBe(0);
    expect(productFilterCount({ ...f, query: 'x', frac: ['3', '11'] }, f.end)).toBe(1);
    expect(
      productFilterCount(
        { ...f, sites: ['Corn'], hideDistributors: true, start: '2020-01-01' },
        f.end,
      ),
    ).toBe(3);
    expect(productFilterCount({ ...f, end: '2020-01-01' }, f.end)).toBe(1);
  });

  it('offers each ingredient once, by its reference name', () => {
    const names = categoryOptions(catalog).ingredient;
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
    expect(names).toContain('Thiram');
  });

  it('counts each option with the other filters applied and its own choice ignored', () => {
    const f = { ...base(), purpose: ['Fungicide'] };
    const counts = facetCounts(catalog, f);
    // A purpose's count ignores the chosen purpose...
    for (const purpose of ['Fungicide', 'Insecticide'])
      expect(counts.purpose.get(purpose)).toBe(run({ purpose: [purpose] }).length);
    // ...while other facets count within it.
    const tech = [...counts.technology.keys()][0];
    expect(counts.technology.get(tech)).toBe(
      run({ purpose: ['Fungicide'], technology: [tech] }).length,
    );
    // Sites: adding that site alone (any-of list).
    const site = catalog.scope.sites[0];
    expect(
      facetCounts(catalog, { ...base(), sites: [catalog.scope.sites[1]] }).sites.get(site),
    ).toBe(run({ sites: [site] }).length);
    // Quality and restricted use count by option value.
    const all = facetCounts(catalog, base());
    expect(all.quality.get('needs-review') ?? 0).toBe(run({ quality: ['needs-review'] }).length);
    expect(all.quality.get('base-linked')).toBe(185);
    expect(all.rup.get('unknown') ?? 0).toBe(run({ rup: ['unknown'] }).length);
    expect(all.signal.get('NOT_SUPPLIED') ?? 0).toBe(run({ signal: ['NOT_SUPPLIED'] }).length);
  });

  it('counts nothing when the date range is invalid', () => {
    const counts = facetCounts(catalog, { ...base(), start: '2026-01-02', end: '2026-01-01' });
    expect(counts.purpose.size).toBe(0);
  });

  it('does not count base-linked distributor records as missing data', () => {
    const gaps = run({ quality: ['needs-review'] });
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.length).toBeLessThan(10);
    expect(gaps.every((p) => p.ingredient_quality !== 'base-linked')).toBe(true);
  });

  it('filters FRAC and IRAC groups via the reviewed reference', () => {
    expect(run({ frac: ['4'] })).toHaveLength(
      count((p) => p.ingredients.some((a) => refCode(a.name, 'frac_code') === '4')),
    );
    expect(run({ irac: ['4A'] })).toHaveLength(
      count((p) => p.ingredients.some((a) => refCode(a.name, 'irac_code') === '4A')),
    );
  });

  it('separates "None reported" from "Not supplied" signal words', () => {
    expect(run({ signal: ['NONE'] })).toHaveLength(count((p) => p.safety?.signal_word === 'NONE'));
    expect(run({ signal: ['NONE'] })).toHaveLength(25);
    expect(run({ signal: ['NOT_SUPPLIED'] })).toHaveLength(count((p) => !p.safety?.signal_word));
    expect(run({ signal: ['NOT_SUPPLIED'] })).toHaveLength(187);
    expect(run({ signal: ['DANGER'] }).every((p) => signalKey(p) === 'DANGER')).toBe(true);
  });

  it('filters the restricted-use flag', () => {
    expect(run({ rup: ['yes'] })).toHaveLength(19);
    expect(run({ rup: ['no'] })).toHaveLength(count((p) => p.safety?.restricted_use === false));
    expect(run({ rup: ['unknown'] })).toHaveLength(count((p) => p.safety?.restricted_use == null));
  });

  it('filters by status date range', () => {
    expect(run({ start: '2026-01-01' })).toHaveLength(count((p) => p.status_date >= '2026-01-01'));
    expect(run({ end: '2000-01-01' })).toHaveLength(count((p) => p.status_date <= '2000-01-01'));
  });

  it('rejects a start date after the end date', () => {
    const result = filterProducts(catalog, { ...base(), start: '2099-01-01', end: '2026-01-01' });
    expect(result).toEqual({ invalidDates: true, products: [] });
    expect(countText(result)).toBe('Check your dates');
    expect(invalidDateRange({ start: '2026-01-01', end: '2026-01-01' })).toBe(false);
    expect(invalidDateRange({ start: '2026-01-02', end: '' })).toBe(false);
  });

  it('sorts by name or by newest status date', () => {
    const byName = run({}).map((p) => p.name);
    expect(byName).toEqual([...byName].sort(compareText));
    const byDate = run({ sort: 'updated' }).map((p) => p.status_date);
    expect(byDate).toEqual([...byDate].sort().reverse());
  });
});

describe('result summary', () => {
  it('counts products', () => {
    expect(countText({ invalidDates: false, products: all.slice(0, 1) })).toBe('1 product');
    expect(countText({ invalidDates: false, products: all })).toBe('880 products');
  });

  it('paginates 25 per page', () => {
    expect(PAGE_SIZE).toBe(25);
    expect(pageInfo(880, 1).label).toBe('1–25 of 880 · Page 1 of 36');
    expect(pageInfo(880, 2).label).toBe('26–50 of 880 · Page 2 of 36');
    expect(pageInfo(880, 99).page).toBe(36);
    expect(pageInfo(880, 36).label).toBe('876–880 of 880 · Page 36 of 36');
    expect(pageInfo(0, 1)).toMatchObject({ page: 1, pages: 1 });
  });

  it('summarises a multi-select: all, the choices when they fit, else a count', () => {
    expect(selectionSummary([], 'All purposes')).toBe('All purposes');
    expect(selectionSummary(['Fungicide'], 'All purposes')).toBe('Fungicide');
    expect(selectionSummary(['Fungicide', 'Insecticide'], 'All')).toBe('Fungicide, Insecticide');
    expect(selectionSummary(['Fungicide', 'Insecticide', 'Nematicide'], 'All')).toBe('3 selected');
    expect(selectionSummary(['Bayer Cropscience, Lp', 'Syngenta Crop Protection'], 'All')).toBe(
      '2 selected',
    );
    // One long choice is shown whole (the control ellipsizes it).
    expect(selectionSummary(['Syngenta Crop Protection, Llc'], 'All')).toBe(
      'Syngenta Crop Protection, Llc',
    );
  });

  it('labels FRAC / IRAC options with their group names (chips stay short)', () => {
    const reference = catalog.ingredient_reference;
    expect(optionLabel('frac', '3', reference)).toBe('3 · DMI');
    expect(optionLabel('irac', '4A', reference)).toBe('4A · Neonicotinoids');
    expect(optionLabel('signal', 'NONE', reference)).toBe('None reported by EPA');
    expect(valueLabel('irac', '4A')).toBe('IRAC 4A');
  });

  it('labels each value of a list filter for its chip', () => {
    expect(valueLabel('sites', 'Corn (field) (seed treatment)')).toBe('Corn (field)');
    expect(valueLabel('frac', 'M01')).toBe('FRAC M01');
    expect(valueLabel('signal', 'NOT_SUPPLIED')).toBe('Signal: Not supplied');
    expect(valueLabel('quality', 'base-linked')).toBe('Related base formulation');
    expect(valueLabel('purpose', 'Fungicide')).toBe('Fungicide');
  });

  it('lists applied filters in display order with readable labels', () => {
    const chips = appliedFilters(
      {
        ...base(),
        query: '  fludioxonil ',
        ingredient: ['Thiram'],
        sites: ['Corn (seed treatment)'],
        purpose: ['Fungicide', 'Insecticide'],
        technology: ['Conventional Chemical'],
        manufacturer: ['Bayer'],
        frac: ['4'],
        irac: ['4A'],
        signal: ['NONE'],
        rup: ['unknown'],
        quality: ['needs-review'],
        start: '2020-01-01',
        end: '2026-10-19',
      },
      '2026-10-19',
    );
    expect(chips.map((c) => c.label)).toEqual([
      'Search: “fludioxonil”',
      'Ingredient: Thiram',
      'Corn',
      'Fungicide',
      'Insecticide',
      'Conventional Chemical',
      'Bayer',
      'FRAC 4',
      'IRAC 4A',
      'Signal: None reported',
      'Restricted-use flag: Not supplied',
      'Missing ingredients or percentages',
      'Status date: Jan 1, 2020 – Oct 19, 2026',
    ]);
  });

  it('labels the restricted-use chip like the filter options', () => {
    const label = (rup: Filters['rup'][number]) =>
      appliedFilters({ ...base(), rup: [rup] }, '')[0].label;
    expect(label('yes')).toBe('Restricted-use flag: Yes');
    expect(label('no')).toBe('Restricted-use flag: No');
    expect(label('unknown')).toBe('Restricted-use flag: Not supplied');
  });

  it('shows the date range only when it differs from the default', () => {
    const defaults = { ...base(), end: '2026-10-19' };
    expect(appliedFilters(defaults, '2026-10-19')).toEqual([]);
    expect(appliedFilters({ ...defaults, end: '2026-01-01' }, '2026-10-19')[0].label).toBe(
      'Status date: to Jan 1, 2026',
    );
    expect(
      appliedFilters({ ...defaults, end: '', start: '2026-01-01' }, '2026-10-19')[0].label,
    ).toBe('Status date: from Jan 1, 2026');
    expect(appliedFilters({ ...defaults, end: '' }, '2026-10-19')[0].label).toBe(
      'Status date: no end date',
    );
  });

  it('clears exactly the filter behind a chip', () => {
    const f = {
      ...base(),
      query: 'x',
      sites: ['Corn (seed treatment)', 'Wheat (seed treatment)'],
      rup: ['yes' as const, 'no' as const],
      start: '2020-01-01',
      end: '2021-01-01',
    };
    const chips = appliedFilters(f, '2026-10-19');
    const byLabel = (l: string) => chips.find((c) => c.label.startsWith(l))!.key;
    expect(clearChip(f, byLabel('Search'), '2026-10-19').query).toBe('');
    expect(clearChip(f, byLabel('Corn'), '2026-10-19').sites).toEqual(['Wheat (seed treatment)']);
    expect(clearChip(f, byLabel('Restricted-use flag: Yes'), '2026-10-19').rup).toEqual(['no']);
    expect(clearChip(f, byLabel('Status date'), '2026-10-19')).toMatchObject({
      start: '',
      end: '2026-10-19',
      query: 'x',
    });
  });
});

describe('reset and options', () => {
  it('reset clears everything except sort and sets the end to the import cutoff', () => {
    const f = resetFilters({ sort: 'updated' }, catalog, '2030-01-01');
    expect(f).toMatchObject({
      query: '',
      sites: [],
      start: '',
      sort: 'updated',
      end: '2026-10-19',
    });
    expect(
      resetFilters(
        { sort: 'name' },
        { meta: { ...catalog.meta, status_date_end: undefined } },
        '2030-01-01',
      ).end,
    ).toBe('2030-01-01');
  });

  it('builds sorted, de-duplicated select options from the catalog', () => {
    const o = categoryOptions(catalog);
    expect(o.manufacturer).toEqual([...new Set(all.map((p) => p.registrant))].sort());
    expect(o.technology).toContain('Plant-Incorp. Protectant');
    expect(o.irac).toContain('4A');
  });

  it('drops chosen values that no longer exist after a catalog update', () => {
    const o = categoryOptions(catalog);
    const kept = keepValidSelections(
      {
        ...base(),
        purpose: ['Gone', 'Fungicide'],
        frac: ['4'],
        sites: ['Moon (seed treatment)', 'Wheat (seed treatment)'],
        query: 'x',
      },
      o,
    );
    expect(kept).toMatchObject({
      purpose: ['Fungicide'],
      frac: ['4'],
      sites: ['Wheat (seed treatment)'],
      query: 'x',
    });
  });

  it('toggles a tag’s values in a list filter, keeping the option order', () => {
    const order = ['Fungicide', 'Insecticide', 'Nematicide'];
    let f = toggleValues(base(), 'purpose', ['Nematicide'], order);
    expect(f.purpose).toEqual(['Nematicide']);
    f = toggleValues(f, 'purpose', ['Fungicide'], order);
    expect(f.purpose).toEqual(['Fungicide', 'Nematicide']);
    f = toggleValues(f, 'purpose', ['Nematicide'], order);
    expect(f.purpose).toEqual(['Fungicide']);
    expect(toggleValues(f, 'signal', ['DANGER']).signal).toEqual(['DANGER']);
    expect(toggleValues(f, 'signal', [])).toBe(f);
  });

  it('toggles a crop family as all of its sites', () => {
    const sites = catalog.scope.sites;
    const corn = familySites(sites, 'Corn');
    expect(corn.length).toBeGreaterThan(1);
    expect(corn.every((s) => s.startsWith('Corn'))).toBe(true);
    const wheat = 'Wheat (seed treatment)';
    // Some of the family chosen: the click adds the rest.
    let f = toggleValues({ ...base(), sites: [corn[1], wheat] }, 'sites', corn, sites);
    expect(allChosen(f.sites, corn)).toBe(true);
    expect(f.sites).toEqual(sites.filter((s) => corn.includes(s) || s === wheat));
    // All chosen: the click removes them all.
    f = toggleValues(f, 'sites', corn, sites);
    expect(f.sites).toEqual([wheat]);
    expect(allChosen([], [])).toBe(false);
  });
});
