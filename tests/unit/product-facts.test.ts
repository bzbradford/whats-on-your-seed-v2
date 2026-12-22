import { describe, expect, it } from 'vitest';
import {
  baseRegistration,
  documentTypeText,
  epaTypeText,
  compareMoaCodes,
  coverageText,
  epaSpelling,
  groupText,
  moaGroups,
  moaClassifications,
  moaCodes,
  moaLabel,
  moaName,
  productPurposes,
  purposeParts,
  quality,
  ref,
  shownIngredientCount,
  asSignalKey,
  rupKey,
  rupText,
  RUP_LABELS,
  signalClass,
  signalTone,
  SIGNAL_VALUES,
  SIGNAL_WORDING,
  signalKey,
  signalText,
  purposeIcon,
} from '../../src/lib/product-facts';
import type { Product } from '../../src/lib/types';
import { fixtureCatalog } from './fixtures';

const catalog = fixtureCatalog();
const reference = catalog.ingredient_reference;
const product = (id: string) => catalog.products.find((p) => p.id === id)!;
const withSafety = (safety: Product['safety']) => ({ ...product('100-1508'), safety }) as Product;

describe('combined purposes', () => {
  it('splits only where every part is a purpose', () => {
    expect(purposeParts('Fungicide And Nematicide')).toEqual(['Fungicide', 'Nematicide']);
    expect(purposeParts('Fungicide/Fungistat')).toEqual(['Fungicide', 'Fungistat']);
    for (const whole of [
      'Fungicide',
      'Nonviable Microbial/Transgenic Plant',
      'Repellent Or Feeding Depressant',
      'Herbicide Terrestrial',
    ])
      expect(purposeParts(whole)).toEqual([whole]);
    expect(
      productPurposes({ purposes: ['Fungicide', 'Fungicide/Fungistat', 'Unclassified'] }),
    ).toEqual(['Fungicide', 'Fungistat', 'Unclassified']);
  });
});

describe('FRAC / IRAC group labels (one source for both tabs)', () => {
  it('one index of the reference: codes in group order, names and classification texts', () => {
    const fracs = moaCodes(reference, 'frac');
    expect(fracs).toEqual([...fracs].sort(compareMoaCodes));
    const expected = [
      ...new Set(Object.values(reference).flatMap((r) => (r.frac_code ? [r.frac_code] : []))),
    ];
    expect([...fracs].sort()).toEqual(expected.sort());
    const classifications = Object.values(reference)
      .filter((r) => r.frac_code === '3' && r.classification)
      .map((r) => r.classification);
    expect(moaClassifications(reference, 'frac', '3')).toEqual([...new Set(classifications)]);
    expect(moaClassifications(reference, 'frac', 'nope')).toEqual([]);
    expect(moaName(reference, 'frac', 'nope')).toBe('');
  });

  it('names a group from the reviewed reference, without "fungicides" / "insecticides"', () => {
    expect(moaLabel(reference, 'frac', '3')).toBe('3 · DMI');
    expect(moaLabel(reference, 'irac', '4A')).toBe('4A · Neonicotinoids');
    expect(moaName(reference, 'frac', '7')).toBe('SDHI');
    expect(moaName(reference, 'frac', 'M03')).toBe('Dithiocarbamates');
  });

  it('falls back to the bare code', () => {
    expect(moaLabel(reference, 'frac', '999')).toBe('999');
    expect(moaLabel({}, 'irac', '4A')).toBe('4A');
    // The scheme matters: IRAC 3A is not FRAC 3A.
    expect(moaName(reference, 'frac', '4A')).toBe('');
  });

  it('joins the names of several groups sharing a code, A–Z', () => {
    const two = {
      a: { ...reference['thiram'], frac_code: '9', classification: 'Beta fungicides; x' },
      b: { ...reference['thiram'], frac_code: '9', classification: 'Alpha; y' },
    };
    expect(moaLabel(two, 'frac', '9')).toBe('9 · Alpha / Beta');
  });
});

