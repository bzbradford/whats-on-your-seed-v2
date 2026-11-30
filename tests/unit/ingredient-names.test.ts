import { describe, expect, it } from 'vitest';
import { isTraitName, shortIngredientName, traitProteins } from '../../src/lib/ingredient-names';
import { norm } from '../../src/lib/format';
import type { Catalog } from '../../src/lib/types';
import { fixtureCatalog, publishedCatalog } from './fixtures';

const names = (c: Catalog) => [
  ...new Set(c.products.flatMap((p) => p.ingredients.map((a) => a.name))),
];

describe('shortIngredientName', () => {
  it.each([
    [
      'Bacillus thuringiensis Cry1Ab protein and the genetic material (PV-ZMBK07) necessary for its production in corn event MON-00810-6; % dry weight',
      'Bt Cry1Ab (PV-ZMBK07)',
    ],
    [
      'Bacillus thuringiensis Cry1F protein and the genetic material necessary for its production (plasmid insert PHI8999) in corn',
      'Bt Cry1F (PHI8999)',
    ],
    [
      'Bacillus thuringiensis Cry2Ab2 protein and the genetic material  (Vector PV-GMIR1316) necessary for production in Mon 87751 soybean',
      'Bt Cry2Ab2 (PV-GMIR1316)',
    ],
    [
      'Bacillus thuringiensis Cry1A.2 Protein and the genetic material (Vector PV -GMIR527237) necessary for its production in MON 94637 soybean event',
      'Bt Cry1A.2 (PV-GMIR527237)',
    ],
    [
      'Bacillus Thuringiensis eCry3.1Ab protein and the genetic material necessary for its  production (vector pSYN12274) in Event 5307 corn (SYN-05307-1)',
      'Bt eCry3.1Ab (pSYN12274)',
    ],
    [
      'Bacillus thuringiensis Cry34Ab1and Cry35Ab1 proteins and the genetic material (PHP27118 T-DNA) necessary for its production in corn event DP-4114-3',
      'Bt Cry34Ab1/Cry35Ab1 (PHP27118)',
    ],
    [
      'Bacillus thuringiensis Cry34Ab1 and Cry35Ab1 proteins and the genetic material necessary for their production in corn',
      'Bt Cry34Ab1/Cry35Ab1 (corn)',
    ],
    [
      'Bacillus thuringiensis CryIA(b) delta-endotoxin and the genetic material necessary for its production (plasmid vector pZ01502) in corn, when used as a plant pesticide in all raw agricultural commodities of field corn, sweet corn and popcorn.',
      'Bt Cry1Ab (pZ01502)',
    ],
    [
      'Bacillus thuringiensis Cry1Ab protein and the genetic material necessary for its production (pTDL004 or pTDL008) in Event T303-3 or T304-40 cotton plants',
      'Bt Cry1Ab (pTDL004/pTDL008)',
    ],
    [
      'Bacillus thuringiensis Vpb4Da2 protein and the genetic material necessary for its production in corn event MON 95275 (OECD Unique Identifier MON-95275-7)',
      'Bt Vpb4Da2 (MON 95275)',
    ],
    [
      'Bacillus thuringiensis moCry 1F insecticidal protein and the genetic material necessary for its production in maize',
      'Bt moCry1F (maize)',
    ],
    [
      'Modified Cry3A protein and the genetic material necessary for its production (via elements of pZM26) in Event MIR604 corn',
      'Bt mCry3A (pZM26)',
    ],
    [
      'dsRNA transcript comprising a DvSnf7 inverted repeat sequence derived from western corn rootworm (Diabrotica virgifera) and  the genetic material necessary for its production MON 87411 corn',
      'DvSnf7 dsRNA (MON 87411)',
    ],
    [
      'Pseudomonas chlororaphis IPD072Aa protein and the genetic material (PHP74643 T-DNA) necessary for its production in corn event DP-051291-2; % dry weight',
      'IPD072Aa (PHP74643)',
    ],
    [
      'Bacillus amyloliquefaciens MBI 600 (antecedent Bacillus subtilis MBI 600)',
      'Bacillus amyloliquefaciens MBI 600',
    ],
    ['Bacillus Licheniformis strain 414-01', 'Bacillus licheniformis strain 414-01'],
    ['Bacillus pumilus, strain Bu F-33', 'Bacillus pumilus strain Bu F-33'],
    [
      'Heat-Killed Burkholderia sp strain A396 cells and spent fermentation media',
      'Heat-killed Burkholderia sp. strain A396',
    ],
    ['Quillaja Saponaria, ext. (CA Index Name)', 'Quillaja saponaria extract'],
    ['Methyl bromide    (NO INERT USE)', 'Methyl bromide'],
    // Microbial Bt (not a trait) and short names stay as they are.
    [
      'Bacillus thuringiensis subsp. kurstaki strain EG2348',
      'Bacillus thuringiensis subsp. kurstaki strain EG2348',
    ],
    ['Harpin alpha beta protein', 'Harpin alpha beta protein'],
    ['Fludioxonil', 'Fludioxonil'],
    ['Metalaxyl-M', 'Metalaxyl-M'],
  ])('%s', (name, short) => {
    expect(shortIngredientName(name)).toBe(short);
  });

  describe.each([
    ['public/data/catalog.json', publishedCatalog()],
    ['fixture 2026-10-19', fixtureCatalog()],
  ] as [string, Catalog][])('every ingredient of %s', (_label, catalog) => {
    it('has a distinct short name, no longer than 60 characters', () => {
      const all = names(catalog);
      const byShort = new Map<string, Set<string>>();
      for (const name of all) {
        const short = shortIngredientName(name);
        expect(short.length, name).toBeLessThanOrEqual(60);
        expect(short.length, name).toBeGreaterThan(0);
        byShort.set(short, (byShort.get(short) ?? new Set()).add(norm(name)));
      }
      const clashes = [...byShort].filter(([, full]) => full.size > 1);
      expect(clashes).toEqual([]);
    });

    it('names a protein or RNA for every trait', () => {
      const traits = names(catalog).filter((n) => /genetic material/i.test(n));
      expect(traits.length).toBeGreaterThan(25);
      for (const name of traits) {
        expect(isTraitName(name), name).toBe(true);
        expect(traitProteins(name).length, name).toBeGreaterThan(0);
      }
    });
  });
});

describe('traitProteins', () => {
  it('normalises old protein names and lists combined traits in order', () => {
    expect(traitProteins('Bacillus thuringiensis CryIA(b) delta-endotoxin ...')).toEqual([
      'Cry1Ab',
    ]);
    expect(
      traitProteins(
        'Bacillus thuringiensis var. kurstaki delta endotoxin protein as produced by the Cry1A(c) gene',
      ),
    ).toEqual(['Cry1Ac']);
    expect(traitProteins('Bt Cry34Ab1and Cry35Ab1 proteins')).toEqual(['Cry34Ab1', 'Cry35Ab1']);
    expect(traitProteins('DvSnf7.1 RNA in corn event MON 95275')).toEqual(['DvSnf7.1 RNA']);
  });
  it('is empty for names that are not traits', () => {
    expect(traitProteins('Fludioxonil')).toEqual([]);
    expect(isTraitName('Harpin alpha beta protein')).toBe(false);
    expect(isTraitName('Bacillus thuringiensis subsp. kurstaki strain EG2348')).toBe(false);
  });
});
