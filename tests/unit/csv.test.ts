import { describe, expect, it } from 'vitest';
import {
  RESULTS_HEADERS,
  DATA_USE_NOTICE,
  LABEL_USE_NOTE,
  exportToasts,
  csvCell,
  labelLinksCsv,
  matrixCsv,
  resultsCsv,
  toCsv,
} from '../../src/lib/csv';
import { comparisonProducts } from '../../src/lib/compare';
import { norm } from '../../src/lib/format';
import { FIXTURE_TODAY, fixtureCatalog, publishedCatalog } from './fixtures';

const catalog = fixtureCatalog();
const product = (id: string) => catalog.products.find((p) => p.id === id)!;
const lines = (csv: string) => csv.split('\r\n');
const cells = (line: string) =>
  line
    .replace(/^\uFEFF/, '')
    .slice(1, -1)
    .split('","');

/** Every cell of one row, by header (written out, not computed, so a swapped column fails). */
const FULL_ROWS: { id: string; ingredient: string; row: Record<string, string> }[] = [
  {
    id: '100-1508',
    ingredient: 'Thiamethoxam',
    row: {
      Product: 'Cruisermaxx Vibrance',
      'EPA registration': '100-1508',
      Registrant: 'Syngenta Crop Protection, Llc',
      'Product name as in EPA workbook': 'Cruisermaxx Vibrance',
      'Registrant as in EPA workbook': 'Syngenta Crop Protection, Llc',
      'Sites in scope':
        'Alfalfa (seed treatment); Barley (seed treatment); Cereal crops (seed treatment); Corn (field) (seed treatment); Cotton (seed treatment); Soybeans (seed treatment); Wheat (seed treatment)',
      'EPA product categories': 'Fungicide; Insecticide',
      Ingredient: 'Thiamethoxam',
      'EPA reported percent; see source for basis': '20.8',
      'Ingredient purpose (reviewed)': 'Insecticide',
      'Mode-of-action group': 'IRAC 4A',
      'Data quality': 'EPA source formulation',
      'EPA status in supplied export': 'Active - Conditionally Registered',
      'EPA status date': '2014-02-27',
      'Workbook created': '2026-09-21',
      Imported: '2026-10-19T14:35:09.489547+00:00',
      'Source URL': 'https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx',
      'Ingredient evidence URL':
        'https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx',
      'CDMS URL': 'https://www.cdms.net/ldat/ldBSC000.pdf',
      Notes:
        'Active status and seed-treatment sites are reported by the supplied EPA export. Consult the current label for permitted uses.',
      'Ingredient basis': 'EPA product row',
      'Base EPA registration': '',
      'Source sheet row': '347427',
      'EPA ingredient code': '060109',
      'Technology type': 'Conventional Chemical',
      'Technology type as in EPA workbook': 'Conventional Chemical',
      'FRAC fungicide group': 'None',
      'IRAC insecticide group': '4A',
      'Classification reference version': 'IRAC MoA v11.5, February 2026',
      'Classification reviewed': '2026-10-19',
      'EPA signal word': 'CAUTION',
      'Signal word data state': 'reported',
      'EPA restricted-use flag': 'No',
      'EPA restricted-use reason': '',
      'EPA label URL from workbook':
        'https://www3.epa.gov/pesticides/chem_search/ppls/000100-01508-20260709.pdf',
      'Warning basis': 'EPA product row; current label not reviewed',
      'Data-use notice': DATA_USE_NOTICE,
    },
  },
  {
    id: '524-489-71574',
    ingredient:
      'Bacillus thuringiensis Cry1Ab protein and the genetic material (PV-ZMBK07) necessary for its production in corn event MON-00810-6; % dry weight',
    row: {
      Product: '9900 Bt',
      'EPA registration': '524-489-71574',
      Registrant: "Scott'S Quality Seeds",
      'Product name as in EPA workbook': '9900 Bt',
      'Registrant as in EPA workbook': "Scott'S Quality Seeds",
      'Sites in scope': 'Corn (field) (seed treatment)',
      'EPA product categories': 'Insecticide; Microbial Pesticide; Miticide',
      Ingredient:
        'Bacillus thuringiensis Cry1Ab protein and the genetic material (PV-ZMBK07) necessary for its production in corn event MON-00810-6; % dry weight',
      'EPA reported percent; see source for basis': '0.0014',
      'Ingredient purpose (reviewed)': 'Unclassified',
      'Mode-of-action group': 'Not classified',
      'Data quality': 'Related base formulation · check distributor label',
      'EPA status in supplied export': 'Active - Registered',
      'EPA status date': '1998-03-30',
      'Workbook created': '2026-09-21',
      Imported: '2026-10-19T14:35:09.467644+00:00',
      'Source URL': 'https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx',
      'Ingredient evidence URL':
        'https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx',
      'CDMS URL': '',
      Notes:
        'Active status and seed-treatment sites are reported by the supplied EPA export. Consult the current label for permitted uses. Ingredient values come from related base registration 524-489 because the distributor AIS field is blank. Verify the distributor label; its use claims can be narrower.',
      'Ingredient basis': 'Related EPA base registration',
      'Base EPA registration': '524-489',
      'Source sheet row': '83994',
      'EPA ingredient code': '006526',
      'Technology type': 'Biochemical',
      'Technology type as in EPA workbook': 'Biochemical',
      'FRAC fungicide group': 'Not reviewed',
      'IRAC insecticide group': 'Not reviewed',
      'Classification reference version': '',
      'Classification reviewed': '',
      'EPA signal word': 'Not supplied',
      'Signal word data state': 'missing',
      'EPA restricted-use flag': 'No',
      'EPA restricted-use reason': '',
      'EPA label URL from workbook': '',
      'Warning basis': 'EPA product row; current label not reviewed',
      'Data-use notice': DATA_USE_NOTICE,
    },
  },
  {
    id: '5905-491-38167',
    ingredient: 'Unknown',
    row: {
      Product: '3 Lb. Copper Flowable Fungicide',
      'EPA registration': '5905-491-38167',
      Registrant: 'Helena Agri-Enterprises, Llc, D/B/A Setre Chemical Company',
      'Product name as in EPA workbook': '3 Lb. Copper Flowable Fungicide',
      'Registrant as in EPA workbook': 'Helena Agri-Enterprises, Llc, D/B/A Setre Chemical Company',
      'Sites in scope': 'Barley (seed treatment); Wheat (seed treatment)',
      'EPA product categories': 'Not supplied',
      Ingredient: 'Unknown',
      'EPA reported percent; see source for basis': '',
      'Ingredient purpose (reviewed)': 'Unclassified',
      'Mode-of-action group': 'Not classified',
      'Data quality': 'Ingredients missing · exclusion check incomplete',
      'EPA status in supplied export': 'Active - Registered',
      'EPA status date': '1991-01-23',
      'Workbook created': '2026-09-21',
      Imported: '2026-10-19T14:35:09.463000+00:00',
      'Source URL': 'https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx',
      'Ingredient evidence URL':
        'https://www3.epa.gov/pesticides/appril/apprildatadump_public.xlsx',
      'CDMS URL': '',
      Notes:
        'Active status and seed-treatment sites are reported by the supplied EPA export. Consult the current label for permitted uses. Active ingredients are missing; the deltamethrin exclusion cannot be independently confirmed for this record.',
      'Ingredient basis': 'Not supplied',
      'Base EPA registration': '',
      'Source sheet row': '61028',
      'EPA ingredient code': '',
      'Technology type': 'Conventional Chemical',
      'Technology type as in EPA workbook': 'Conventional Chemical',
      'FRAC fungicide group': 'Not reviewed',
      'IRAC insecticide group': 'Not reviewed',
      'Classification reference version': '',
      'Classification reviewed': '',
      'EPA signal word': 'Not supplied',
      'Signal word data state': 'missing',
      'EPA restricted-use flag': 'No',
      'EPA restricted-use reason': '',
      'EPA label URL from workbook': '',
      'Warning basis': 'EPA product row; current label not reviewed',
      'Data-use notice': DATA_USE_NOTICE,
    },
  },
];

