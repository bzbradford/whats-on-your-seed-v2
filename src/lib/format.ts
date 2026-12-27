// Small text, date and number formatting helpers.

/**
 * Lowercase, trim and collapse whitespace. The catalog's ingredient keys are built the same
 * way (`norm` in pipeline/reference.py), so don't fold more here.
 */
export function norm(value: unknown): string {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Text as the search boxes compare it: `norm`, with typographic apostrophes, quotes and
 * hyphens as the plain ones (phones type ’, and pasted names bring ‑ or –). Not for keys.
 */
export function searchText(value: unknown): string {
  return norm(value)
    .replace(/[\u2018\u2019\u02bc\u2032]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-');
}

/**
 * Locale-independent text order for sorting: English rules, case- and accent-insensitive,
 * digits by value ("Product 2" before "Product 10"). Never depends on the browser's locale.
 */
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
export const compareText = (a: string, b: string): number => collator.compare(a, b);

/**
 * The same order with digits compared character by character, not by value: names A–Z
 * in option lists, the Ingredient guide's orders and group headings (Bt protein names
 * such as "Cry34Ab1" keep the order these lists have always had).
 */
const baseCollator = new Intl.Collator('en', { sensitivity: 'base' });
export const compareBase = (a: string, b: string): number => baseCollator.compare(a, b);

/** Distinct values A–Z (`compareBase`). */
export function aToZ(values: Iterable<string>): string[] {
  return [...new Set(values)].sort(compareBase);
}

/**
 * Lowercase ASCII words joined by hyphens, accents dropped: "Corn (field)" -> "corn-field",
 * "Café" -> "cafe". '' when nothing is left. URL values and element ids.
 */
export function slug(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

/** A small count in words for prose ("four"); digits from 11 up. */
export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? n.toLocaleString();
}

/** First letter upper-cased ("Four"). */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The scope, in the line above the tabs (ToolNotes): "14 seed-treatment sites" (no number before the catalog loads). */
export function scopeSitesText(sites: number): string {
  return sites ? count(sites, 'seed-treatment site') : 'Seed-treatment sites';
}

/** Today's date (YYYY-MM-DD) in America/Chicago, the catalog's reference time zone. */
export function localDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * "Sep 21, 2026" from a date or ISO timestamp, using only its calendar date
 * (so a UTC timestamp never shifts a day). Missing values read "Not supplied".
 */
export function fmt(d: string | null | undefined): string {
  return d
    ? new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'Not supplied';
}

/** "Corn (seed treatment)" -> "Corn". */
export function shortSite(site: string): string {
  return site.replace(/ \(seed treatment\)/gi, '');
}

/**
 * Crop families for compact displays: "Cotton (acid delinted)" and "Cotton Seed (Fuzzy)"
 * become "Cotton", "Corn (field)" becomes "Corn", "Soybeans, Edible (…)" becomes
 * "Soybeans"; others keep their short site name. De-duplicated, in site order. The exact
 * EPA sites stay in the card and dialog.
 */
export function cropFamilies(sites: string[]): string[] {
  return [...new Set(sites.map(cropFamily))];
}

/** A site's crop family: "Corn (field) (seed treatment)" -> "Corn"; others their short name. */
export function cropFamily(site: string): string {
  const short = shortSite(site);
  const match = short.match(/^(Corn|Cotton|Soybeans)\b/);
  return match ? match[1] : short;
}

/** Only https URLs are linked; anything else becomes '#'. */
export function safeUrl(url: unknown): string {
  try {
    const u = new URL(String(url));
    return u.protocol === 'https:' ? u.href : '#';
  } catch {
    return '#';
  }
}

/** Plural suffix helper: `${n} product${s(n)}`. */
export function s(n: number): string {
  return n === 1 ? '' : 's';
}

/** "1 product", "2 products"; pass the plural for irregular words ("1 match", "2 matches"). */
export function count(n: number, word: string, plural = word + 's'): string {
  return `${n.toLocaleString()} ${n === 1 ? word : plural}`;
}
