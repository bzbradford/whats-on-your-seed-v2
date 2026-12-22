import { describe, expect, it } from 'vitest';
import { resistanceGroups, type ReferenceMap } from '../../src/lib/product-facts';
import type { Product } from '../../src/lib/types';

const reference = {
  azoxystrobin: { name: 'Azoxystrobin', frac_code: '11' },
  thiabendazole: { name: 'Thiabendazole', frac_code: '1' },
  thiamethoxam: { name: 'Thiamethoxam', irac_code: '4A' },
} as unknown as ReferenceMap;
const product = (...names: string[]) =>
  ({ ingredients: names.map((name) => ({ name })) }) as unknown as Product;

describe('resistanceGroups', () => {
  it('lists FRAC then IRAC codes, each in group order', () => {
    expect(
      resistanceGroups(reference, product('Thiamethoxam', 'Azoxystrobin', 'Thiabendazole')),
    ).toEqual([
      { field: 'frac', scheme: 'FRAC', codes: ['1', '11'] },
      { field: 'irac', scheme: 'IRAC', codes: ['4A'] },
    ]);
  });

  it('leaves out a scheme without reviewed codes', () => {
    expect(resistanceGroups(reference, product('Thiamethoxam')).map((g) => g.field)).toEqual([
      'irac',
    ]);
    expect(resistanceGroups(reference, product('Unknown'))).toEqual([]);
    expect(resistanceGroups(reference, product())).toEqual([]);
  });
});