describe('ingredient classification', () => {
  it('looks up the reviewed reference by normalised name', () => {
    expect(ref(reference, { name: '  THIABENDAZOLE ' }).frac_code).toBe('1');
  });

  it('falls back to an unclassified placeholder', () => {
    const r = ref(reference, { name: 'Unknown thing' });
    expect(r).toMatchObject({ purpose: 'Unclassified', group: 'Not classified' });
    expect(r.classification).toBe('Awaiting review');
  });

  it('groups FRAC and IRAC codes per product, numeric-aware and de-duplicated', () => {
    const p = product('100-1508');
    const frac = moaGroups(reference, p, 'frac');
    expect(frac).toEqual([...new Set(frac)]);
    expect(frac).toEqual([...frac].sort(compareMoaCodes));
    expect(moaGroups(reference, p, 'irac')).toEqual(['4A']);
    expect(groupText(reference, { ...p, ingredients: [] }, 'frac')).toBe('No reviewed assignment');
  });

  it('orders group codes naturally: numbers first, then letter-prefixed groups', () => {
    const codes = ['P07', '11', 'M03', '2', '4A', 'BM02', '1', 'U12', '28', '1B', 'M01', '22'];
    expect(codes.sort(compareMoaCodes)).toEqual([
      '1',
      '1B',
      '2',
      '4A',
      '11',
      '22',
      '28',
      'BM02',
      'M01',
      'M03',
      'P07',
      'U12',
    ]);
    const p = { ...product('100-1508'), ingredients: [] } as Product;
    const withCodes = (...names: string[]) => ({
      ...p,
      ingredients: names.map((name) => ({ name, percent: 1, pc_code: null, cas: null })),
    });
    const ref2 = {
      a: { ...ref(reference, { name: 'a' }), name: 'a', frac_code: '12' },
      b: { ...ref(reference, { name: 'b' }), name: 'b', frac_code: '4' },
      c: { ...ref(reference, { name: 'c' }), name: 'c', frac_code: 'M05' },
    };
    expect(moaGroups(ref2, withCodes('c', 'a', 'b'), 'frac')).toEqual(['4', '12', 'M05']);
  });

  it('describes FRAC/IRAC coverage, including missing ingredients', () => {
    expect(coverageText(reference, { ...product('100-1508'), ingredients: [] })).toBe(
      'Ingredients missing; groups unknown',
    );
    const unknown = { name: 'Unknown thing', percent: 1, pc_code: null, cas: null };
    expect(coverageText(reference, { ...product('100-1508'), ingredients: [unknown] })).toBe(
      '1 ingredient without a reviewed FRAC/IRAC assignment',
    );
  });
});

describe('EPA signal word and restricted use', () => {
  it('distinguishes an explicit NONE from a missing signal word', () => {
    expect(signalKey(withSafety({ signal_word: 'NONE' }))).toBe('NONE');
    expect(signalText(withSafety({ signal_word: 'NONE' }))).toBe('None reported by EPA');
    expect(signalKey(withSafety({ signal_word: null }))).toBe('NOT_SUPPLIED');
    expect(signalText(withSafety({}))).toBe('Not supplied');
    expect(signalText(withSafety({ signal_word: 'CAUTION' }))).toBe('CAUTION');
  });

  it('reads an unrecognised signal word as not supplied (never an unranked key)', () => {
    expect(signalKey(withSafety({ signal_word: 'POISON' } as unknown as Product['safety']))).toBe(
      'NOT_SUPPLIED',
    );
    expect(signalText(withSafety({ signal_word: 'POISON' } as unknown as Product['safety']))).toBe(
      'Not supplied',
    );
  });

  it('emphasises DANGER and WARNING only', () => {
    expect(signalClass(withSafety({ signal_word: 'DANGER' }))).toBe('danger');
    expect(signalClass(withSafety({ signal_word: 'WARNING' }))).toBe('warning');
    expect(signalClass(withSafety({ signal_word: 'CAUTION' }))).toBe('');
  });

  it('reports the restricted-use flag as Yes / No / Not supplied', () => {
    expect(rupText(withSafety({ restricted_use: true }))).toBe('Yes');
    expect(rupText(withSafety({ restricted_use: false }))).toBe('No');
    expect(rupText(withSafety({}))).toBe('Not supplied');
    expect(rupKey(withSafety({ restricted_use: true }))).toBe('yes');
    expect(rupKey(withSafety({ restricted_use: false }))).toBe('no');
    expect(rupKey(withSafety({}))).toBe('unknown');
    expect(RUP_LABELS.unknown).toBe('Not supplied');
  });

  it('one wording table: badge text, filter option, chip', () => {
    expect(Object.keys(SIGNAL_WORDING)).toEqual([...SIGNAL_VALUES]);
    expect(SIGNAL_WORDING.NONE).toEqual({
      text: 'None reported by EPA',
      option: 'None reported by EPA',
      chip: 'None reported',
    });
    expect(SIGNAL_WORDING.NOT_SUPPLIED).toEqual({
      text: 'Not supplied',
      option: 'Not supplied / needs review',
      chip: 'Not supplied',
    });
    expect(asSignalKey('WARNING')).toBe('WARNING');
    expect(asSignalKey('POISON')).toBeNull();
    expect(asSignalKey(undefined)).toBeNull();
    expect(signalTone('DANGER')).toBe('danger');
    expect(signalTone('NONE')).toBe('');
    expect(signalTone(null)).toBe('');
  });
});

