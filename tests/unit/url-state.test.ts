import { describe, expect, it } from 'vitest';
import {
  categoryOptions,
  emptyFilters,
  facetCounts,
  filterOptions,
  filterProducts,
  LIST_FILTERS,
  resetFilters,
  type Filters,
} from '../../src/lib/filters';
import { norm } from '../../src/lib/format';
import {
  emptyIngredientFilters,
  INGREDIENT_FILTERS,
  ingredientFilterOptions,
  type IngredientFilters,
} from '../../src/lib/ingredients';
import {
  onlySearchDiffers,
  ownedQuery,
  keepEdits,
  parseState,
  serializeState,
  withState,
  type UrlState,
} from '../../src/lib/url-state';
import { fixtureCatalog } from './fixtures';

const catalog = fixtureCatalog();
const END = '2026-10-19'; // the fixture's status_date_end, i.e. defaultEnd(catalog)

function filters(over: Partial<Filters> = {}): Filters {
  return { ...emptyFilters(), end: END, ...over };
}
function state(over: Partial<UrlState> = {}): UrlState {
  return {
    tab: 'products',
    filters: filters(),
    page: 1,
    productView: 'cards',
    dialog: null,
    compare: [],
    ...over,
  };
}
const ser = (over: Partial<UrlState> = {}) => serializeState(state(over), catalog);
const parse = (search: string) => parseState(search, catalog);

describe('serializeState', () => {
  it('writes nothing for the default state (a fresh page keeps a clean URL)', () => {
    expect(ser()).toBe('');
  });

  it('writes every products-tab value, readable, in a stable order', () => {
    const query = ser({
      filters: filters({
        query: ' thiram  metalaxyl ',
        sites: ['Corn (field) (seed treatment)', 'Soybeans (seed treatment)'],
        purpose: ['Fungicide'],
        technology: ['Conventional Chemical'],
        manufacturer: ['Syngenta Crop Protection, Llc'],
        quality: ['verified'],
        frac: ['4'],
        irac: ['4A'],
        signal: ['NOT_SUPPLIED'],
        rup: ['no'],
        start: '2020-01-01',
        end: '2025-12-31',
        sort: 'updated',
      }),
      productView: 'list',
      page: 3,
    });
    expect(query).toBe(
      'q=thiram++metalaxyl&crop=corn-field,soybeans&purpose=fungicide' +
        '&technology=conventional-chemical&manufacturer=syngenta-crop-protection-llc' +
        '&quality=verified&frac=4&irac=4a&signal=not-supplied&rup=no&from=2020-01-01' +
        '&to=2025-12-31&sort=updated&view=list&page=3',
    );
  });

  it('omits the end date only when it is the catalog default; a cleared one is to=none', () => {
    expect(ser({ filters: filters({ end: END }) })).toBe('');
    expect(ser({ filters: filters({ end: '' }) })).toBe('to=none');
    expect(ser({ filters: filters({ end: '2026-01-01' }) })).toBe('to=2026-01-01');
  });

  it('writes and reads the ingredient filter as ai=<slug list>', () => {
    expect(ser({ filters: filters({ ingredient: ['Thiram'] }) })).toBe('ai=thiram');
    expect(ser({ filters: filters({ ingredient: ['not an ingredient'] }) })).toBe('');
    expect(parse('?ai=THIRAM').products!.filters.ingredient).toEqual(['Thiram']);
    expect(parse('?ai=nope').products!.filters.ingredient).toEqual([]);
  });

  it('writes and reads hidden distributor products', () => {
    expect(ser({ filters: filters({ hideDistributors: true }) })).toBe('distributors=hide');
    expect(parse('?distributors=hide').products!.filters.hideDistributors).toBe(true);
    expect(parse('?distributors=x').products!.filters.hideDistributors).toBe(false);
  });

  it('writes an option verbatim when its slug is shared by another option', () => {
    // "Albaugh, Llc" and "Albaugh, Llc." both slug to albaugh-llc.
    expect(ser({ filters: filters({ manufacturer: ['Albaugh, Llc.'] }) })).toBe(
      'manufacturer=Albaugh,+Llc.',
    );
  });

  it('writes several values as a comma list, in option order', () => {
    expect(
      ser({
        filters: filters({
          purpose: ['Insecticide', 'Fungicide'],
          frac: ['11', '3'],
          signal: ['WARNING', 'DANGER'],
          rup: ['unknown', 'yes'],
          quality: ['needs-review', 'verified'],
        }),
      }),
    ).toBe(
      'purpose=fungicide,insecticide&quality=verified,needs-review&frac=3,11' +
        '&signal=danger,warning&rup=yes,unknown',
    );
  });

  it('writes the tab, and products values only on the products tab', () => {
    const f = filters({ purpose: ['Fungicide'], sort: 'updated' });
    expect(ser({ tab: 'guide', filters: f, page: 2, productView: 'list' })).toBe('tab=guide');
  });

  it('writes the comparison only on the matrix tab', () => {
    const compare = ['42750-75', '5905-491-38167'];
    expect(ser({ tab: 'matrix', compare })).toBe('tab=matrix&compare=42750-75,5905-491-38167');
    expect(ser({ compare })).toBe('');
    expect(ser({ tab: 'matrix' })).toBe('tab=matrix');
  });

  it('writes an open dialog on any tab', () => {
    expect(ser({ dialog: { kind: 'product', id: '42750-75' } })).toBe('product=42750-75');
    expect(ser({ tab: 'ingredients', dialog: { kind: 'ingredient', name: 'Thiabendazole' } })).toBe(
      'tab=ingredients&ingredient=thiabendazole',
    );
    // Record spelling or reference spelling: the same ingredient.
    expect(ser({ dialog: { kind: 'ingredient', name: 'THIABENDAZOLE' } })).toBe(
      'ingredient=thiabendazole',
    );
    expect(ser({ dialog: { kind: 'ingredient', name: 'not an ingredient' } })).toBe('');
  });

  it('drops sites outside the catalog scope', () => {
    expect(ser({ filters: filters({ sites: ['Moon rocks', 'Wheat (seed treatment)'] }) })).toBe(
      'crop=wheat',
    );
  });
});

