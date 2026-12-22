// Logic of the filter multi-select (FilterMultiSelect.svelte): narrowing the option list
// by the typed text, and the keyboard model of its option list. Framework-free.

import { searchText } from './format';

export interface MultiOption {
  value: string;
  label: string;
  /** A shorter name for the closed control's summary (sites: "Corn (field)"). */
  short?: string;
  /** Products this option would show (given the other filters). */
  count?: number;
}

/**
 * A filter control on a tab: the filter's field, the control's element id (its label's
 * target and the tests' handle; the URL parameter is set in `url-state.ts`), its label
 * and the "All …" text it shows when nothing is chosen.
 */
export interface FilterControl<F extends string> {
  field: F;
  id: string;
  label: string;
  all: string;
}

/**
 * A filter's options: each value with its label and short name (`describe`), and its
 * count when counts are given (none while the catalog loads).
 */
export function filterChoices(
  values: readonly string[],
  describe: (value: string) => { label: string; short?: string },
  counts?: ReadonlyMap<string, number> | null,
): MultiOption[] {
  return values.map((value) => ({
    value,
    ...describe(value),
    ...(counts && { count: counts.get(value) ?? 0 }),
  }));
}

/**
 * The options whose label (or short label, or value) contains every typed word, in
 * their original order. Case is ignored; blank text keeps them all.
 */
export function matchOptions<T extends MultiOption>(options: readonly T[], text: string): T[] {
  const terms = searchText(text).split(' ').filter(Boolean);
  if (!terms.length) return [...options];
  return options.filter((o) => {
    const hay = searchText([o.label, o.short ?? '', o.value].join(' '));
    return terms.every((t) => hay.includes(t));
  });
}

/** Keys that move the highlighted option. */
export type MoveKey = 'ArrowDown' | 'ArrowUp' | 'Home' | 'End' | 'PageDown' | 'PageUp';

/** The highlighted index after a key press (clamped, no wrap; -1 when the list is empty). */
export function moveIndex(key: MoveKey, current: number, length: number, page = 10): number {
  if (!length) return -1;
  const last = length - 1;
  const from = Math.min(Math.max(current, -1), last);
  switch (key) {
    case 'ArrowDown':
      return Math.min(from + 1, last);
    case 'ArrowUp':
      return from < 0 ? last : Math.max(from - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return last;
    case 'PageDown':
      return Math.min(Math.max(from, 0) + page, last);
    case 'PageUp':
      return Math.max(from - page, 0);
  }
}

/**
 * Whether Space toggles the highlighted option instead of typing a space: when nothing
 * is typed yet, or after the arrow keys moved through the list since the last typing.
 */
export function spaceToggles(text: string, navigated: boolean): boolean {
  return !text || navigated;
}

/** "3 of 14 options" for the screen-reader status while filtering ('' when not). */
export function matchStatus(shown: number, total: number, text: string): string {
  if (!text.trim()) return '';
  if (!shown) return 'No matching options';
  return `${shown} of ${total} option${total === 1 ? '' : 's'}`;
}

/**
 * Scroll a list (only the list, never the page) so a highlighted option is in view, with
 * a 4px margin. The list must be the option's offsetParent (position: relative). Shared
 * by the filter list and the matrix product picker.
 */
export function scrollOptionIntoView(
  list: { scrollTop: number; readonly clientHeight: number },
  option: { readonly offsetTop: number; readonly offsetHeight: number },
): void {
  const bottom = option.offsetTop + option.offsetHeight;
  if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop - 4;
  else if (bottom > list.scrollTop + list.clientHeight)
    list.scrollTop = bottom - list.clientHeight + 4;
}
