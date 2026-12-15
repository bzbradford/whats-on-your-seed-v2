<script lang="ts">
  import { groupNavKey } from '../lib/group-nav';
  import Button from './ui/Button.svelte';
  import { heading } from './ui/variants';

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

<div
  class={[
    'group-head flex items-center gap-x-3 gap-y-2',
    !row && 'mb-3 border-b border-line bg-surface py-1.5',
  ]}
  data-testid="group-head"
  class:row
  bind:this={el}
>
  <svelte:element
    this={'h' + level}
    class={heading({
      level: row ? 'sub' : 'section',
      class: [
        'm-0 flex min-w-0 flex-auto flex-wrap items-baseline gap-x-3 gap-y-0.5 wrap-anywhere',
        row && level > 3 && 'text-base/tight',
      ],
    })}
    data-testid="group-heading"
    {id}
    tabindex="-1"
  >
    <span>
      {label}{#if continued}<span class="text-[0.8em] font-normal text-ink-muted">
          &nbsp;(continued)
        </span>{/if}
    </span><span class={['font-sans font-normal text-ink-muted', row ? 'text-xs' : 'text-sm']}>
      {count}
    </span>
  </svelte:element>
  {#if nav}
    <!-- svelte-ignore a11y_interactive_supports_focus (the buttons take focus) -->
    <div
      class="flex flex-none gap-1 print:hidden"
      role="toolbar"
      aria-label="{label}: other groups"
      onkeydown={onKeydown}
    >
      <Button
        class="size-8 min-h-8 p-0 disabled:opacity-40"
        data-direction="-1"
        tabindex={stop === -1 ? 0 : -1}
        disabled={prev === undefined}
        aria-label={prev === undefined ? 'Previous group' : `Previous group: ${prev}`}
        title={prev === undefined ? undefined : `Previous group: ${prev}`}
        onclick={() => onjump?.(-1)}
        onfocus={() => (active = -1)}
      >
        <svg class="size-3 fill-current" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 2.5 11 9.5H1z" />
        </svg>
      </Button><Button
        class="size-8 min-h-8 p-0 disabled:opacity-40"
        data-direction="1"
        tabindex={stop === 1 ? 0 : -1}
        disabled={next === undefined}
        aria-label={next === undefined ? 'Next group' : `Next group: ${next}`}
        title={next === undefined ? undefined : `Next group: ${next}`}
        onclick={() => onjump?.(1)}
        onfocus={() => (active = 1)}
      >
        <svg class="size-3 fill-current" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 9.5 1 2.5h10z" />
        </svg>
      </Button>
    </div>
  {/if}
</div>

<style>
  /* Sticky stack: below the tab bar and the tab's pinned head (z-index --z-head) while its
     section is in view, over the cards. In a List row the table cell sticks instead. */
  .group-head:not(.row) {
    position: sticky;
    top: calc(var(--tabs-h, 51px) + var(--head-h, 0px));
    z-index: 4;
  }
  @media print {
    .group-head:not(.row) {
      position: static;
    }
  }
</style>