describe('parseState', () => {
  it('reads an empty query as the default products view', () => {
    const parsed = parse('');
    expect(parsed).toEqual({
      tab: 'products',
      dialog: null,
      products: { filters: filters(), page: 1 },
    });
  });

  it('accepts exact values, any letter case and slugs', () => {
    const { products } = parse(
      '?crop=SOYBEANS&crop=Corn (field) (seed treatment),corn-field&purpose=FUNGICIDE' +
        '&manufacturer=Syngenta+Crop+Protection,+Llc&signal=None&frac=m01&irac=4a&sort=Signal-ASC',
    );
    expect(products!.filters).toMatchObject({
      sites: ['Corn (field) (seed treatment)', 'Soybeans (seed treatment)'],
      purpose: ['Fungicide'],
      manufacturer: ['Syngenta Crop Protection, Llc'],
      signal: ['NONE'],
      frac: ['M01'],
      irac: ['4A'],
      sort: 'signal-asc',
    });
  });

  it('reads an ambiguous slug as nothing, but the exact value still works', () => {
    expect(parse('?manufacturer=albaugh-llc').products!.filters.manufacturer).toEqual([]);
    expect(parse('?manufacturer=Albaugh,+Llc.').products!.filters.manufacturer).toEqual([
      'Albaugh, Llc.',
    ]);
  });

  it('reads comma lists and repeated parameters, in option order, dropping unknowns', () => {
    const { filters: f } = parse(
      '?purpose=insecticide,FUNGICIDE,nothing&frac=11&frac=3,zz&signal=warning,danger' +
        '&rup=unknown,yes&quality=needs-review,verified',
    ).products!;
    expect(f).toMatchObject({
      purpose: ['Fungicide', 'Insecticide'],
      frac: ['3', '11'],
      signal: ['DANGER', 'WARNING'],
      rup: ['yes', 'unknown'],
      quality: ['verified', 'needs-review'],
    });
  });

  it('reads verbatim values with commas inside a comma list', () => {
    const { filters: f } = parse(
      '?manufacturer=Albaugh,+Llc.,syngenta-crop-protection-llc,Albaugh,+Llc',
    ).products!;
    expect(f.manufacturer).toEqual(
      ['Albaugh, Llc', 'Albaugh, Llc.', 'Syngenta Crop Protection, Llc'].sort((a, b) =>
        a.localeCompare(b, 'en', { sensitivity: 'base' }),
      ),
    );
  });

  it('still reads the single-value links written before multi-select filters', () => {
    const { filters: f } = parse(
      '?purpose=fungicide&technology=microbial&frac=4&irac=4a&signal=caution&rup=no&quality=verified',
    ).products!;
    expect(f).toMatchObject({
      purpose: ['Fungicide'],
      technology: ['Microbial'],
      frac: ['4'],
      irac: ['4A'],
      signal: ['CAUTION'],
      rup: ['no'],
      quality: ['verified'],
    });
  });

  it('reads dates, a cleared end date, the view and the page', () => {
    const { products } = parse('?from=2020-02-29&to=none&view=list&page=4');
    expect(products).toEqual({
      filters: filters({ start: '2020-02-29', end: '' }),
      page: 4,
      productView: 'list',
    });
  });

  it('reads the dialog: a known product id, else a known ingredient', () => {
    expect(parse('?product=42750-75').dialog).toEqual({ kind: 'product', id: '42750-75' });
    expect(parse('?ingredient=Thiabendazole').dialog).toEqual({
      kind: 'ingredient',
      name: 'Thiabendazole',
    });
    expect(parse('?product=nope&ingredient=thiabendazole').dialog).toEqual({
      kind: 'ingredient',
      name: 'Thiabendazole',
    });
  });

  it("reads and writes Explore's grouping (group=), the same name as the guide's", () => {
    expect(ser({ filters: filters({ group: 'crop', sort: 'updated' }) })).toBe(
      'sort=updated&group=crop',
    );
    expect(parse('?group=MOA').products!.filters.group).toBe('moa');
    expect(parse('?group=zzz').products!.filters.group).toBe('none');
    expect(parse('?tab=ingredients&group=type').products).toBeUndefined();
    expect(parse('?group=crop').ingredients).toBeUndefined();
  });

  it('describes products only for the products tab or when products values are given', () => {
    expect(parse('?tab=matrix').products).toBeUndefined();
    expect(parse('?tab=data&crop=wheat').products!.filters.sites).toEqual([
      'Wheat (seed treatment)',
    ]);
  });

  it('reads the comparison: known ids, de-duplicated, at most four', () => {
    const ids = catalog.products.slice(0, 6).map((p) => p.id);
    expect(parse(`?tab=matrix&compare=${ids[0]},nope,${ids[0]},${ids[1]}`).compare).toEqual([
      ids[0],
      ids[1],
    ]);
    expect(parse(`?tab=matrix&compare=${ids.join(',')}`).compare).toEqual(ids.slice(0, 4));
    expect(parse('?tab=matrix&compare=nope').compare).toBeUndefined();
    expect(parse('?tab=matrix').compare).toBeUndefined();
  });

  it.each([
    '?tab=admin',
    '?tab=',
    '?sort=price',
    '?sort=__proto__',
    '?sort=constructor',
    '?crop=moon&purpose=nothing&technology=x&manufacturer=&quality=great&frac=999&irac=zz',
    '?signal=loud&rup=maybe',
    '?from=2026-02-30&to=yesterday',
    '?from=20200101&to=2020-1-1',
    '?page=-2',
    '?page=abc',
    '?page=1e9',
    '?page=0',
    '?view=grid',
    '?product=&ingredient=',
    '?product=%E0%A4%A',
    '?%%%=%%%&q',
    '?compare=,,,',
    '?q=&q=second',
    '&&&=&',
    'not a query at all',
  ])('drops junk without throwing: %j', (search) => {
    const parsed = parse(search);
    expect(parsed.tab).toBe('products');
    expect(parsed.dialog).toBeNull();
    expect(parsed.compare).toBeUndefined();
    const f = parsed.products!.filters;
    expect({ ...f, query: '' }).toEqual(filters());
    expect(parsed.products!.page).toBe(1);
    expect(parsed.products!.productView).toBeUndefined();
    // And the canonical form of junk is a clean URL.
    expect(serializeState(state({ filters: f, page: parsed.products!.page }), catalog)).toBe(
      f.query ? `q=${f.query}` : '',
    );
  });

  it('caps the search text', () => {
    expect(parse('?q=' + 'x'.repeat(1000)).products!.filters.query).toHaveLength(200);
  });

  it('works before the catalog loads (tab only)', () => {
    const empty = {
      products: [],
      meta: {},
      scope: { sites: [] },
      ingredient_reference: {},
    } as unknown as typeof catalog;
    expect(parseState('?tab=guide&crop=wheat&product=42750-75', empty).tab).toBe('guide');
  });
});

