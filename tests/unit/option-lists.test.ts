// The URL is rebuilt on every state change, and the app, its links and a refresh all read
// the option lists, so each is built once per catalog (building takes ~20 ms).
import { describe, expect, it } from 'vitest';
import { categoryOptions } from '../../src/lib/filters';
import { ingredientFilterOptions } from '../../src/lib/ingredients';
import { fixtureCatalog } from './fixtures';

describe('option lists', () => {
  it('are built once per catalog', () => {
    const catalog = fixtureCatalog();
    expect(categoryOptions(catalog)).toBe(categoryOptions(catalog));
    expect(ingredientFilterOptions(catalog)).toBe(ingredientFilterOptions(catalog));
    const other = fixtureCatalog();
    expect(categoryOptions(other)).not.toBe(categoryOptions(catalog));
    expect(categoryOptions(other)).toEqual(categoryOptions(catalog));
  });
});
