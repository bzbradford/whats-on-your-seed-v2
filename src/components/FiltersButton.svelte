<script lang="ts">
  import Button from './ui/Button.svelte';

  // The "Filters" tool button that shows or hides a tab's filter panel: a funnel, the
  // label, and a green badge with the number of filters in use. Pressed (green) while the
  // panel is open. The Ingredient guide's at every width; Explore's on phones, where its
  // sidebar folds away.
  let {
    id,
    open,
    count,
    controls,
    onclick,
    class: className = '',
  }: {
    id: string;
    open: boolean;
    /** Filters in use (not values, not the search). */
    count: number;
    /** The panel's id. */
    controls: string;
    onclick: () => void;
    /** Classes on the button (merged last), for the toolbar's layout. */
    class?: string;
  } = $props();
</script>

<!-- Open: pressed, like a filter in use (a darker fill and border). -->
<Button
  size="toolbar"
  {id}
  class="gap-1.75 phone:min-w-0 phone:px-2.5 {open
    ? 'border-brand-700 bg-brand-100 shadow-[inset_0_0_0_1px_var(--color-brand-700)] not-disabled:hover:border-brand-700 not-disabled:hover:bg-brand-100'
    : ''} {className}"
  aria-expanded={open}
  aria-controls={controls}
  {onclick}
>
  <svg
    class="size-3.75"
    viewBox="0 0 16 16"
    fill={open ? 'currentColor' : 'none'}
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M1.5 2.5h13l-5 6v5l-3-1.5v-3.5z" />
  </svg>Filters{#if count}<span
      class="inline-grid h-5 min-w-5 place-items-center rounded-lg bg-brand-600 px-1.25 text-xs font-bold text-white tabular-nums"
      data-testid="filter-badge"
      aria-hidden="true"
    >
      {count}
    </span><span class="sr-only">({count} in use)</span>{/if}
</Button>