describe('round trips', () => {
  const ids = catalog.products.slice(0, 3).map((p) => p.id);
  const cases: [string, Partial<UrlState>][] = [
    ['default', {}],
    [
      'every filter',
      {
        filters: filters({
          query: 'metalaxyl',
          sites: catalog.scope.sites.slice(0, 5),
          purpose: ['Fungicide', 'Insecticide'],
          technology: ['Microbial'],
          manufacturer: ['Albaugh, Llc', 'Bayer Cropscience, Llc'],
          quality: ['needs-review'],
          frac: ['3', 'M01'],
          irac: ['4A'],
          signal: ['DANGER', 'CAUTION'],
          rup: ['unknown'],
          start: '2001-01-01',
          end: '',
          sort: 'ingredient-desc',
        }),
        productView: 'list',
        page: 2,
      },
    ],
    ['every site', { filters: filters({ sites: [...catalog.scope.sites] }) }],
    ['ambiguous manufacturer', { filters: filters({ manufacturer: ['Albaugh, Llc'] }) }],
    [
      'two ambiguous manufacturers',
      { filters: filters({ manufacturer: ['Albaugh, Llc', 'Albaugh, Llc.'] }) },
    ],
    ['product dialog', { dialog: { kind: 'product', id: ids[1] } }],
    [
      'ingredient dialog',
      { tab: 'ingredients', dialog: { kind: 'ingredient', name: 'Iprodione' } },
    ],
    ['matrix', { tab: 'matrix', compare: ids }],
    ['other tab', { tab: 'data' }],
  ];
  it.each(cases)('%s: parse(serialize(state)) reproduces it', (_name, over) => {
    const original = state(over);
    const query = serializeState(original, catalog);
    const parsed = parse('?' + query);
    expect(parsed.tab).toBe(original.tab);
    expect(parsed.dialog).toEqual(original.dialog);
    if (original.tab === 'products') {
      expect(parsed.products!.filters).toEqual(original.filters);
      expect(parsed.products!.page).toBe(original.page);
      expect(parsed.products!.productView ?? 'cards').toBe(original.productView);
    } else expect(parsed.products).toBeUndefined();
    if (original.tab === 'matrix') expect(parsed.compare).toEqual(original.compare);
    // And serializing again gives the same text.
    const again = serializeState(
      {
        ...original,
        ...(parsed.products && {
          filters: parsed.products.filters,
          page: parsed.products.page,
          productView: parsed.products.productView ?? 'cards',
        }),
        compare: parsed.compare ?? original.compare,
        dialog: parsed.dialog,
      },
      catalog,
    );
    expect(again).toBe(query);
  });

  it('sites come back in catalog order whatever the link order', () => {
    const sites = catalog.scope.sites;
    const query = '?crop=' + ['wheat', 'alfalfa'].join(',');
    expect(parse(query).products!.filters.sites).toEqual([sites[0], sites.at(-1)]);
  });
});

