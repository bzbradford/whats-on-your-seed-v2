import { describe, expect, it } from 'vitest';
import {
  ingredientViewPref,
  readStored,
  storedPref,
  viewPref,
  writeStored,
} from '../../src/lib/preferences';

function memory(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  };
}

const blocked = {
  getItem() {
    throw new Error('SecurityError');
  },
  setItem() {
    throw new Error('SecurityError');
  },
} as unknown as Storage;

describe('stored values', () => {
  it('read and write strings; blocked or absent storage reads null and never throws', () => {
    const storage = memory();
    expect(readStored('k', storage)).toBeNull();
    writeStored('k', 'v', storage);
    expect(readStored('k', storage)).toBe('v');
    expect(readStored('k', blocked)).toBeNull();
    expect(() => writeStored('k', 'v', blocked)).not.toThrow();
    expect(readStored('k', null)).toBeNull();
    expect(() => writeStored('k', 'v', null)).not.toThrow();
  });

  it('a preference accepts only its values; anything else reads as the fallback', () => {
    const pref = storedPref('size', ['s', 'm', 'l'] as const, 'm');
    expect(pref.load(memory())).toBe('m');
    expect(pref.load(memory({ size: 'l' }))).toBe('l');
    expect(pref.load(memory({ size: 'xl' }))).toBe('m');
    expect(pref.load(blocked)).toBe('m');
  });
});

describe('view preferences', () => {
  it('Explore defaults to cards and remembers list', () => {
    const storage = memory();
    expect(viewPref.load(storage)).toBe('cards');
    viewPref.save('list', storage);
    expect(storage.getItem('cpn-seed-view')).toBe('list');
    expect(viewPref.load(storage)).toBe('list');
    expect(viewPref.load(memory({ 'cpn-seed-view': 'nonsense' }))).toBe('cards');
  });

  it('the Ingredient guide remembers its own choice', () => {
    const storage = memory();
    expect(ingredientViewPref.load(storage)).toBe('cards');
    ingredientViewPref.save('list', storage);
    expect(ingredientViewPref.load(storage)).toBe('list');
    expect(storage.getItem('cpn-seed-ingredient-view')).toBe('list');
    expect(storage.getItem('cpn-seed-view')).toBeNull();
  });

  it('survive blocked storage', () => {
    expect(viewPref.load(blocked)).toBe('cards');
    expect(() => viewPref.save('list', blocked)).not.toThrow();
    expect(ingredientViewPref.load(blocked)).toBe('cards');
    expect(() => ingredientViewPref.save('list', blocked)).not.toThrow();
  });
});