describe('csvCell (formula-injection safety)', () => {
  it.each([
    ['=1+1', `"'=1+1"`],
    ['+SUM(A1)', `"'+SUM(A1)"`],
    ['-2', `"'-2"`],
    ['@cmd', `"'@cmd"`],
    ['  =1', `"'  =1"`],
    ['a "quote"', '"a ""quote"""'],
    [null, '""'],
    [undefined, '""'],
    [1.04, '"1.04"'],
    ['plain', '"plain"'],
  ])('%j -> %s', (value, expected) => {
    expect(csvCell(value)).toBe(expected);
  });

  it('writes a BOM and CRLF rows', () => {
    expect(toCsv([['a'], ['b']])).toBe('﻿"a"\r\n"b"');
  });
});

describe('results CSV', () => {
  it('has one row per ingredient for every filtered product, across all pages', () => {
    const csv = resultsCsv(catalog, catalog.products);
    expect(lines(csv)).toHaveLength(
      1 + catalog.products.reduce((n, p) => n + Math.max(1, p.ingredients.length), 0),
    );
    for (const header of [
      'Workbook created',
      'Technology type',
      'FRAC fungicide group',
      'Signal word data state',
      'Warning basis',
      'Data-use notice',
    ])
      expect(RESULTS_HEADERS).toContain(header);
    expect(csv).not.toContain('State evidence sources and dates');
  });

  it("keeps EPA's spelling next to the cleaned names (fixture: the names are EPA's)", () => {
    const p = catalog.products.find((x) => x.ingredients.length === 1)!;
    const cleaned = { ...p, name_raw: 'Maxim 4fs ', registrant_raw: 'Albaugh, Llc.' };
    const [head, row] = lines(resultsCsv(catalog, [cleaned]));
    const at = (header: string) => cells(row)[cells(head).indexOf(header)];
    expect(at('Product')).toBe(p.name);
    expect(at('Product name as in EPA workbook')).toBe('Maxim 4fs ');
    expect(at('Registrant as in EPA workbook')).toBe('Albaugh, Llc.');
    const [, fixtureRow] = lines(resultsCsv(catalog, [p]));
    expect(cells(fixtureRow)[cells(head).indexOf('Registrant as in EPA workbook')]).toBe(
      p.registrant,
    );
    expect(labelLinksCsv([cleaned])).toContain('"Albaugh, Llc."');
  });

  it.each(FULL_ROWS)('writes every column of $id ($ingredient)', ({ id, ingredient, row }) => {
    const [head, ...body] = lines(resultsCsv(catalog, [product(id)])).map(cells);
    expect(head).toEqual(RESULTS_HEADERS);
    const line = body.find((r) => r[head.indexOf('Ingredient')] === ingredient)!;
    expect(line).toHaveLength(head.length);
    expect(Object.fromEntries(head.map((h, i) => [h, line[i]]))).toEqual(row);
  });

  it('says "Not reviewed" only for ingredients awaiting review', () => {
    const reviewed = new Set(Object.keys(catalog.ingredient_reference));
    const [head, ...body] = lines(resultsCsv(catalog, catalog.products)).map(cells);
    const at = (r: string[], header: string) => r[head.indexOf(header)];
    for (const r of body)
      for (const header of ['FRAC fungicide group', 'IRAC insecticide group'])
        expect(at(r, header) === 'Not reviewed').toBe(!reviewed.has(norm(at(r, 'Ingredient'))));
  });

  it('writes "Unknown" for a product without ingredients', () => {
    const missing = catalog.products.find((p) => !p.ingredients.length)!;
    expect(resultsCsv(catalog, [missing])).toContain('"Unknown"');
  });
});