describe('withState / ownedQuery', () => {
  it('keeps foreign parameters (embed, tags) verbatim, before ours', () => {
    expect(withState('?embed', 'crop=soybeans')).toBe('?embed&crop=soybeans');
    expect(withState('?embed&crop=corn&utm_source=x', 'crop=soybeans')).toBe(
      '?embed&utm_source=x&crop=soybeans',
    );
    expect(withState('?embed=1&q=old', '')).toBe('?embed=1');
    expect(withState('?q=old&tab=guide', '')).toBe('');
    expect(withState('', 'tab=data')).toBe('?tab=data');
    expect(withState('?%ZZ=1', 'tab=data')).toBe('?%ZZ=1&tab=data');
  });

  it('ownedQuery is the part of a search this module owns', () => {
    expect(ownedQuery('?embed&crop=soybeans&page=2')).toBe('crop=soybeans&page=2');
    expect(ownedQuery('?embed')).toBe('');
    expect(ownedQuery(withState('?embed', ser({ tab: 'data' })))).toBe('tab=data');
  });
});

describe('onlySearchDiffers', () => {
  it('is true only when the search text alone changed', () => {
    expect(onlySearchDiffers('q=a&crop=wheat', 'q=ab&crop=wheat')).toBe(true);
    expect(onlySearchDiffers('crop=wheat', 'q=a&crop=wheat')).toBe(true);
    expect(onlySearchDiffers('q=a', 'q=a')).toBe(false);
    expect(onlySearchDiffers('q=a', 'q=a&page=2')).toBe(false);
    expect(onlySearchDiffers('q=a', 'tab=data')).toBe(false);
  });
});

