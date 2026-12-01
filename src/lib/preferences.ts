// Per-viewer preferences kept in localStorage. Storage may be blocked in a
// cross-origin iframe, so every access is wrapped and falls back to the default.

/** A stored string, or null when there is none or storage is unavailable. */
export function readStored(key: string, storage?: Storage | null): string | null {
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Store a string; when storage is blocked it simply isn't remembered. */
export function writeStored(key: string, value: string, storage?: Storage | null): void {
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    store?.setItem(key, value);
  } catch {
    // Not remembered; the choice still applies for this visit.
  }
}

/** One remembered choice among fixed values (anything else stored reads as the fallback). */
export interface StoredPref<T extends string> {
  readonly key: string;
  load(storage?: Storage | null): T;
  save(value: T, storage?: Storage | null): void;
}

export function storedPref<T extends string>(
  key: string,
  values: readonly T[],
  fallback: T,
): StoredPref<T> {
  return {
    key,
    load: (storage) => {
      const value = readStored(key, storage);
      return (values as readonly string[]).includes(value ?? '') ? (value as T) : fallback;
    },
    save: (value, storage) => writeStored(key, value, storage),
  };
}

export type ProductView = 'cards' | 'list';
const VIEWS: readonly ProductView[] = ['cards', 'list'];

/** Explore's Cards / List choice. */
export const viewPref = storedPref<ProductView>('cpn-seed-view', VIEWS, 'cards');

/** The Ingredient guide's Cards / List choice, remembered separately from Explore's. */
export const ingredientViewPref = storedPref<ProductView>(
  'cpn-seed-ingredient-view',
  VIEWS,
  'cards',
);
