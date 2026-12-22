import { describe, expect, it } from 'vitest';
import {
  activeSection,
  sectionFromHash,
  GUIDE_SECTIONS,
  SOURCES_SECTIONS,
} from '../../src/lib/doc-sections';
import { COPY_MESSAGES, copyText } from '../../src/lib/clipboard';
import { currencySummary } from '../../src/lib/currency';
import {
  categoryOptions,
  filterOptions,
  filterProducts,
  LIST_FILTERS,
  resetFilters,
} from '../../src/lib/filters';
import { GLOSSARY, GLOSSARY_SIZE, filterGlossary, listSeparator } from '../../src/lib/glossary';
import {
  codesForAbbreviation,
  exploreCount,
  moaRows,
  signalLink,
  signalWordKey,
  technologyLinks,
  treatmentLinks,
} from '../../src/lib/guide';
import { fixtureCatalog, publishedCatalog, publishedStatus } from './fixtures';

const catalog = fixtureCatalog();

describe('guide links into Explore', () => {
  it('counts what showProducts would show (every other filter reset)', () => {
    const shown = filterProducts(catalog, {
      ...resetFilters({ sort: 'name' }, catalog),
      purpose: ['Fungicide'],
    });
    expect(exploreCount(catalog, { purpose: ['Fungicide'] })).toBe(shown.products.length);
    expect(exploreCount(catalog, {})).toBe(catalog.products.length);
  });

  it('the count of any single option is what filtering by it shows', () => {
    const options = filterOptions(categoryOptions(catalog));
    for (const field of LIST_FILTERS) {
      // Every option of the short lists; a sample of the ingredients and companies.
      const step = Math.ceil(options[field].length / 40);
      for (const value of options[field].filter((_, i) => i % step === 0)) {
        const patch = { [field]: [value] };
        const f = { ...resetFilters({ sort: 'name' }, catalog), ...patch };
        expect(exploreCount(catalog, patch), `${field} ${value}`).toBe(
          filterProducts(catalog, f).products.length,
        );
      }
    }
    // Several values, several filters, and a value the catalog doesn't have.
    const both = exploreCount(catalog, { signal: ['DANGER', 'WARNING'] });
    expect(both).toBe(
      exploreCount(catalog, { signal: ['DANGER'] }) +
        exploreCount(catalog, { signal: ['WARNING'] }),
    );
    expect(exploreCount(catalog, { purpose: ['Fungicide'], rup: ['yes'] })).toBeLessThan(
      exploreCount(catalog, { purpose: ['Fungicide'] }),
    );
    expect(exploreCount(catalog, { frac: ['ZZ'] })).toBe(0);
  });

  it('maps treatment types to EPA purposes and pesticide types', () => {
    expect(treatmentLinks(catalog, 'Fungicide').map((l) => l.patch)).toEqual([
      { purpose: ['Fungicide'] },
    ]);
    expect(treatmentLinks(catalog, 'Nematicide')[0].count).toBeGreaterThan(0);
    expect(treatmentLinks(catalog, 'Biological biopesticide').map((l) => l.label)).toEqual([
      'Microbial',
      'Biochemical',
    ]);
    expect(treatmentLinks(catalog, 'Inoculant')).toEqual([]);
    expect(treatmentLinks(catalog, 'Something new')).toEqual([]);
  });

  it('reads the guide’s signal-word rows as filter values', () => {
    expect(signalWordKey('DANGER')).toBe('DANGER');
    expect(signalWordKey('None reported by EPA')).toBe('NONE');
    expect(signalWordKey('Not supplied')).toBe('NOT_SUPPLIED');
    expect(signalWordKey('POISON')).toBeNull();
    // Every row of the catalog's table has a link, and the counts add up to the catalog.
    const links = catalog.education!.signals.map((s) => signalLink(catalog, s.word));
    expect(links.every(Boolean)).toBe(true);
    expect(links.reduce((n, l) => n + l!.count, 0)).toBe(catalog.products.length);
  });

  it('matches the audit’s signal-word counts (fixture)', () => {
    const audit = catalog.meta.audit!.signal_word_counts!;
    for (const [key, n] of Object.entries(audit))
      expect(exploreCount(catalog, { signal: [key] })).toBe(n);
  });

  it('lists FRAC / IRAC groups in group order with their classification and counts', () => {
    const frac = moaRows(catalog, 'frac');
    expect(frac.length).toBeGreaterThan(5);
    expect(frac.find((r) => r.code === '3')?.classification).toMatch(/^DMI fungicides/);
    expect(frac.every((r) => r.count > 0)).toBe(true);
    const numeric = frac
      .map((r) => r.code)
      .filter((c) => /^\d+$/.test(c))
      .map(Number);
    expect(numeric).toEqual([...numeric].sort((a, b) => a - b));
    expect(moaRows(catalog, 'irac').some((r) => r.code === '4A')).toBe(true);
  });

  it('finds the FRAC group an abbreviation names', () => {
    const frac = moaRows(catalog, 'frac');
    expect(codesForAbbreviation(frac, 'DMI')).toEqual(['3']);
    expect(codesForAbbreviation(frac, 'SDHI')).toEqual(['7']);
    expect(codesForAbbreviation(frac, 'MOA')).toEqual([]);
  });

  it('lists EPA pesticide types, most products first', () => {
    const t = technologyLinks(catalog);
    expect(t.length).toBeGreaterThan(2);
    expect(t.map((l) => l.count)).toEqual([...t.map((l) => l.count)].sort((a, b) => b - a));
  });
});