describe('combined purposes in links from before 2026-12-22', () => {
  const purposes = (value: string) => parse('?purpose=' + value).products!.filters.purpose;

  it.each([
    ['fungicide-and-nematicide', ['Fungicide', 'Nematicide']],
    ['fungicide-fungistat', ['Fungicide', 'Fungistat']],
    ['bacteriocide-bacteriostat', ['Bacteriocide', 'Bacteriostat']],
    ['Fungicide/Fungistat', ['Fungicide', 'Fungistat']],
    ['Fungicide+And+Nematicide', ['Fungicide', 'Nematicide']],
    ['insecticide,fungicide-and-nematicide', ['Fungicide', 'Insecticide', 'Nematicide']],
  ])('%s is read as its parts', (value, expected) => {
    expect(purposes(value)).toEqual(expected);
  });

  it('other values are read as before: whole categories, and unknown ones dropped', () => {
    expect(purposes('nonviable-microbial-transgenic-plant')).toEqual([
      'Nonviable Microbial/Transgenic Plant',
    ]);
    expect(purposes('plant-growth-regulator')).toEqual(['Plant Growth Regulator']);
    expect(purposes('fungicide-nothing')).toEqual([]);
  });
});

describe('keepEdits', () => {
  it('fields changed from the untouched value win over the described ones', () => {
    const untouched = { query: '', purpose: [] as string[], sort: 'name' };
    const described = { query: 'thiram', purpose: ['Fungicide'], sort: 'updated' };
    expect(keepEdits(described, untouched, untouched)).toEqual(described);
    expect(keepEdits(described, { ...untouched, query: 'cap' }, untouched)).toEqual({
      ...described,
      query: 'cap',
    });
    expect(
      keepEdits(described, { ...untouched, purpose: ['Miticide'] }, untouched).purpose,
    ).toEqual(['Miticide']);
  });
});

describe('list filter tables', () => {
  it('every Explore list filter round-trips through its parameter (last two options)', () => {
    const options = filterOptions(categoryOptions(catalog));
    for (const field of LIST_FILTERS) {
      const chosen = options[field].slice(-2);
      const search = ser({ filters: filters({ [field]: chosen }) });
      expect(search, field).not.toBe('');
      expect(parse('?' + search).products!.filters[field], field).toEqual(chosen);
    }
  });

  it('every guide list filter round-trips through its parameter (last two options)', () => {
    const options = ingredientFilterOptions(catalog);
    for (const field of INGREDIENT_FILTERS) {
      const chosen = options[field].slice(-2);
      const ingredients = {
        filters: { ...emptyIngredientFilters(), [field]: chosen },
        view: 'cards' as const,
      };
      const search = ser({ tab: 'ingredients', ingredients });
      expect(search, field).not.toBe('tab=ingredients');
      expect(parse('?' + search).ingredients!.filters[field], field).toEqual(chosen);
    }
  });
});

