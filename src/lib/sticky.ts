// The sticky stack (4a follow-up 4): the tab bar pins at the top at every width; on
// desktop the products search + toolbar row pins under it. Their pinned heights are
// published as CSS custom properties on <html> so other parts can sit below them:
//   --tabs-h  height of the stuck tab bar (CSS fallbacks until it first sticks)
//   --head-h  height of the pinned head of the visible tab (Explore's search + toolbar
//             row, or the Ingredient guide's controls; 0 on phones and other tabs)
// Group by section headings (GroupHeading) stick below both, and in the List views below
// the column headers too (`--list-head-h`, set on the table); they never change the
// pinned parts' heights.
// `scroll-padding-top` uses both, so focus(), anchors and scrollIntoView land below.

/**
 * Which element last published each variable. Several tabs have a pinned head that
 * publishes `--head-h`; a hidden tab's head must not reset the visible one's value
 * (it would, on any resize), so only the current owner may clear it.
 */
const owners = new Map<string, HTMLElement>();

/**
 * Publish an element's *pinned* height as a CSS variable on <html>, so offsets that
 * depend on it stay put while things pin and unpin (moving offsets made the sticky
 * sidebar jump under the pointer). The element counts as pinned while it has
 * `pinnedClass`; `active()` false (hidden, or not pinnable at this width) publishes 0;
 * otherwise the last pinned value is kept. Driven by the DOM itself (class and size
 * observers), so it can't run ahead of rendering.
 */
export function publishPinnedHeight(
  el: HTMLElement,
  variable: string,
  pinnedClass: string,
  active: () => boolean = () => true,
) {
  const update = () => {
    const owner = owners.get(variable);
    if (!active() || el.offsetParent === null) {
      // Hidden or not pinnable: clear the value, unless another element publishes it.
      if (owner && owner !== el) return;
      owners.delete(variable);
      document.documentElement.style.setProperty(variable, '0px');
    } else if (el.classList.contains(pinnedClass)) {
      owners.set(variable, el);
      document.documentElement.style.setProperty(variable, el.offsetHeight + 'px');
    }
  };
  const sizes = new ResizeObserver(update);
  sizes.observe(el, { box: 'border-box' });
  const classes = new MutationObserver(update);
  classes.observe(el, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', update);
  update();
  return {
    update,
    destroy() {
      sizes.disconnect();
      classes.disconnect();
      window.removeEventListener('resize', update);
      const owner = owners.get(variable);
      if (owner && owner !== el) return;
      owners.delete(variable);
      document.documentElement.style.removeProperty(variable);
    },
  };
}

/**
 * The element that scrolls the page: in ?embed the body (embed.css makes <html>
 * `overflow: hidden` and the body the scroller), else the document's scrolling element.
 * Use it, not `window.scroll*` / `scrollY`, which do nothing (or read 0) in ?embed.
 */
export function scroller(): HTMLElement {
  return document.documentElement.dataset.view === 'embed'
    ? document.body
    : ((document.scrollingElement as HTMLElement | null) ?? document.documentElement);
}

/**
 * Call `update` on any scroll (window or the ?embed body scroller) and resize, once per
 * frame. Returns a cleanup.
 */
export function onScrollFrame(update: () => void) {
  let frame = 0;
  const schedule = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
  };
  document.addEventListener('scroll', schedule, { capture: true, passive: true });
  window.addEventListener('resize', schedule);
  update();
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener('scroll', schedule, { capture: true });
    window.removeEventListener('resize', schedule);
  };
}

/** Desktop layout (where the products head pins too). */
export const DESKTOP = '(min-width: 701px)';

/**
 * Keep an element's share of the page height constant when it slims down while pinned
 * (it has `pinnedClass`). Without this, a short page near its end can loop: pinning
 * shrinks the page, the scroll position clamps, the element unpins and grows, and so
 * on. While pinned, the lost height is added back as bottom margin (in flow, above the
 * visible area). Driven by class and size observers.
 */
export function flowKeeper(el: HTMLElement, pinnedClass: string) {
  let natural = 0;
  const outer = () => {
    const style = getComputedStyle(el);
    return el.offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
  };
  const apply = () => {
    el.style.marginBottom = '';
    if (!el.classList.contains(pinnedClass)) {
      natural = outer();
      return;
    }
    const extra = natural - outer();
    if (extra > 0)
      el.style.marginBottom = parseFloat(getComputedStyle(el).marginBottom) + extra + 'px';
  };
  const sizes = new ResizeObserver(apply);
  sizes.observe(el, { box: 'border-box' });
  const classes = new MutationObserver(apply);
  classes.observe(el, { attributes: true, attributeFilter: ['class'] });
  apply();
  return () => {
    sizes.disconnect();
    classes.disconnect();
    el.style.marginBottom = '';
  };
}

/**
 * Publish a List table's column-header height as `--list-head-h` on the table, so its
 * Group by heading rows stick just below the sticky headers (and scroll clear of them).
 * 0 where the headers are hidden (phones). Returns a cleanup.
 */
export function listHeadHeight(table: HTMLTableElement | undefined) {
  const head = table?.tHead;
  if (!table || !head) return;
  const observer = new ResizeObserver(() =>
    table.style.setProperty('--list-head-h', head.offsetHeight + 'px'),
  );
  observer.observe(head);
  return () => observer.disconnect();
}