describe('reading-tab sections', () => {
  it('reads #fragments of its own sections only', () => {
    expect(sectionFromHash('#guide-frac', GUIDE_SECTIONS)).toBe('guide-frac');
    expect(sectionFromHash('guide-frac', GUIDE_SECTIONS)).toBe('guide-frac');
    expect(sectionFromHash('#guide-frac', SOURCES_SECTIONS)).toBeNull();
    expect(sectionFromHash('#%E0%A4%A', GUIDE_SECTIONS)).toBeNull();
    expect(sectionFromHash('', GUIDE_SECTIONS)).toBeNull();
  });

  it('section ids are unique across both tabs', () => {
    const ids = [...GUIDE_SECTIONS, ...SOURCES_SECTIONS].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('marks the last section whose top passed the reading line', () => {
    const tops = [
      { id: 'a', top: -400 },
      { id: 'b', top: 80 },
      { id: 'c', top: 600 },
    ];
    expect(activeSection(tops, 100)).toBe('b');
    expect(activeSection(tops, 50)).toBe('a');
    expect(activeSection([{ id: 'a', top: 300 }], 100)).toBe('a');
    expect(activeSection(tops, 100, true)).toBe('c');
    expect(activeSection([], 100)).toBeNull();
  });
});

describe('glossary filter', () => {
  it('keeps everything for a blank query', () => {
    expect(filterGlossary(GLOSSARY, '  ')).toHaveLength(GLOSSARY.length);
    expect(GLOSSARY_SIZE).toBe(23);
  });

  it('matches terms, names and explanations; drops empty groups', () => {
    const terms = (q: string) =>
      filterGlossary(GLOSSARY, q).flatMap((g) => g.terms.map((t) => t.term));
    expect(terms('rup')).toEqual(['RUP']);
    expect(terms('a.i.')).toContain('AI / a.i.');
    expect(terms('ai')).toContain('AI / a.i.');
    expect(terms('respiration')).toEqual(['QoI', 'SDHI']);
    expect(terms('label')).toEqual(expect.arrayContaining(['PPE', 'RUP', 'PPLS', 'PDF']));
    expect(terms('fungal respiration')).toEqual(['QoI', 'SDHI']);
    expect(filterGlossary(GLOSSARY, 'zzz')).toEqual([]);
    expect(filterGlossary(GLOSSARY, 'csv').map((g) => g.title)).toEqual(['Downloads & citations']);
  });

  it('joins reference lists', () => {
    expect([0, 1].map((i) => listSeparator(i, 2))).toEqual(['', ' and ']);
    expect([0, 1, 2].map((i) => listSeparator(i, 3))).toEqual(['', ', ', ', and ']);
  });
});

describe('citation copy', () => {
  it('uses the Clipboard API when allowed', async () => {
    let copied = '';
    const ok = await copyText('x', {
      clipboard: { writeText: async (t) => void (copied = t) },
      fallback: () => false,
    });
    expect(ok).toBe(true);
    expect(copied).toBe('x');
  });

  it('falls back when the API is blocked (cross-origin iframe), then gives up', async () => {
    const blocked = {
      writeText: () => Promise.reject(new DOMException('blocked', 'NotAllowedError')),
    };
    expect(await copyText('x', { clipboard: blocked, fallback: () => true })).toBe(true);
    expect(await copyText('x', { clipboard: blocked, fallback: () => false })).toBe(false);
    expect(
      await copyText('x', {
        clipboard: null,
        fallback: () => {
          throw new Error('no document');
        },
      }),
    ).toBe(false);
    expect(COPY_MESSAGES.blocked).toMatch(/selected/);
  });
});

describe('Sources at a glance', () => {
  it('summarises the dates, count and schedule', () => {
    const c = publishedCatalog();
    const tiles = currencySummary(c, publishedStatus());
    expect(tiles.map((t) => t.label)).toEqual([
      'EPA data as of',
      'Catalog last changed',
      'Products',
      'EPA checks',
    ]);
    expect(tiles[2].value).toBe(c.products.length.toLocaleString());
    expect(currencySummary(c, null)[1].note).toMatch(/No published update status/);
  });
});