describe('Ingredient guide parameters', () => {
  const SOY = 'Soybeans (seed treatment)';
  const ing = (over: Partial<IngredientFilters> = {}, view: 'cards' | 'list' = 'cards') => ({
    filters: { ...emptyIngredientFilters(), ...over },
    view,
  });
  const sdhi = 'SDHI fungicides';

  it("are written on the ingredients tab only, with Explore's names where they match", () => {
    const ingredients = ing(
      {
        query: 'bacillus ',
        purpose: ['Fungicide'],
        frac: ['11', '3'],
        chemistry: [sdhi],
        type: ['Microbial'],
        sites: [SOY],
        review: ['awaiting'],
        sort: 'products',
        group: 'type',
      },
      'list',
    );
    expect(ser({ tab: 'ingredients', ingredients })).toBe(
      'tab=ingredients&q=bacillus&purpose=fungicide&frac=3,11' +
        '&chem=sdhi-fungicides&type=microbial&crop=soybeans' +
        '&review=awaiting&sort=products&group=type&view=list',
    );
    expect(ser({ tab: 'products', ingredients })).toBe('');
    expect(ser({ tab: 'ingredients', ingredients: ing() })).toBe('tab=ingredients');
  });

  it('are read back (any case, slugs, verbatim); unknown values dropped', () => {
    const parsed = parse(
      '?tab=ingredients&q=thiram&purpose=FUNGICIDE,nope&frac=3&frac=m01' +
        '&chem=sdhi-fungicides&crop=soybeans&review=reviewed&sort=group-desc' +
        '&view=list',
    );
    expect(parsed.ingredients).toEqual({
      filters: {
        ...emptyIngredientFilters(),
        query: 'thiram',
        purpose: ['Fungicide'],
        frac: ['3', 'M01'],
        chemistry: [sdhi],
        sites: [SOY],
        review: ['reviewed'],
        sort: 'group-desc',
      },
      view: 'list',
    });
    expect(parsed.products).toBeUndefined();
    expect(parse('?tab=ingredients&sort=zzz&group=zzz').ingredients).toEqual({
      filters: emptyIngredientFilters(),
    });
    expect(parse('?tab=ingredients&group=MOA').ingredients?.filters.group).toBe('moa');
    // A chemical group named by its full classification text (written verbatim before).
    expect(
      parse('?tab=ingredients&chem=SDHI+fungicides;+respiration+complex+II').ingredients?.filters
        .chemistry,
    ).toEqual([sdhi]);
  });

  it('old ing- links are read, then written with the new names', () => {
    const old =
      '?tab=ingredients&ing-q=thiram&ing-purpose=FUNGICIDE&ing-frac=3&ing-frac=m01' +
      '&ing-chem=sdhi-fungicides&ing-crop=soybeans&ing-review=reviewed&ing-sort=group-desc' +
      '&ing-group=type&ing-view=list';
    const parsed = parse(old);
    expect(parsed.ingredients).toEqual({
      filters: {
        ...emptyIngredientFilters(),
        query: 'thiram',
        purpose: ['Fungicide'],
        frac: ['3', 'M01'],
        chemistry: [sdhi],
        sites: [SOY],
        review: ['reviewed'],
        sort: 'group-desc',
        group: 'type',
      },
      view: 'list',
    });
    expect(parsed.products).toBeUndefined();
    expect(ser({ tab: 'ingredients', ingredients: parsed.ingredients as never })).toBe(
      'tab=ingredients&q=thiram&purpose=fungicide&frac=3,m01&chem=sdhi-fungicides' +
        '&crop=soybeans&review=reviewed&sort=group-desc&group=type&view=list',
    );
    // A new name wins over its old one.
    expect(parse('?tab=ingredients&frac=3&ing-frac=11').ingredients?.filters.frac).toEqual(['3']);
    // Old names describe the guide whatever the tab (they were never Explore's).
    expect(parse('?ing-frac=11').ingredients?.filters.frac).toEqual(['11']);
    expect(parse('?ing-frac=11').products?.filters.frac).toEqual([]);
  });

  it('old ing-tech links read as ingredient types', () => {
    const read = (q: string) => parse('?tab=ingredients&' + q).ingredients?.filters.type;
    expect(read('ing-tech=microbial')).toEqual(['Microbial']);
    expect(read('ing-tech=plant-incorp-protectant,conventional-chemical')).toEqual([
      'Conventional chemical',
      'Plant-incorporated protectant',
    ]);
    expect(read('ing-tech=antimicrobial')).toEqual(['Conventional chemical']);
    // A type wins; the old parameter isn't written back.
    expect(read('type=biochemical&ing-tech=microbial')).toEqual(['Biochemical']);
    expect(read('ing-type=biochemical&ing-tech=microbial')).toEqual(['Biochemical']);
    const parsed = parse('?tab=ingredients&ing-tech=microbial').ingredients!;
    expect(ser({ tab: 'ingredients', ingredients: parsed as never })).toBe(
      'tab=ingredients&type=microbial',
    );
  });

  it('parsing is tab-scoped: a guide link never sets Explore, nor the reverse', () => {
    expect(parse('?tab=data').ingredients).toBeUndefined();
    expect(parse('?crop=soybeans').ingredients).toBeUndefined();
    expect(parse('?crop=soybeans').products?.filters.sites).toEqual([SOY]);
    const guide = parse('?tab=ingredients&frac=3&crop=soybeans&q=thiram&sort=products');
    expect(guide.products).toBeUndefined();
    expect(guide.ingredients?.filters).toMatchObject({
      frac: ['3'],
      sites: [SOY],
      query: 'thiram',
      sort: 'products',
    });
    const explore = parse('?frac=3&q=thiram&type=microbial&review=awaiting');
    expect(explore.ingredients).toBeUndefined();
    expect(explore.products?.filters).toMatchObject({ frac: ['3'], query: 'thiram' });
    // The ingredient dialog parameter is unchanged.
    expect(parse('?tab=ingredients&ingredient=sedaxane').dialog).toEqual({
      kind: 'ingredient',
      name: 'Sedaxane',
    });
  });

  it('round-trip and are owned (not kept as foreign parameters)', () => {
    const ingredients = ing({ irac: ['4A'], sort: 'name-desc' });
    const query = ser({ tab: 'ingredients', ingredients });
    expect(parse('?' + query).ingredients).toEqual({ filters: ingredients.filters });
    expect(withState('?embed&ing-frac=3&chem=x', query)).toBe('?embed&' + query);
    expect(onlySearchDiffers('tab=ingredients&q=a', 'tab=ingredients&q=ab')).toBe(true);
    expect(onlySearchDiffers('tab=ingredients&q=a', 'tab=ingredients&frac=3')).toBe(false);
  });
});