describe('label links CSV', () => {
  it('covers every product and neutralises formulas', () => {
    expect(lines(labelLinksCsv(catalog.products))).toHaveLength(catalog.products.length + 1);
    expect(labelLinksCsv([{ ...catalog.products[0], name: '=1+1' }])).toContain(`'=1+1`);
  });

  it('marks distributor records as lookups with the full number', () => {
    const dp = catalog.products.find((p) => p.id === '5905-491-38167')!;
    const csv = labelLinksCsv([dp]);
    expect(csv).toContain('Lookup required');
    expect(csv).toContain('5905-491-38167');
  });

  it('dates the export and carries the label and data-use notes on every row', () => {
    const [head, row] = lines(labelLinksCsv([catalog.products[0]], FIXTURE_TODAY));
    expect(head).toContain('"Exported","Label use note","Data-use notice"');
    expect(row).toContain(`"${FIXTURE_TODAY}"`);
    expect(row).toContain('take precedence');
    expect(row).toContain(LABEL_USE_NOTE.slice(0, 40));
    expect(row).toContain(DATA_USE_NOTICE.slice(0, 40));
  });
});

describe('matrix CSV', () => {
  it('has the products, notes, sources and label extract values, without efficacy', () => {
    const ps = comparisonProducts(catalog, ['100-1648', '7969-441', '352-937', '100-1508']);
    const csv = matrixCsv(catalog, ps, FIXTURE_TODAY);
    expect(csv).toContain('First EPA registration date');
    expect(csv).toContain('0.25 fl oz');
    expect(csv).toContain('https://www3.epa.gov/');
    expect(csv).toContain('EPA 352-937');
    expect(lines(csv)[1]).toBe(
      `"Prepared","${FIXTURE_TODAY}","${FIXTURE_TODAY}","${FIXTURE_TODAY}","${FIXTURE_TODAY}"`,
    );
    expect(csv).not.toMatch(/efficacy/i);
  });

  it('includes the current catalog products it compares', () => {
    const current = publishedCatalog();
    const ps = current.products.slice(0, 4);
    const csv = matrixCsv(current, ps);
    for (const p of ps) expect(csv).toContain(p.registration_number);
  });
});

describe('export toasts', () => {
  it('pluralise correctly', () => {
    expect(exportToasts.results(1)).toBe('1 product exported with source and quality fields.');
    expect(exportToasts.results(880)).toBe('880 products exported with source and quality fields.');
    expect(exportToasts.labels(1)).toMatch(/^1 product exported in the label-link CSV/);
  });
});
