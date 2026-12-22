import { describe, expect, it } from 'vitest';
import {
  MATRIX_NOTE,
  MATRIX_NOTES,
  SPEC_NOT_SUMMARIZED,
  cropPrefixed,
  labelSpec,
  matrixRows,
  matrixSections,
  type CellView,
} from '../../src/lib/matrix';
import { moaGroups, signalKey } from '../../src/lib/product-facts';
import { FIXTURE_TODAY, fixtureCatalog } from './fixtures';

const catalog = fixtureCatalog();
const saltro = catalog.products.find((p) => p.id === '100-1648')!;
const lumitreo = catalog.products.find((p) => p.id === '352-937')!;

describe('labelSpec guards', () => {
  it('uses a reviewed extract that still matches', () => {
    const x = labelSpec(catalog, saltro, FIXTURE_TODAY);
    expect(x.ready).toBe(true);
    expect(x.reason).toBe('Reviewed extract for Soybeans; other uses not summarized');
  });

  it('has nothing for products without an extract', () => {
    expect(
      labelSpec(catalog, { ...saltro, registration_number: '100-1648-999' }, FIXTURE_TODAY),
    ).toEqual({
      record: null,
      ready: false,
      reason: 'No reviewed label extract loaded',
    });
  });

  it('blocks a newer EPA label, a changed composition and an overdue review', () => {
    expect(
      labelSpec(catalog, { ...saltro, latest_label_date: '2026-10-01' }, FIXTURE_TODAY).reason,
    ).toBe('Review required: EPA label reference has changed');
    expect(
      labelSpec(
        catalog,
        { ...saltro, ingredients: [{ name: 'x', pc_code: '090110', percent: 40, cas: null }] },
        FIXTURE_TODAY,
      ).reason,
    ).toBe('Review required: formulation differs from the reviewed label');
    expect(labelSpec(catalog, saltro, '2028-01-01').reason).toBe('Label extract review is due');
    expect(labelSpec(catalog, saltro, '2026-01-01').ready).toBe(false);
  });
});