describe('ingredient identity: a reference name that differs from its record key', () => {
  // Every reviewed name in the fixture normalises to its key; rename one so it doesn't.
  const renamed = fixtureCatalog();
  const key = 'thiabendazole';
  renamed.ingredient_reference[key] = {
    ...renamed.ingredient_reference[key],
    name: 'Thiabendazole (TBZ)',
  };
  const recordName = renamed.products
    .flatMap((p) => p.ingredients)
    .find((a) => norm(a.name) === key)!.name;
  const listing = renamed.products.filter((p) =>
    p.ingredients.some((a) => norm(a.name) === key),
  ).length;

  it('the option, its count and the filter agree', () => {
    expect(listing).toBeGreaterThan(0);
    expect(categoryOptions(renamed).ingredient).toContain('Thiabendazole (TBZ)');
    const f = resetFilters({ sort: 'name' }, renamed);
    expect(facetCounts(renamed, f).ingredient.get('Thiabendazole (TBZ)')).toBe(listing);
    const chosen = { ...f, ingredient: ['Thiabendazole (TBZ)'] };
    expect(filterProducts(renamed, chosen).products).toHaveLength(listing);
  });

  it('the dialog stays in the URL and reads back as the record name', () => {
    for (const name of [recordName, 'Thiabendazole (TBZ)']) {
      const search = serializeState(state({ dialog: { kind: 'ingredient', name } }), renamed);
      expect(search).toBe('ingredient=thiabendazole-tbz');
      expect(parseState('?' + search, renamed).dialog).toEqual({
        kind: 'ingredient',
        name: recordName,
      });
    }
  });
});
