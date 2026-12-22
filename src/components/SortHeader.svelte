<script lang="ts">
  import { sortMark } from '../lib/sorts';
  import HeaderTip from './HeaderTip.svelte';

  // A sortable List column header's button (inside the table's own <th aria-sort>): the
  // label and its sort mark; a click sorts by the column, or reverses it if already
  // sorted by it. With `tip`, the button also opens a short explanation (HeaderTip).
  // The button sits on the dark header row: no box, a darker tint on hover.
  let {
    label,
    column,
    dir,
    tip,
    onsort,
  }: {
    label: string;
    /** The column's key (`data-sort-column`). */
    column: string;
    /** The column's aria-sort (sets the mark). */
    dir: 'ascending' | 'descending' | 'none';
    tip?: string;
    onsort: () => void;
  } = $props();

  // Printed as plain text: a button's box isn't drawn where the headings repeat on later pages.
  const buttonClass =
    '-mx-1 -my-0.5 inline-flex min-h-8 items-center gap-1.5 rounded-sm px-1 py-0.5 text-left not-disabled:hover:bg-dark-hover print:contents';
</script>

{#snippet text()}{label}<span class="text-xs opacity-85 print:hidden" aria-hidden="true">
    {sortMark(dir)}
  </span>{/snippet}

{#if tip}
  <HeaderTip {tip} asButton {buttonClass} dataSortColumn={column} onclick={onsort}>
    {@render text()}
  </HeaderTip>
{:else}
  <button type="button" class={buttonClass} data-sort-column={column} onclick={onsort}>
    {@render text()}
  </button>
{/if}
