<script lang="ts">
  import { groupNavKey } from '../lib/group-nav';

  // A Group by section heading (both tabs, Cards and List): the group's name, "(continued)"
  // when the section began on an earlier page, and its count. `level` is the heading
  // level (3; trait sub-sections of the guide's List 4). `row`: inside a List view's
  // heading row (the table cell draws the band and sticks); otherwise a band over a card
  // grid that sticks below the pinned stack while its section is in view.
  //
  // `prev` / `next` name the adjacent groups; the ↑ / ↓ buttons call `onjump(-1 | 1)`,
  // and the parent moves there (`revealGroup`: scroll, then focus that heading). The two
  // buttons are one toolbar with one tab stop (arrow keys move between them), so each
  // heading adds a single stop to the tab order. The toolbar is named after its group
  // ("Alfalfa: other groups"), so a list of landmarks and toolbars tells them apart.
  //
  // A sticky heading's height is published on its section (`--group-head-h`), so items in
  // it scroll clear of the stuck heading when focused (`scroll-margin-top`). Headings
  // that don't stick (`sticky={false}`: the guide List's trait sub-headings, which share
  // their section's <tbody>) don't publish, or they would overwrite it.
  let {
    id,
    label,
    count,
    continued = false,
    level = 3,
    row = false,
    sticky = true,
    prev,
    next,
    onjump,
  }: {
    id: string;
    label: string;
    count: string;
    continued?: boolean;
    level?: number;
    row?: boolean;
    /** Sticks while its section is in view, so it publishes `--group-head-h`. */
    sticky?: boolean;
    /** The previous group's name; undefined for the first. */
    prev?: string;
    next?: string;
    onjump?: (direction: -1 | 1) => void;
  } = $props();

  const nav = $derived(!!onjump && (prev !== undefined || next !== undefined));
  /** Which button holds the toolbar's tab stop (an enabled one). */
  let active = $state<-1 | 1>(1);
  const stop = $derived(next === undefined ? -1 : prev === undefined ? 1 : active);

  let el: HTMLElement | undefined = $state();
  $effect(() => {
    if (!el || !sticky) return;
    const band = (row ? el.closest<HTMLElement>('td') : null) ?? el;
    const section = band.closest<HTMLElement>('section, tbody');
    if (!section) return;
    const observer = new ResizeObserver(() =>
      section.style.setProperty('--group-head-h', band.offsetHeight + 'px'),
    );
    observer.observe(band);
    return () => observer.disconnect();
  });

  function onKeydown(event: KeyboardEvent) {
    const move = groupNavKey(event.key, stop, prev !== undefined, next !== undefined);
    if (move === null) return;
    event.preventDefault();
    active = move;
    (event.currentTarget as HTMLElement)
      .querySelector<HTMLButtonElement>(`[data-direction="${move}"]`)
      ?.focus();
  }
</script>

<div class="group-head" data-testid="group-head" class:row bind:this={el}>
  <svelte:element
    this={'h' + level}
    class="group-heading"
    data-testid="group-heading"
    {id}
    tabindex="-1"
  >
    <span>
      {label}{#if continued}<span class="continued">&nbsp;(continued)</span>{/if}
    </span><span class="group-count">{count}</span>
  </svelte:element>
  {#if nav}
    <!-- svelte-ignore a11y_interactive_supports_focus (the buttons take focus) -->
    <div class="group-nav" role="toolbar" aria-label="{label}: other groups" onkeydown={onKeydown}>
      <button
        type="button"
        data-direction="-1"
        tabindex={stop === -1 ? 0 : -1}
        disabled={prev === undefined}
        aria-label={prev === undefined ? 'Previous group' : `Previous group: ${prev}`}
        title={prev === undefined ? undefined : `Previous group: ${prev}`}
        onclick={() => onjump?.(-1)}
        onfocus={() => (active = -1)}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2.5 11 9.5H1z" /></svg>
      </button><button
        type="button"
        data-direction="1"
        tabindex={stop === 1 ? 0 : -1}
        disabled={next === undefined}
        aria-label={next === undefined ? 'Next group' : `Next group: ${next}`}
        title={next === undefined ? undefined : `Next group: ${next}`}
        onclick={() => onjump?.(1)}
        onfocus={() => (active = 1)}
      >
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 9.5 1 2.5h10z" /></svg>
      </button>
    </div>
  {/if}
</div>

<style>
  /* Sticks below the pinned stack (tab bar + the tab's pinned head) while its section is
     in view; under the head (z-index 20), over the cards. */
  .group-head {
    position: sticky;
    top: calc(var(--tabs-h, 51px) + var(--head-h, 0px));
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 8px 12px;
    margin: 0 0 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--color-line);
    background: var(--color-surface);
  }
  .group-head.row {
    position: static;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
  }
  .group-nav {
    display: flex;
    flex: none;
    gap: 4px;
  }
  /* Square buttons (the legacy 44 px button min-height would stretch them) with solid
     triangles. */
  .group-nav button {
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    min-height: 32px;
    padding: 0;
    border: 1px solid var(--color-line-popup);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
    color: var(--color-brand-700);
    font-size: 1rem;
    font-weight: 700;
    line-height: 1;
  }
  .group-nav svg {
    width: 12px;
    height: 12px;
    fill: currentColor;
  }
  .group-nav button:hover:not(:disabled) {
    background: var(--color-brand-50);
    border-color: var(--color-control);
  }
  .group-nav button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  @media print {
    .group-head {
      position: static;
    }
    .group-nav {
      display: none;
    }
  }
  .group-heading {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 12px;
    margin: 0;
    color: var(--color-brand-700);
    font: 700 1.375rem/1.3 var(--font-heading);
    overflow-wrap: anywhere;
  }
  .row .group-heading {
    font-size: 1.125rem;
  }
  .row h4.group-heading {
    font-size: 1rem;
  }
  .group-heading:focus {
    outline: none;
  }
  .group-heading:focus-visible {
    outline: 2px solid var(--color-brand-600);
    outline-offset: 2px;
  }
  .continued {
    color: var(--color-ink-muted);
    font-weight: 400;
    font-size: 0.8em;
  }
  .group-count {
    color: var(--color-ink-muted);
    font: 400 0.875rem/1.3 var(--font-sans);
  }
  .row .group-count {
    font-size: 0.8125rem;
  }
</style>
