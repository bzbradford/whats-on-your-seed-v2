// Moving between Group by sections (PLAN 4i): the ↑ / ↓ toolbar on each section heading.
// Framework-free; `revealGroup` touches the DOM.

/**
 * The toolbar button a key moves to (roving focus between ↑ and ↓), or null when the key
 * isn't a move or there is nowhere to go. Arrows either way, Home (↑) and End (↓).
 */
export function groupNavKey(
  key: string,
  current: -1 | 1,
  hasPrev: boolean,
  hasNext: boolean,
): -1 | 1 | null {
  let target: -1 | 1;
  if (key === 'Home') target = -1;
  else if (key === 'End') target = 1;
  else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key))
    target = current === 1 ? -1 : 1;
  else return null;
  if ((target === -1 && !hasPrev) || (target === 1 && !hasNext) || target === current) return null;
  return target;
}

/**
 * Show a section and focus its heading: the section (or the List's heading row) is
 * scrolled to the top, below the pinned stack (`scroll-padding-top`, plus the List's
 * column headers as the row's `scroll-margin-top`), then the heading takes focus without
 * scrolling again (a stuck heading's own position isn't where its section starts).
 */
export function revealGroup(headingId: string): void {
  const heading = globalThis.document?.getElementById(headingId);
  if (!heading) return;
  const anchor = heading.closest<HTMLElement>('tr, section') ?? heading;
  anchor.scrollIntoView({ block: 'start', behavior: 'instant' });
  heading.focus({ preventScroll: true });
}
