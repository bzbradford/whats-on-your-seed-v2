// Printing: how much of Explore a printout covers, the link in the print header, and the
// matrix's own print action. `AppState.printing` is on while the page prints
// (`watchPrinting`), so the browser's Print command and our print items give the same pages.

import { PAGE_SIZE, type PageInfo } from './filters';

/** Explore prints every match up to this many rows (about 25 pages as a List, 35 as Cards). */
export const PRINT_LIMIT = 100;

export interface PrintScope {
  /** Every match prints, not only the current page. */
  all: boolean;
  /** What the printout holds, in place of the result count. */
  label: string;
  /** Why only one page prints (null when everything does). */
  note: string | null;
  /** The print menu item's second line. */
  hint: string;
}

/** "Products 1–25 of 876": the page of results that prints. */
export function pageLabel(
  rows: number,
  page: Pick<PageInfo, 'start' | 'end'>,
  listings = false,
): string {
  const unit = listings ? 'Listings' : 'Products';
  return `${unit} ${page.start + 1}–${page.end} of ${rows.toLocaleString()}`;
}

/**
 * What Explore prints: `rows` listed in all (`listings`: grouped, with products under
 * several groups), `page` the one on screen, `count` the result count's text.
 */
export function printScope(
  rows: number,
  page: Pick<PageInfo, 'start' | 'end'>,
  count: string,
  listings = false,
): PrintScope {
  const unit = listings ? 'listings' : 'products';
  if (rows <= PRINT_LIMIT)
    return {
      all: true,
      label: count,
      note: null,
      hint: rows > PAGE_SIZE ? `All ${rows} ${unit}, from every page` : 'Everything shown',
    };
  const range = `${page.start + 1}–${page.end} of ${rows.toLocaleString()}`;
  return {
    all: false,
    label: pageLabel(rows, page, listings),
    note: `This printout is one page of the results. Filter to ${PRINT_LIMIT} or fewer to print them all.`,
    hint: `This page only (${range}); filter to ${PRINT_LIMIT} or fewer to print all`,
  };
}

/** The website's address for a view, wherever it is printed from (an embed, the offline file). */
export function viewLink(site: string, query: string | null): string {
  return site + (query ? '?' + query : '');
}

/**
 * Calls `set` as printing starts and ends: the print events, and the print media type for
 * previews that switch styles without them (DevTools' print emulation). Returns a stop function.
 */
export function watchPrinting(win: Window, set: (on: boolean) => void): () => void {
  const media = win.matchMedia('print');
  const on = () => set(true);
  const off = () => set(false);
  const change = () => set(media.matches);
  win.addEventListener('beforeprint', on);
  win.addEventListener('afterprint', off);
  media.addEventListener('change', change);
  if (media.matches) on();
  return () => {
    win.removeEventListener('beforeprint', on);
    win.removeEventListener('afterprint', off);
    media.removeEventListener('change', change);
  };
}

/** Print the comparison matrix with every pest list open, then put them back as they were. */
export function printMatrix(): void {
  const lists = [...document.querySelectorAll<HTMLDetailsElement>('#matrix-body details')];
  const opened = lists.map((x) => x.open);
  lists.forEach((x) => (x.open = true));
  try {
    window.print();
  } finally {
    lists.forEach((x, i) => (x.open = opened[i]));
  }
}
