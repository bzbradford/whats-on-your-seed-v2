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
    /** A class on the button, so a toolbar can lay its controls out by name. */
    class?: string;
  } = $props();
</script>

<!-- Open: pressed, like a filter in use (a darker fill and border). -->
<Button
  size="toolbar"
  {id}
  class="filters-toggle gap-1.75 phone:min-w-0 phone:px-2.5 {open
    ? 'border-brand-700 bg-brand-100 shadow-[inset_0_0_0_1px_var(--color-brand-700)] not-disabled:hover:border-brand-700 not-disabled:hover:bg-brand-100'
    : ''} {className}"
  aria-expanded={open}
  aria-controls={controls}
  {onclick}
>
  <svg class="funnel" class:open viewBox="0 0 16 16" aria-hidden="true">
    <path d="M1.5 2.5h13l-5 6v5l-3-1.5v-3.5z" />
  </svg>Filters{#if count}<span class="filter-badge" data-testid="filter-badge" aria-hidden="true">
      {count}
    </span><span class="sr-only">({count} in use)</span>{/if}
</Button>

<style>
  .funnel {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linejoin: round;
  }
  .funnel.open {
    fill: currentColor;
  }
  .filter-badge {
    display: inline-grid;
    place-items: center;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: var(--radius-lg);
    background: var(--color-brand-600);
    color: white;
    font-size: 0.75rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
</style>
