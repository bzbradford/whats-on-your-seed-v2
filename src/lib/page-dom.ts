// The DOM side of navigation (tab switches, the detail dialog): focus, the scroll jump
// back to the tab bar, the phone tab row, closing the <dialog>. Safe to call without a
// document (unit tests): everything is then a no-op.

import { PIN_HEADS, scroller, stackBottom } from './sticky';

export function focusById(id: string, options?: FocusOptions): void {
  globalThis.document?.getElementById(id)?.focus(options);
}

/**
 * After a page change: back to the top of the results if it is out of view, with focus on
 * the result count. Where the tab head pins, the count is always in view in it, so the
 * results themselves are brought up below the head; elsewhere the count above them is.
 */
export function showResultsTop(resultsId: string, countId: string): void {
  const doc = globalThis.document;
  if (!doc) return;
  const target = doc.getElementById(matchMedia(PIN_HEADS).matches ? resultsId : countId);
  const align = () => {
    if (target && target.getBoundingClientRect().top < stackBottom())
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  align();
  focusById(countId, { preventScroll: true });
  // If this scroll is what pins the head, it covers the target a frame later: align again.
  requestAnimationFrame(() => requestAnimationFrame(align));
}

/**
 * Before a tab switch: where the tab bar sits when the page is scrolled past it (so the
 * bar is pinned), else null (in the hero: stay put). A new tab then starts at the top of
 * its content. Measure before swapping content: the browser's scroll anchoring moves
 * the page as the old tab hides, so measuring afterwards misses the case.
 */
export function tabBarScrollTarget(): number | null {
  const sentinel = globalThis.document?.querySelector('[data-tabs-sentinel]');
  if (!sentinel) return null;
  const page = scroller();
  const barTop = sentinel.getBoundingClientRect().top + page.scrollTop;
  return page.scrollTop > barTop ? barTop : null;
}

/** After the switch: jump to the tab bar's place (`tabBarScrollTarget`). */
export function scrollToTabBar(top: number): void {
  // Floor: scrollTo rounds, and landing a fraction past the sentinel would pin the bar.
  scroller().scrollTo({ top: Math.floor(top), behavior: 'instant' });
}

/**
 * Phones: the tab row scrolls sideways; keep the active tab in view. Only the row
 * scrolls: scrollIntoView would also move the page vertically (it honours the pinned
 * header's scroll-padding) and undo the jump to the tab bar.
 */
export function revealTab(id: string): void {
  const tab = globalThis.document?.getElementById('tab-' + id);
  const row = tab?.parentElement;
  if (!tab || !row || row.scrollWidth <= row.clientWidth) return;
  const left = tab.offsetLeft - row.offsetLeft;
  if (left < row.scrollLeft) row.scrollLeft = Math.max(0, left - 8);
  else if (left + tab.offsetWidth > row.scrollLeft + row.clientWidth)
    row.scrollLeft = left + tab.offsetWidth - row.clientWidth + 8;
}

/** Close the detail <dialog> element now: focus can't move out of a modal dialog while it's open. */
export function closeDialogElement(): void {
  (globalThis.document?.getElementById('dialog') as HTMLDialogElement | null)?.close();
}

/**
 * After the dialog closes: focus what opened it when it is still on the page and usable,
 * else the current tab.
 */
export function restoreFocus(trigger: Element | null, view: string): void {
  if (!globalThis.document) return;
  const el = trigger as HTMLElement | null;
  const valid =
    el?.isConnected &&
    el !== document.body &&
    !el.closest('[hidden]') &&
    el.getClientRects().length &&
    !(el as HTMLButtonElement).disabled;
  (valid ? el : document.getElementById('tab-' + view))?.focus();
}

/** The element that has focus (what opens a dialog), or null without a document. */
export function activeElement(): Element | null {
  return globalThis.document?.activeElement ?? null;
}

/**
 * On Back/Forward to another tab: focus the new tab when focus would otherwise be lost
 * (in the closed dialog or the hidden panel) or sit on the previous tab (the tab row's
 * roving tabindex).
 */
export function focusFollowsTab(previousView: string): boolean {
  const doc = globalThis.document;
  if (!doc) return false;
  const active = doc.activeElement;
  return (
    !active ||
    active === doc.body ||
    active.getAttribute('role') === 'tab' ||
    !!active.closest('#' + previousView)
  );
}

/**
 * After removing the applied-filter chip at `index`: which of the `remaining` chips gets
 * focus (the one now in its place, else the new last), or null when none are left (focus
 * the result count instead).
 */
export function chipToFocus(index: number, remaining: number): number | null {
  return remaining > 0 ? Math.min(index, remaining - 1) : null;
}

/**
 * A click on a List row opens its record (a mouse shortcut; the name button is the
 * keyboard path), unless it landed on a control in the row (link, button, checkbox,
 * label) or ended a text selection.
 */
export function rowClickOpens(
  event: Pick<MouseEvent, 'target'>,
  selection: () => string = () => globalThis.getSelection?.()?.toString() ?? '',
): boolean {
  const target = event.target as Element | null;
  if (target?.closest?.('a, button, input, label')) return false;
  return !selection();
}