describe('matrixRows', () => {
  const rows = matrixRows(catalog, FIXTURE_TODAY);
  const row = (label: string) => {
    const r = rows.find((x) => x.section === undefined && x.label === label);
    if (!r || r.section !== undefined) throw new Error('missing row ' + label);
    return r;
  };

  it('has four sections in order', () => {
    expect(matrixSections(rows).map((s) => s.title)).toEqual([
      'Registration & formulation',
      'Crops & target pests',
      'Label specifications & warnings',
      'Sources & provenance',
    ]);
  });

  it('includes registration dates, groups, signal word and restricted-use flag', () => {
    for (const label of [
      'First EPA registration date',
      'FRAC fungicide groups',
      'IRAC insecticide groups',
      'EPA signal word',
      'EPA restricted-use flag',
    ])
      expect(row(label)).toBeTruthy();
  });

  it('shows reviewed label extract values and the product-wide pest index', () => {
    expect(row('Application rate / units').get(lumitreo).text).toContain('0.25 fl oz');
    const pests = row('EPA product-wide pest index').get(saltro);
    expect(pests.text).toMatch(/product-wide index/i);
    expect(pests.view.kind).toBe('pests');
  });

  it('says when no reviewed extract exists', () => {
    const other = catalog.products.find((p) => p.id === '100-1508')!;
    expect(row('Label extract coverage').get(other).text).toBe('No reviewed label extract loaded');
    expect(row('Reviewed label source / version').get(other).text).toBe(
      'No reviewed label extract loaded',
    );
  });

  it('never mentions efficacy', () => {
    const texts = rows.flatMap((r) =>
      r.section !== undefined
        ? [r.section]
        : [r.label, ...catalog.products.slice(0, 50).map((p) => r.get(p).text)],
    );
    expect(texts.join('\n')).not.toMatch(/efficacy/i);
    expect(MATRIX_NOTE).not.toMatch(/efficacy/i);
  });

  it('only links https sources', () => {
    const links = row('Product source links').get(saltro);
    expect(links.view.kind).toBe('links');
    if (links.view.kind === 'links')
      expect(links.view.links.every((l) => l.url.startsWith('https://'))).toBe(true);
  });

  const tags = (view: CellView) => {
    if (view.kind !== 'tags') throw new Error('not a tag cell: ' + view.kind);
    return view.tags;
  };
  const cruiser = catalog.products.find((p) => p.id === '100-1508')!;

  it('tags values that open Explore filtered (CSV text unchanged)', () => {
    const purposes = row('EPA product categories').get(cruiser);
    expect(purposes.text).toBe(cruiser.purposes.join('; '));
    expect(tags(purposes.view).map((t) => [t.field, t.value, t.look])).toEqual(
      cruiser.purposes.map((p) => ['purpose', p, 'purpose']),
    );
    const frac = row('FRAC fungicide groups').get(cruiser);
    expect(tags(frac.view).map((t) => t.value)).toEqual(
      moaGroups(catalog.ingredient_reference, cruiser, 'frac'),
    );
    expect(tags(frac.view)[0].label).toMatch(/^FRAC /);
    const irac = row('IRAC insecticide groups').get(saltro);
    expect(irac.text).toBe('No reviewed assignment');
    expect(irac.view).toMatchObject({ kind: 'tags', tags: [], empty: 'No reviewed assignment' });
    const sites = row('Matching seed-treatment sites').get(cruiser);
    expect(sites.text).toBe(cruiser.sites.join('\n'));
    expect(tags(sites.view).map((t) => t.value)).toEqual(cruiser.sites);
    expect(tags(row('Registrant / manufacturer').get(cruiser).view)[0]).toMatchObject({
      field: 'manufacturer',
      value: cruiser.registrant,
    });
  });

  it('tags the signal word and restricted-use flag with their filter values and basis', () => {
    const signal = row('EPA signal word').get(cruiser);
    expect(tags(signal.view)[0]).toMatchObject({ field: 'signal', value: signalKey(cruiser) });
    expect(signal.view).toMatchObject({ note: cruiser.safety?.basis || 'EPA source row' });
    expect(signal.text.split('\n')[1]).toBe(cruiser.safety?.basis || 'EPA source row');
    const rup = tags(row('EPA restricted-use flag').get(cruiser).view)[0];
    expect(rup.field).toBe('rup');
    expect(['yes', 'no', 'unknown']).toContain(rup.value);
  });

  it('lists ingredients with percentages and PC codes', () => {
    const cell = row('Active ingredients / EPA percentages').get(cruiser);
    expect(cell.view.kind).toBe('ingredients');
    if (cell.view.kind !== 'ingredients') return;
    expect(cell.view.items.map((a) => a.name)).toEqual(cruiser.ingredients.map((a) => a.name));
    expect(cell.view.items[0].detail).toMatch(/^[\d.]+% · EPA PC \d+$/);
    expect(cell.text.split('\n')[0]).toBe(
      cell.view.items[0].name + ' · ' + cell.view.items[0].detail,
    );
  });

  it("writes EPA's pest list, with the warning that it is product-wide", () => {
    const cell = row('EPA product-wide pest index').get(cruiser);
    expect(cruiser.target_pests_raw).toMatch(/^Aphids, Bean Leaf Beetle, /);
    expect(cell).toEqual({
      text:
        cruiser.target_pests_raw +
        '\nProduct-wide index; not specific to a seed-treatment crop. Verify crop and pest on the label.',
      view: { kind: 'pests', pests: cruiser.target_pests_raw },
    });
    const none = row('EPA product-wide pest index').get({ ...cruiser, target_pests_raw: '' });
    expect(none.text).toMatch(/^Not supplied\nProduct-wide index/);
    expect(none.view).toEqual({ kind: 'pests', pests: null });
  });

  it('says the extract reason once on screen, in every CSV cell', () => {
    const rate = row('Application rate / units').get(cruiser);
    expect(rate.text).toBe('No reviewed label extract loaded; consult the full product label.');
    expect(rate.view).toEqual({ kind: 'muted', text: SPEC_NOT_SUMMARIZED });
    expect(row('Application rate / units').get(lumitreo).view.kind).toBe('text');
  });

  it('keeps every comparison note', () => {
    expect(MATRIX_NOTES).toHaveLength(6);
    expect(MATRIX_NOTE).toBe(MATRIX_NOTES.join(' '));
    expect(MATRIX_NOTE).toMatch(/^Dates are separate.*state approval\.$/);
  });

  it('prefixes reviewed label text with its crop once', () => {
    expect(cropPrefixed('Soybeans (seed treatment)', '12 hours')).toBe('Soybeans: 12 hours');
    expect(cropPrefixed('Soybeans (seed treatment)', 'Soybeans: 0.25 fl oz')).toBe(
      'Soybeans: 0.25 fl oz',
    );
    expect(row('Application rate / units').get(lumitreo).text).not.toMatch(/Soybeans: Soybeans/);
  });
});