describe('ingredient-data quality', () => {
  it.each([
    ['base-linked', true, 'Related base formulation · check distributor label'],
    ['missing', false, 'Ingredients missing · exclusion check incomplete'],
    ['partial', true, 'EPA ingredient percentage missing'],
    ['verified', true, 'EPA source formulation'],
    ['label-reviewed', false, 'Label ingredients reviewed'],
    ['other', false, 'Source example'],
  ])('%s -> %s', (q, verified, text) => {
    expect(quality({ ...product('100-1508'), ingredient_quality: q, epa_verified: verified })).toBe(
      text,
    );
  });
});

describe('shownIngredientCount', () => {
  it('shows up to four, otherwise three and counts the rest', () => {
    expect([0, 1, 4, 5, 9].map((n) => shownIngredientCount(n))).toEqual([0, 1, 4, 3, 3]);
    // Printouts list them all.
    expect([4, 5, 9].map((n) => shownIngredientCount(n, true))).toEqual([4, 5, 9]);
  });
});

describe('purpose icons', () => {
  it('picks the icon of the first purpose named', () => {
    expect(purposeIcon('Fungicide')).toBe('fungus');
    expect(purposeIcon('Fungicide / nematicide')).toBe('fungus');
    expect(purposeIcon('Fungicide And Nematicide')).toBe('fungus');
    expect(purposeIcon('Insecticide / nematicide')).toBe('bug');
    expect(purposeIcon('Nematicide')).toBe('worm');
    expect(purposeIcon('Biological')).toBe('seed');
    expect(purposeIcon('Unclassified')).toBe('flask');
    expect(purposeIcon('Microbial Pesticide')).toBe('flask');
  });
});

describe("EPA's spelling of corrected names", () => {
  it('is shown when the words differ, not for casing or spacing', () => {
    expect(epaSpelling("Hybrids Containing Monsanto's", "Hybrids  Containing Monsnato'S")).toBe(
      "Hybrids Containing Monsnato'S",
    );
    expect(epaSpelling('Porter Hybrids, Inc.', 'Porter Hybrios, Inc.')).toBe(
      'Porter Hybrios, Inc.',
    );
    expect(epaSpelling("Monsanto's YieldGard", 'Monsantos Yieldgard')).toBe('Monsantos Yieldgard');
    expect(epaSpelling('Bifenthrin ST (Seed Treatment)', 'Bifenthrin St (Seed Treatment')).toBe(
      'Bifenthrin St (Seed Treatment',
    );
    expect(epaSpelling('Albaugh, LLC', 'Albaugh, Llc.')).toBeNull();
    expect(epaSpelling('Hughes Hybrids, Inc.', 'Hughes Hybrids,Inc.')).toBeNull();
    expect(epaSpelling('SmartStax Enlist', 'Smartstax\x93\x93 Enlist')).toBeNull();
    expect(epaSpelling('Maxim 4FS', ' Maxim  4fs ')).toBeNull();
    expect(
      epaSpelling('BASF Agricultural Solutions US, LLC', 'Basf Agricultural Solutions Us, Llc'),
    ).toBeNull();
  });

  it('is absent without an EPA value (older catalogs, blank registrant)', () => {
    expect(epaSpelling('Maxim 4FS', undefined)).toBeNull();
    expect(epaSpelling('Not supplied', '')).toBeNull();
  });
});

describe('product dialog facts', () => {
  it("EPA's own type of a distributor record that shows its base registration's", () => {
    expect(epaTypeText({ pesticide_type: 'Microbial' })).toBeNull();
    expect(
      epaTypeText({ pesticide_type: 'Microbial', pesticide_type_raw: 'Microbial' }),
    ).toBeNull();
    expect(epaTypeText({ pesticide_type: 'Microbial', pesticide_type_raw: 'Biochemical' })).toBe(
      'Biochemical',
    );
    expect(epaTypeText({ pesticide_type: 'Microbial', pesticide_type_raw: '' })).toBe('Blank');
  });

  it('the base registration of a record', () => {
    expect(baseRegistration('264-968-59639')).toBe('264-968');
    expect(baseRegistration('264-968')).toBe('264-968');
  });

  it('label document types', () => {
    expect(documentTypeText('sds')).toBe('Safety data sheet');
    expect(documentTypeText('supplemental_label')).toBe('Supplemental label');
    expect(documentTypeText('label')).toBe('Specimen label');
  });
});
